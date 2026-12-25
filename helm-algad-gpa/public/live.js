import { SB } from '/shared/config.js';

const vKey = 'helm-visitor';
let visitor = localStorage.getItem(vKey);
if (!visitor) {
  visitor = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  try { localStorage.setItem(vKey, visitor); } catch {}
}

// نرسل الحدث لجدول events عبر REST API (المفتاح العام فقط، بصلاحية إدخال فقط)
export function sendEvent(type, data = {}) {
  const small = {};
  if (data.target) small.target = String(data.target).slice(0, 40);
  if (data.track) small.grade = String(data.track).slice(0, 8);
  if (data.grade) small.grade = String(data.grade).slice(0, 8);
  if (data.study) small.study = String(data.study).slice(0, 10);
  if (data.letter) small.letter = String(data.letter).slice(0, 4);
  fetch(`${SB.url}/rest/v1/events`, {
    method: 'POST',
    headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ visitor, type, data: small }),
    keepalive: true,
  }).catch(() => {});
}
