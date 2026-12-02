// منطق الطلبات: نفس الكود يشتغل على Vercel وعلى السيرفر المحلي (server.js)
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { TRACKS, activeSubjects, computeResult } from '../public/shared/config.js';
import * as db from './db.js';

const SESSION_MS = 12 * 3600 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 8;

function json(res, status, obj, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(obj));
}

async function readJson(req, limit = 16 * 1024) {
  if (req.body !== undefined) {
    if (typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)) return req.body;
    const text = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
    if (text.length > limit) throw new Error('too large');
    return JSON.parse(text || '{}');
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('too large');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const clientIp = (req) =>
  String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

// حد بسيط للطلبات لكل IP داخل نفس النسخة
const buckets = new Map();
function limited(ip, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || now > b.reset) {
    if (buckets.size > 5000) buckets.clear();
    buckets.set(ip, { n: 1, reset: now + windowMs });
    return false;
  }
  return ++b.n > max;
}

const validVisitor = (v) => typeof v === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(v);

// ===== /api/track/:kind =====
export async function trackHandler(req, res, kind) {
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  if (limited(clientIp(req), 120, 60_000)) return json(res, 429, { ok: false });
  let body;
  try { body = await readJson(req); } catch { return json(res, 400, { ok: false }); }
  if (!validVisitor(body.visitor)) return json(res, 400, { ok: false });

  try {
    await db.ready();
    if (kind === 'visit') {
      await db.recordVisit(body.visitor);
    } else if (kind === 'click') {
      if (!Object.hasOwn(db.CLICK_LABELS, body.target)) return json(res, 400, { ok: false });
      await db.recordClick(body.visitor, body.target);
    } else if (kind === 'calc') {
      const { track, study, scores } = body;
      if (!Object.hasOwn(TRACKS, track) || !['morning', 'evening'].includes(study) || typeof scores !== 'object' || !scores) {
        return json(res, 400, { ok: false });
      }
      const subjects = activeSubjects(track.slice(0, 2), track.slice(2), study);
      const clean = {};
      for (const s of subjects) {
        const v = scores[s.key];
        if (typeof v === 'number' && v >= 0 && v <= 100) clean[s.key] = Math.round(v * 100) / 100;
      }
      // نحسب النتيجة بالسيرفر من جديد، وما نسجل إلا لما تكتمل كل المواد
      const r = computeResult(subjects, clean);
      if (!r || r.filled !== subjects.length) return json(res, 400, { ok: false });
      await db.recordCalc(body.visitor, {
        track, study, percent: r.percent, gpa: r.gpa, letter: r.letter,
        scores: subjects.map((s) => ({ key: s.key, name: s.name, score: clean[s.key] })),
      });
    } else {
      return json(res, 404, { ok: false });
    }
  } catch (e) {
    console.error('track error:', e.message);
    return json(res, 500, { ok: false });
  }
  json(res, 200, { ok: true });
}

// ===== /admin-panel/api/:action =====
const SALT = randomBytes(16);
let passHash = null;
const hash = (p) => scryptSync(p, SALT, 32);

function cookies(req) {
  return Object.fromEntries(
    String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0])
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]),
  );
}
function sessionCookie(req, token, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL ? '; Secure' : '';
  return `helm_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}
// اللوحة مفتوحة بدون كلمة مرور (طلب صاحب الموقع).
// عشان ترجع كلمة المرور: خل ADMIN_LOGIN_REQUIRED = true
const ADMIN_LOGIN_REQUIRED = false;

async function isAdmin(req) {
  if (!ADMIN_LOGIN_REQUIRED) return true;
  const t = cookies(req).helm_admin;
  return !!t && (await db.sessionValid(t));
}

export async function adminHandler(req, res, action) {
  try {
    await db.ready();
  } catch (e) {
    console.error('db error:', e.message);
    return json(res, 503, { ok: false, error: 'ما قدرت أتصل بقاعدة البيانات. تأكد من DATABASE_URL' });
  }

  if (action === 'login' && req.method === 'POST') {
    const user = process.env.ADMIN_USER || 'admin';
    const pass = process.env.ADMIN_PASSWORD;
    if (!pass) return json(res, 503, { ok: false, error: 'لازم تحط ADMIN_PASSWORD في إعدادات الاستضافة' });
    const ip = clientIp(req);
    if ((await db.failedLogins(ip, LOGIN_WINDOW_MS)) >= LOGIN_MAX_FAILS) {
      return json(res, 429, { ok: false, error: 'محاولات كثيرة، جرّب بعد ربع ساعة' });
    }
    let body;
    try { body = await readJson(req, 2048); } catch { return json(res, 400, { ok: false }); }
    passHash ||= hash(pass);
    const userOk = typeof body.user === 'string' && body.user === user;
    const passOk = typeof body.pass === 'string' && timingSafeEqual(hash(body.pass), passHash);
    if (!userOk || !passOk) {
      await db.addFailedLogin(ip);
      return json(res, 401, { ok: false, error: 'اسم المستخدم أو كلمة المرور غلط' });
    }
    await db.clearFailedLogins(ip);
    const token = randomBytes(32).toString('base64url');
    await db.createSession(token, Date.now() + SESSION_MS);
    return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, token, SESSION_MS / 1000) });
  }

  if (action === 'logout' && req.method === 'POST') {
    const t = cookies(req).helm_admin;
    if (t) await db.deleteSession(t);
    return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
  }

  if ((action === 'stats' || action === 'export') && req.method === 'GET') {
    if (!(await isAdmin(req))) return json(res, 401, { ok: false });
    const s = await db.stats();
    if (action === 'stats') return json(res, 200, { ok: true, stats: s });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="helm-algad-report-${db.kwDay()}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.end(db.csvFromStats(s));
  }

  json(res, 404, { ok: false });
}
