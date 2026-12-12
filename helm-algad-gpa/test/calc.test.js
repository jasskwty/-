import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSubjects, computeResult, gradeFor, cumulative, neededIn12, scaleFor, GPA_SCALE_10, trackKey } from '../public/shared/config.js';

const fill = (subs, v) => Object.fromEntries(subs.map((s, i) => [s.key, typeof v === 'function' ? v(i) : v]));

test('سلّم التقديرات مطابق للائحة وزارة التربية 2026', () => {
  assert.equal(gradeFor(97).letter, 'A+');
  assert.equal(gradeFor(96.99).letter, 'A');
  assert.equal(gradeFor(94).points, 3.8);
  assert.equal(gradeFor(90).points, 3.65);
  assert.equal(gradeFor(67).letter, 'D+');
  assert.equal(gradeFor(60).letter, 'D-');
  assert.equal(gradeFor(50).letter, 'E');
  assert.equal(gradeFor(49.99).letter, 'F');
});

test('عدد المواد والمسائي يشيل البدنية والحرة', () => {
  assert.equal(activeSubjects('10', '', 'morning').length, 11);
  assert.equal(activeSubjects('10', '', 'evening').length, 9);
  assert.equal(trackKey('10', 'a'), '10');
  assert.equal(trackKey('10t', 'a'), '10tb');
  assert.equal(activeSubjects('10t', 's', 'morning').length, 8);
  assert.equal(activeSubjects('11', 's', 'morning').length, 13);
  assert.equal(activeSubjects('12', 'a', 'morning').length, 14);
  assert.equal(activeSubjects('12', 'a', 'evening').length, 10);
});

test('العاشر مسارات: المعدل بالوحدات وسلّمه الخاص (ملف الإكسل)', () => {
  assert.equal(gradeFor(94, GPA_SCALE_10).points, 3.85);
  assert.equal(gradeFor(55, GPA_SCALE_10).letter, 'D+');
  assert.equal(gradeFor(64.99, GPA_SCALE_10).letter, 'C-');
  const subs = activeSubjects('10t', 's', 'morning');
  const vals = { islamic: 97, arabic: 85, english: 94, math: 60, science: 75, social: 50, explore: 100, flex: 89 };
  const r = computeResult(subs, vals, scaleFor('10t'));
  assert.equal(Math.round(r.gpa * 100) / 100, 2.95);
  assert.equal(r.letter, 'B-');
  assert.equal(r.failed, 0);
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

