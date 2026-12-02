// قاعدة البيانات: PostgreSQL خارجي (Supabase أو Neon) عن طريق DATABASE_URL
import postgres from 'postgres';

const KW_OFFSET_MS = 3 * 3600 * 1000; // توقيت الكويت UTC+3
export const kwDay = (ts = Date.now()) => new Date(ts + KW_OFFSET_MS).toISOString().slice(0, 10);
export const kwHour = (ts = Date.now()) => new Date(ts + KW_OFFSET_MS).getUTCHours();

// اتصال واحد لكل نسخة من الدالة، ونعيد استخدامه بين الطلبات
export function getSql() {
  if (!globalThis.__helmSql) {
    // DATABASE_URL أو POSTGRES_URL (اللي يحطه Vercel لحاله إذا ربطت القاعدة من تبويب Storage)
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    globalThis.__helmSql = postgres(url, {
      prepare: false, // ضروري مع Pooler حق Supabase و Neon
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: local ? false : 'require',
      onnotice: () => {},
    });
  }
  return globalThis.__helmSql;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS visits (
    id BIGSERIAL PRIMARY KEY, ts BIGINT NOT NULL, day TEXT NOT NULL, hour SMALLINT NOT NULL, visitor TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS visits_day ON visits(day);
  CREATE TABLE IF NOT EXISTS calcs (
    id BIGSERIAL PRIMARY KEY, ts BIGINT NOT NULL, day TEXT NOT NULL, hour SMALLINT NOT NULL, visitor TEXT NOT NULL,
    track TEXT NOT NULL, study TEXT NOT NULL, percent DOUBLE PRECISION NOT NULL, gpa DOUBLE PRECISION NOT NULL, letter TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS calc_scores (
    calc_id BIGINT NOT NULL REFERENCES calcs(id) ON DELETE CASCADE, subject TEXT NOT NULL, name TEXT NOT NULL, score DOUBLE PRECISION NOT NULL);
  CREATE INDEX IF NOT EXISTS calc_scores_name ON calc_scores(name);
  CREATE TABLE IF NOT EXISTS clicks (
    id BIGSERIAL PRIMARY KEY, ts BIGINT NOT NULL, day TEXT NOT NULL, hour SMALLINT NOT NULL, visitor TEXT NOT NULL, target TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires BIGINT NOT NULL);
  CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, ts BIGINT NOT NULL);
  CREATE INDEX IF NOT EXISTS login_attempts_ip ON login_attempts(ip, ts);
`;

// الجداول تنسوى لحالها أول مرة
export function ready() {
  if (!globalThis.__helmReady) {
    globalThis.__helmReady = getSql().unsafe(SCHEMA).catch((e) => {
      globalThis.__helmReady = null;
      throw e;
    });
  }
  return globalThis.__helmReady;
}

export async function recordVisit(visitor, ts = Date.now()) {
  const sql = getSql();
  await sql`INSERT INTO visits (ts, day, hour, visitor) VALUES (${ts}, ${kwDay(ts)}, ${kwHour(ts)}, ${visitor})`;
}

export async function recordClick(visitor, target, ts = Date.now()) {
  const sql = getSql();
  await sql`INSERT INTO clicks (ts, day, hour, visitor, target) VALUES (${ts}, ${kwDay(ts)}, ${kwHour(ts)}, ${visitor}, ${target})`;
}

export async function recordCalc(visitor, c, ts = Date.now()) {
  const sql = getSql();
  await sql.begin(async (tx) => {
    const [{ id }] = await tx`
      INSERT INTO calcs (ts, day, hour, visitor, track, study, percent, gpa, letter)
      VALUES (${ts}, ${kwDay(ts)}, ${kwHour(ts)}, ${visitor}, ${c.track}, ${c.study}, ${c.percent}, ${c.gpa}, ${c.letter})
      RETURNING id`;
    const rows = c.scores.map((s) => ({ calc_id: id, subject: s.key, name: s.name, score: s.score }));
    if (rows.length) await tx`INSERT INTO calc_scores ${tx(rows, 'calc_id', 'subject', 'name', 'score')}`;
  });
}

// ===== جلسات الآدمن ومحاولات الدخول =====
export async function createSession(token, expires) {
  const sql = getSql();
  await sql`DELETE FROM sessions WHERE expires < ${Date.now()}`;
  await sql`INSERT INTO sessions (token, expires) VALUES (${token}, ${expires})`;
}
export async function sessionValid(token) {
  const sql = getSql();
  const [row] = await sql`SELECT expires FROM sessions WHERE token = ${token}`;
  return !!row && Number(row.expires) > Date.now();
}
export async function deleteSession(token) {
  await getSql()`DELETE FROM sessions WHERE token = ${token}`;
}
export async function failedLogins(ip, windowMs) {
  const sql = getSql();
  const since = Date.now() - windowMs;
  await sql`DELETE FROM login_attempts WHERE ts < ${since}`;
  const [{ n }] = await sql`SELECT COUNT(*)::int n FROM login_attempts WHERE ip = ${ip} AND ts >= ${since}`;
  return n;
}
export async function addFailedLogin(ip) {
  await getSql()`INSERT INTO login_attempts (ip, ts) VALUES (${ip}, ${Date.now()})`;
}
export async function clearFailedLogins(ip) {
  await getSql()`DELETE FROM login_attempts WHERE ip = ${ip}`;
}

// ===== الإحصائيات =====
const TRACK_LABELS = { '10': 'العاشر', '11s': '11 علمي', '11a': '11 أدبي', '12s': '12 علمي', '12a': '12 أدبي' };
export const CLICK_LABELS = {
  group10: 'قروب العاشر',
  group11: 'قروب الحادي عشر',
  group12s: 'قروب 12 علمي',
  group12a: 'قروب 12 أدبي',
  channel: 'قناة الواتساب',
  finalReview: 'اشتراك مراجعة الفاينل',
  instagram: 'إنستقرام',
  card: 'تحميل بطاقة النتيجة',
};
const CONTACT_TARGETS = ['channel', 'group10', 'group11', 'group12s', 'group12a', 'finalReview'];

export async function stats() {
  const sql = getSql();
  const today = kwDay();
  const since14 = kwDay(Date.now() - 13 * 864e5);

  const [
    [{ total_calcs }], [{ today_visitors }], [{ all_visitors }], [{ clickers }], topTrack,
    subjects, byTrack, byStudy, [bands], letters, [avg], clickRows, hourRows, days,
  ] = await Promise.all([
    sql`SELECT COUNT(*)::int total_calcs FROM calcs`,
    sql`SELECT COUNT(DISTINCT visitor)::int today_visitors FROM visits WHERE day = ${today}`,
    sql`SELECT COUNT(DISTINCT visitor)::int all_visitors FROM visits`,
    sql`SELECT COUNT(DISTINCT visitor)::int clickers FROM clicks WHERE target IN ${sql(CONTACT_TARGETS)}`,
    sql`SELECT track, COUNT(*)::int n FROM calcs GROUP BY track ORDER BY n DESC LIMIT 1`,
    sql`SELECT name, ROUND(AVG(score)::numeric, 1)::float avg, COUNT(*)::int n FROM calc_scores GROUP BY name ORDER BY avg ASC`,
    sql`SELECT track, COUNT(*)::int n FROM calcs GROUP BY track ORDER BY n DESC`,
    sql`SELECT study, COUNT(*)::int n FROM calcs GROUP BY study ORDER BY n DESC`,
    sql`SELECT
        COUNT(*) FILTER (WHERE percent >= 90)::int top,
        COUNT(*) FILTER (WHERE percent >= 70 AND percent < 90)::int mid,
        COUNT(*) FILTER (WHERE percent >= 60 AND percent < 70)::int low,
        COUNT(*) FILTER (WHERE percent < 60)::int fail
      FROM calcs`,
    sql`SELECT letter, COUNT(*)::int n FROM calcs GROUP BY letter`,
    sql`SELECT ROUND(AVG(percent)::numeric, 2)::float percent, ROUND(AVG(gpa)::numeric, 2)::float gpa FROM calcs`,
    sql`SELECT target, COUNT(*)::int n FROM clicks GROUP BY target`,
    sql`SELECT hour, COUNT(*)::int n FROM (
        SELECT hour FROM visits UNION ALL SELECT hour FROM calcs UNION ALL SELECT hour FROM clicks) h GROUP BY hour`,
    sql`SELECT day, COUNT(DISTINCT visitor)::int visitors FROM visits WHERE day >= ${since14} GROUP BY day ORDER BY day`,
  ]);

  return {
    kpis: {
      totalCalcs: total_calcs,
      visitorsToday: today_visitors,
      visitorsAll: all_visitors,
      clickRate: all_visitors ? clickers / all_visitors : 0,
      topTrack: topTrack[0] ? TRACK_LABELS[topTrack[0].track] : '—',
      avgPercent: avg.percent,
      avgGpa: avg.gpa,
    },
    subjects: [...subjects],
    byTrack: byTrack.map((r) => ({ label: TRACK_LABELS[r.track] || r.track, n: r.n })),
    byStudy: byStudy.map((r) => ({ label: r.study === 'evening' ? 'مسائي ومنازل' : 'صباحي', n: r.n })),
    bands: [
      { label: 'المتفوقين 90%+', n: bands.top },
      { label: 'المتوسطين 70–89%', n: bands.mid },
      { label: 'مقبول 60–69%', n: bands.low },
      { label: 'المتعثرين أقل من 60%', n: bands.fail },
    ],
    letters: [...letters],
    clicks: Object.keys(CLICK_LABELS).map((k) => ({ key: k, label: CLICK_LABELS[k], n: clickRows.find((r) => r.target === k)?.n || 0 })),
    hours: Array.from({ length: 24 }, (_, h) => hourRows.find((r) => r.hour === h)?.n || 0),
    days: [...days],
  };
}

export function csvFromStats(s) {
  const rows = [['القسم', 'البند', 'القيمة']];
  const k = s.kpis;
  rows.push(['الملخص', 'إجمالي العمليات', k.totalCalcs]);
  rows.push(['الملخص', 'زوار اليوم', k.visitorsToday]);
  rows.push(['الملخص', 'إجمالي الزوار', k.visitorsAll]);
  rows.push(['الملخص', 'نسبة النقر على القروبات والواتساب %', (k.clickRate * 100).toFixed(1)]);
  rows.push(['الملخص', 'أكثر صف استخداماً', k.topTrack]);
  rows.push(['الملخص', 'متوسط النسبة', k.avgPercent ?? '']);
  rows.push(['الملخص', 'متوسط GPA', k.avgGpa ?? '']);
  for (const r of s.subjects) rows.push(['متوسط المواد', r.name, r.avg]);
  for (const r of s.byTrack) rows.push(['الصفوف', r.label, r.n]);
  for (const r of s.byStudy) rows.push(['نوع الدراسة', r.label, r.n]);
  for (const r of s.bands) rows.push(['شرائح المعدلات', r.label, r.n]);
  for (const r of s.letters) rows.push(['التقديرات', r.letter, r.n]);
  for (const r of s.clicks) rows.push(['النقرات', r.label, r.n]);
  s.hours.forEach((n, h) => rows.push(['أوقات الذروة (توقيت الكويت)', `${String(h).padStart(2, '0')}:00`, n]));
  const esc = (v) => {
    const t = String(v);
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}
