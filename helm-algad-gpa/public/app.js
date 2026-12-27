import {
  TRACKS, LINKS, CONTACT, BRAND, DETAIL_PARTS, trackKey, activeSubjects, computeResult, gradeFor, scaleFor,
  cumulative, neededIn12, CUMULATIVE_WEIGHTS,
} from '/shared/config.js';
import { drawResultCard } from '/card.js';
import { showCard } from '/card3d.js';
import { sendEvent } from '/live.js';
import { createWeave } from '/weave.js';
import { scoreReaction, milestoneToast, streakMessage, animateCounter, setupProgressBar } from '/fun.js';

const $ = (s, el = document) => el.querySelector(s);
const STORE = 'helm-state-v1';
const GRADES_STORE = 'helm-grades-v1';

// ===== الحالة =====
const defaults = { grade: '12', section: 's', study: 'morning', mode: 'quick', scores: {}, cum: {}, target: {}, plan: {} };
let state = load(STORE, defaults);
let gradeResults = load(GRADES_STORE, {}); // { '10': {percent,gpa}, '11': …, '12': … }

function load(key, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return { ...fallback }; }
}
function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
    localStorage.setItem(GRADES_STORE, JSON.stringify(gradeResults));
  } catch { /* وضع التصفح الخاص */ }
}

// ===== التسجيل المجهول =====
const visitor = (() => {
  let v = localStorage.getItem('helm-visitor');
  if (!v) {
    v = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { localStorage.setItem('helm-visitor', v); } catch {}
  }
  return v;
})();
function track(kind, data = {}) { sendEvent(kind, data); }
track('visit');

// ===== أدوات =====
const fmt = (n, d = 2) => (Math.round(n * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m));
const pct = (n) => `${fmt(n)}%`;
const parseNum = (v) => (v === '' || v == null ? null : Number(v));
const letterClass = (l) => `g-${l[0].toLowerCase()}`;
const tk = () => trackKey(state.grade, state.section);
const subjects = () => activeSubjects(state.grade, state.section, state.study);
const entry = (key) => ((state.scores[tk()] ||= {})[key] ||= {});

function scoreOf(key) {
  const e = entry(key);
  if (state.mode === 'quick') {
    const v = parseNum(e.q);
    return v != null && v >= 0 && v <= 100 ? v : null;
  }
  // المسائي والمنازل: النهائي ممكن يكون من 100 (طالب المنازل يكتب النهائي بس)
  const evening = state.study === 'evening';
  let sum = 0, any = 0;
  for (const p of DETAIL_PARTS) {
    const v = parseNum(e[p.key]);
    if (v == null) { if (evening) continue; return null; }
    if (v < 0 || v > partMax(p)) return null;
    sum += v; any++;
  }
  return any && sum <= 100 ? sum : null;
}

function partMax(p) {
  return state.study === 'evening' && p.key === 'final' ? 100 : p.max;
}

// ===== أزرار الاختيار =====
function syncSegments() {
  document.querySelectorAll('.seg').forEach((seg) => {
    const name = seg.dataset.name;
    seg.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.value === state[name]));
      b.tabIndex = b.dataset.value === state[name] ? 0 : -1;
    });
  });
  const isRegular10 = state.grade === '10';
  const isTracks = state.grade === '10t';
  const isTenth = isRegular10 || isTracks;
  // العاشر العادي: القسم معطّل (عام). عاشر مسارات: زر القسم يصير الفصل.
  $('#sectionField .field-label').textContent = isTracks ? 'الفصل الدراسي' : 'القسم';
  $('#sectionField').querySelectorAll('button').forEach((b) => {
    b.textContent = isTracks ? (b.dataset.value === 's' ? 'الفصل الأول' : 'الفصل الثاني') : (b.dataset.value === 's' ? 'علمي' : 'أدبي');
    b.disabled = isRegular10;
  });
  $('#sectionHint').hidden = !isTracks;
  $('#eveningNote').hidden = state.study !== 'evening' || isTenth;
}
document.querySelectorAll('.seg').forEach((seg) => {
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const name = seg.dataset.name;
    if (name === 'mode') switchMode(b.dataset.value);
    state[name] = b.dataset.value;
    save();
    syncSegments();
    renderSubjects();
  });
  seg.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const btns = [...seg.querySelectorAll('button:not(:disabled)')];
    const i = btns.indexOf(document.activeElement);
    const next = btns[(i + (e.key === 'ArrowLeft' ? 1 : -1) + btns.length) % btns.length];
    next?.click();
    next?.focus();
  });
});

// عند التحويل من التفصيلي للسريع ننقل المجموع
function switchMode(next) {
  if (next === state.mode) return;
  if (next === 'quick') {
    for (const s of subjects()) {
      const sum = scoreOf(s.key);
      if (sum != null) entry(s.key).q = String(sum);
    }
  }
}

// ===== قائمة المواد =====
function renderSubjects() {
  const list = $('#subjectList');
  const detail = state.mode === 'detail';
  $('.subjects').classList.toggle('detail', detail);
  $('#detailHead').hidden = !detail;
  list.innerHTML = '';
  for (const s of subjects()) {
    const e = entry(s.key);
    const li = document.createElement('li');
    li.className = 'subject';
    li.dataset.key = s.key;
    li.style.setProperty('--i', list.children.length);
    const name = document.createElement('div');
    name.className = 'sname';
    name.innerHTML = '<span></span>';
    name.firstChild.textContent = s.name;
    li.append(name);

    if (!detail) {
      li.append(numInput(s, 'q', 100, e.q, 'من 100'));
    } else {
      const parts = document.createElement('div');
      parts.className = 'parts';
      for (const p of DETAIL_PARTS) parts.append(numInput(s, p.key, partMax(p), e[p.key], `${p.name} /${partMax(p)}`, `${p.name.replace('ال', '')} ${partMax(p)}`));
      li.append(parts);
      const sum = document.createElement('span');
      sum.className = 'sum';
      li.append(sum);
    }
    const badge = document.createElement('span');
    badge.className = 'badge';
    li.append(badge);
    list.append(li);
    updateRow(li);
  }
  update();
}

function numInput(s, part, max, value, label, ph) {
  const inp = document.createElement('input');
  inp.type = 'number';
  inp.inputMode = 'decimal';
  inp.min = '0';
  inp.max = String(max);
  inp.step = '0.25';
  inp.placeholder = ph || '—';
  inp.value = value ?? '';
  inp.dataset.part = part;
  inp.dataset.max = String(max);
  inp.setAttribute('aria-label', `${s.name} - ${label}`);
  return inp;
}

function updateRow(li) {
  const key = li.dataset.key;
  li.querySelectorAll('input').forEach((inp) => {
    const v = parseNum(inp.value);
    inp.classList.toggle('bad', v != null && (Number.isNaN(v) || v < 0 || v > Number(inp.dataset.max)));
  });
  const sc = scoreOf(key);
  const badge = li.querySelector('.badge');
  const sum = li.querySelector('.sum');
  if (sum) sum.textContent = sc == null ? '—' : fmt(sc);
  if (sc == null) {
    badge.textContent = '—';
    badge.className = 'badge';
    li.classList.remove('fail');
  } else {
    const g = gradeFor(sc, scaleFor(tk()));
    const changed = badge.textContent !== g.letter;
    badge.textContent = g.letter;
    badge.className = `badge ${letterClass(g.letter)}`;
    if (changed && !reduceMotion && li.isConnected) { void badge.offsetWidth; badge.classList.add('pop'); }
    badge.title = `${g.label} · ${g.points.toFixed(1)} نقطة`;
    li.classList.toggle('fail', sc < 50);
  }
}

$('#subjectList').addEventListener('input', (e) => {
  const inp = e.target.closest('input');
  if (!inp) return;
  const li = inp.closest('.subject');
  entry(li.dataset.key)[inp.dataset.part] = inp.value;
  updateRow(li);
  const sc = scoreOf(li.dataset.key);
  if (sc != null) {
    scoreReaction(inp, sc);
    li.classList.toggle('perfect', sc === 100);
  } else { li.classList.remove('perfect'); }
  update();
  save();
});
// Enter ينقل للخانة اللي بعدها
$('#subjectList').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const all = [...document.querySelectorAll('#subjectList input')];
  const i = all.indexOf(e.target);
  if (i > -1) { e.preventDefault(); (all[i + 1] || $('#shareBtn')).focus(); }
});

$('#clearBtn').addEventListener('click', () => {
  if (!confirm('أكيد تبي تمسح كل درجات هالصف؟')) return;
  state.scores[tk()] = {};
  save();
  renderSubjects();
});

// ===== النتيجة اللحظية =====
let current = null;
let weave = null;
let sentSig = '';
let sendTimer;
const RING = 2 * Math.PI * 52;

function currentScores() {
  const out = {};
  for (const s of subjects()) {
    const v = scoreOf(s.key);
    if (v != null) out[s.key] = v;
  }
  return out;
}

function update() {
  const subs = subjects();
  const scores = currentScores();
  const r = computeResult(subs, scores, scaleFor(tk()));
  current = r && { ...r, scores, subs };
  weave ||= createWeave({ subjects, scoreOf, compute: (list, sc) => computeResult(list, sc, scaleFor(tk())), canSlide: () => state.mode === 'quick' });
  weave.refresh();
  if ($('#planList') && $('#planList').childElementCount !== subs.length) renderPlanner();
  const subjectsCard = $('.subjects');
  if (subjectsCard) setupProgressBar(subjectsCard, r ? r.filled : 0, subs.length);
  const ring = $('#ringFg');
  countTo($('#mPercent'), r ? r.percent : null);
  countTo($('#mGpa'), r ? r.gpa : null, gpaFmt);
  $('#mLetter').textContent = r ? r.letter : '—';
  syncMini();
  if (!r) {
    countTo($('#rPercent'), null);
    countTo($('#rGpa'), null);
    $('#rLetter').textContent = '—';
    ring.classList.remove('full');
    $('#rLabel').innerHTML = '&nbsp;';
    $('#rTotal').textContent = '—';
    $('#rMax').innerHTML = '&nbsp;';
    $('#rStatus').hidden = true;
    $('#rProgress').textContent = 'دخّل درجاتك وتطلع النتيجة على طول';
    ring.style.strokeDashoffset = RING;
    $('#shareBtn').disabled = true;
    if ($('#copyBtn')) $('#copyBtn').disabled = true;
    return;
  }
  countTo($('#rPercent'), r.percent);
  countTo($('#rGpa'), r.gpa, gpaFmt);
  popIfChanged($('#rLetter'), r.letter);
  $('#rLabel').textContent = r.label;
  $('#rTotal').textContent = fmt(r.total);
  $('#rMax').textContent = `من ${r.maxTotal}`;
  ring.style.strokeDashoffset = RING * (1 - r.percent / 100);
  ring.style.stroke = r.percent >= 90 ? '#4caa52' : r.percent >= 70 ? '#ef8b6c' : r.percent >= 50 ? '#e0a03a' : '#d94848';

  const complete = r.filled === r.count;
  const streak = streakMessage(scores, subs);
  const streakEl = $('#streakMsg');
  if (streakEl) { streakEl.textContent = streak || ''; streakEl.hidden = !streak; }
  $('#rProgress').textContent = complete ? `✅ كل المواد (${r.count}) محسوبة` : `عبّيت ${r.filled} من ${r.count} مادة، والنتيجة على اللي عبّيته`;
  const st = $('#rStatus');
  st.hidden = false;
  const stText = r.status === 'pass'
    ? (complete ? '🎉 ناجح في كل المواد' : 'ناجح في المواد اللي عبّيتها')
    : r.status === 'resit'
      ? `⚠️ دور ثاني في ${r.failed} ${r.failed === 1 ? 'مادة' : 'مواد'} (أقل من 50)`
      : `❌ راسب: ${r.failed} مواد أقل من 50 (الحد 3 مواد للدور الثاني)`;
  if (st.textContent !== stText) {
    st.textContent = stText;
    st.className = 'status';
    void st.offsetWidth;
    st.className = `status ${r.status}`;
  }
  $('#shareBtn').disabled = false;
  if ($('#copyBtn')) $('#copyBtn').disabled = false;
  ring.classList.toggle('full', complete && r.percent >= 90);
  const celebKey = `${tk()}|${state.study}`;
  if (complete && r.percent >= 97) {
    if (celebrated !== celebKey) { celebrated = celebKey; confettiBurst(); }
  } else if (celebrated === celebKey) celebrated = '';

  if (complete) {
    gradeResults[state.grade] = { percent: r.percent, gpa: r.gpa };
    save();
    fillCumulativeFromCalc();
    // نسجل العملية بعد ما يوقف الطالب كتابة، ومرة وحدة لكل نتيجة
    const sig = JSON.stringify([tk(), state.study, scores]);
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => {
      if (sig === sentSig) return;
      sentSig = sig;
      track('calc', { track: tk(), study: state.study, scores, percent: r.percent, gpa: r.gpa, letter: r.letter });
      milestoneToast(r.percent);
    }, 2500);
  }
}

// الشريط الثابت يظهر بالجوال لما تكون النتيجة برا الشاشة وفيه درجات
let resultVisible = false;
function syncMini() {
  $('#miniBar').classList.toggle('show', !!current && !resultVisible && subjectsVisible);
}
let subjectsVisible = false;
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.target.id === 'result') resultVisible = e.isIntersecting;
    else subjectsVisible = e.isIntersecting;
  }
  syncMini();
});
io.observe($('#result'));
io.observe($('.subjects'));
$('#miniBar').addEventListener('click', () => $('#result').scrollIntoView({ behavior: 'smooth', block: 'center' }));

// ===== التراكمي والهدف =====
const cumInputs = { g10: $('#c10'), g11: $('#c11'), g12: $('#c12') };
const tInputs = { g10: $('#t10'), g11: $('#t11'), target: $('#tTarget') };
const valid = (v) => v != null && !Number.isNaN(v) && v >= 0 && v <= 100;

function fillCumulativeFromCalc() {
  for (const [g, key] of [['10', 'g10'], ['11', 'g11'], ['12', 'g12']]) {
    const res = gradeResults[g];
    const inp = cumInputs[key];
    if (res && !state.cum[key + 'Manual']) {
      inp.value = fmt(res.percent);
      inp.classList.add('auto');
      inp.title = 'من الحاسبة';
    }
  }
  for (const [g, key] of [['10', 'g10'], ['11', 'g11']]) {
    const res = gradeResults[g];
    if (res && !state.target[key + 'Manual']) tInputs[key].value = fmt(res.percent);
  }
  updateCumulative();
  updateTarget();
}

function updateCumulative() {
  const v = Object.fromEntries(Object.entries(cumInputs).map(([k, i]) => [k, parseNum(i.value)]));
  for (const k of Object.keys(v)) if (!valid(v[k])) v[k] = null;
  if (!Object.values(v).some((x) => x != null)) {
    $('#cumPercent').textContent = '—';
    $('#cumGpa').textContent = '—';
    $('#cumLetter').textContent = '—';
    return;
  }
  const p = cumulative(v);
  // GPA كل صف: من الحاسبة إذا النسبة نفسها، وإلا من سلّم التقديرات
  const gpaFor = (g, key) => {
    const res = gradeResults[g];
    return res && !state.cum[key + 'Manual'] && Math.abs(res.percent - v[key]) < 0.01 ? res.gpa : gradeFor(v[key]).points;
  };
  const w = CUMULATIVE_WEIGHTS;
  let gSum = 0, gW = 0;
  for (const [g, key] of [['10', 'g10'], ['11', 'g11'], ['12', 'g12']]) {
    if (v[key] == null) continue;
    gSum += w[key] * gpaFor(g, key); gW += w[key];
  }
  const gpa = gSum / gW;
  $('#cumPercent').textContent = pct(p);
  $('#cumGpa').textContent = gpa.toFixed(2);
  $('#cumLetter').textContent = gradeFor(p).letter;
}

// ===== كم أحتاج بكل مادة =====
const LEVELS = [['good', 'زين', 1], ['mid', 'عادي', 2.5], ['weak', 'ضعيف', 5]];
function renderPlanner() {
  const list = $('#planList');
  if (!list) return;
  const plan = (state.plan ||= {});
  const lv = (plan.lv ||= {});
  const subs = subjects();
  list.replaceChildren(...subs.map((s) => {
    const li = document.createElement('li');
    li.className = 'plan-row';
    const name = document.createElement('span');
    name.className = 'plan-name';
    name.textContent = s.name;
    const seg = document.createElement('div');
    seg.className = 'plan-lv';
    for (const [k, label] of LEVELS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.className = `lv-${k}`;
      b.setAttribute('aria-pressed', String((lv[s.key] || 'mid') === k));
      b.addEventListener('click', () => { lv[s.key] = k; save(); renderPlanner(); });
      seg.append(b);
    }
    const out = document.createElement('b');
    out.className = 'plan-need';
    out.dataset.key = s.key;
    out.textContent = '—';
    li.append(name, seg, out);
    return li;
  }));
  updatePlanner();
}
function updatePlanner() {
  const out = $('#planOut');
  if (!out) return;
  const T = parseNum($('#planTarget').value);
  const lv = state.plan?.lv || {};
  const subs = subjects();
  const cells = Object.fromEntries([...document.querySelectorAll('.plan-need')].map((e) => [e.dataset.key, e]));
  if (!valid(T) || T < 50) {
    Object.values(cells).forEach((e) => { e.textContent = '—'; });
    out.textContent = 'اكتب النسبة اللي تبيها (من 50 إلى 100)';
    return;
  }
  // نوزّع الدرجات الناقصة على المواد حسب مستواك: الضعيفة تاخذ النصيب الأكبر
  const W = subs.reduce((a, s) => a + s.weight, 0);
  let budget = (100 - T) * W; // مجموع (الوزن × الدرجات الناقصة)
  const loss = {};
  let open = subs.slice();
  while (open.length && budget > 1e-9) {
    const f = (s) => (LEVELS.find((l) => l[0] === (lv[s.key] || 'mid'))[2]);
    const denom = open.reduce((a, s) => a + s.weight * f(s), 0);
    const k = budget / denom;
    const capped = open.filter((s) => (loss[s.key] || 0) + k * f(s) > 50);
    if (!capped.length) { for (const s of open) loss[s.key] = (loss[s.key] || 0) + k * f(s); budget = 0; break; }
    for (const s of capped) { budget -= (50 - (loss[s.key] || 0)) * s.weight; loss[s.key] = 50; }
    open = open.filter((s) => !capped.includes(s));
  }
  for (const s of subs) {
    const need = 100 - (loss[s.key] || 0);
    const e = cells[s.key];
    if (e) e.textContent = fmt(Math.ceil(need * 2) / 2, 1);
  }
  const g = gradeFor(T, scaleFor(tk()));
  out.innerHTML = T >= 100
    ? 'تبي 100%؟ لازم فل بكل المواد 💯'
    : `إذا جبت هالدرجات أو أكثر توصل <b>${pct(T)}</b> (${g.letter})<br>كل ما زدت بمادة زينة، تقدر تنقص بالضعيفة 💪`;
}
$('#planTarget')?.addEventListener('input', () => { (state.plan ||= {}).target = $('#planTarget').value; save(); updatePlanner(); });
if ($('#planTarget') && state.plan?.target) $('#planTarget').value = state.plan.target;

function updateTarget() {
  const v = Object.fromEntries(Object.entries(tInputs).map(([k, i]) => [k, parseNum(i.value)]));
  const out = $('#targetOut');
  for (const k of Object.keys(v)) if (!valid(v[k])) v[k] = null;
  if (!Object.values(v).some((x) => x != null)) { out.textContent = 'اكتب نسبك والمعدل اللي تبيه'; return; }
  const need = neededIn12(v);
  if (need > 100) {
    out.innerHTML = `تحتاج <b>${pct(need)}</b> في الثاني عشر، وهذا فوق 100% 😔<br>جرّب هدف أقل شوي.`;
  } else if (need <= 0) {
    out.innerHTML = '🎉 هدفك متحقق من الحين، أي نسبة نجاح في الثاني عشر توصلك له!';
  } else {
    const g = gradeFor(need);
    const tone = need <= 50 ? 'ممكن بسهولة 👌' : 'هدف تقدر توصله 💪';
    out.innerHTML = `تحتاج <b>${pct(need)}</b> في الثاني عشر (${g.letter} · ${g.label})<br>${tone}`;
  }
}

for (const [key, inp] of Object.entries(cumInputs)) {
  inp.addEventListener('input', () => {
    state.cum[key + 'Manual'] = inp.value !== '';
    state.cum[key] = inp.value;
    inp.classList.remove('auto');
    save();
    updateCumulative();
  });
}
for (const [key, inp] of Object.entries(tInputs)) {
  inp.addEventListener('input', () => {
    state.target[key + 'Manual'] = inp.value !== '';
    state.target[key] = inp.value;
    save();
    updateTarget();
  });
}
function restoreManual() {
  for (const [k, i] of Object.entries(cumInputs)) if (state.cum[k + 'Manual']) i.value = state.cum[k];
  for (const [k, i] of Object.entries(tInputs)) if (state.target[k + 'Manual'] || k === 'target') i.value = state.target[k] ?? '';
}

// ===== القروبات والروابط =====
const GROUPS = [
  { key: 'group10', label: 'العاشر', emoji: '📘' },
  { key: 'group11', label: 'الحادي عشر', emoji: '📗' },
  { key: 'group12', label: 'الثاني عشر', emoji: '🎓' },
  { key: 'group12a', label: 'الثاني عشر أدبي', emoji: '📜' },
  { key: 'qudurat', label: 'القدرات', emoji: '🧠' },
];
// الأجزاء هذي ممكن ما تكون موجودة في نسخة عميل ثاني، فكل سطر يتأكد قبل
const grid = $('#groupGrid');
for (const g of grid ? GROUPS : []) {
  const div = document.createElement('div');
  div.className = 'group';
  div.innerHTML = `<span class="emoji" aria-hidden="true">${g.emoji}</span><strong></strong><a class="btn btn-green" target="_blank" rel="noopener">ادخل القروب 👈</a>`;
  div.querySelector('strong').textContent = g.label;
  const a = div.querySelector('a');
  a.href = LINKS[g.key];
  a.dataset.track = g.key;
  a.setAttribute('aria-label', `ادخل قروب ${g.label}`);
  grid.append(div);
}
const setAttr = (sel, key, val) => { const e = $(sel); if (e) e[key] = val; };
setAttr('#finalBtn', 'href', LINKS.finalReview);
setAttr('#channelBtn', 'href', LINKS.channel);
setAttr('#instaLink', 'href', LINKS.instagram);
setAttr('#cardDownload', 'download', BRAND.fileName);
setAttr('#instaName', 'textContent', CONTACT.instagram);
setAttr('#tiktokLink', 'href', LINKS.tiktok);
setAttr('#tiktokName', 'textContent', CONTACT.tiktok);
setAttr('#phone1', 'textContent', CONTACT.phone);
setAttr('#phone2', 'textContent', CONTACT.phone);
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-track]');
  if (a) track('click', { target: a.dataset.track });
});

// ===== بطاقة النتيجة =====
let cardBlobUrl;
$('#shareBtn').addEventListener('click', async () => {
  if (!current) return;
  const btn = $('#shareBtn');
  btn.disabled = true;
  btn.textContent = '⏳ لحظة…';
  try {
    const blob = await drawResultCard({
      trackLabel: TRACKS[tk()].label,
      study: state.study,
      result: current,
      subjects: current.subs,
      scores: current.scores,
    });
    if (cardBlobUrl) URL.revokeObjectURL(cardBlobUrl);
    cardBlobUrl = URL.createObjectURL(blob);
    showCard($('#cardImg'), blob, cardBlobUrl);
    $('#cardDownload').href = cardBlobUrl;
    $('#cardModal').hidden = false;
    track('click', { target: 'card' });
    $('#cardShare').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([blob], 'x.png', { type: 'image/png' })] }));
    $('#cardShare').onclick = async () => {
      try {
        await navigator.share({ files: [new File([blob], BRAND.fileName, { type: 'image/png' })], title: `نتيجتي - ${BRAND.name}` });
      } catch { /* الطالب سكّر المشاركة */ }
    };
    $('#cardClose').focus();
  } finally {
    btn.disabled = false;
    btn.textContent = '📸 حفظ النتيجة كصورة';
  }
});
// نسخ النتيجة كنص
$('#copyBtn')?.addEventListener('click', () => {
  if (!current) return;
  const t = TRACKS[tk()];
  const lines = [`✦ نتيجتي - حلم الغد`, `📚 ${t.label} · ${state.study === 'morning' ? 'صباحي' : 'مسائي'}`, ''];
  for (const s of current.subs) {
    const v = current.scores[s.key];
    if (v != null) { const g = gradeFor(v, scaleFor(tk())); lines.push(`${s.name}: ${fmt(v)}% (${g.letter})`); }
  }
  lines.push('', `📊 النسبة: ${pct(current.percent)}`, `📈 GPA: ${current.gpa.toFixed(2)}`, `🏆 التقدير: ${current.letter} (${current.label})`, '', 'احسب معدلك: helmalgad.vercel.app');
  navigator.clipboard.writeText(lines.join('\n')).then(() => {
    const btn = $('#copyBtn');
    btn.textContent = '✅ تم النسخ!';
    setTimeout(() => { btn.textContent = '📋 نسخ النتيجة (واتساب)'; }, 2000);
  }).catch(() => {});
  track('click', { target: 'copy' });
});

const closeModal = () => { $('#cardModal').hidden = true; $('#shareBtn').focus(); };
$('#cardClose').addEventListener('click', closeModal);
$('#cardModal').addEventListener('click', (e) => { if (e.target.id === 'cardModal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#cardModal').hidden) closeModal(); });

// ===== الأنيميشن =====
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function setupReveal() {
  const targets = document.querySelectorAll('.picker, .calc-layout > *, .cumulative, .channel, .section-title, .group, .promo, .footer');
  targets.forEach((t, i) => {
    t.classList.add('reveal');
    if (t.classList.contains('group')) t.style.setProperty('--d', `${(i % 4) * 90}ms`);
  });
  if (reduceMotion || !('IntersectionObserver' in window)) { targets.forEach((t) => t.classList.add('in')); return; }
  const ro = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); }
  }, { threshold: 0.05 });
  targets.forEach((t) => ro.observe(t));
}

// عدّاد الأرقام
const counters = new WeakMap();
// format: دالة تحول الرقم لنص (افتراضياً نسبة مئوية)
function countTo(el, value, format = pct) {
  if (value == null) { counters.delete(el); el.textContent = '—'; return; }
  const from = counters.get(el) ?? 0;
  counters.set(el, value);
  if (reduceMotion || Math.abs(from - value) < 0.005) { el.textContent = format(value); return; }
  const start = performance.now(), dur = 550;
  const step = (now) => {
    if (counters.get(el) !== value) return; // انلغى بقيمة أحدث
    const k = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = format(from + (value - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const gpaFmt = (n) => n.toFixed(2);

function popIfChanged(el, text) {
  if (el.textContent === text) return;
  el.textContent = text;
  if (reduceMotion) return;
  el.classList.remove('pop', 'tick');
  void el.offsetWidth;
  el.classList.add(el.closest('.ring-text') ? 'tick' : 'pop');
}

// كونفيتي لما النسبة 97 وفوق
let celebrated = '';
function confettiBurst() {
  if (reduceMotion) return;
  const colors = ['#35185f', '#ef8b6c', '#4caa52', '#4f9fd9', '#b8447e', '#f6a98d', '#e0a03a'];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--x', `${(Math.random() - 0.5) * 240}px`);
    c.style.setProperty('--r', `${(Math.random() - 0.5) * 1440}deg`);
    c.style.setProperty('--t', `${2 + Math.random() * 1.6}s`);
    c.style.animationDelay = `${Math.random() * 0.4}s`;
    if (i % 3 === 0) c.style.borderRadius = '50%';
    document.body.append(c);
    c.addEventListener('animationend', () => c.remove());
  }
}

// ===== البداية =====
setupReveal();
syncSegments();
restoreManual();
renderSubjects();
fillCumulativeFromCalc();
