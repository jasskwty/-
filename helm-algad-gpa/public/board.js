import { SB } from '/shared/config.js';
const $ = (s) => document.querySelector(s);
const KEY = 'helm-board-pass';
const nf = new Intl.NumberFormat('ar-KW');

async function getStats(pass) {
  const r = await fetch(`${SB.url}/rest/v1/rpc/get_stats`, {
    method: 'POST',
    headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pass }),
  });
  if (!r.ok) throw new Error('fail');
  return r.json();
}

const GRADE_NAMES = { '10': 'العاشر', '10t': 'عاشر مسارات', '11': 'الحادي عشر', '12': 'الثاني عشر', m6: 'السادس', m7: 'السابع', m8: 'الثامن', m9: 'التاسع' };

function render(s) {
  if (!s || s.error) { fail(); return; }
  $('#login').hidden = true;
  $('#dash').hidden = false;
  const kpi = (t, v, sub) => `<div class="kpi"><span>${t}</span><strong>${v}</strong><small>${sub || '&nbsp;'}</small></div>`;
  const grades = Object.entries(s.by_grade || {}).sort((a, b) => b[1] - a[1]);
  const top = grades[0] ? (GRADE_NAMES[grades[0][0]] || grades[0][0]) : '—';
  $('#kpis').innerHTML = [
    kpi('زوار اليوم', nf.format(s.visitors_today || 0), 'طالب فتح الموقع اليوم'),
    kpi('إجمالي الزوار', nf.format(s.visitors_all || 0), 'من البداية'),
    kpi('مرات فتح الموقع', nf.format(s.visits_total || 0), 'كل الفتحات'),
    kpi('حسبوا معدلهم', nf.format(s.calcs || 0), 'نتيجة محسوبة'),
    kpi('أكثر صف', top, 'استخداماً'),
  ].join('');
  // الأيام
  const days = (s.by_day || []).slice().reverse();
  const max = Math.max(1, ...days.map((d) => d.n));
  $('#days').innerHTML = '<h3>زوار آخر الأيام</h3>' + days.map((d) =>
    `<div class="bar"><span>${d.day.slice(5)}</span><i style="width:${Math.round(d.n / max * 100)}%"></i><b>${nf.format(d.n)}</b></div>`).join('');
  // الصفوف
  $('#grades').innerHTML = '<h3>الحسابات حسب الصف</h3>' + grades.map(([g, c]) =>
    `<div class="row"><span>${GRADE_NAMES[g] || g}</span><b>${nf.format(c)}</b></div>`).join('') || '';
  $('#updated').textContent = 'آخر تحديث: ' + new Date().toLocaleTimeString('ar-KW', { hour: '2-digit', minute: '2-digit' });
}
function fail() { $('#err').textContent = 'كلمة المرور غلط'; localStorage.removeItem(KEY); }

async function load(pass) {
  try { render(await getStats(pass)); localStorage.setItem(KEY, pass); }
  catch { fail(); }
}
$('#loginForm').addEventListener('submit', (e) => { e.preventDefault(); $('#err').textContent = ''; load($('#pass').value.trim()); });
$('#refresh')?.addEventListener('click', () => load(localStorage.getItem(KEY)));
const saved = localStorage.getItem(KEY);
if (saved) load(saved);
