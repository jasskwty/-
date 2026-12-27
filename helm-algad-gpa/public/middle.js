import { TRACKS, LINKS, CONTACT, computeResult, gradeFor, scaleFor } from '/shared/config.js';
import { sendEvent } from '/live.js';
import { createWeave } from '/weave.js';
import { scoreReaction, milestoneToast, streakMessage, animateCounter, confettiBurst, setupProgressBar } from '/fun.js';

const $ = (s, el = document) => el.querySelector(s);
const STORE = 'helm-mid-v1';
const defaults = { grade: 'm9', school: 'boys', scores: {} };

let state = load();
function load() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { return { ...defaults }; }
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} }

// نفس معرّف الزائر الي بالثانوي، عشان اللوحات تعدّه زائر واحد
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

const fmt = (n, d = 2) => (Math.round(n * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m));
const pct = (n) => `${fmt(n)}%`;
const parseNum = (v) => (v === '' || v == null ? null : Number(v));
const PRACTICAL_NAMES = { boys: 'الدراسات العملية', girls: 'الاقتصاد المنزلي' };
function subjects() {
  return TRACKS[state.grade].subjects.map((s) =>
    s.key === 'music' ? { ...s, name: PRACTICAL_NAMES[state.school] || s.name } : s
  );
}
const RING = 2 * Math.PI * 52;

let sent = '';
let lastPercent = 0;
let midCelebrated = '';
let weave = null;

function renderSubjects() {
  const list = $('#subjectList');
  list.innerHTML = '';
  for (const s of subjects()) {
    const li = document.createElement('li');
    li.className = 'subject';
    li.dataset.key = s.key;
    const name = document.createElement('div');
    name.className = 'sname';
    name.innerHTML = '<span></span>';
    name.firstChild.textContent = s.name;
    li.append(name);
    const inp = document.createElement('input');
    inp.type = 'number'; inp.inputMode = 'decimal'; inp.min = '0'; inp.max = '100'; inp.step = '0.25';
    inp.placeholder = 'من 100';
    inp.value = state.scores[s.key] ?? '';
    inp.setAttribute('aria-label', s.name);
    inp.addEventListener('input', () => {
      const v = parseNum(inp.value);
      if (v == null) delete state.scores[s.key];
      else state.scores[s.key] = v;
      inp.classList.toggle('bad', v != null && (Number.isNaN(v) || v < 0 || v > 100));
      if (v != null && v >= 0 && v <= 100) {
        scoreReaction(inp, v);
        li.classList.toggle('perfect', v === 100);
      } else { li.classList.remove('perfect'); }
      save(); updateRow(li); update();
    });
    li.append(inp);
    const badge = document.createElement('span');
    badge.className = 'badge';
    li.append(badge);
    list.append(li);
    updateRow(li);
  }
  update();
}

function scoreOf(key) {
  const v = parseNum(state.scores[key]);
  return v != null && v >= 0 && v <= 100 ? v : null;
}
function letterClass(l, pc) { return pc >= 90 ? 'g-a' : pc >= 80 ? 'g-b' : pc >= 70 ? 'g-c' : pc >= 50 ? 'g-d' : 'g-f'; }

function updateRow(li) {
  const key = li.dataset.key;
  const sc = scoreOf(key);
  const badge = li.querySelector('.badge');
  if (sc == null) { badge.textContent = '—'; badge.className = 'badge'; li.classList.remove('fail'); return; }
  const g = gradeFor(sc, scaleFor(state.grade));
  badge.textContent = g.letter;
  badge.className = `badge ${letterClass(g.letter, sc)}`;
  li.classList.toggle('fail', sc < 50);
}

function currentScores() {
  const out = {};
  for (const s of subjects()) { const v = scoreOf(s.key); if (v != null) out[s.key] = v; }
  return out;
}

function update() {
  const subs = subjects();
  const scores = currentScores();
  const r = computeResult(subs, scores, scaleFor(state.grade));
  weave ||= createWeave({ subjects, scoreOf, compute: (list, sc) => computeResult(list, sc, scaleFor(state.grade)) });
  weave.refresh();
  const ring = $('#ringFg');
  const subjectsCard = $('.subjects');
  if (subjectsCard) setupProgressBar(subjectsCard, r ? r.filled : 0, subs.length);
  $('#mPercent').textContent = r ? pct(r.percent) : '—';
  $('#mLetter').textContent = r ? r.letter : '—';
  if (!r) {
    $('#rPercent').textContent = '—';
    $('#rLetter').textContent = '—';
    $('#rLabel').innerHTML = '&nbsp;';
    $('#rTotal').textContent = '—';
    $('#rMax').innerHTML = '&nbsp;';
    $('#rStatus').hidden = true;
    $('#rProgress').textContent = 'دخّل درجاتك وتطلع النتيجة على طول';
    ring.style.strokeDashoffset = RING;
    sent = '';
    lastPercent = 0;
    return;
  }
  animateCounter($('#rPercent'), lastPercent, r.percent);
  lastPercent = r.percent;
  $('#rLetter').textContent = r.letter;
  $('#rLabel').textContent = r.label;
  $('#rTotal').textContent = fmt(r.total);
  $('#rMax').textContent = `من ${r.maxTotal}`;
  ring.style.strokeDashoffset = RING * (1 - r.percent / 100);
  ring.style.stroke = r.percent >= 90 ? '#4caa52' : r.percent >= 70 ? '#ef8b6c' : r.percent >= 50 ? '#e0a03a' : '#d94848';
  ring.classList.toggle('full', r.filled === subs.length && r.percent >= 90);
  const okCount = `${r.filled} من ${subs.length} مواد`;
  const streak = streakMessage(scores, subs);
  const streakEl = $('#streakMsg');
  if (streakEl) { streakEl.textContent = streak || ''; streakEl.hidden = !streak; }

  if (r.filled < subs.length) {
    $('#rStatus').hidden = true;
    $('#rProgress').textContent = `باقي درجات… (${okCount})`;
  } else {
    $('#rProgress').textContent = 'اكتملت كل المواد 🎉';
    $('#rStatus').hidden = false;
    $('#rStatus').textContent = r.failed === 0 ? 'ناجح في جميع المواد 🤍' : `عندك ${r.failed} مادة تحت 50`;
    $('#rStatus').className = `status ${r.failed === 0 ? 'ok' : 'warn'}`;
    const celebKey = `${state.grade}|${state.school}`;
    if (r.percent >= 90 && midCelebrated !== celebKey) { midCelebrated = celebKey; confettiBurst(); }
    else if (r.percent < 90 && midCelebrated === celebKey) midCelebrated = '';
    const sig = JSON.stringify([state.grade, scores]);
    if (sig !== sent) {
      sent = sig;
      track('calc', { track: state.grade, study: 'morning', scores, percent: r.percent, gpa: r.gpa, letter: r.letter });
      milestoneToast(r.percent);
    }
  }
}

// أزرار الاختيار
document.querySelectorAll('.seg').forEach((seg) => {
  const name = seg.dataset.name;
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state[name] = b.dataset.value; save(); syncSeg(); renderSubjects();
  });
});
function syncSeg() {
  document.querySelectorAll('.seg').forEach((seg) => {
    const name = seg.dataset.name;
    seg.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.value === state[name]));
      b.tabIndex = b.dataset.value === state[name] ? 0 : -1;
    });
  });
}
$('#clearBtn').addEventListener('click', () => { state.scores = {}; save(); renderSubjects(); });

// قروبات المتوسط
const GROUPS = [
  { key: 'midGroup6', label: 'السادس', emoji: '6️⃣' },
  { key: 'midGroup7', label: 'السابع', emoji: '7️⃣' },
  { key: 'midGroup8', label: 'الثامن', emoji: '8️⃣' },
  { key: 'midGroup9', label: 'التاسع', emoji: '9️⃣' },
];
const grid = $('#groupGrid');
for (const g of grid ? GROUPS : []) {
  const div = document.createElement('div');
  div.className = 'group';
  div.innerHTML = '<span class="emoji" aria-hidden="true"></span><strong></strong><a class="btn btn-green" target="_blank" rel="noopener">ادخل القروب 👈</a>';
  div.querySelector('.emoji').textContent = g.emoji;
  div.querySelector('strong').textContent = g.label;
  const a = div.querySelector('a');
  a.href = LINKS[g.key];
  a.dataset.track = g.key;
  if (LINKS[g.key + 'Closed']) {
    a.href = LINKS.finalReview;
    a.textContent = `🔒 القروب مسكّر، تواصل معنا: ${CONTACT.phone}`;
    const note = document.createElement('small');
    note.className = 'group-note';
    note.textContent = 'عشان تنضم لازم تتواصل معنا على الواتساب';
    div.append(note);
  }
  a.setAttribute('aria-label', `ادخل قروب ${g.label}`);
  grid.append(div);
}

// الروابط والفوتر
const setAttr = (sel, key, val) => { const e = $(sel); if (e) e[key] = val; };
setAttr('#channelBtn', 'href', LINKS.midChannel);
setAttr('#instaLink', 'href', LINKS.instagram);
setAttr('#instaName', 'textContent', CONTACT.instagram);
setAttr('#tiktokLink', 'href', LINKS.tiktok);
setAttr('#tiktokName', 'textContent', CONTACT.tiktok);
setAttr('#phone2', 'textContent', CONTACT.phone);
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-track]');
  if (a) track('click', { target: a.dataset.track });
});
$('#miniBar').addEventListener('click', () => $('#result').scrollIntoView({ behavior: 'smooth', block: 'center' }));

syncSeg();
renderSubjects();
