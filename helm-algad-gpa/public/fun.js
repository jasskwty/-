const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const REACTIONS = [
  [100, '💯'], [97, '⭐'], [90, '✨'], [80, '👍'], [70, '💪'], [50, '🤞'], [0, '😅'],
];

export function scoreReaction(inputEl, score) {
  if (reduce || score == null || !inputEl.isConnected) return;
  const [, emoji] = REACTIONS.find(([min]) => score >= min) || REACTIONS[REACTIONS.length - 1];
  floatEmoji(inputEl, emoji);
  if (score === 100) burstAround(inputEl, ['💯', '🔥', '⭐']);
  haptic(score >= 90 ? 'heavy' : 'light');
}

function floatEmoji(anchor, emoji) {
  const el = document.createElement('span');
  el.className = 'float-emoji';
  el.textContent = emoji;
  el.setAttribute('aria-hidden', 'true');
  const rect = anchor.getBoundingClientRect();
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top}px`;
  document.body.append(el);
  el.addEventListener('animationend', () => el.remove());
}

function burstAround(anchor, emojis) {
  const rect = anchor.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  emojis.forEach((emoji, i) => {
    const el = document.createElement('span');
    el.className = 'burst-emoji';
    el.textContent = emoji;
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${cx}px`;
    el.style.top = `${cy}px`;
    const angle = (i / emojis.length) * Math.PI * 2 - Math.PI / 2;
    el.style.setProperty('--bx', `${Math.cos(angle) * 50}px`);
    el.style.setProperty('--by', `${Math.sin(angle) * 50}px`);
    el.style.animationDelay = `${i * 0.08}s`;
    document.body.append(el);
    el.addEventListener('animationend', () => el.remove());
  });
}

const TOASTS_HIGH = [
  'ماشاء الله عليك! 🔥',
  'يا سلاام! كمّل على كذا ✨',
  'قوة! انت قدها 💪',
  'أحلى شي الاجتهاد 🌟',
  'نسبة ولا أحلى! 🎯',
  'مو طبيعي! مجتهد 🏆',
  'A+ وحلم الغد يفرح لك 🤍',
];
const TOASTS_MID = [
  'شوي وتوصل! كمّل 💪',
  'أحسن من أمس وهذا المهم 📈',
  'ذاكر شوي زيادة وتفرق! 🤞',
  'أنت بالطريق الصح! 🛤️',
];
const TOASTS_PASS = [
  'ناجح ومبروك! الباقي يجي 🤍',
  'أهم شي النجاح! 🎓',
  'خطوة خطوة والله يوفقك 🌱',
];

export function milestoneToast(percent) {
  if (reduce) return;
  const list = percent >= 90 ? TOASTS_HIGH : percent >= 70 ? TOASTS_MID : percent >= 50 ? TOASTS_PASS : null;
  if (!list) return;
  const text = list[Math.floor(Math.random() * list.length)];
  showToast(text);
}

let toastTimer;
function showToast(text) {
  let toast = document.getElementById('funToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'funToast';
    toast.className = 'fun-toast';
    toast.setAttribute('aria-live', 'polite');
    document.body.append(toast);
  }
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.remove('show');
  void toast.offsetWidth;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}

export function streakMessage(scores, subjects) {
  let above90 = 0;
  for (const s of subjects) {
    if (typeof scores[s.key] === 'number' && scores[s.key] >= 90) above90++;
  }
  if (above90 >= 3) return `🔥 ${above90} مواد فوق 90!`;
  return null;
}

export function animateCounter(el, from, to, duration = 600) {
  if (reduce || from === to) { el.textContent = formatPct(to); return; }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    el.textContent = formatPct(from + (to - from) * ease);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function formatPct(n) {
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m)) + '%';
}

export function confettiBurst() {
  if (reduce) return;
  const colors = ['#35185f', '#ef8b6c', '#4caa52', '#4f9fd9', '#b8447e', '#f6a98d', '#e0a03a'];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--x', `${(Math.random() - 0.5) * 240}px`);
    c.style.setProperty('--r', `${(Math.random() - 0.5) * 1440}deg`);
    c.style.setProperty('--t', `${2 + Math.random() * 1.6}s`);
    c.style.animationDelay = `${Math.random() * 0.4}s`;
    document.body.append(c);
    c.addEventListener('animationend', () => c.remove());
  }
  haptic('heavy');
}

export function setupProgressBar(container, filledCount, totalCount) {
  let bar = container.querySelector('.fill-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'fill-bar';
    bar.innerHTML = '<div class="fill-bar-track"><div class="fill-bar-fill"></div></div><span class="fill-bar-label"></span>';
    bar.setAttribute('aria-hidden', 'true');
    const head = container.querySelector('.card-head');
    if (head) head.after(bar);
    else container.prepend(bar);
  }
  const pct = totalCount > 0 ? (filledCount / totalCount) * 100 : 0;
  bar.querySelector('.fill-bar-fill').style.width = `${pct}%`;
  bar.querySelector('.fill-bar-label').textContent = `${filledCount}/${totalCount}`;
}

function haptic(style) {
  try {
    if (navigator.vibrate) navigator.vibrate(style === 'heavy' ? [15, 30, 15] : 8);
  } catch {}
}
