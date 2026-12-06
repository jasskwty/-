import { el, nf, empty, hbars, donut, columns } from '/admin-panel/charts.js';

const $ = (s) => document.querySelector(s);
const API = '/owner/api/';
let last = null;

// ===== الوقت بتوقيت الكويت =====
const fmtTime = new Intl.DateTimeFormat('ar-KW-u-nu-latn', { timeZone: 'Asia/Kuwait', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const when = (ts) => (ts ? fmtTime.format(new Date(ts)) : '—');
function ago(ts) {
  if (!ts) return 'ولا مرة';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'الحين';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  return `قبل ${Math.round(h / 24)} يوم`;
}

// ===== الدخول =====
async function api(path, opts) {
  const r = await fetch(API + path, { credentials: 'same-origin', ...opts });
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
  const r = await fetch(API + 'login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: fd.get('user'), pass: fd.get('pass') }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) { $('#loginError').textContent = j.error || 'صار خطأ، جرّب مرة ثانية'; return; }
  e.target.reset();
  load();
});
$('#logoutBtn').addEventListener('click', async () => { await fetch(API + 'logout', { method: 'POST' }); showLogin(); });
// المرحلة: الكل / ثانوي / متوسط
let stage = 'all';
const stageQ = () => (stage === 'all' ? '' : `?stage=${stage}`);
$('#stageSeg')?.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  stage = b.dataset.stage;
  $('#stageSeg').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  $('#exportBtn').href = `/owner/api/export${stageQ()}`;
  load();
});
$('#refreshBtn').addEventListener('click', () => load());
$('#kickBtn').addEventListener('click', async () => {
  if (!confirm('أكيد تبي تطلّع الشباب من لوحتهم في كل الأجهزة؟ بيحتاجون يدخلون كلمة المرور من جديد.')) return;
  const j = await api('kick-team', { method: 'POST' });
  alert(`تم ✅ طلعوا من ${j.removed} جهاز`);
  load();
});

// ===== أدوات =====
function kpiCards(box, items) {
  box.replaceChildren(...items.map(([t, v, s]) => {
    const d = el('div', { class: 'kpi' });
    d.append(el('span', {}, t), el('strong', {}, v), el('small', {}, s || ''));
    return d;
  }));
}
function table(box, head, rows, { emptyText = 'ما فيه شي للحين' } = {}) {
  if (!rows.length) { box.replaceChildren(el('p', { class: 'empty' }, emptyText)); return; }
  const t = el('table', { class: 'tbl' });
  const tr = el('tr');
  head.forEach((h) => tr.append(el('th', {}, h)));
  t.append(el('thead'));
  t.firstChild.append(tr);
  const tb = el('tbody');
  for (const r of rows) {
    const row = el('tr');
    if (r.cls) row.className = r.cls;
    r.cells.forEach((c) => row.append(el('td', {}, c)));
    tb.append(row);
  }
  t.append(tb);
  box.replaceChildren(t);
}
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '0%');

// أعمدة مجمعة لآخر 30 يوم
function grouped(box, days) {
  const max = Math.max(...days.flatMap((d) => [d.visitors, d.calcs, d.clicks]), 0);
  if (!max) return empty(box);
  const W = 1000, H = 190, gw = W / days.length, bw = gw / 3.6;
  const svg = el('svg:svg', { viewBox: `0 0 ${W} ${H + 26}`, class: 'cols', role: 'img' });
  days.forEach((d, i) => {
    [['visitors', '#4b2a86'], ['calcs', '#ef8b6c'], ['clicks', '#4caa52']].forEach(([k, c], j) => {
      const h = (d[k] / max) * (H - 10);
      const r = el('svg:rect', { x: i * gw + 3 + j * bw, y: H - h, width: bw - 1, height: h, rx: 2, fill: c });
      r.append(el('svg:title', {}, `${d.day}: ${k === 'visitors' ? 'زوار' : k === 'calcs' ? 'عمليات' : 'نقرات'} ${d[k]}`));
      svg.append(r);
    });
    if (i % 3 === 0) svg.append(el('svg:text', { x: i * gw + gw / 2, y: H + 18, 'text-anchor': 'middle', class: 'cl' }, d.day.slice(5)));
  });
  box.replaceChildren(svg);
}

const ACTIONS = { login: 'دخول', logout: 'خروج', view: 'فتح اللوحة', export: 'حمّل التقرير', 'kick-team': 'طلّع الشباب' };
const WHO = { admin: 'الشباب', owner: 'أنت' };
let eventFilter = 'all';
let trackPick = null;

function renderEvents() {
  const evs = last.team.events.filter((e) =>
    eventFilter === 'all' || (eventFilter === 'fail' ? !e.ok : e.role === eventFilter));
  table($('#eventsTable'), ['الوقت', 'مين', 'وش سوى', 'الجهاز', 'IP', 'ملاحظة'], evs.map((e) => ({
    cls: e.ok ? (e.role === 'owner' ? 'me' : '') : 'bad',
    cells: [when(e.ts), WHO[e.role] || e.role, (ACTIONS[e.action] || e.action) + (e.ok ? '' : ' ❌ (كلمة مرور غلط)'), e.device || '—', e.ip || '—', e.detail || ''],
  })));
}
$('#eventFilter').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  eventFilter = b.dataset.f;
  $('#eventFilter').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  renderEvents();
});

function renderTrackSubjects() {
  const tracks = [...new Set(last.subjectsByTrack.map((r) => r.track))];
  if (!tracks.length) { empty($('#trackSubjects')); $('#trackFilter').replaceChildren(); return; }
  if (!tracks.includes(trackPick)) trackPick = tracks[0];
  $('#trackFilter').replaceChildren(...tracks.map((t) => {
    const b = el('button', { type: 'button', 'aria-pressed': String(t === trackPick) }, t);
    b.addEventListener('click', () => { trackPick = t; renderTrackSubjects(); });
    return b;
  }));
  hbars($('#trackSubjects'), last.subjectsByTrack.filter((r) => r.track === trackPick), {
    value: (r) => r.avg, label: (r) => r.name, max: 100, suffix: '%',
    color: (r) => (r.avg < 60 ? '#d94848' : r.avg < 75 ? '#ef8b6c' : r.avg < 90 ? '#4f9fd9' : '#4caa52'),
    note: (r) => `${r.n} درجة`,
  });
}

function render(s) {
  last = s;
  const k = s.kpis, f = s.funnel, t = s.team;
  const card = s.clicks.find((c) => c.key === 'card')?.n || 0;
  kpiCards($('#kpis'), [
    ['كل الزوار', nf.format(k.visitorsAll), `زوار اليوم ${nf.format(k.visitorsToday)} · الزيارات ${nf.format(f.visits_total)}`],
    ['طلاب حسبوا معدلهم', nf.format(k.totalCalcs), `حسبوا ${nf.format(k.totalOps)} مرة مع التعديلات · ${pct(f.calculators, f.visitors)} من الزوار`],
    ['نسبة النقر', `${(k.clickRate * 100).toFixed(1)}%`, 'ضغطوا القناة أو قروب أو الفاينل'],
    ['كل النقرات', nf.format(f.clicks_total), `منها ${nf.format(card)} بطاقة نتيجة`],
    ['متوسط النسبة', k.avgPercent != null ? `${k.avgPercent}%` : '—', s.stage === 'mid' ? 'للمرحلة المتوسطة' : `GPA ${k.avgGpa != null ? k.avgGpa.toFixed(2) : '—'}`],
  ]);

  // الأدمن الثاني
  const adminSessions = t.sessions.filter((x) => x.role === 'admin');
  kpiCards($('#teamKpis'), [
    ['آخر ظهور للشباب', ago(t.admin_last_seen), t.admin_last_seen ? when(t.admin_last_seen) : ''],
    ['أجهزة داخلة الحين', nf.format(adminSessions.length), adminSessions.map((x) => x.device).filter(Boolean).join('، ')],
    ['مرات الدخول', nf.format(t.admin_logins), `ومحاولات غلط: ${nf.format(t.admin_failed)}`],
    ['فتحوا اللوحة', nf.format(t.admin_views), `وحمّلوا التقرير ${nf.format(t.admin_exports)} مرة`],
  ]);
  table($('#sessionsTable'), ['مين', 'الجهاز', 'IP', 'دخل', 'آخر ظهور'], t.sessions.map((x) => ({
    cls: x.role === 'owner' ? 'me' : '',
    cells: [WHO[x.role] || x.role, x.device || '—', x.ip || '—', when(x.created), ago(x.last_seen)],
  })), { emptyText: 'ولا جهاز داخل' });
  $('#kickBtn').disabled = !adminSessions.length;
  renderEvents();

  // القمع والنقرات
  hbars($('#funnelChart'), [
    { label: '👀 دخلوا الموقع', n: f.visitors },
    { label: '🧮 حسبوا معدلهم', n: f.calculators },
    { label: '💬 ضغطوا القناة أو قروب', n: f.contacted },
    { label: '📸 حفظوا البطاقة', n: f.carded },
  ], { max: Math.max(f.visitors, 1), pctOf: f.visitors, color: (r, i) => ['#4b2a86', '#ef8b6c', '#4caa52', '#4f9fd9'][i], note: (r) => pct(r.n, f.visitors) });
  hbars($('#clicksChart'), [...s.clicks].sort((a, b) => b.n - a.n), { color: (r) => (r.key === 'channel' ? '#25a35a' : r.key === 'finalReview' ? '#35185f' : r.key === 'card' ? '#ef8b6c' : r.key === 'instagram' ? '#b8447e' : '#4caa52') });
  donut($('#devicesChart'), s.devices.map((d) => ({ label: d.device, n: d.n })), 'زائر');
  grouped($('#days30Chart'), s.days30);
  columns($('#hoursChart'), s.hours, s.hours.map((_, h) => `${String(h).padStart(2, '0')}:00`));

  // الطلاب
  columns($('#histChart'), s.histogram.map((h) => h.n), s.histogram.map((h) => `${h.from}`), { highlight: true });
  hbars($('#subjectsChart'), s.subjects, {
    value: (r) => r.avg, label: (r) => r.name, max: 100, suffix: '%',
    color: (r) => (r.avg < 60 ? '#d94848' : r.avg < 75 ? '#ef8b6c' : r.avg < 90 ? '#4f9fd9' : '#4caa52'),
    note: (r) => `${r.n} درجة`,
  });
  renderTrackSubjects();
  donut($('#trackChart'), s.byTrack);
  donut($('#studyChart'), s.byStudy);
  const bandNames = ['متفوقين 90%+ 🏆', 'جيد 70–89%', 'مقبول 60–69%', 'يحتاجون دعم أقل من 60%'];
  hbars($('#bandsChart'), s.bands.map((r, i) => ({ ...r, label: bandNames[i] })), { color: (r, i) => ['#4caa52', '#4f9fd9', '#e0a03a', '#b8447e'][i] });
  const order = s.stage === 'mid'
    ? ['ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'ضعيف']
    : ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  hbars($('#lettersChart'), order.map((l) => ({ label: l, n: s.letters.find((x) => x.letter === l)?.n || 0 })).filter((r) => r.n));

  // آخر العمليات
  table($('#recentTable'), ['الوقت', 'الصف', 'الدراسة', 'النسبة', 'GPA', 'التقدير'], s.recent.map((r) => ({
    cells: [when(r.ts), r.track, r.study === 'evening' ? 'مسائي' : 'صباحي', `${r.percent}%`, r.gpa.toFixed(2), r.letter],
  })));

  $('#updated').textContent = `آخر تحديث: ${new Intl.DateTimeFormat('ar-KW-u-nu-latn', { timeZone: 'Asia/Kuwait', hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
}

async function load() {
  try {
    const j = await api(`stats${stageQ()}`);
    $('#loginView').hidden = true;
    $('#dashView').hidden = false;
    render(j.stats);
  } catch { /* صفحة الدخول ظاهرة */ }
}
setInterval(() => { if (!$('#dashView').hidden && !document.hidden) load(); }, 60_000);
load();
