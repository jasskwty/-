// يحتاج قاعدة Postgres للتجربة: DATABASE_URL=postgres://... npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSubjects, computeResult } from '../public/shared/config.js';

const url = process.env.DATABASE_URL;

test('الإحصائيات والتقرير على Postgres', { skip: !url && 'DATABASE_URL غير محدد' }, async () => {
  const db = await import('../lib/db.js');
  const sql = db.getSql();
  await db.ready();
  await sql`TRUNCATE visits, calcs, calc_scores, clicks, sessions, login_attempts RESTART IDENTITY`;

  await db.recordVisit('visitor-aaaa');
  await db.recordVisit('visitor-bbbb');
  await db.recordClick('visitor-aaaa', 'group12');
  await db.recordClick('visitor-aaaa', 'card');
  const subs = activeSubjects('12', 's', 'morning');
  const scores = Object.fromEntries(subs.map((s) => [s.key, 95]));
  const r = computeResult(subs, scores);
  await db.recordCalc('visitor-aaaa', { track: '12s', study: 'morning', percent: r.percent, gpa: r.gpa, letter: r.letter, scores: subs.map((s) => ({ key: s.key, name: s.name, score: 95 })) });

  const s = await db.stats();
  assert.equal(s.kpis.totalCalcs, 1);
  assert.equal(s.kpis.visitorsToday, 2);
  assert.equal(s.kpis.clickRate, 0.5);
  assert.equal(s.kpis.topTrack, '12 علمي');
  assert.equal(s.kpis.avgPercent, 95);
  assert.equal(s.bands[0].n, 1);
  assert.equal(s.subjects.length, subs.length);
  assert.equal(s.clicks.find((c) => c.key === 'card').n, 1);
  assert.equal(s.hours.reduce((a, b) => a + b, 0), 5);
  assert.ok(db.csvFromStats(s).startsWith('﻿'));

  await db.createSession('tok-1', Date.now() + 60_000);
  assert.equal(await db.sessionValid('tok-1'), true);
  await db.deleteSession('tok-1');
  assert.equal(await db.sessionValid('tok-1'), false);

  await sql.end();
  globalThis.__helmSql = null;
  globalThis.__helmReady = null;
});

test('تعديل الطالب لدرجاته ما يتحسب طالب جديد', { skip: !url && 'DATABASE_URL غير محدد' }, async () => {
  const db = await import('../lib/db.js');
  const sql = db.getSql();
  await db.ready();
  await sql`TRUNCATE visits, calcs, calc_scores, clicks RESTART IDENTITY`;
  const subs = activeSubjects('10', '', 'morning');
  const save = (v, score, ts) => {
    const scores = Object.fromEntries(subs.map((s) => [s.key, score]));
    const r = computeResult(subs, scores);
    return db.recordCalc(v, { track: '10', study: 'morning', percent: r.percent, gpa: r.gpa, letter: r.letter, scores: subs.map((s) => ({ key: s.key, name: s.name, score })) }, ts);
  };
  await save('student-aaaa', 60, 1000);
  await save('student-aaaa', 70, 2000);
  await save('student-aaaa', 90, 3000); // آخر تعديل
  await save('student-bbbb', 80, 1500);
  // لوحة الشباب: كل مرة حساب
  const raw = await db.stats();
  assert.equal(raw.kpis.totalCalcs, 4);
  assert.equal(raw.kpis.totalOps, 4);
  // لوحة المالك: آخر نتيجة لكل طالب
  const s = await db.stats({ latest: true });
  assert.equal(s.kpis.totalCalcs, 2);
  assert.equal(s.kpis.totalOps, 4);
  assert.equal(s.kpis.avgPercent, 85);
  assert.equal(s.subjects[0].n, 2);
  await sql.end();
  globalThis.__helmSql = null;
});
