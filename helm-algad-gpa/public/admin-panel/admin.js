import { el, nf, empty, hbars, donut, columns } from '/admin-panel/charts.js';

const $ = (s) => document.querySelector(s);

// ===== الدخول =====
async function api(path, opts) {
  const r = await fetch(path, { credentials: 'same-origin', ...opts });
  if (r.status === 401) { showLogin(); throw new Error('unauthorized'); }
  return r.json();
}
function showLogin() {
  $('#dashView').hidden = true;
  $('#loginView').hidden = false;
  $('#loginForm [name=user]').focus();
}
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  $('#loginError').textContent = '';
  const r = await fetch('/admin-panel/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: fd.get('user'), pass: fd.get('pass') }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) { $('#loginError').textContent = j.error || 'صار خطأ، جرّب مرة ثانية'; return; }
  e.target.reset();
  load();
});
// رابط دخول مباشر بدون كتابة باسوورد: /admin-panel/#k=المفتاح
const MAGIC_K = new URLSearchParams(location.hash.slice(1)).get('k');
(async () => {
  const k = MAGIC_K;
  if (!k) return;
  history.replaceState(null, '', location.pathname);
  const r = await fetch('/admin-panel/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: 'admin', pass: k }),
  });
  await r.json().catch(() => ({}));
  load();
})();
$('#logoutBtn')?.addEventListener('click', async () => {
  await fetch('/admin-panel/api/logout', { method: 'POST' });
  showLogin();
});
// المرحلة: الكل / ثانوي / متوسط
let stage = 'all';
const stageQ = () => (stage === 'all' ? '' : `?stage=${stage}`);
$('#stageSeg')?.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  stage = b.dataset.stage;
  $('#stageSeg').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  $('#exportBtn').href = `/admin-panel/api/export${stageQ()}`;
  load();
});
$('#refreshBtn').addEventListener('click', () => load());
$('#exportBtn').href = '/admin-panel/api/export';

// ===== الرسوم =====
function kpis(k, stage) {
  const items = [
    ['الطلاب اللي حسبوا معدلهم', nf.format(k.totalCalcs), 'نتيجة كاملة'],
    ['زوار اليوم', nf.format(k.visitorsToday), `ومن البداية ${nf.format(k.visitorsAll)} زائر`],
    ['متوسط النسبة', k.avgPercent != null ? `${k.avgPercent}%` : '—', 'لكل الطلاب'],
    // المتوسط ما له GPA رسمي
    ...(stage === 'mid' ? [] : [['متوسط GPA', k.avgGpa != null ? k.avgGpa.toFixed(2) : '—', 'من 4.00']]),
    ['أكثر صف استخداماً', k.topTrack, ''],
  ];
  $('#kpis').replaceChildren(...items.map(([t, v, s]) => {
    const d = el('div', { class: 'kpi' });
    d.append(el('span', {}, t), el('strong', {}, v), el('small', {}, s));
    return d;
  }));
}

function render(s) {
  kpis(s.kpis, s.stage);
  hbars($('#subjectsChart'), s.subjects, {
    value: (r) => r.avg, label: (r) => r.name, max: 100, suffix: '%',
    color: (r) => (r.avg < 60 ? '#d94848' : r.avg < 75 ? '#ef8b6c' : r.avg < 90 ? '#4f9fd9' : '#4caa52'),
    note: (r) => `${r.n} درجة مسجلة`,
  });
  donut($('#trackChart'), s.byTrack);
  donut($('#studyChart'), s.byStudy);
  const bandNames = ['متفوقين 90%+ 🏆', 'جيد 70–89%', 'مقبول 60–69%', 'يحتاجون دعم أقل من 60%'];
  hbars($('#bandsChart'), s.bands.map((r, i) => ({ ...r, label: bandNames[i] })), { color: (r, i) => ['#4caa52', '#4f9fd9', '#e0a03a', '#b8447e'][i] });
  const order = s.stage === 'mid'
    ? ['ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'ضعيف']
    : ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  hbars($('#lettersChart'), order.map((l) => ({ label: l, n: s.letters.find((x) => x.letter === l)?.n || 0 })).filter((r) => r.n));
  columns($('#hoursChart'), s.hours, s.hours.map((_, h) => `${String(h).padStart(2, '0')}:00`));
  columns($('#daysChart'), s.days.map((d) => d.visitors), s.days.map((d) => d.day.slice(5)), { highlight: false });
  $('#updated').textContent = `آخر تحديث: ${new Date().toLocaleTimeString('ar-KW', { hour: '2-digit', minute: '2-digit' })}`;
}

async function load(auto = false) {
  try {
    const j = await api(`/admin-panel/api/stats${stageQ()}`, auto ? { headers: { 'X-Auto-Refresh': '1' } } : undefined);
    $('#loginView').hidden = true;
    $('#dashView').hidden = false;
    render(j.stats);
  } catch { /* صفحة الدخول ظاهرة */ }
}
setInterval(() => { if (!$('#dashView').hidden && !document.hidden) load(true); }, 60_000);
// إذا فيه رابط دخول مباشر، الدخول هو اللي يحمّل اللوحة (ما نرسل طلبين بنفس الوقت)
if (!MAGIC_K) load();
