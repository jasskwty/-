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
  await db.recordClick('visitor-aaaa', 'group12s');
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
});
