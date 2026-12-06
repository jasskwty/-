/* اختبارات محرك كابشن — بدون أي مكتبات
 * التشغيل: node company/mvp/test/engine.test.js
 */
'use strict';
var path = require('path');
var K = require(path.join(__dirname, '..', 'assets', 'engine.js'));

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
var BAD = /\b(undefined|null|NaN)\b|\[object Object\]/;
function assertClean(value, label) {
  var s = typeof value === 'string' ? value : JSON.stringify(value);
  var m = BAD.exec(s);
  assert(!m, label + ' contains "' + (m && m[0]) + '" near: ' + (m ? s.slice(Math.max(0, m.index - 60), m.index + 20) : ''));
}
var TONES = ['friendly', 'luxury', 'funny', 'urgent'];
var EXPECTED_CATS = ['abaya', 'perfume', 'sweets', 'food', 'beauty', 'accessories', 'kids', 'gifts', 'cafe', 'services'];

console.log('Kabshn engine tests');

test('exports the API contract', function () {
  ['generateCaptions', 'generateCalendar', 'generateDMReplies', 'buildPack', 'renderPackHTML'].forEach(function (f) {
    assert(typeof K[f] === 'function', f + ' missing');
  });
  assert(Array.isArray(K.CATEGORIES) && Array.isArray(K.OCCASIONS), 'CATEGORIES/OCCASIONS must be arrays');
});

test('CATEGORIES has the 10 required ids with names', function () {
  var ids = K.CATEGORIES.map(function (c) { return c.id; });
  assert(JSON.stringify(ids) === JSON.stringify(EXPECTED_CATS), 'got ' + ids.join(','));
  K.CATEGORIES.forEach(function (c) { assert(c.name && c.name.length > 3, 'bad name for ' + c.id); });
});

test('OCCASIONS include the Kuwait season calendar with valid dates', function () {
  var ids = K.OCCASIONS.map(function (o) { return o.id; });
  ['ramadan', 'gergean', 'national', 'hala', 'eid_fitr', 'eid_adha', 'school', 'winter', 'mothers', 'gift_season', 'white_friday', 'weekend'].forEach(function (id) {
    assert(ids.indexOf(id) !== -1, 'missing occasion ' + id);
  });
  var byId = {}; K.OCCASIONS.forEach(function (o) { byId[o.id] = o; });
  assert(byId.ramadan.date === '2027-02-08' && byId.ramadan.approximate === true, 'ramadan date/approx');
  assert(byId.gergean.date === '2027-02-22', 'gergean date');
  assert(byId.national.date === '2027-02-25' && byId.national.endDate === '2027-02-26', 'national day');
  assert(byId.eid_fitr.date === '2027-03-10' && byId.eid_adha.date === '2027-05-16', 'eids');
  assert(byId.mothers.date === '2027-03-21', 'mothers day');
  K.OCCASIONS.forEach(function (o) {
    if (o.date) assert(/^\d{4}-\d{2}-\d{2}$/.test(o.date) && !isNaN(Date.parse(o.date)), 'bad date ' + o.id);
  });
  assertClean(K.OCCASIONS, 'OCCASIONS');
});

test('every category yields captions for every tone', function () {
  EXPECTED_CATS.forEach(function (cat) {
    TONES.forEach(function (tone) {
      var res = K.generateCaptions({ category: cat, productName: '', tone: tone, count: 3, seed: 42 });
      assert(res.length === 3, cat + '/' + tone + ' count');
      res.forEach(function (c) {
        assert(typeof c.caption === 'string' && c.caption.length > 40, cat + '/' + tone + ' caption too short');
        assert(Array.isArray(c.hashtags) && c.hashtags.length >= 8 && c.hashtags.length <= 30, cat + '/' + tone + ' hashtags');
        assert(c.hashtags.indexOf('#الكويت') !== -1 && c.hashtags.indexOf('#مشاريع_منزلية') !== -1 && c.hashtags.indexOf('#مشاريع_كويتية') !== -1, 'base hashtags');
        assert(c.cta && c.caption.indexOf(c.cta) !== -1, 'cta included');
        assert(c.emojiLine && c.emojiLine.length > 0, 'emojiLine');
        assert(!/\{\w+\}/.test(c.caption), 'unfilled placeholder in ' + c.caption);
        assertClean(c, cat + '/' + tone);
      });
      var texts = res.map(function (c) { return c.caption; });
      assert(new Set(texts).size === texts.length, cat + '/' + tone + ' captions not varied');
    });
  });
});

test('captions with every occasion are clean and include occasion hashtags', function () {
  K.OCCASIONS.forEach(function (o) {
    var c = K.generateCaptions({ category: 'perfume', productName: 'دهن عود', tone: 'luxury', occasion: o.id, count: 2, seed: 3 });
    assert(c.length === 2, 'count');
    assert(c[0].hashtags.indexOf(o.hashtags[0]) !== -1, 'occasion tag for ' + o.id);
    assertClean(c, 'occasion ' + o.id);
  });
});

test('generateCaptions is deterministic by seed and varies across seeds', function () {
  var a = K.generateCaptions({ category: 'sweets', productName: 'كيك لوتس', tone: 'funny', count: 5, seed: 99 });
  var b = K.generateCaptions({ category: 'sweets', productName: 'كيك لوتس', tone: 'funny', count: 5, seed: 99 });
  var c = K.generateCaptions({ category: 'sweets', productName: 'كيك لوتس', tone: 'funny', count: 5, seed: 100 });
  assert(JSON.stringify(a) === JSON.stringify(b), 'same seed should match');
  assert(JSON.stringify(a) !== JSON.stringify(c), 'different seed should differ');
  assert(a[0].caption.indexOf('كيك لوتس') !== -1 || a.some(function (x) { return x.caption.indexOf('كيك لوتس') !== -1; }), 'product name used');
});

test('unknown inputs fall back safely', function () {
  var r = K.generateCaptions({ category: 'nope', tone: 'weird', count: 0 });
  assert(r.length >= 1, 'fallback count');
  assertClean(r, 'fallback');
  assertClean(K.generateCaptions(), 'no-args');
});

test('calendar returns 30 entries with valid consecutive dates and types', function () {
  var TYPES = ['منتج', 'خلف الكواليس', 'رأي عميل', 'سؤال تفاعلي', 'عرض', 'ريلز', 'قصة/ستوري', 'مناسبة'];
  EXPECTED_CATS.forEach(function (cat) {
    var cal = K.generateCalendar({ category: cat, productName: '', startDate: '2026-12-06', seed: 5 });
    assert(cal.length === 30, cat + ' length ' + cal.length);
    cal.forEach(function (d, i) {
      assert(/^\d{4}-\d{2}-\d{2}$/.test(d.date) && !isNaN(Date.parse(d.date)), 'bad date ' + d.date);
      var expected = new Date(Date.UTC(2026, 11, 6 + i)).toISOString().slice(0, 10);
      assert(d.date === expected, 'expected ' + expected + ' got ' + d.date);
      assert(TYPES.indexOf(d.type) !== -1, 'bad type ' + d.type);
      assert(d.dayName && d.idea && d.caption && d.bestTime && Array.isArray(d.hashtags), 'missing field day ' + i);
      assert(/م$/.test(d.bestTime), 'bestTime should be evening: ' + d.bestTime);
    });
    var reels = cal.slice(0, 7).filter(function (d) { return d.type === 'ريلز'; }).length;
    assert(reels >= 2 && reels <= 3, 'reels per week ' + reels);
    assert(cal.filter(function (d) { return d.dayName === 'الخميس'; }).every(function (d) { return d.type === 'عرض' || d.type === 'مناسبة'; }), 'Thursday offers');
    assertClean(cal, 'calendar ' + cat);
  });
});

test('calendar weaves occasions in range (Ramadan, Gergean, National Day)', function () {
  var cal = K.generateCalendar({ category: 'food', startDate: '2027-02-01', days: 30, seed: 1 });
  function at(date) { return cal.filter(function (d) { return d.date === date; })[0]; }
  assert(at('2027-02-08').type === 'مناسبة' && /رمضان/.test(at('2027-02-08').occasion), 'ramadan day');
  assert(at('2027-02-22').type === 'مناسبة', 'gergean day');
  assert(at('2027-02-25').type === 'مناسبة', 'national day');
  assert(/التراويح/.test(at('2027-02-10').bestTime), 'ramadan best time');
});

test('calendar is deterministic by seed', function () {
  var a = K.generateCalendar({ category: 'abaya', productName: 'عباية', startDate: '2027-01-10', seed: 'x' });
  var b = K.generateCalendar({ category: 'abaya', productName: 'عباية', startDate: '2027-01-10', seed: 'x' });
  var c = K.generateCalendar({ category: 'abaya', productName: 'عباية', startDate: '2027-01-10', seed: 'y' });
  assert(JSON.stringify(a) === JSON.stringify(b), 'same seed');
  assert(JSON.stringify(a) !== JSON.stringify(c), 'different seed');
});

test('DM replies: ~10 clean ready replies', function () {
  EXPECTED_CATS.forEach(function (cat) {
    var r = K.generateDMReplies({ category: cat, productName: 'منتج تجريبي' });
    assert(r.length >= 10, 'count');
    r.forEach(function (x) { assert(x.topic && x.reply && x.reply.length > 20, 'reply'); });
    assertClean(r, 'dm ' + cat);
  });
});

test('buildPack start/growth/seasons + renderPackHTML', function () {
  ['start', 'growth', 'seasons'].forEach(function (plan) {
    EXPECTED_CATS.forEach(function (cat) {
      var pack = K.buildPack({ businessName: 'مشروع <ريم> & أخواتها', category: cat, productName: 'منتجنا', tone: 'luxury', startDate: '2026-12-06', plan: plan });
      assert(pack.meta.plan === plan, 'plan ' + plan);
      assert(pack.calendar.length >= 30, 'calendar length');
      assert(pack.dmReplies.length >= 10, 'dm');
      if (plan === 'start') {
        assert(pack.reelScripts.length === 0 && !pack.campaign, 'start has no extras');
      } else {
        assert(pack.reelScripts.length === 8, 'reels ' + pack.reelScripts.length);
        pack.reelScripts.forEach(function (r) { assert(r.hook && r.scenes.length >= 3 && r.caption, 'reel shape'); });
        assert(pack.campaign && pack.campaign.phases.length === 4 && pack.campaign.posts.length >= 4, 'campaign');
      }
      if (plan === 'growth') assert(pack.campaign.occasionId === 'ramadan', 'next from Dec 2026 is Ramadan, got ' + pack.campaign.occasionId);
      assertClean(pack, 'pack ' + plan + '/' + cat);
      var html = K.renderPackHTML(pack);
      assert(html.indexOf('<!DOCTYPE html>') === 0 && html.indexOf('dir="rtl"') !== -1, 'html doc');
      assert(html.indexOf('مشروع &lt;ريم&gt; &amp; أخواتها') !== -1, 'businessName (escaped) present');
      assert(html.indexOf('<ريم>') === -1, 'html must be escaped');
      assertClean(html, 'html ' + plan + '/' + cat);
    });
  });
  var g = K.buildPack({ businessName: 'تجربة', category: 'gifts', startDate: '2027-02-15', plan: 'growth' });
  assert(g.campaign.occasionId === 'national', 'after Ramadan start the next is National Day, got ' + g.campaign.occasionId);
  var s = K.buildPack({ businessName: 'تجربة', category: 'sweets', startDate: '2027-01-05', plan: 'seasons' });
  var dates = s.calendar.map(function (d) { return d.date; });
  ['2027-02-08', '2027-02-22', '2027-02-25', '2027-03-10'].forEach(function (d) { assert(dates.indexOf(d) !== -1, 'seasons pack covers ' + d); });
  assert(K.renderPackHTML(K.buildPack({ businessName: 'محل سارة' })).indexOf('محل سارة') !== -1, 'renderPackHTML contains businessName');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
