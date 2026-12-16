// أدوات عامة: أرقام عشوائية، تنسيق، حدود
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const round1 = (v) => Math.round(v * 10) / 10;

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function weightedPick(items, weightFn) {
  const weights = items.map(weightFn);
  const total = weights.reduce((x, y) => x + y, 0);
  if (total <= 0) return items[0];
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function poisson(lambda) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L && k < 15);
  return k - 1;
}

let uidCounter = 0;
export const uid = (prefix = 'p') => `${prefix}${Date.now().toString(36)}${(uidCounter++).toString(36)}${randInt(0, 9999)}`;

// تنسيق المال بالملايين
export function money(m) {
  const neg = m < 0;
  const v = Math.abs(m);
  let s;
  if (v >= 1000) s = `${(v / 1000).toFixed(2)} مليار $`;
  else if (v >= 1) s = `${v >= 100 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1)} مليون $`;
  else s = `${Math.round(v * 1000)} ألف $`;
  return (neg ? '-' : '') + s;
}

export const DAYS_TOTAL = 1825;
export const DAYS_YEAR = 365;
export const START_YEAR = 2030;

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const yearOf = (day) => Math.floor(day / DAYS_YEAR) + 1;
export const doyOf = (day) => day % DAYS_YEAR;

export function dateLabel(day) {
  const y = yearOf(day);
  let d = doyOf(day);
  let m = 0;
  while (d >= MONTH_DAYS[m]) {
    d -= MONTH_DAYS[m];
    m++;
  }
  return { text: `${d + 1} ${MONTHS[m]} ${START_YEAR + y - 1}`, year: y, month: m + 1 };
}

export function relDayLabel(absDay, today) {
  const diff = absDay - today;
  if (diff === 0) return 'اليوم';
  if (diff === 1) return 'غداً';
  return `بعد ${diff} يوم`;
}
