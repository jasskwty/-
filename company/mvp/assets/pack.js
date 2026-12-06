/* كابشن — صفحة توليد الباقات (للمؤسس) */
(function () {
  'use strict';
  var K = window.Kabshn;
  var $ = function (s) { return document.querySelector(s); };
  var current = null, currentHTML = '';

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function copy(text) {
    function fb() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ }
      document.body.removeChild(ta); toast('تم النسخ ✅');
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast('تم النسخ ✅'); }, fb); else fb();
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function slug(s) { return String(s).trim().replace(/[^؀-ۿa-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'pack'; }

  function generate(e) {
    if (e) e.preventDefault();
    var biz = $('#p-biz').value.trim();
    if (!biz) { $('#p-biz').focus(); toast('اكتب اسم المشروع أول'); return; }
    current = K.buildPack({
      businessName: biz, category: $('#p-cat').value, productName: $('#p-prod').value,
      tone: $('#p-tone').value, startDate: $('#p-date').value || today(), plan: $('#p-plan').value
    });
    currentHTML = K.renderPackHTML(current);
    $('#preview').srcdoc = currentHTML;
    var m = current.meta;
    $('#summary').textContent = m.businessName + ' · ' + m.planName + ' · ' + m.days + ' يوم (' + m.startDate + ' ← ' + m.endDate + ')' +
      (current.campaign ? ' · ' + current.campaign.name : '') + ' · ' + current.reelScripts.length + ' ريلز';
    ['#btn-print', '#btn-download', '#btn-msg'].forEach(function (s) { $(s).disabled = false; });
  }

  function init() {
    K.CATEGORIES.forEach(function (c) { $('#p-cat').add(new Option(c.name, c.id)); });
    K.TONES.forEach(function (t) { $('#p-tone').add(new Option(t.name, t.id)); });
    $('#p-date').value = today();
    $('#pack-form').addEventListener('submit', generate);
    $('#btn-print').addEventListener('click', function () {
      var w = $('#preview').contentWindow;
      if (w) { w.focus(); w.print(); }
    });
    $('#btn-download').addEventListener('click', function () {
      if (!currentHTML) return;
      var blob = new Blob([currentHTML], { type: 'text/html;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'kabshn-' + slug(current.meta.businessName) + '-' + current.meta.startDate + '.html';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
    $('#btn-msg').addEventListener('click', function () {
      if (!current) return;
      var m = current.meta;
      copy('هلا والله ' + m.businessName + ' 🤍\n' +
        'باقتكم «' + m.planName + '» جاهزة ✅ (من ' + m.startDate + ' لين ' + m.endDate + ')\n\n' +
        '📎 مرفق ملف PDF فيه: تقويم ' + m.days + ' يوم بالكابشنات والهاشتاقات وأفضل وقت للنشر، وردود جاهزة للرسائل' +
        (current.reelScripts.length ? '، و' + current.reelScripts.length + ' سكربتات ريلز' : '') + (current.campaign ? '، وخطة ' + current.campaign.name : '') + '.\n\n' +
        'طريقة الاستخدام: كل يوم افتحوا الملف، انسخوا منشور اليوم وانشروه بالوقت المقترح 📲\n' +
        'عدلوا الأسعار والتفاصيل اللي بين [ ].\n\n' +
        'أي تعديل أو ملاحظة حياكم هني. وتذكير: جيبوا صديق صاحب مشروع وخذوا شهر مجاني 🎁');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
