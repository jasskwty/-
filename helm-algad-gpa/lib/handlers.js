// منطق الطلبات: نفس الكود يشتغل على Vercel وعلى السيرفر المحلي (server.js)
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { TRACKS, activeSubjects, computeResult, scaleFor } from '../public/shared/config.js';
import * as db from './db.js';

// الجهاز يظل مسجل دخول سنة كاملة، إلا إذا ضغطت «خروج»
const SESSION_MS = 365 * 24 * 3600 * 1000;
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

// المرحلة من الرابط: ?stage=mid|high (الافتراضي الكل) — يشتغل على Vercel والسيرفر المحلي
function stageOf(req) {
  let v = req.query?.stage;
  if (v == null) { try { v = new URL(req.url, 'http://x').searchParams.get('stage'); } catch {} }
  return v === 'mid' || v === 'high' ? v : 'all';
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

  // الأحداث اللي انحفظت بجهاز الطالب وقت ما كانت القاعدة واقفة تنرسل بوقتها الأصلي (آخر 40 يوم بس)
  const now = Date.now();
  const ts = Number.isFinite(body.ts) && body.ts <= now && body.ts > now - 40 * 86400_000 ? Math.floor(body.ts) : now;
  try {
    await db.ready();
    if (kind === 'visit') {
      await db.recordVisit(body.visitor, ts, deviceType(req.headers['user-agent']));
    } else if (kind === 'click') {
      if (!Object.hasOwn(db.CLICK_LABELS, body.target)) return json(res, 400, { ok: false });
      await db.recordClick(body.visitor, body.target, ts);
    } else if (kind === 'calc') {
      const { track, study, scores } = body;
      if (!Object.hasOwn(TRACKS, track) || !['morning', 'evening'].includes(study) || typeof scores !== 'object' || !scores) {
        return json(res, 400, { ok: false });
      }
      const subjects = TRACKS[track].subjects.filter((s) => !(study === 'evening' && s.morningOnly));
      const clean = {};
      for (const s of subjects) {
        const v = scores[s.key];
        if (typeof v === 'number' && v >= 0 && v <= 100) clean[s.key] = Math.round(v * 100) / 100;
      }
      // نحسب النتيجة بالسيرفر من جديد، وما نسجل إلا لما تكتمل كل المواد
      const r = computeResult(subjects, clean, scaleFor(track));
      if (!r || r.filled !== subjects.length) return json(res, 400, { ok: false });
      await db.recordCalc(body.visitor, {
        track, study, percent: r.percent, gpa: r.gpa, letter: r.letter,
        scores: subjects.map((s) => ({ key: s.key, name: s.name, score: clean[s.key] })),
      }, ts);
    } else {
      return json(res, 404, { ok: false });
    }
  } catch (e) {
    console.error('track error:', e.message);
    return json(res, 500, { ok: false });
  }
  json(res, 200, { ok: true });
}

// ===== اللوحتين: الشباب (/admin-panel) والمالك (/owner) =====
// بصمات SHA-256 لكلمات المرور، مو كلمات المرور نفسها، وما يقدر أحد يرجع منها لكلمة المرور.
// عشان تغيّر وحدة: printf '%s' 'كلمة-جديدة' | sha256sum
const ROLES = {
  admin: { user: 'admin', sha256: '44d7097200c72639c21ef483ac415e9dc51c05a935f5350d3a6b25df5775a5d2', cookie: 'helm_admin' },
  owner: { user: 'owner', sha256: 'ebd2342340dc266b1635ea73cd2577364a9fe8a76f8c7d3a41f10268eeaf56b7', cookie: 'helm_owner' },
};
// توقيع الجلسة عشان الدخول ما يعلّق إذا القاعدة بطيئة
const SIGN_KEY = process.env.SESSION_SECRET || ROLES.owner.sha256 + ROLES.admin.sha256;
const sig = (v) => createHmac('sha256', SIGN_KEY).update(v).digest('base64url');
function makeToken(role, exp) { const v = `${role}.${exp}.${randomBytes(12).toString('base64url')}`; return `${v}.${sig(v)}`; }
function verifyToken(t) {
  const i = t.lastIndexOf('.'); if (i < 0) return null;
  const v = t.slice(0, i), s = t.slice(i + 1);
  const a = Buffer.from(sig(v)), b = Buffer.from(s);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [role, exp] = v.split('.');
  return Number(exp) > Date.now() ? role : null;
}
// ننطر الوعد شوي بس، وإذا تأخر نكمل بدونه
const soon = (p, ms, fallback) => Promise.race([Promise.resolve(p).catch(() => fallback), new Promise((r) => setTimeout(() => r(fallback), ms))]);
const sha256 = (p) => createHash('sha256').update(p, 'utf8').digest();

// نوع الجهاز من المتصفح (بدون أي معلومة شخصية)
export function deviceOf(ua = '') {
  ua = String(ua);
  if (/bot|crawl|spider|preview/i.test(ua)) return 'Bot';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'جهاز آخر';
  const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox'
    : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}
const deviceType = (ua) => deviceOf(ua).split(' · ')[0];

function cookies(req) {
  return Object.fromEntries(
    String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0])
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]),
  );
}
function sessionCookie(req, name, token, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL ? '; Secure' : '';
  return `${name}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}
async function hasRole(req, role) {
  const t = cookies(req)[ROLES[role].cookie];
  if (!t) return false;
  return verifyToken(t) === role;
}

function sendCsv(res, name, body) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${db.kwDay()}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

async function login(req, res, role) {
  const cfg = ROLES[role];
  const ip = clientIp(req);
  const device = deviceOf(req.headers['user-agent']);
  if ((await db.failedLogins(ip, LOGIN_WINDOW_MS)) >= LOGIN_MAX_FAILS) {
    return json(res, 429, { ok: false, error: 'محاولات كثيرة، جرّب بعد ربع ساعة' });
  }
  let body;
  try { body = await readJson(req, 2048); } catch { return json(res, 400, { ok: false }); }
  const user = typeof body.user === 'string' ? body.user.trim().slice(0, 40) : '';
  const userOk = user === cfg.user;
  const passOk = typeof body.pass === 'string' && timingSafeEqual(sha256(body.pass.trim()), Buffer.from(cfg.sha256, 'hex'));
  if (!userOk || !passOk) {
    await db.addFailedLogin(ip);
    db.logAdminEventDetached({ role, action: 'login', ok: false, ip, device, detail: `اسم المستخدم: ${user || '—'}` });
    return json(res, 401, { ok: false, error: 'اسم المستخدم أو كلمة المرور غلط' });
  }
  db.clearFailedLoginsDetached(ip);
  const token = makeToken(role, Date.now() + SESSION_MS);
  db.logAdminEventDetached({ role, action: 'login', ip, device });
  return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, cfg.cookie, token, SESSION_MS / 1000) });
}

async function logout(req, res, role) {
  const t = cookies(req)[ROLES[role].cookie];
  if (t) {
    if ((await db.sessionRole(t)) === role) db.logAdminEventDetached({ role, action: 'logout', ip: clientIp(req), device: deviceOf(req.headers['user-agent']) });
    await db.deleteSession(t);
  }
  return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, ROLES[role].cookie, '', 0) });
}

// سبب مختصر للخطأ بدون أي تفاصيل سرية (يساعد نعرف وين المشكلة)
function dbReason(e) {
  const m = `${e.code || ''} ${e.message || ''}`.toLowerCase();
  if (m.includes('not set')) return 'no_url';
  if (m.includes('quota') || m.includes('compute time') || m.includes('exceeded')) return 'quota_exceeded';
  if (m.includes('disabled') || m.includes('suspend')) return 'endpoint_disabled';
  if (m.includes('password') || m.includes('28p01') || m.includes('auth')) return 'bad_password';
  if (m.includes('does not exist') || m.includes('not found') || m.includes('enotfound')) return 'db_not_found';
  if (m.includes('timeout') || m.includes('timed out') || m.includes('econnrefused') || m.includes('connect')) return 'cannot_connect';
  if (m.includes('size') || m.includes('disk') || m.includes('53100')) return 'storage_full';
  return 'other:' + (e.code || 'unknown');
}

async function dbReady(res) {
  try {
    await db.ready();
    return true;
  } catch (e) {
    console.error('db error:', e.message);
    json(res, 503, { ok: false, error: 'ما قدرت أتصل بقاعدة البيانات. تأكد من DATABASE_URL', reason: dbReason(e) });
    return false;
  }
}

// /admin-panel/api/:action  (لوحة الشباب، وكل شي يسوونه ينسجل للمالك)
export async function adminHandler(req, res, action) {
  if (!(await dbReady(res))) return;
  if (action === 'login' && req.method === 'POST') return login(req, res, 'admin');
  if (action === 'logout' && req.method === 'POST') return logout(req, res, 'admin');

  if ((action === 'stats' || action === 'export') && req.method === 'GET') {
    if (!(await hasRole(req, 'admin'))) return json(res, 401, { ok: false });
    const stage = stageOf(req);
    const s = await db.stats({ stage });
    const ev = { role: 'admin', ip: clientIp(req), device: deviceOf(req.headers['user-agent']) };
    if (action === 'export') {
      db.logAdminEventDetached({ ...ev, action: 'export' });
      return sendCsv(res, 'helm-algad-report', db.csvFromStats(s));
    }
    // التحديث التلقائي كل دقيقة ما ينسجل، بس الفتح والتحديث باليد
    if (req.headers['x-auto-refresh'] !== '1') db.logAdminEventDetached({ ...ev, action: 'view' });
    return json(res, 200, { ok: true, stats: s });
  }
  json(res, 404, { ok: false });
}

// /owner/api/:action  (لوحة المالك)
export async function ownerHandler(req, res, action) {
  if (!(await dbReady(res))) return;
  if (action === 'login' && req.method === 'POST') return login(req, res, 'owner');
  if (action === 'logout' && req.method === 'POST') return logout(req, res, 'owner');
  if (!(await hasRole(req, 'owner'))) return json(res, 401, { ok: false });

  if (action === 'stats' && req.method === 'GET') return json(res, 200, { ok: true, stats: await db.ownerStats({ stage: stageOf(req) }) });
  if (action === 'export' && req.method === 'GET') return sendCsv(res, 'helm-algad-owner', db.ownerCsv(await db.ownerStats({ stage: stageOf(req) })));
  if (action === 'kick-team' && req.method === 'POST') {
    const n = await db.revokeSessions('admin');
    db.logAdminEventDetached({ role: 'owner', action: 'kick-team', ip: clientIp(req), device: deviceOf(req.headers['user-agent']), detail: `${n} جهاز` });
    return json(res, 200, { ok: true, removed: n });
  }
  json(res, 404, { ok: false });
}

export { deviceType };

// حماية: إذا الطلب علّق أكثر من 9 ثواني نرد بخطأ ونجدد اتصال القاعدة، بدل ما تعلّق اللوحة
export function guarded(fn) {
  return async (req, res, ...rest) => {
    let timer;
    const timeout = new Promise((r) => { timer = setTimeout(() => r('timeout'), 9000); });
    const out = await Promise.race([fn(req, res, ...rest).then(() => 'done', (e) => { console.error(e); return 'error'; }), timeout]);
    clearTimeout(timer);
    if (out !== 'done') {
      db.resetSql();
      if (!res.headersSent) json(res, 503, { ok: false, error: 'السيرفر مشغول، جرّب مرة ثانية' });
    }
  };
}
