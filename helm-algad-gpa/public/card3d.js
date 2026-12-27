// عرض بطاقة النتيجة: الختم ينزل عليها، وتنلف بالصبع
import { BRAND } from '/shared/config.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let card, tilt = 0;

function build(img) {
  const scene = document.createElement('div');
  scene.className = 'card3d';
  card = document.createElement('div');
  card.className = 'card3d-body';
  img.replaceWith(scene);
  scene.append(card);
  for (let z = -4; z <= 4; z++) {
    const edge = document.createElement('i');
    edge.className = 'card3d-edge';
    edge.style.transform = `translateZ(${z}px)`;
    card.append(edge);
  }
  const front = document.createElement('div');
  front.className = 'card3d-front';
  img.draggable = false;
  front.append(img);
  const back = document.createElement('div');
  back.className = 'card3d-back';
  back.textContent = BRAND.badge;
  back.setAttribute('aria-hidden', 'true');
  card.append(front, back);

  let startX = null, from = 0;
  const set = (deg) => { tilt = deg; card.style.setProperty('--ry', `${deg}deg`); card.style.setProperty('--shine', `${50 + deg * 1.4}%`); };
  scene.addEventListener('pointerdown', (e) => {
    startX = e.clientX; from = tilt;
    card.classList.add('drag');
  });
  addEventListener('pointermove', (e) => { if (startX != null) set(from + (e.clientX - startX) * 0.7); });
  const release = () => {
    if (startX == null) return;
    startX = null;
    card.classList.remove('drag');
    set(Math.round(tilt / 360) * 360);
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
}

function thump() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator(), gain = ac.createGain(), t = ac.currentTime;
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.2);
    osc.onended = () => ac.close();
  } catch { /* بدون صوت */ }
}

export function showCard(img, blob, url) {
  if (!card) build(img);
  card.querySelector('.card3d-seal')?.remove();
  if (reduce || !blob.seal) { img.src = url; return; }
  const baseUrl = URL.createObjectURL(blob.base), sealUrl = URL.createObjectURL(blob.seal);
  const seal = new Image();
  seal.className = 'card3d-seal';
  seal.alt = '';
  seal.src = sealUrl;
  img.src = baseUrl;
  img.parentElement.append(seal);
  // بعد ما ينزل الختم ترجع الصورة الكاملة، عشان الحفظ بالضغط المطول يطلع معاه الختم
  seal.addEventListener('animationend', async () => {
    thump();
    navigator.vibrate?.(35);
    if (seal.isConnected) img.src = url;
    await img.decode().catch(() => {});
    seal.remove();
    URL.revokeObjectURL(baseUrl);
    URL.revokeObjectURL(sealUrl);
  }, { once: true });
}
