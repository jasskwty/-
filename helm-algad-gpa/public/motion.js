// حركات إضافية للواجهة. ما تلمس الحسابات، بس تضيف أنيميشن.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;

// خلفية متحركة + شريط التقدم
for (const c of ['a1', 'a2', 'a3']) {
  const d = document.createElement('div');
  d.className = `aura ${c}`;
  d.setAttribute('aria-hidden', 'true');
  document.body.prepend(d);
}
const bar = document.createElement('div');
bar.className = 'scroll-bar';
document.body.append(bar);
let ticking = false;
addEventListener('scroll', () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    ticking = false;
  });
}, { passive: true });

// نجوم صغيرة تطير بالهيرو
const hero = document.querySelector('.hero');
if (hero && !reduce) {
  const spots = [[8, 30], [88, 22], [18, 75], [80, 70], [50, 12], [32, 48], [68, 40]];
  spots.forEach(([x, y], i) => {
    const s = document.createElement('span');
    s.className = `spark${i % 2 ? ' s2' : ''}`;
    s.textContent = '✦';
    s.setAttribute('aria-hidden', 'true');
    s.style.left = `${x}%`;
    s.style.top = `${y}%`;
    s.style.setProperty('--s', `${10 + (i * 7) % 12}px`);
    s.style.setProperty('--t', `${5 + (i % 3) * 1.5}s`);
    s.style.setProperty('--dl', `${i * 0.7}s`);
    hero.append(s);
  });
}

// زر الاختيار المنزلق
function setupSeg(seg) {
  if (seg.classList.contains('has-ind')) return;
  const ind = document.createElement('span');
  ind.className = 'seg-ind no-anim';
  ind.setAttribute('aria-hidden', 'true');
  seg.prepend(ind);
  seg.classList.add('has-ind');
  const place = () => {
    const b = seg.querySelector('button[aria-checked="true"]');
    if (!b || b.offsetParent === null) { ind.style.opacity = 0; return; }
    ind.style.opacity = 1;
    ind.style.left = `${b.offsetLeft}px`;
    ind.style.top = `${b.offsetTop}px`;
    ind.style.width = `${b.offsetWidth}px`;
    ind.style.height = `${b.offsetHeight}px`;
  };
  place();
  requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.remove('no-anim')));
  new MutationObserver(place).observe(seg, { subtree: true, attributes: true, attributeFilter: ['aria-checked', 'disabled'], characterData: true, childList: true });
  new ResizeObserver(place).observe(seg);
}
document.querySelectorAll('.seg').forEach(setupSeg);

// موجة الضغطة
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.btn, .seg button, .link-btn');
  if (!el || el.disabled || reduce) return;
  const r = el.getBoundingClientRect();
  const size = Math.max(r.width, r.height);
  const rip = document.createElement('span');
  rip.className = 'ripple';
  rip.style.width = rip.style.height = `${size}px`;
  rip.style.left = `${e.clientX - r.left - size / 2}px`;
  rip.style.top = `${e.clientY - r.top - size / 2}px`;
  el.append(rip);
  setTimeout(() => rip.remove(), 650);
});

// ضوء يتبع الماوس + أزرار مغناطيسية (للكمبيوتر بس)
if (fine && !reduce) {
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest('.card, .group');
    if (c) {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`);
      c.style.setProperty('--my', `${e.clientY - r.top}px`);
    }
  }, { passive: true });
  document.querySelectorAll('.btn-primary, .btn-green').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.12}px ${(e.clientY - r.top - r.height / 2) * 0.2}px`;
    });
    b.addEventListener('pointerleave', () => { b.style.translate = '0 0'; });
  });
}

// دائرة النتيجة تنبض لما يتغير الرقم
const ring = document.querySelector('.ring-wrap');
const pct = document.querySelector('#rPercent');
if (ring && pct) {
  let last = pct.textContent;
  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (pct.textContent === last) return;
      last = pct.textContent;
      ring.classList.remove('bump');
      void ring.offsetWidth;
      ring.classList.add('bump');
    }, 250);
  }).observe(pct, { childList: true, characterData: true, subtree: true });
}

// تأخير لمعة كروت القروبات (تنضاف بعدين من app.js)
const stagger = () => document.querySelectorAll('.group').forEach((g, i) => g.style.setProperty('--gd', `${i * 0.6}s`));
stagger();
const grid = document.querySelector('#groupGrid, .group-grid');
if (grid) new MutationObserver(stagger).observe(grid, { childList: true });

// جمل تحفيزية تتبدل
const QUOTES = [
  'النجاح ما يجي صدفة، يجي بالتعب والمذاكرة 💪',
  'كل ساعة مذاكرة اليوم، ترفع نسبتك باچر 📈',
  'لا تقارن نفسك بغيرك، قارن نفسك بأمس 🌱',
  'الـ A+ مو حلم، هو قرار تاخذه اليوم ✨',
  'تعبك ما راح يضيع، كمّل وانت قدها 🔥',
  'خطوة صغيرة كل يوم توصلك لحلمك 🎯',
  'ذاكر مع ربعك بقروبات حلم الغد، أسهل وأحلى 🤝',
];
const q = document.getElementById('quote');
if (q && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let i = 0;
  setInterval(() => {
    q.classList.add('out');
    setTimeout(() => { i = (i + 1) % QUOTES.length; q.textContent = QUOTES[i]; q.classList.remove('out'); }, 500);
  }, 4000);
}
