import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSubjects, computeResult, gradeFor, cumulative, neededIn12 } from '../shared/config.js';
import { openDb, recordCalc, recordClick, recordVisit, stats, csvReport } from '../db.js';

const fill = (subs, v) => Object.fromEntries(subs.map((s, i) => [s.key, typeof v === 'function' ? v(i) : v]));

test('سلّم التقديرات مطابق لملف الإكسل', () => {
  assert.equal(gradeFor(97).letter, 'A+');
  assert.equal(gradeFor(96.99).letter, 'A');
  assert.equal(gradeFor(90).points, 3.3);
  assert.equal(gradeFor(50).letter, 'D');
  assert.equal(gradeFor(49.99).letter, 'F');
});

test('عدد المواد والمسائي يشيل البدنية والحرة', () => {
  assert.equal(activeSubjects('10', '', 'morning').length, 12);
  assert.equal(activeSubjects('10', '', 'evening').length, 10);
  assert.equal(activeSubjects('11', 's', 'morning').length, 13);
  assert.equal(activeSubjects('12', 'a', 'morning').length, 14);
  assert.equal(activeSubjects('12', 'a', 'evening').length, 11);
});

test('النسبة الموزونة بالوحدات (العاشر مسائي)', () => {
  const subs = activeSubjects('10', '', 'evening');
  const vals = { math: 90, arabic: 80, chemistry: 70, physics: 55, islamic: 95, english: 88, biology: 40, social: 99, quran: 100, computer: 77 };
  const r = computeResult(subs, vals);
  assert.equal(Math.round(r.percent * 100) / 100, 78.09);
  assert.equal(r.failed, 1);
  assert.equal(r.status, 'resit');
});

test('راسب إذا أكثر من 3 مواد تحت 50', () => {
  const subs = activeSubjects('12', 's', 'morning');
  const r = computeResult(subs, fill(subs, (i) => (i < 4 ? 30 : 90)));
  assert.equal(r.status, 'fail');
});

test('التراكمي والهدف (مثال الإكسل 85/88/92)', () => {
  assert.equal(Math.round(neededIn12({ g10: 85, g11: 88, target: 92 }) * 100) / 100, 94.14);
  assert.equal(cumulative({ g10: 100, g11: 100, g12: 100 }), 100);
});

test('الإحصائيات والتقرير', () => {
  const db = openDb(':memory:');
  recordVisit(db, 'visitor-aaaa');
  recordVisit(db, 'visitor-bbbb');
  recordClick(db, 'visitor-aaaa', 'group12s');
  recordClick(db, 'visitor-aaaa', 'card');
  const subs = activeSubjects('12', 's', 'morning');
  const r = computeResult(subs, fill(subs, 95));
  recordCalc(db, 'visitor-aaaa', { track: '12s', study: 'morning', percent: r.percent, gpa: r.gpa, letter: r.letter, scores: subs.map((s) => ({ key: s.key, name: s.name, score: 95 })) });
  const s = stats(db);
  assert.equal(s.kpis.totalCalcs, 1);
  assert.equal(s.kpis.visitorsToday, 2);
  assert.equal(s.kpis.clickRate, 0.5);
  assert.equal(s.kpis.topTrack, '12 علمي');
  assert.equal(s.bands[0].n, 1);
  assert.equal(s.clicks.find((c) => c.key === 'card').n, 1);
  assert.ok(csvReport(db).startsWith('﻿'));
});
