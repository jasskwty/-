import { el, nf, hbars, donut, columns } from '/board-charts.js';
import { SB, TRACKS } from '/shared/config.js';

const $ = (s) => document.querySelector(s);

// ===== خرائط الأسماء =====
const SUBJECT_NAMES = (() => {
  const m = {};
  for (const t of Object.values(TRACKS)) for (const s of (t.subjects || [])) if (!m[s.key]) m[s.key] = s.name;
  return m;
})();
const TRACK_LABELS = {
  '10': 'العاشر', '10t': 'عاشر مسارات ف1', '10tb': 'عاشر مسارات ف2',
  '11s': 'حادي عشر علمي', '11a': 'حادي عشر أدبي',
  '12s': 'ثاني عشر علمي', '12a': 'ثاني عشر أدبي',
  m6: 'السادس', m7: 'السابع', m8: 'الثامن', m9: 'التاسع',
};
const STUDY_LABELS = { morning: 'صباحي', evening: 'مسائي' };
const subjName = (k) => SUBJECT_NAMES[k] || k;
const trackName = (k) => TRACK_LABELS[k] || k || '—';

// ===== جلب البيانات من Supabase =====
async function getStats(stage) {
  const r = await fetch(`${SB.url}/rest/v1/rpc/get_stats`, {
    method: 'POST',
    headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage }),
  });
  if (!r.ok) throw new Error('fail');
  return r.json();
}

// ===== الرسوم =====
function kpis(k, stage) {
  const items = [
    ['الطلاب اللي حسبوا معدلهم', nf.format(k.totalCalcs || 0), 'كل طالب مرة وحدة'],
    ['زوار اليوم', nf.format(k.visitorsToday || 0), `ومن البداية ${nf.format(k.visitorsAll || 0)} زائر`],
    ['متوسط النسبة', k.avgPercent != null ? `${k.avgPercent}%` : '—', 'لكل الطلاب'],
    ...(stage === 'mid' ? [] : [['متوسط GPA', k.avgGpa != null ? Number(k.avgGpa).toFixed(2) : '—', 'من 4.00']]),
    ['أكثر صف استخداماً', trackName(k.topTrack), ''],
  ];
  $('#kpis').replaceChildren(...items.map(([t, v, s]) => {
    const d = el('div', { class: 'kpi' });
    d.append(el('span', {}, t), el('strong', {}, v), el('small', {}, s));
    return d;
  }));
}

function render(s) {
  kpis(s.kpis || {}, s.stage);
  hbars($('#subjectsChart'), (s.subjects || []).map((r) => ({ ...r, name: subjName(r.key) })), {
    value: (r) => r.avg, label: (r) => r.name, max: 100, suffix: '%',
    color: (r) => (r.avg < 60 ? '#d94848' : r.avg < 75 ? '#ef8b6c' : r.avg < 90 ? '#4f9fd9' : '#4caa52'),
    note: (r) => `${r.n} درجة مسجلة`,
  });
  donut($('#trackChart'), (s.byTrack || []).map((r) => ({ label: trackName(r.key), n: r.n })));
  donut($('#studyChart'), (s.byStudy || []).map((r) => ({ label: STUDY_LABELS[r.key] || r.key, n: r.n })));
  const bandNames = ['متفوقين 90%+ 🏆', 'جيد 70–89%', 'مقبول 60–69%', 'يحتاجون دعم أقل من 60%'];
  hbars($('#bandsChart'), (s.bands || []).map((n, i) => ({ label: bandNames[i], n })),
    { color: (r, i) => ['#4caa52', '#4f9fd9', '#e0a03a', '#b8447e'][i] });
  const order = s.stage === 'mid'
    ? ['ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'ضعيف']
    : ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  hbars($('#lettersChart'), order.map((l) => ({ label: l, n: (s.letters || []).find((x) => x.letter === l)?.n || 0 })).filter((r) => r.n));
  const hours = s.hours || [];
  columns($('#hoursChart'), hours, hours.map((_, h) => `${String(h).padStart(2, '0')}:00`));
  const days = s.days || [];
  columns($('#daysChart'), days.map((d) => d.visitors), days.map((d) => String(d.day).slice(5)), { highlight: false });
  $('#updated').textContent = `آخر تحديث: ${new Date().toLocaleTimeString('ar-KW', { hour: '2-digit', minute: '2-digit' })}`;
}

// ===== التحكم =====
let stage = 'all';
async function load() {
  try {
    $('#err').textContent = '';
    render(await getStats(stage));
  } catch {
    $('#err').textContent = 'تعذّر تحميل البيانات، حدّث الصفحة';
  }
}
$('#stageSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  stage = b.dataset.stage;
  $('#stageSeg').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  load();
});
$('#refreshBtn').addEventListener('click', load);
setInterval(() => { if (!document.hidden) load(); }, 60_000);
load();
