import { SB } from '/shared/config.js';

const vKey = 'helm-visitor';
let visitor = localStorage.getItem(vKey);
if (!visitor) {
  visitor = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  try { localStorage.setItem(vKey, visitor); } catch {}
}

// نرسل الحدث لجدول events عبر REST API (المفتاح العام فقط، بصلاحية ادخال فقط)
export function sendEvent(type, data = {}) {
  const d = {};
  if (data.target) d.target = String(data.target).slice(0, 40);
  if (data.track) d.grade = String(data.track).slice(0, 8);
  if (data.study) d.study = String(data.study).slice(0, 10);
  if (type === 'calc') {
    if (typeof data.percent === 'number') d.percent = Math.round(data.percent * 10) / 10;
    if (typeof data.gpa === 'number') d.gpa = Math.round(data.gpa * 100) / 100;
    if (data.letter) d.letter = String(data.letter).slice(0, 6);
    if (data.scores && typeof data.scores === 'object') {
      const sc = {};
      for (const [k, v] of Object.entries(data.scores)) {
        const n = Number(v);
        if (Number.isFinite(n)) sc[String(k).slice(0, 16)] = Math.round(n * 10) / 10;
      }
      d.scores = sc;
    }
  }
  fetch(`${SB.url}/rest/v1/events`, {
    method: 'POST',
    headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ visitor, type, data: d }),
    keepalive: true,
  }).catch(() => {});
}
