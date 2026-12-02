const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const PALETTE = ['#35185f', '#ef8b6c', '#4f9fd9', '#4caa52', '#b8447e', '#e0a03a', '#7a5bc4'];

function el(tag, attrs = {}, text) {
  const e = tag.startsWith('svg:') ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
const nf = new Intl.NumberFormat('en-US');
const empty = (box) => box.replaceChildren(el('p', { class: 'empty' }, 'ننتظر أول واحد من عيلتنا 🤍'));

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
$('#logoutBtn')?.addEventListener('click', async () => {
  await fetch('/admin-panel/api/logout', { method: 'POST' });
  showLogin();
});
$('#refreshBtn').addEventListener('click', () => load());
$('#exportBtn').href = '/admin-panel/api/export';

// ===== الرسوم =====
function kpis(k) {
  const items = [
    ['أخوانا اللي حسبوا معدلهم 💜', nf.format(k.totalCalcs), 'كل واحد منهم يعني لنا الكثير'],
    ['نورونا اليوم 🌙', nf.format(k.visitorsToday), `ومن البداية ${nf.format(k.visitorsAll)} من عيلتنا`],
    ['معدل عيلتنا', k.avgPercent != null ? `${k.avgPercent}%` : '—', 'ونبيه يكبر سوا'],
    ['نقاط عيلتنا', k.avgGpa != null ? k.avgGpa.toFixed(2) : '—', 'من 4.00'],
    ['أكثر صف معنا', k.topTrack, 'حياكم الله 🤍'],
  ];
  $('#kpis').replaceChildren(...items.map(([t, v, s]) => {
    const d = el('div', { class: 'kpi' });
    d.append(el('span', {}, t), el('strong', {}, v), el('small', {}, s));
    return d;
  }));
}

// أعمدة أفقية
function hbars(box, rows, { value = (r) => r.n, label = (r) => r.label, max, suffix = '', color = (r, i) => PALETTE[i % PALETTE.length], note } = {}) {
  if (!rows.length || rows.every((r) => !value(r))) return empty(box);
  const m = max ?? Math.max(...rows.map(value), 1);
  const total = rows.reduce((a, r) => a + value(r), 0);
  const list = el('div', { class: 'hbars' });
  rows.forEach((r, i) => {
    const row = el('div', { class: 'hbar' });
    row.append(el('span', { class: 'hl' }, label(r)));
    const track = el('div', { class: 'ht' });
    const fill = el('div', { class: 'hf' });
    fill.style.width = `${(value(r) / m) * 100}%`;
    fill.style.background = color(r, i);
    track.append(fill);
    row.append(track);
    const pct = suffix ? '' : total ? ` (${((value(r) / total) * 100).toFixed(0)}%)` : '';
    row.append(el('span', { class: 'hv' }, `${nf.format(value(r))}${suffix}${pct}`));
    if (note) row.title = note(r);
    list.append(row);
  });
  box.replaceChildren(list);
}

// دونات
function donut(box, rows) {
  const total = rows.reduce((a, r) => a + r.n, 0);
  if (!total) return empty(box);
  const wrap = el('div', { class: 'donut' });
  const svg = el('svg:svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': rows.map((r) => `${r.label}: ${r.n}`).join('، ') });
  const R = 46, Cc = 2 * Math.PI * R;
  let off = 0;
  rows.forEach((r, i) => {
    const len = (r.n / total) * Cc;
    svg.append(el('svg:circle', {
      cx: 60, cy: 60, r: R, fill: 'none', stroke: PALETTE[i % PALETTE.length], 'stroke-width': 20,
      'stroke-dasharray': `${len} ${Cc - len}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 60 60)',
    }));
    off += len;
  });
  svg.append(el('svg:text', { x: 60, y: 58, 'text-anchor': 'middle', class: 'dt' }, nf.format(total)));
  svg.append(el('svg:text', { x: 60, y: 74, 'text-anchor': 'middle', class: 'ds' }, 'طالب'));
  const legend = el('ul', { class: 'legend' });
  rows.forEach((r, i) => {
    const li = el('li');
    const dot = el('i');
    dot.style.background = PALETTE[i % PALETTE.length];
    li.append(dot, el('span', {}, r.label), el('b', {}, `${((r.n / total) * 100).toFixed(1)}% · ${nf.format(r.n)}`));
    legend.append(li);
  });
  wrap.append(svg, legend);
  box.replaceChildren(wrap);
}

// أعمدة عمودية (الساعات/الأيام)
function columns(box, values, labels, { highlight = true } = {}) {
  const max = Math.max(...values, 0);
  if (!max) return empty(box);
  const W = 1000, H = 170, pad = 26;
  const bw = Math.min((W - 10) / values.length, 90);
  const svg = el('svg:svg', { viewBox: `0 0 ${Math.max(bw * values.length + 10, 300)} ${H + pad}`, class: 'cols', role: 'img' });
  const top = values.indexOf(max);
  values.forEach((v, i) => {
    const h = (v / max) * (H - 20);
    const x = 5 + i * bw;
    const rect = el('svg:rect', {
      x: x + 3, y: H - h, width: Math.max(bw - 6, 2), height: h, rx: 5,
      fill: highlight && i === top ? '#ef8b6c' : '#4b2a86',
    });
    rect.append(el('svg:title', {}, `${labels[i]}: ${v}`));
    svg.append(rect);
    if (v && (values.length <= 14 || i === top)) svg.append(el('svg:text', { x: x + bw / 2, y: H - h - 5, 'text-anchor': 'middle', class: 'cv' }, v));
    if (values.length <= 14 || i % 3 === 0) svg.append(el('svg:text', { x: x + bw / 2, y: H + 18, 'text-anchor': 'middle', class: 'cl' }, labels[i]));
  });
  const wrap = el('div');
  wrap.append(svg);
  if (highlight) wrap.append(el('p', { class: 'peak' }, `الذروة: ${labels[top]} (${max})`));
  box.replaceChildren(wrap);
}

function render(s) {
  kpis(s.kpis);
  hbars($('#subjectsChart'), s.subjects, {
    value: (r) => r.avg, label: (r) => r.name, max: 100, suffix: '%',
    color: (r) => (r.avg < 60 ? '#d94848' : r.avg < 75 ? '#ef8b6c' : r.avg < 90 ? '#4f9fd9' : '#4caa52'),
    note: (r) => `${r.n} درجة مسجلة`,
  });
  donut($('#trackChart'), s.byTrack);
  donut($('#studyChart'), s.byStudy);
  const bandNames = ['أبطالنا 90%+ 🏆', 'ماشين صح 70–89% 💪', 'قربوا 60–69% 🌤️', 'نشد حيلهم أقل من 60% 🤲'];
  hbars($('#bandsChart'), s.bands.map((r, i) => ({ ...r, label: bandNames[i] })), { color: (r, i) => ['#4caa52', '#4f9fd9', '#e0a03a', '#b8447e'][i] });
  const order = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  hbars($('#lettersChart'), order.map((l) => ({ label: l, n: s.letters.find((x) => x.letter === l)?.n || 0 })).filter((r) => r.n));
  columns($('#hoursChart'), s.hours, s.hours.map((_, h) => `${String(h).padStart(2, '0')}:00`));
  columns($('#daysChart'), s.days.map((d) => d.visitors), s.days.map((d) => d.day.slice(5)), { highlight: false });
  const msgs = [
    'هني نطمن على أخوانا وخواتنا، عشان نوقف معهم أكثر',
    'يا روحي يا حياتي، كل طالب هني من أهلنا 🤍',
    'نجاحهم نجاحنا، وتعبهم تعبنا 💜',
    'الله يوفقهم ويحقق أحلامهم، وحلم الغد معهم دايماً 🌙',
  ];
  $('#welcome').textContent = msgs[Math.floor(Date.now() / 60000) % msgs.length];
  $('#updated').textContent = `آخر تحديث: ${new Date().toLocaleTimeString('ar-KW', { hour: '2-digit', minute: '2-digit' })}`;
}

async function load() {
  try {
    const j = await api('/admin-panel/api/stats');
    $('#loginView').hidden = true;
    $('#dashView').hidden = false;
    render(j.stats);
  } catch { /* صفحة الدخول ظاهرة */ }
}
setInterval(() => { if (!$('#dashView').hidden && !document.hidden) load(); }, 60_000);
load();
