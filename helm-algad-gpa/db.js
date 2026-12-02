import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const KW_OFFSET_MS = 3 * 3600 * 1000; // توقيت الكويت UTC+3

export function kwDay(ts = Date.now()) {
  return new Date(ts + KW_OFFSET_MS).toISOString().slice(0, 10);
}
export function kwHour(ts) {
  return new Date(ts + KW_OFFSET_MS).getUTCHours();
}

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL, visitor TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS visits_day ON visits(day);
    CREATE TABLE IF NOT EXISTS calcs (
      id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL, visitor TEXT NOT NULL,
      track TEXT NOT NULL, study TEXT NOT NULL, percent REAL NOT NULL, gpa REAL NOT NULL, letter TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS calc_scores (
      calc_id INTEGER NOT NULL REFERENCES calcs(id) ON DELETE CASCADE, subject TEXT NOT NULL, name TEXT NOT NULL, score REAL NOT NULL);
    CREATE INDEX IF NOT EXISTS calc_scores_subject ON calc_scores(name);
    CREATE TABLE IF NOT EXISTS clicks (
      id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL, visitor TEXT NOT NULL, target TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
  `);
  return db;
}

export function recordVisit(db, visitor, ts = Date.now()) {
  db.prepare('INSERT INTO visits (ts, day, hour, visitor) VALUES (?, ?, ?, ?)').run(ts, kwDay(ts), kwHour(ts), visitor);
}

export function recordClick(db, visitor, target, ts = Date.now()) {
  db.prepare('INSERT INTO clicks (ts, day, hour, visitor, target) VALUES (?, ?, ?, ?, ?)').run(ts, kwDay(ts), kwHour(ts), visitor, target);
}

export function recordCalc(db, visitor, c, ts = Date.now()) {
  db.exec('BEGIN');
  try {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO calcs (ts, day, hour, visitor, track, study, percent, gpa, letter) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(ts, kwDay(ts), kwHour(ts), visitor, c.track, c.study, c.percent, c.gpa, c.letter);
    const ins = db.prepare('INSERT INTO calc_scores (calc_id, subject, name, score) VALUES (?, ?, ?, ?)');
    for (const s of c.scores) ins.run(lastInsertRowid, s.key, s.name, s.score);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const TRACK_LABELS = { '10': 'العاشر', '11s': '11 علمي', '11a': '11 أدبي', '12s': '12 علمي', '12a': '12 أدبي' };
export const CLICK_LABELS = {
  group10: 'قروب العاشر',
  group11: 'قروب الحادي عشر',
  group12s: 'قروب 12 علمي',
  group12a: 'قروب 12 أدبي',
  finalReview: 'اشتراك مراجعة الفاينل',
  instagram: 'إنستقرام',
  card: 'تحميل بطاقة النتيجة',
};

export function stats(db) {
  const today = kwDay();
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);

  const totalCalcs = one('SELECT COUNT(*) n FROM calcs').n;
  const visitorsToday = one('SELECT COUNT(DISTINCT visitor) n FROM visits WHERE day = ?', today).n;
  const visitorsAll = one('SELECT COUNT(DISTINCT visitor) n FROM visits').n;
  const contactClickers = one(
    "SELECT COUNT(DISTINCT visitor) n FROM clicks WHERE target IN ('group10','group11','group12s','group12a','finalReview')",
  ).n;
  const topTrack = one('SELECT track, COUNT(*) n FROM calcs GROUP BY track ORDER BY n DESC LIMIT 1');

  const subjects = all(
    'SELECT name, ROUND(AVG(score), 1) avg, COUNT(*) n FROM calc_scores GROUP BY name HAVING n > 0 ORDER BY avg ASC',
  );

  const byTrack = all('SELECT track, COUNT(*) n FROM calcs GROUP BY track').map((r) => ({ label: TRACK_LABELS[r.track] || r.track, n: r.n }));
  const byStudy = all('SELECT study, COUNT(*) n FROM calcs GROUP BY study').map((r) => ({
    label: r.study === 'evening' ? 'مسائي ومنازل' : 'صباحي',
    n: r.n,
  }));

  const bands = one(`SELECT
      SUM(percent >= 90) top, SUM(percent >= 70 AND percent < 90) mid,
      SUM(percent >= 60 AND percent < 70) low, SUM(percent < 60) fail FROM calcs`);
  const letters = all('SELECT letter, COUNT(*) n FROM calcs GROUP BY letter');
  const avg = one('SELECT ROUND(AVG(percent), 2) percent, ROUND(AVG(gpa), 2) gpa FROM calcs');

  const clickRows = all('SELECT target, COUNT(*) n FROM clicks GROUP BY target');
  const clicks = Object.keys(CLICK_LABELS).map((k) => ({ key: k, label: CLICK_LABELS[k], n: clickRows.find((r) => r.target === k)?.n || 0 }));

  const hourRows = all(`SELECT hour, COUNT(*) n FROM (
      SELECT hour FROM visits UNION ALL SELECT hour FROM calcs UNION ALL SELECT hour FROM clicks) GROUP BY hour`);
  const hours = Array.from({ length: 24 }, (_, h) => hourRows.find((r) => r.hour === h)?.n || 0);

  const days = all(`SELECT day, COUNT(DISTINCT visitor) visitors FROM visits WHERE day >= ? GROUP BY day ORDER BY day`, kwDay(Date.now() - 13 * 864e5));

  return {
    kpis: {
      totalCalcs,
      visitorsToday,
      visitorsAll,
      clickRate: visitorsAll ? contactClickers / visitorsAll : 0,
      topTrack: topTrack ? TRACK_LABELS[topTrack.track] : '—',
      avgPercent: avg.percent,
      avgGpa: avg.gpa,
    },
    subjects,
    byTrack,
    byStudy,
    bands: [
      { label: 'المتفوقين 90%+', n: bands.top || 0 },
      { label: 'المتوسطين 70–89%', n: bands.mid || 0 },
      { label: 'مقبول 60–69%', n: bands.low || 0 },
      { label: 'المتعثرين أقل من 60%', n: bands.fail || 0 },
    ],
    letters,
    clicks,
    hours,
    days,
  };
}

export function csvReport(db) {
  const s = stats(db);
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
