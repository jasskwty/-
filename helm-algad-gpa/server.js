// سيرفر محلي للتجربة فقط. يقلّد Vercel: نفس الملفات ونفس المسارات والهيدرز اللي في vercel.json
// على Vercel هذا الملف ما يشتغل، والطلبات تروح للدوال اللي في api/
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackHandler, adminHandler, ownerHandler } from './lib/handlers.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json',
};

function applyHeaders(res, path) {
  for (const rule of vercel.headers) {
    const re = new RegExp('^' + rule.source.replace(/\(\.\*\)/g, '.*') + '$');  // يدعم (a|b) كما هو
    if (re.test(path)) for (const h of rule.headers) res.setHeader(h.key, h.value);
  }
}

async function serveStatic(res, path) {
  let rel = decodeURIComponent(path);
  if (rel.endsWith('/')) rel += 'index.html';
  let file = normalize(join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.statusCode = 404; return res.end('Not found'); }
  try {
    let data;
    try { data = await readFile(file); } catch { file = join(file, 'index.html'); data = await readFile(file); }
    res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not found');
  }
}

http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    applyHeaders(res, pathname);
    let m;
    if ((m = pathname.match(/^\/api\/track\/([^/]+)$/))) return await trackHandler(req, res, m[1]);
    if ((m = pathname.match(/^\/(?:admin-panel\/api|api\/admin)\/([^/]+)$/))) return await adminHandler(req, res, m[1]);
    if ((m = pathname.match(/^\/(?:owner\/api|api\/owner)\/([^/]+)$/))) return await ownerHandler(req, res, m[1]);
    return await serveStatic(res, pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) { res.statusCode = 500; res.end('Server error'); }
  }
}).listen(PORT, () => {
  console.log(`حاسبة حلم الغد (تجربة محلية): http://localhost:${PORT}`);
  console.log(`لوحة التحكم: http://localhost:${PORT}/admin-panel/`);
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) console.warn('⚠️  DATABASE_URL غير محدد، الإحصائيات ولوحة التحكم ما راح تشتغل');
});
