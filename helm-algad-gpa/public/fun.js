const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const REACTIONS = [
  [100, '💯'], [97, '⭐'], [90, '✨'], [80, '👍'], [70, '💪'], [50, '🤞'], [0, '😅'],
];

export function scoreReaction(inputEl, score) {
  if (reduce || score == null || !inputEl.isConnected) return;
  const [, emoji] = REACTIONS.find(([min]) => score >= min) || REACTIONS[REACTIONS.length - 1];
  floatEmoji(inputEl, emoji);
  if (score === 100) burstAround(inputEl, ['💯', '🔥', '⭐']);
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
];
const TOASTS_MID = [
  'شوي وتوصل! كمّل 💪',
  'أحسن من أمس وهذا المهم 📈',
  'ذاكر شوي زيادة وتفرق! 🤞',
];
const TOASTS_PASS = [
  'ناجح ومبروك! الباقي يجي 🤍',
  'أهم شي النجاح! 🎓',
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
