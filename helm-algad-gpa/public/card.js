// بطاقة نتيجة بحجم الستوري (1080×1920) بألوان حلم الغد
import { gradeFor } from '/shared/config.js';

const C = {
  purple: '#35185f', purple2: '#4b2a86', salmon: '#ef8b6c', salmon2: '#f6a98d',
  green: '#4caa52', ink: '#2a1747', muted: '#7a6a93', line: '#e7dcf6',
};
const TITLE = "'Lalezar', 'Tajawal', sans-serif";
const BODY = "'Tajawal', sans-serif";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const fmt = (n) => (Math.round(n * 100) / 100).toString();

function fitText(ctx, text, maxW, size, family, weight = '') {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${family}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 16);
}

export async function drawResultCard({ trackLabel, study, result, subjects, scores, contact }) {
  try {
    await Promise.all([
      document.fonts.load(`80px ${TITLE}`, 'حلم'),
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

  // الخلفية
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f4ecfd');
  bg.addColorStop(0.6, '#faf2f7');
  bg.addColorStop(1, '#fdeee6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // الدائرة البنفسجية بالزاوية (من هوية حلم الغد)
  ctx.fillStyle = C.salmon2;
  ctx.beginPath(); ctx.arc(W + 20, -20, 250, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.purple2;
  ctx.beginPath(); ctx.arc(W + 20, -20, 225, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(239,139,108,.18)';
  ctx.beginPath(); ctx.arc(-60, H - 120, 220, 0, Math.PI * 2); ctx.fill();

  // العنوان
  ctx.fillStyle = C.purple2;
  ctx.font = `800 40px ${BODY}`;
  ctx.fillText('✦ حلم الغد', W / 2, 150);
  ctx.font = `110px ${TITLE}`;
  ctx.fillStyle = C.purple;
  const t1 = 'نتيجتي ', t2 = 'هذا الفصل';
  const w1 = ctx.measureText(t1).width, w2 = ctx.measureText(t2).width;
  ctx.textAlign = 'right';
  ctx.fillText(t1, W / 2 + (w1 + w2) / 2, 255);
  ctx.fillStyle = C.salmon;
  ctx.fillText(t2, W / 2 + (w1 + w2) / 2 - w1, 255);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.ink;
  ctx.font = `700 42px ${BODY}`;
  ctx.fillText(`${trackLabel} · ${study === 'evening' ? 'مسائي ومنازل' : 'صباحي'}`, W / 2, 345);

  // الحلقة
  const cx = W / 2, cy = 610, r = 190;
  ctx.lineCap = 'round';
  ctx.lineWidth = 38;
  ctx.strokeStyle = '#ece2f8';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  const ringColor = result.percent >= 90 ? C.green : result.percent >= 70 ? C.salmon : result.percent >= 50 ? '#e0a03a' : '#d94848';
  ctx.strokeStyle = ringColor;
  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * result.percent) / 100); ctx.stroke();
  ctx.fillStyle = C.purple;
  ctx.direction = 'ltr';
  ctx.font = `120px ${TITLE}`;
  ctx.fillText(`${fmt(result.percent)}%`, cx, cy - 8);
  ctx.direction = 'rtl';
  ctx.fillStyle = C.muted;
  ctx.font = `700 36px ${BODY}`;
  ctx.fillText('النسبة الموزونة', cx, cy + 92);

  // الإحصائيات
  const boxes = [
    { k: 'المعدل (GPA)', v: result.gpa.toFixed(2), s: 'من 4.00' },
    { k: 'التقدير', v: result.letter, s: gradeFor(result.percent).label },
    { k: 'المجموع', v: fmt(result.total), s: `من ${result.maxTotal}` },
  ];
  const bw = 290, bh = 200, gap = 30, by = 870;
  boxes.forEach((b, i) => {
    const x = W - 80 - bw - i * (bw + gap);
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x, by, bw, bh, 34); ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = `700 32px ${BODY}`;
    ctx.fillText(b.k, x + bw / 2, by + 46);
    ctx.fillStyle = C.purple; ctx.direction = 'ltr'; ctx.font = `800 70px ${BODY}`;
    ctx.fillText(b.v, x + bw / 2, by + 112);
    ctx.direction = 'rtl'; ctx.fillStyle = C.muted;
    fitText(ctx, b.s, bw - 30, 28, BODY, '700');
    ctx.fillText(b.s, x + bw / 2, by + 168);
  });

  // جدول المواد (عمودين)
  const filled = subjects.filter((s) => scores[s.key] != null);
  const perCol = Math.ceil(filled.length / 2);
  const listTop = 1120;
  const rowH = Math.min(72, 470 / Math.max(perCol, 1));
  const listBottom = listTop + 50 + rowH * perCol;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  roundRect(ctx, 80, listTop, W - 160, listBottom - listTop, 36); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 4; ctx.stroke();
  const colW = (W - 220) / 2;
  filled.forEach((s, i) => {
    const col = i < perCol ? 0 : 1;
    const row = i % perCol;
    const xr = W - 110 - col * (colW + 50);
    const y = listTop + 25 + rowH * row + rowH / 2;
    const v = scores[s.key];
    ctx.textAlign = 'right';
    ctx.fillStyle = C.ink;
    const name = s.name.replace(/\s*\(.*\)/, '');
    fitText(ctx, name, colW - 170, 32, BODY, '700');
    ctx.fillText(name, xr, y);
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillStyle = v < 50 ? '#d94848' : C.purple;
    ctx.font = `800 32px ${BODY}`;
    ctx.fillText(`${fmt(v)}  ${gradeFor(v).letter}`, xr - colW + 10, y);
    ctx.direction = 'rtl';
  });
  ctx.textAlign = 'center';

  // التذييل
  ctx.fillStyle = C.purple;
  const fy = Math.min(1690, listBottom + 60);
  roundRect(ctx, 80, fy, W - 160, 150, 40); ctx.fill();
  ctx.strokeStyle = C.salmon2; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = C.salmon2;
  ctx.font = `56px ${TITLE}`;
  ctx.fillText('احسب معدلك مع حلم الغد', W / 2, fy + 55);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 34px ${BODY}`;
  ctx.fillText(`واتساب ${contact.phone} · Instagram: ${contact.instagram}`, W / 2, fy + 110);

  return new Promise((res) => cv.toBlob(res, 'image/png'));
}
