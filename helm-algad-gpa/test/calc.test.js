import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSubjects, computeResult, gradeFor, cumulative, neededIn12 } from '../public/shared/config.js';

const fill = (subs, v) => Object.fromEntries(subs.map((s, i) => [s.key, typeof v === 'function' ? v(i) : v]));

test('سلّم التقديرات مطابق لملف الإكسل', () => {
  assert.equal(gradeFor(97).letter, 'A+');
  assert.equal(gradeFor(96.99).letter, 'A');
  assert.equal(gradeFor(90).points, 3.3);
  assert.equal(gradeFor(50).letter, 'D');
  assert.equal(gradeFor(49.99).letter, 'F');
});

test('عدد المواد والمسائي يشيل البدنية والحرة', () => {
  assert.equal(activeSubjects('10', '', 'morning').length, 11);
  assert.equal(activeSubjects('10', '', 'evening').length, 9);
  assert.equal(activeSubjects('11', 's', 'morning').length, 13);
  assert.equal(activeSubjects('12', 'a', 'morning').length, 14);
  assert.equal(activeSubjects('12', 'a', 'evening').length, 10);
});

test('النسبة الموزونة بالوحدات (العاشر مسائي)', () => {
  const subs = activeSubjects('10', '', 'evening');
  const vals = { math: 90, arabic: 80, chemistry: 70, physics: 55, islamic: 95, english: 88, biology: 40, social: 99, quran: 100, computer: 77 };
  const r = computeResult(subs, vals);
  assert.equal(Math.round(r.percent * 100) / 100, 78.14);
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
  assert.equal(cumulative({ g10: 90, g11: 80 }).toFixed(4), ((90 * 0.1 + 80 * 0.2) / 0.3).toFixed(4));
});

