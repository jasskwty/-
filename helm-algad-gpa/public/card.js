// بطاقة نتيجة بحجم الستوري (1080×1920). الاسم والألوان من BRAND في config.js
import { gradeFor, BRAND } from '/shared/config.js';

const C = BRAND.card;
const TITLE = BRAND.fonts.title;
const BODY = BRAND.fonts.body;
const TW = BRAND.fonts.titleWeight || ''; // سماكة خط العناوين (Lalezar ما يحتاج)

const fmt = (n) => (Math.round(n * 100) / 100).toString();

function fitText(ctx, text, maxW, size, family, weight = '') {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${family}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 16);
}

const SHEET = 1160;
const SEAL = { x: 70, y: 1030, size: 280 };

function drawStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, d = i % 2 ? r * 0.3 : r;
    ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
  }
  ctx.fill();
}

function wavyRing(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i <= 1400; i++) {
    const t = (i / 1400) * Math.PI * 2, r = radius(t);
    ctx.lineTo(x + r * Math.cos(t), y + r * Math.sin(t));
  }
  ctx.stroke();
}

// نقشة ثابتة لنفس الدرجات، وتتغير مع أي درجة تتغير
function drawPattern(ctx, x, y, size, scores, color) {
  let h = 2166136261;
  for (const s of scores) h = Math.imul(h ^ Math.round(s * 100), 16777619) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n1 = 7 + Math.floor(next() * 14);
  const n2 = n1 * 2 + Math.floor(next() * 7) - 3;
  const a = 0.07 + next() * 0.055, b = 0.02 + next() * 0.04;
  const lines = 7 + Math.floor(next() * 6);
  const R = 0.98 - a - b;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.9;
  for (let i = 0; i < lines; i++) {
    const p = (i / lines) * Math.PI * 2;
    wavyRing(ctx, x, y, (t) => size * (R + a * Math.cos(n1 * t + p) + b * Math.cos(n2 * t - p)));
  }
}

function drawSeal(result) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SEAL.size;
  const ctx = cv.getContext('2d');
  ctx.translate(SEAL.size / 2, SEAL.size / 2);
  ctx.rotate(-0.23);
  ctx.fillStyle = C.accent;
  ctx.beginPath(); ctx.arc(0, 0, 134, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.title;
  for (const [r, w] of [[120, 4], [92, 2.5]]) {
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineWidth = 1.6;
  for (const p of [0, 2.094, 4.189]) wavyRing(ctx, 0, 0, (t) => 106 + 6 * Math.cos(28 * t + p));
  ctx.fillStyle = C.title;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  ctx.font = `800 84px ${BODY}`;
  ctx.fillText(result.letter, 0, -16);
  ctx.direction = 'rtl';
  fitText(ctx, result.label, 138, 42, TITLE, TW);
  ctx.fillText(result.label, 0, 46);
  return cv;
}

export async function drawResultCard({ trackLabel, study, result, subjects, scores }) {
  try {
    await Promise.all([
      document.fonts.load(`${TW} 80px ${TITLE}`, 'حلم'),
      document.fonts.load(`700 40px ${BODY}`, 'حلم'),
      document.fonts.load(`800 40px ${BODY}`, 'حلم'),
    ]);
  } catch { /* نكمل بالخط الافتراضي */ }

  const W = 1080, H = 1920;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const v = subjects.map((s) => scores[s.key]).filter((x) => x != null);

  // الخلفية: فوق غامق للنقشة، وتحت فاتح للدرجات
  ctx.fillStyle = C.title;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fdfaff';
  ctx.fillRect(0, SHEET, W, H - SHEET);

  // العنوان
  const star = BRAND.badge.startsWith('✦');
  const name = BRAND.badge.replace(/^✦\s*/, '');
  ctx.fillStyle = '#fff';
  fitText(ctx, name, 700, 84, TITLE, TW);
  const nw = ctx.measureText(name).width;
  ctx.fillText(name, W / 2 - (star ? 40 : 0), 122);
  if (star) drawStar(ctx, W / 2 - 40 + nw / 2 + 50, 122, 24, C.cornerRing);
  ctx.fillStyle = C.line;
  fitText(ctx, `${trackLabel} · ${study === 'evening' ? 'مسائي ومنازل' : 'صباحي'}`, 860, 38, BODY, '700');
  ctx.fillText(`${trackLabel} · ${study === 'evening' ? 'مسائي ومنازل' : 'صباحي'}`, W / 2, 206);

  // النقشة والنسبة
  drawPattern(ctx, W / 2, 680, 445, v, C.cornerRing);
  ctx.fillStyle = C.line;
  ctx.font = `700 40px ${BODY}`;
  ctx.fillText('نسبتي', W / 2, 574);
  ctx.fillStyle = '#fff';
  ctx.direction = 'ltr';
  fitText(ctx, `${fmt(result.percent)}%`, 540, 176, TITLE, TW);
  ctx.fillText(`${fmt(result.percent)}%`, W / 2, 694);
  ctx.direction = 'rtl';

  // المعدل والمجموع
  ctx.textAlign = 'right';
  [
    { k: 'المعدل من 4.00', v: result.gpa.toFixed(2), x: W - 76 },
    { k: `المجموع من ${result.maxTotal}`, v: fmt(result.total), x: W - 312 },
  ].forEach((b) => {
    ctx.fillStyle = C.muted;
    ctx.font = `700 27px ${BODY}`;
    ctx.fillText(b.k, b.x, SHEET + 42);
    ctx.fillStyle = C.title;
    ctx.font = `${TW} 76px ${TITLE}`;
    ctx.fillText(b.v, b.x, SHEET + 102);
  });

  // المواد (عمودين)
  const filled = subjects.filter((s) => scores[s.key] != null);
  const perCol = Math.ceil(filled.length / 2);
  const colW = 436, rowH = Math.min(54, 380 / perCol);
  filled.forEach((s, i) => {
    const xr = W - 76 - (i < perCol ? 0 : colW + 56);
    const top = 1336 + rowH * (i % perCol);
    const y = top + rowH / 2;
    const score = scores[s.key];
    ctx.fillStyle = C.line;
    ctx.fillRect(xr - colW, top + rowH - 2, colW, 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.ink;
    const label = s.name.replace(/\s*\(.*\)/, '');
    ctx.font = `700 31px ${BODY}`;
    const cut = label.lastIndexOf(' و');
    if (cut > 0 && ctx.measureText(label).width > (colW - 150) * 1.3) {
      ctx.font = `700 24px ${BODY}`;
      ctx.fillText(label.slice(0, cut), xr, y - 13);
      ctx.fillText(label.slice(cut + 1), xr, y + 13);
    } else {
      fitText(ctx, label, colW - 150, 31, BODY, '700');
      ctx.fillText(label, xr, y);
    }
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillStyle = score < 50 ? '#d94848' : C.title;
    ctx.font = `800 32px ${BODY}`;
    ctx.fillText(fmt(score), xr - colW, y);
    ctx.fillStyle = '#b8447e';
    ctx.font = `700 26px ${BODY}`;
    ctx.fillText(gradeFor(score, result.scale).letter, xr - colW + 88, y);
    ctx.direction = 'rtl';
  });

  // التذييل
  ctx.textAlign = 'right';
  ctx.fillStyle = C.title;
  fitText(ctx, BRAND.cardFooter, 560, 50, TITLE, TW);
  ctx.fillText(BRAND.cardFooter, W - 76, 1826);
  ctx.textAlign = 'left';
  ctx.fillStyle = C.muted;
  ctx.font = `700 25px ${BODY}`;
  const contactLines = BRAND.cardContact.split(' · ');
  contactLines.forEach((t, i) => {
    ctx.direction = /^[a-z]/i.test(t) ? 'ltr' : 'rtl';
    ctx.fillText(t, 76, 1826 + (i - (contactLines.length - 1) / 2) * 36);
  });

  const toBlob = (c) => new Promise((res) => c.toBlob(res, 'image/png'));
  const base = await toBlob(cv);
  const sealCv = drawSeal(result);
  ctx.drawImage(sealCv, SEAL.x, SEAL.y);
  const [blob, seal] = await Promise.all([toBlob(cv), toBlob(sealCv)]);
  return Object.assign(blob, { base, seal });
}
