// قاعدة البيانات: PostgreSQL خارجي (Supabase أو Neon) عن طريق DATABASE_URL
import postgres from 'postgres';

const KW_OFFSET_MS = 3 * 3600 * 1000; // توقيت الكويت UTC+3
export const kwDay = (ts = Date.now()) => new Date(ts + KW_OFFSET_MS).toISOString().slice(0, 10);
export const kwHour = (ts = Date.now()) => new Date(ts + KW_OFFSET_MS).getUTCHours();

// اتصال واحد لكل نسخة من الدالة، ونعيد استخدامه بين الطلبات
export function getSql() {
  if (!globalThis.__helmSql) {
    // DATABASE_URL أو POSTGRES_URL (اللي يحطه Vercel لحاله إذا ربطت القاعدة من تبويب Storage)
    const url = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    globalThis.__helmSql = postgres(url, {
      prepare: false, // ضروري مع Pooler حق Supabase و Neon
      max: 1,
      idle_timeout: 2, // نسكّر الاتصال بسرعة عشان ما يبقى اتصال ميت بين الطلبات (يعلّق)
      max_lifetime: 30,
      connection: { statement_timeout: 15000 },
      connect_timeout: 6,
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
  -- لوحة المالك: نوع الجهاز، ومين داخل، وسجل نشاط الأدمن
  ALTER TABLE visits ADD COLUMN IF NOT EXISTS device TEXT;
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'admin';
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created BIGINT;
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen BIGINT;
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS ip TEXT;
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS device TEXT;
  CREATE TABLE IF NOT EXISTS admin_events (
    id BIGSERIAL PRIMARY KEY, ts BIGINT NOT NULL, role TEXT NOT NULL, action TEXT NOT NULL,
    ok BOOLEAN NOT NULL DEFAULT TRUE, ip TEXT, device TEXT, detail TEXT);
  CREATE INDEX IF NOT EXISTS admin_events_ts ON admin_events(ts);
  -- الطالب يعدّل درجاته أكثر من مرة: الإحصائيات تاخذ آخر نتيجة لكل طالب في كل صف بس
  CREATE INDEX IF NOT EXISTS calcs_latest ON calcs(visitor, track, ts DESC);
  CREATE INDEX IF NOT EXISTS calc_scores_calc ON calc_scores(calc_id);
  CREATE OR REPLACE VIEW latest_calcs AS
    SELECT DISTINCT ON (visitor, track) * FROM calcs ORDER BY visitor, track, ts DESC, id DESC;
`;

// الجداول تنسوى لحالها أول مرة
export function ready() {
  if (!globalThis.__helmReady) {
    // إذا الجداول موجودة ما نعيد ALTER (يمسك أقفال ويعلّق الطلبات مع أكثر من نسخة)
    const sql = getSql();
    // نفك أي طلب قديم معلّق (ماسك قفل أكثر من دقيقة) عشان ما يوقف الدخول
    globalThis.__helmReady = sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE usename = current_user AND pid <> pg_backend_pid() AND datname = current_database()
        AND state IN ('idle in transaction', 'idle in transaction (aborted)', 'active')
        AND now() - COALESCE(state_change, query_start) > interval '60 seconds'`
      .catch(() => {})
      .then(() => sql`SELECT to_regclass('public.latest_calcs') AS v`)
      .then(([r]) => (r && r.v ? null : sql.unsafe(SCHEMA)))
      .catch((e) => {
      globalThis.__helmReady = null;
      throw e;
    });
  }
  // إذا علّق التجهيز (اتصال ميت) نرميه ونبدأ اتصال جديد بالطلب الجاي، بدل ما تعلّق كل الطلبات
  const p = globalThis.__helmReady;
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('db ready timeout')), 8000))]).catch((e) => {
    if (globalThis.__helmReady === p) {
      globalThis.__helmReady = null;
      const old = globalThis.__helmSql; globalThis.__helmSql = null;
      old?.end({ timeout: 1 }).catch(() => {});
    }
    throw e;
  });
}

export async function recordVisit(visitor, ts = Date.now(), device = null) {
  const sql = getSql();
  await sql`INSERT INTO visits (ts, day, hour, visitor, device) VALUES (${ts}, ${kwDay(ts)}, ${kwHour(ts)}, ${visitor}, ${device})`;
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
export async function createSession(token, expires, { role = 'admin', ip = null, device = null } = {}) {
  const sql = getSql();
  const now = Date.now();
  await sql`DELETE FROM sessions WHERE expires < ${now}`;
  await sql`INSERT INTO sessions (token, expires, role, created, last_seen, ip, device) VALUES (${token}, ${expires}, ${role}, ${now}, ${now}, ${ip}, ${device})`;
}
// يرجع نوع الجلسة (admin أو owner) أو null، ويحدّث آخر ظهور
export async function sessionRole(token) {
  const sql = getSql();
  const now = Date.now();
  const [row] = await sql`UPDATE sessions SET last_seen = ${now} WHERE token = ${token} AND expires > ${now} RETURNING role`;
  return row ? row.role : null;
}
export async function sessionValid(token) {
  return (await sessionRole(token)) !== null;
}
export async function revokeSessions(role) {
  const rows = await getSql()`DELETE FROM sessions WHERE role = ${role} RETURNING token`;
  return rows.length;
}
export async function logAdminEvent({ role, action, ok = true, ip = null, device = null, detail = null }) {
  await getSql()`INSERT INTO admin_events (ts, role, action, ok, ip, device, detail) VALUES (${Date.now()}, ${role}, ${action}, ${ok}, ${ip}, ${device}, ${detail})`;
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
const TRACK_LABELS = { 'm6': 'سادس', 'm7': 'سابع', 'm8': 'ثامن', 'm9': 'تاسع', '10': 'العاشر', '10t': 'عاشر مسارات ف1', '10tb': 'عاشر مسارات ف2', '11s': '11 علمي', '11a': '11 أدبي', '12s': '12 علمي', '12a': '12 أدبي' };
export const CLICK_LABELS = {
  group10: 'قروب العاشر',
  group11: 'قروب الحادي عشر',
  group12: 'قروب الثاني عشر',
  group12a: 'قروب الثاني عشر أدبي',
  qudurat: 'قروب القدرات',
  channel: 'قناة الواتساب',
  midGroup6: 'قروب السادس',
  midGroup7: 'قروب السابع',
  midGroup8: 'قروب الثامن',
  midGroup9: 'قروب التاسع',
  midChannel: 'قناة المتوسط',
  finalReview: 'اشتراك مراجعة الفاينل',
  instagram: 'إنستقرام',
  tiktok: 'تيك توك',
  card: 'تحميل بطاقة النتيجة',
};
const HIGH_CONTACT = ['channel', 'group10', 'group11', 'group12', 'group12a', 'qudurat', 'finalReview'];
const MID_CONTACT = ['midChannel', 'midGroup6', 'midGroup7', 'midGroup8', 'midGroup9'];
const CONTACT_TARGETS = [...HIGH_CONTACT, ...MID_CONTACT];
// مفاتيح الضغطات لكل مرحلة (الحسابات والروابط). إنستقرام/تيك توك/البطاقة مشتركة.
const SHARED_CLICKS = ['instagram', 'tiktok', 'card'];
const HIGH_CLICKS = [...HIGH_CONTACT, ...SHARED_CLICKS];
const MID_CLICKS = [...MID_CONTACT, ...SHARED_CLICKS];
// المرحلة: 'high' ثانوي، 'mid' متوسط، أو الكل. صفوف المتوسط مفاتيحها تبدأ بـ m.
function stageParts(sql, stage) {
  const contacts = stage === 'mid' ? MID_CONTACT : stage === 'high' ? HIGH_CONTACT : CONTACT_TARGETS;
  const clickKeys = stage === 'mid' ? MID_CLICKS : stage === 'high' ? HIGH_CLICKS : Object.keys(CLICK_LABELS);
  // أسماء الأعمدة ثابتة بالكود (مو إدخال مستخدم)، فآمنة داخل القالب
  const w = stage === 'mid' ? sql`WHERE track LIKE 'm%'` : stage === 'high' ? sql`WHERE track NOT LIKE 'm%'` : sql``;
  const wc = stage === 'mid' ? sql`WHERE c.track LIKE 'm%'` : stage === 'high' ? sql`WHERE c.track NOT LIKE 'm%'` : sql``;
  return { contacts, clickKeys, w, wc };
}

// latest = false (لوحة الشباب): كل مرة حساب تنعد، مع التعديلات، مثل ما كانت
// latest = true  (لوحة المالك): آخر نتيجة لكل طالب في كل صف بس
export async function stats({ latest = false, stage = 'all' } = {}) {
  const sql = getSql();
  const T = sql(latest ? 'latest_calcs' : 'calcs');
  const today = kwDay();
  const since14 = kwDay(Date.now() - 13 * 864e5);
  const { contacts, clickKeys, w, wc } = stageParts(sql, stage);

  const [
    [{ total_calcs, total_ops }], [{ today_visitors }], [{ all_visitors }], [{ clickers }], topTrack,
    subjects, byTrack, byStudy, [bands], letters, [avg], clickRows, hourRows, days,
  ] = await Promise.all([
    sql`SELECT (SELECT COUNT(*) FROM ${T} ${w})::int total_calcs, (SELECT COUNT(*) FROM calcs ${w})::int total_ops`,
    sql`SELECT COUNT(DISTINCT visitor)::int today_visitors FROM visits WHERE day = ${today}`,
    sql`SELECT COUNT(DISTINCT visitor)::int all_visitors FROM visits`,
    sql`SELECT COUNT(DISTINCT visitor)::int clickers FROM clicks WHERE target IN ${sql(contacts)}`,
    sql`SELECT track, COUNT(*)::int n FROM ${T} ${w} GROUP BY track ORDER BY n DESC LIMIT 1`,
    sql`SELECT s.name, ROUND(AVG(s.score)::numeric, 1)::float avg, COUNT(*)::int n FROM calc_scores s JOIN ${T} c ON c.id = s.calc_id ${wc} GROUP BY s.name ORDER BY avg ASC`,
    sql`SELECT track, COUNT(*)::int n FROM ${T} ${w} GROUP BY track ORDER BY n DESC`,
    sql`SELECT study, COUNT(*)::int n FROM ${T} ${w} GROUP BY study ORDER BY n DESC`,
    sql`SELECT
        COUNT(*) FILTER (WHERE percent >= 90)::int top,
        COUNT(*) FILTER (WHERE percent >= 70 AND percent < 90)::int mid,
        COUNT(*) FILTER (WHERE percent >= 60 AND percent < 70)::int low,
        COUNT(*) FILTER (WHERE percent < 60)::int fail
      FROM ${T} ${w}`,
    sql`SELECT letter, COUNT(*)::int n FROM ${T} ${w} GROUP BY letter`,
    sql`SELECT ROUND(AVG(percent)::numeric, 2)::float percent, ROUND(AVG(gpa)::numeric, 2)::float gpa FROM ${T} ${w}`,
    sql`SELECT target, COUNT(*)::int n FROM clicks GROUP BY target`,
    sql`SELECT hour, COUNT(*)::int n FROM (
        SELECT hour FROM visits UNION ALL SELECT hour FROM calcs UNION ALL SELECT hour FROM clicks) h GROUP BY hour`,
    sql`SELECT day, COUNT(DISTINCT visitor)::int visitors FROM visits WHERE day >= ${since14} GROUP BY day ORDER BY day`,
  ]);

  return {
    stage,
    kpis: {
      totalCalcs: total_calcs,
      totalOps: total_ops,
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
    clicks: clickKeys.map((k) => ({ key: k, label: CLICK_LABELS[k], n: clickRows.find((r) => r.target === k)?.n || 0 })),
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
  rows.push(['الملخص', 'أكثر صف استخداماً', k.topTrack]);
  rows.push(['الملخص', 'متوسط النسبة', k.avgPercent ?? '']);
  rows.push(['الملخص', 'متوسط GPA', k.avgGpa ?? '']);
  for (const r of s.subjects) rows.push(['متوسط المواد', r.name, r.avg]);
  for (const r of s.byTrack) rows.push(['الصفوف', r.label, r.n]);
  for (const r of s.byStudy) rows.push(['نوع الدراسة', r.label, r.n]);
  for (const r of s.bands) rows.push(['شرائح المعدلات', r.label, r.n]);
  for (const r of s.letters) rows.push(['التقديرات', r.letter, r.n]);
  s.hours.forEach((n, h) => rows.push(['أوقات الذروة (توقيت الكويت)', `${String(h).padStart(2, '0')}:00`, n]));
  const esc = (v) => {
    const t = String(v);
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

// ===== لوحة المالك: كل شي =====
export async function ownerStats({ stage = 'all' } = {}) {
  const sql = getSql();
  const base = await stats({ latest: true, stage });
  const since30 = kwDay(Date.now() - 29 * 864e5);
  const now = Date.now();
  const { contacts, w, wc } = stageParts(sql, stage);
  const andCalcDay = stage === 'mid' ? sql`AND track LIKE 'm%'` : stage === 'high' ? sql`AND track NOT LIKE 'm%'` : sql``;
  const [
    [funnel], daysVisits, daysCalcs, daysClicks, recent, hist, byTrackSubject, devices,
    events, sessionsRows, [counts],
  ] = await Promise.all([
    sql`SELECT
        (SELECT COUNT(DISTINCT visitor) FROM visits)::int visitors,
        (SELECT COUNT(DISTINCT visitor) FROM calcs ${w})::int calculators,
        (SELECT COUNT(DISTINCT visitor) FROM clicks WHERE target IN ${sql(contacts)})::int contacted,
        (SELECT COUNT(DISTINCT visitor) FROM clicks WHERE target = 'card')::int carded,
        (SELECT COUNT(*) FROM visits)::int visits_total,
        (SELECT COUNT(*) FROM clicks)::int clicks_total`,
    sql`SELECT day, COUNT(DISTINCT visitor)::int n FROM visits WHERE day >= ${since30} GROUP BY day`,
    sql`SELECT day, COUNT(*)::int n FROM calcs WHERE day >= ${since30} ${andCalcDay} GROUP BY day`,
    sql`SELECT day, COUNT(*)::int n FROM clicks WHERE day >= ${since30} GROUP BY day`,
    sql`SELECT ts, track, study, ROUND(percent::numeric, 2)::float percent, ROUND(gpa::numeric, 2)::float gpa, letter
        FROM calcs ${w} ORDER BY ts DESC LIMIT 60`,
    sql`SELECT LEAST(FLOOR(percent / 5) * 5, 95)::int bucket, COUNT(*)::int n FROM latest_calcs ${w} GROUP BY bucket ORDER BY bucket`,
    sql`SELECT c.track, s.name, ROUND(AVG(s.score)::numeric, 1)::float avg, COUNT(*)::int n
        FROM calc_scores s JOIN latest_calcs c ON c.id = s.calc_id ${wc} GROUP BY c.track, s.name ORDER BY c.track, avg`,
    sql`SELECT COALESCE(device, 'غير معروف') device, COUNT(DISTINCT visitor)::int n FROM visits GROUP BY 1 ORDER BY n DESC`,
    sql`SELECT ts, role, action, ok, ip, device, detail FROM admin_events ORDER BY ts DESC LIMIT 200`,
    sql`SELECT role, created, last_seen, ip, device, expires FROM sessions WHERE expires > ${now} ORDER BY last_seen DESC NULLS LAST`,
    sql`SELECT
        (SELECT COUNT(*) FROM admin_events WHERE role = 'admin' AND action = 'login' AND ok)::int admin_logins,
        (SELECT COUNT(*) FROM admin_events WHERE role = 'admin' AND action = 'login' AND NOT ok)::int admin_failed,
        (SELECT COUNT(*) FROM admin_events WHERE role = 'admin' AND action = 'view')::int admin_views,
        (SELECT COUNT(*) FROM admin_events WHERE role = 'admin' AND action = 'export')::int admin_exports,
        (SELECT MAX(last_seen) FROM sessions WHERE role = 'admin')::bigint admin_last_seen`,
  ]);

  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = kwDay(Date.now() - i * 864e5);
    days.push({
      day: d,
      visitors: daysVisits.find((r) => r.day === d)?.n || 0,
      calcs: daysCalcs.find((r) => r.day === d)?.n || 0,
      clicks: daysClicks.find((r) => r.day === d)?.n || 0,
    });
  }
  const trackLabel = (t) => TRACK_LABELS[t] || t;
  return {
    ...base,
    funnel,
    days30: days,
    recent: recent.map((r) => ({ ...r, ts: Number(r.ts), track: trackLabel(r.track) })),
    histogram: Array.from({ length: 20 }, (_, i) => ({ from: i * 5, n: hist.find((r) => r.bucket === i * 5)?.n || 0 })),
    subjectsByTrack: byTrackSubject.map((r) => ({ ...r, track: trackLabel(r.track) })),
    devices: [...devices],
    team: {
      ...counts,
      admin_last_seen: counts.admin_last_seen ? Number(counts.admin_last_seen) : null,
      sessions: sessionsRows.map((r) => ({ ...r, created: Number(r.created) || null, last_seen: Number(r.last_seen) || null, expires: Number(r.expires) })),
      events: events.map((r) => ({ ...r, ts: Number(r.ts) })),
    },
  };
}

export function ownerCsv(s) {
  const rows = [['القسم', 'البند', 'القيمة', 'تفاصيل']];
  const add = (...r) => rows.push(r);
  const k = s.kpis;
  add('الملخص', 'إجمالي الزوار', k.visitorsAll); add('الملخص', 'زوار اليوم', k.visitorsToday);
  add('الملخص', 'الطلاب اللي حسبوا (آخر نتيجة لكل طالب)', k.totalCalcs); add('الملخص', 'كل مرات الحساب (مع التعديلات)', k.totalOps); add('الملخص', 'متوسط النسبة', k.avgPercent ?? '');
  add('الملخص', 'متوسط GPA', k.avgGpa ?? ''); add('الملخص', 'نسبة النقر على القناة والقروبات %', (k.clickRate * 100).toFixed(1));
  add('القمع', 'زوار', s.funnel.visitors); add('القمع', 'حسبوا معدلهم', s.funnel.calculators);
  add('القمع', 'ضغطوا قناة أو قروب', s.funnel.contacted); add('القمع', 'حفظوا البطاقة', s.funnel.carded);
  for (const r of s.clicks) add('النقرات', r.label, r.n);
  for (const r of s.subjects) add('متوسط المواد', r.name, r.avg, `${r.n} درجة`);
  for (const r of s.subjectsByTrack) add('المواد حسب الصف', `${r.track} - ${r.name}`, r.avg, `${r.n} درجة`);
  for (const r of s.byTrack) add('الصفوف', r.label, r.n); for (const r of s.byStudy) add('نوع الدراسة', r.label, r.n);
  for (const r of s.bands) add('شرائح المعدلات', r.label, r.n); for (const r of s.letters) add('التقديرات', r.letter, r.n);
  for (const r of s.histogram) add('توزيع النسب', `${r.from}-${r.from + 5}%`, r.n);
  for (const r of s.devices) add('أجهزة الزوار', r.device, r.n);
  for (const d of s.days30) add('آخر 30 يوم', d.day, d.visitors, `عمليات ${d.calcs} · نقرات ${d.clicks}`);
  s.hours.forEach((n, h) => add('أوقات الذروة', `${String(h).padStart(2, '0')}:00`, n));
  const kw = (ts) => new Date(ts + KW_OFFSET_MS).toISOString().replace('T', ' ').slice(0, 16);
  for (const e of s.team.events) add('سجل الأدمن', kw(e.ts), `${e.role} · ${e.action}${e.ok ? '' : ' (فشل)'}`, `${e.device || ''} ${e.ip || ''} ${e.detail || ''}`.trim());
  for (const r of s.recent) add('آخر العمليات', kw(r.ts), `${r.percent}%`, `${r.track} · ${r.study === 'evening' ? 'مسائي' : 'صباحي'} · GPA ${r.gpa} · ${r.letter}`);
  const esc = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

// كتابة جانبية باتصال مستقل قصير، عشان لو علّقت ما توقف طلبات اللوحة
function detached(fn) {
  const url = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return;
  const sql = postgres(url, { prepare: false, max: 1, idle_timeout: 1, connect_timeout: 5, ssl: 'require', onnotice: () => {} });
  const done = () => sql.end({ timeout: 1 }).catch(() => {});
  const t = setTimeout(done, 5000);
  Promise.resolve().then(() => fn(sql)).catch(() => {}).finally(() => { clearTimeout(t); done(); });
}
export function logAdminEventDetached({ role, action, ok = true, ip = null, device = null, detail = null }) {
  detached((sql) => sql`INSERT INTO admin_events (ts, role, action, ok, ip, device, detail) VALUES (${Date.now()}, ${role}, ${action}, ${ok}, ${ip}, ${device}, ${detail})`);
}
export function clearFailedLoginsDetached(ip) {
  detached((sql) => sql`DELETE FROM login_attempts WHERE ip = ${ip}`);
}

// نرمي الاتصال الحالي (إذا علّق) والطلب الجاي يسوي اتصال جديد
export function resetSql() {
  const old = globalThis.__helmSql;
  globalThis.__helmSql = null;
  globalThis.__helmReady = null;
  old?.end({ timeout: 1 }).catch(() => {});
}
