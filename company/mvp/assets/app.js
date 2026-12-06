/* كابشن — منطق صفحة الهبوط (بدون مكتبات، بدون تتبع) */
(function () {
  'use strict';
  var K = window.Kabshn;
  var CFG = window.KABSHN_CONFIG || { WHATSAPP_NUMBER: window.WHATSAPP_NUMBER || '96500000000', FREE_DAILY_LIMIT: 5 };
  var LIMIT = CFG.FREE_DAILY_LIMIT || 5;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- التخزين المحلي (localStorage فقط) ---------- */
  function store(key, val) {
    try {
      if (val === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, val);
    } catch (e) { /* وضع التصفح الخاص */ }
    return null;
  }
  function todayKey() {
    var d = new Date();
    return 'kabshn_gen_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  var memCount = 0;
  function usedToday() { var v = parseInt(store(todayKey()), 10); return isNaN(v) ? memCount : Math.max(v, memCount); }
  function bumpUsed() { memCount = usedToday() + 1; store(todayKey(), String(memCount)); }

  /* ---------- روابط واتساب ---------- */
  function catName(id) {
    var c = K.CATEGORIES.filter(function (x) { return x.id === id; })[0];
    return c ? c.name : '';
  }
  function waMessage(kind) {
    var cat = catName(($('#f-cat') || {}).value);
    var catLine = cat ? '\nنوع مشروعي: ' + cat : '\nنوع مشروعي: ';
    var tail = '\nاسم المشروع/الحساب: ' + catLine;
    switch (kind) {
      case 'start': return 'هلا كابشن 👋\nأبي أشترك بباقة «بداية» (6 د.ك/شهر).' + tail;
      case 'growth': return 'هلا كابشن 👋\nأبي أشترك بباقة «نمو» (15 د.ك/شهر).' + tail;
      case 'seasons': return 'هلا كابشن 👋\nأبي «حزمة المواسم: رمضان + القرقيعان + العيد الوطني + العيد» (9 د.ك مرة وحدة).' + tail;
      case 'b2b': return 'هلا كابشن 👋\nأنا فريلانسر/وكالة وأبي أعرف عن مسودات الكابشن لعملائي (من 25 د.ك/شهر لكل 3 حسابات).\nعدد الحسابات: \nأنواع المشاريع: ';
      case 'referral': return 'هلا كابشن 👋\nأبي أرشّح صديق صاحب مشروع (وآخذ شهر مجاني 🎁).\nاسم صديقي/حسابه: \nاسمي/حسابي: ';
      default: return 'هلا كابشن 👋\nأبي أعرف أكثر عن باقات المحتوى لمشروعي.' + tail;
    }
  }
  function waLink(kind) {
    var num = String(CFG.WHATSAPP_NUMBER || '').replace(/\D/g, '');
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent(waMessage(kind));
  }
  function refreshWaLinks() {
    $$('[data-wa]').forEach(function (a) { a.href = waLink(a.getAttribute('data-wa')); });
  }

  /* ---------- النسخ ---------- */
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? 'تم النسخ ✅' : 'ما قدرنا ننسخ، حدد النص وانسخه يدوياً');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast('تم النسخ ✅ الصقه بانستقرام'); }, fallback);
    } else fallback();
  }

  /* ---------- تعبئة النموذج ---------- */
  function fillForm() {
    var cat = $('#f-cat');
    K.CATEGORIES.forEach(function (c) { cat.add(new Option(c.name, c.id)); });
    var tones = $('#f-tone');
    K.TONES.forEach(function (t, i) {
      var id = 'tone-' + t.id;
      var inp = document.createElement('input');
      inp.type = 'radio'; inp.name = 'tone'; inp.id = id; inp.value = t.id; if (i === 0) inp.checked = true;
      var lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = t.name;
      tones.appendChild(inp); tones.appendChild(lab);
    });
    var occ = $('#f-occ');
    occ.add(new Option('بدون مناسبة', ''));
    var today = new Date().toISOString().slice(0, 10);
    K.OCCASIONS.forEach(function (o) {
      if (o.endDate && o.endDate < today) return; // نخفي اللي فات
      var label = o.name + (o.date ? ' — ' + K.dateLabel(o.date).split(' ').slice(1).join(' ') + (o.approximate ? ' (تقريباً)' : '') : '');
      occ.add(new Option(label, o.id));
    });
  }

  function renderQuota() {
    var left = Math.max(0, LIMIT - usedToday());
    $('#quota').textContent = left > 0 ? 'باقي لك ' + left + ' من ' + LIMIT + ' محاولات مجانية اليوم' : 'خلصت محاولات اليوم — ترجع بكرة، أو خذ الباقة كاملة 👇';
    $('#gen-btn').disabled = left <= 0;
    $('#upsell').hidden = left > 0;
  }

  function renderCaptions(list) {
    var box = $('#results');
    box.innerHTML = '';
    list.forEach(function (c, i) {
      var card = document.createElement('article');
      card.className = 'cap-card';
      var emo = document.createElement('div'); emo.className = 'emo'; emo.textContent = c.emojiLine;
      var txt = document.createElement('div'); txt.className = 'txt'; txt.textContent = c.caption;
      var tags = document.createElement('div'); tags.className = 'tags'; tags.textContent = c.hashtags.join(' ');
      var row = document.createElement('div'); row.className = 'row';
      var n = document.createElement('span'); n.className = 'n'; n.textContent = 'كابشن ' + (i + 1);
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-primary btn-sm'; btn.textContent = '📋 انسخ الكابشن';
      btn.addEventListener('click', function () { copyText(K.formatPost(c)); });
      row.appendChild(n); row.appendChild(btn);
      card.appendChild(emo); card.appendChild(txt); card.appendChild(tags); card.appendChild(row);
      box.appendChild(card);
    });
  }

  function onGenerate(e) {
    e.preventDefault();
    if (usedToday() >= LIMIT) { renderQuota(); return; }
    var toneEl = $('input[name="tone"]:checked');
    var list = K.generateCaptions({
      category: $('#f-cat').value,
      productName: $('#f-prod').value,
      tone: toneEl ? toneEl.value : 'friendly',
      occasion: $('#f-occ').value,
      count: 3,
      seed: Date.now()
    });
    renderCaptions(list);
    bumpUsed();
    renderQuota();
    store('kabshn_last_cat', $('#f-cat').value);
  }

  /* ---------- معاينة التقويم ---------- */
  var TYPE_COLORS = { 'منتج': '#0F4C5C', 'خلف الكواليس': '#6B4E2E', 'رأي عميل': '#1E7B4F', 'سؤال تفاعلي': '#7A3E9D', 'عرض': '#B3261E', 'ريلز': '#B4400B', 'قصة/ستوري': '#1D5FA8', 'مناسبة': '#7A5F12' };
  function renderWeek() {
    var catId = $('#f-cat').value;
    $('#cal-cat').textContent = catName(catId);
    var d = new Date();
    var start = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var days = K.generateCalendar({ category: catId, productName: $('#f-prod').value, startDate: start, days: 7, seed: 'preview' });
    var wrap = $('#week');
    wrap.innerHTML = '';
    days.forEach(function (day) {
      var el = document.createElement('article'); el.className = 'day';
      var head = document.createElement('div'); head.className = 'd-head';
      var nm = document.createElement('span'); nm.className = 'd-name'; nm.textContent = day.dayName;
      var dt = document.createElement('span'); dt.className = 'd-date'; dt.textContent = K.dateLabel(day.date).split(' ').slice(1).join(' ');
      head.appendChild(nm); head.appendChild(dt);
      var badge = document.createElement('span'); badge.className = 'type-badge'; badge.textContent = day.type;
      badge.style.background = TYPE_COLORS[day.type] || '#0F4C5C';
      var idea = document.createElement('p'); idea.className = 'idea'; idea.textContent = day.idea.length > 140 ? day.idea.slice(0, 140) + '…' : day.idea;
      var time = document.createElement('div'); time.className = 'time'; time.textContent = '⏰ ' + day.bestTime;
      var snip = document.createElement('div'); snip.className = 'snip'; snip.textContent = day.caption;
      el.appendChild(head); el.appendChild(badge);
      if (day.occasion) { var oc = document.createElement('div'); oc.className = 'occ'; oc.textContent = '🗓️ ' + day.occasion; el.appendChild(oc); }
      el.appendChild(idea); el.appendChild(time); el.appendChild(snip);
      wrap.appendChild(el);
    });
  }

  function init() {
    if (!K) return;
    fillForm();
    var last = store('kabshn_last_cat');
    if (last && K.CATEGORIES.some(function (c) { return c.id === last; })) $('#f-cat').value = last;
    $('#gen-form').addEventListener('submit', onGenerate);
    $('#f-cat').addEventListener('change', function () { renderWeek(); refreshWaLinks(); });
    var t; $('#f-prod').addEventListener('input', function () { clearTimeout(t); t = setTimeout(renderWeek, 350); });
    renderQuota();
    renderWeek();
    refreshWaLinks();
    var y = $('#year'); if (y) y.textContent = String(new Date().getFullYear());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
