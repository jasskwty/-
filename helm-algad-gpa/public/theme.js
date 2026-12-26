const KEY = 'helm-theme';
const btn = document.getElementById('themeToggle');
const html = document.documentElement;

function apply(theme) {
  html.dataset.theme = theme;
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  try { localStorage.setItem(KEY, theme); } catch {}
}

const saved = localStorage.getItem(KEY);
if (saved) {
  apply(saved);
} else if (matchMedia('(prefers-color-scheme: dark)').matches) {
  apply('dark');
}

if (btn) {
  btn.addEventListener('click', () => {
    apply(html.dataset.theme === 'dark' ? 'light' : 'dark');
  });
}
