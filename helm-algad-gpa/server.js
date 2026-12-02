import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, recordVisit, recordClick, recordCalc, stats, csvReport, CLICK_LABELS } from './db.js';
import { TRACKS, activeSubjects, computeResult } from './shared/config.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PATH = (process.env.ADMIN_PATH || '/admin-panel').replace(/\/$/, '');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
let adminPass = process.env.ADMIN_PASSWORD;
if (!adminPass) {
  adminPass = randomBytes(9).toString('base64url');
  console.warn(`⚠️  ADMIN_PASSWORD غير محدد. كلمة مرور مؤقتة لهذا التشغيل فقط: ${adminPass}`);
}
const SALT = randomBytes(16);
const PASS_HASH = scryptSync(adminPass, SALT, 32);
const SESSION_MS = 12 * 3600 * 1000;

const db = openDb(process.env.DB_FILE || join(ROOT, 'data', 'helm.db'));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}
const json = (res, status, obj, headers = {}) => send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });

async function serveFile(res, base, rel, extra = {}) {
  const file = normalize(join(base, rel));
  if (!file.startsWith(base)) return send(res, 404, 'Not found');
  try {
    const data = await readFile(file);
    send(res, 200, data, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...extra });
  } catch {
    send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
  }
}

function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

// حد بسيط للطلبات لكل IP (في الذاكرة فقط، ما ينحفظ)
const buckets = new Map();
function limited(ip, key, max, windowMs) {
  const k = `${key}:${ip}`;
  const now = Date.now();
  const b = buckets.get(k);
  if (!b || now > b.reset) { buckets.set(k, { n: 1, reset: now + windowMs }); return false; }
  return ++b.n > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k);
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(now);
}, 60_000).unref();

const clientIp = (req) => (process.env.TRUST_PROXY ? req.headers['x-forwarded-for']?.split(',')[0].trim() : null) || req.socket.remoteAddress;
const validVisitor = (v) => typeof v === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(v);

function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}
function isAdmin(req) {
  const t = cookies(req).helm_admin;
  if (!t) return false;
  const row = db.prepare('SELECT expires FROM sessions WHERE token = ?').get(t);
  return !!row && row.expires > Date.now();
}
function sessionCookie(req, token, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted ? '; Secure' : '';
  return `helm_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

// ===== واجهات الطلاب (تسجيل مجهول الهوية) =====
async function handleTrack(req, res, kind) {
  if (limited(clientIp(req), 'track', 120, 60_000)) return json(res, 429, { ok: false });
  let body;
  try { body = await readBody(req); } catch { return json(res, 400, { ok: false }); }
  if (!validVisitor(body.visitor)) return json(res, 400, { ok: false });

  if (kind === 'visit') {
    recordVisit(db, body.visitor);
  } else if (kind === 'click') {
    if (!Object.hasOwn(CLICK_LABELS, body.target)) return json(res, 400, { ok: false });
    recordClick(db, body.visitor, body.target);
  } else if (kind === 'calc') {
    const { track, study, scores } = body;
    if (!Object.hasOwn(TRACKS, track) || !['morning', 'evening'].includes(study) || typeof scores !== 'object' || !scores) return json(res, 400, { ok: false });
    const grade = track.slice(0, 2);
    const subjects = activeSubjects(grade, track.slice(2), study);
    const clean = {};
    for (const s of subjects) {
      const v = scores[s.key];
      if (typeof v === 'number' && v >= 0 && v <= 100) clean[s.key] = Math.round(v * 100) / 100;
    }
    // نحسب النتيجة بالسيرفر من جديد، وما نسجل إلا لما تكتمل كل المواد
    const r = computeResult(subjects, clean);
    if (!r || r.filled !== subjects.length) return json(res, 400, { ok: false });
    recordCalc(db, body.visitor, {
      track, study, percent: r.percent, gpa: r.gpa, letter: r.letter,
      scores: subjects.map((s) => ({ key: s.key, name: s.name, score: clean[s.key] })),
    });
  }
  json(res, 200, { ok: true });
}

// ===== لوحة التحكم =====
async function handleLogin(req, res) {
  if (limited(clientIp(req), 'login', 8, 15 * 60_000)) return json(res, 429, { ok: false, error: 'محاولات كثيرة، جرّب بعد ربع ساعة' });
  let body;
  try { body = await readBody(req, 2048); } catch { return json(res, 400, { ok: false }); }
  const userOk = typeof body.user === 'string' && body.user === ADMIN_USER;
  const passOk = typeof body.pass === 'string' && timingSafeEqual(scryptSync(body.pass, SALT, 32), PASS_HASH);
  if (!userOk || !passOk) return json(res, 401, { ok: false, error: 'اسم المستخدم أو كلمة المرور غلط' });
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token, expires) VALUES (?, ?)').run(token, Date.now() + SESSION_MS);
  json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, token, SESSION_MS / 1000) });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const m = req.method;

    if (m === 'POST' && p === '/api/track/visit') return handleTrack(req, res, 'visit');
    if (m === 'POST' && p === '/api/track/click') return handleTrack(req, res, 'click');
    if (m === 'POST' && p === '/api/track/calc') return handleTrack(req, res, 'calc');

    // مسارات الإدارة (مخفية: ما فيه أي رابط لها من صفحة الطلاب)
    if (p === ADMIN_PATH) return send(res, 301, '', { Location: ADMIN_PATH + '/' });
    if (p === ADMIN_PATH + '/') {
      return serveFile(res, join(ROOT, 'admin'), 'index.html', { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    }
    if (p.startsWith(ADMIN_PATH + '/assets/')) {
      return serveFile(res, join(ROOT, 'admin'), p.slice((ADMIN_PATH + '/assets/').length), { 'X-Robots-Tag': 'noindex' });
    }
    if (p === ADMIN_PATH + '/api/login' && m === 'POST') return handleLogin(req, res);
    if (p === ADMIN_PATH + '/api/logout' && m === 'POST') {
      const t = cookies(req).helm_admin;
      if (t) db.prepare('DELETE FROM sessions WHERE token = ?').run(t);
      return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
    }
    if (p === ADMIN_PATH + '/api/stats' && m === 'GET') {
      if (!isAdmin(req)) return json(res, 401, { ok: false });
      return json(res, 200, { ok: true, stats: stats(db) });
    }
    if (p === ADMIN_PATH + '/api/export.csv' && m === 'GET') {
      if (!isAdmin(req)) return json(res, 401, { ok: false });
      return send(res, 200, csvReport(db), {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="helm-algad-report-${new Date().toISOString().slice(0, 10)}.csv"`,
        'Cache-Control': 'no-store',
      });
    }

    if (m !== 'GET' && m !== 'HEAD') return send(res, 405, 'Method not allowed');
    if (p.startsWith('/shared/')) return serveFile(res, join(ROOT, 'shared'), p.slice('/shared/'.length));
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nAllow: /\n', { 'Content-Type': 'text/plain' });
    return serveFile(res, join(ROOT, 'public'), p === '/' ? 'index.html' : p.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Server error');
  }
});

server.listen(PORT, () => {
  console.log(`حاسبة حلم الغد شغالة على http://localhost:${PORT}`);
  console.log(`لوحة التحكم: http://localhost:${PORT}${ADMIN_PATH}  (المستخدم: ${ADMIN_USER})`);
});
