'use strict';
// Shared helpers for Kabshn ops scripts: CSV I/O, money (fils), dates, args, paths.
// Zero dependencies — Node.js core only.

const fs = require('fs');
const path = require('path');

const OPS_DIR = __dirname;
const COMPANY_DIR = path.resolve(__dirname, '..');
const FINANCE_DIR = path.join(COMPANY_DIR, 'finance');

const LEDGER_HEADER = ['date', 'type', 'amount_kwd', 'category', 'description', 'customer_id', 'approved_by', 'receipt_ref'];
const CUSTOMER_HEADER = ['customer_id', 'business_name', 'instagram', 'whatsapp_last4', 'category', 'plan', 'price_kwd',
  'start_date', 'renewal_date', 'status', 'source', 'referred_by', 'notes'];

const LEDGER_TYPES = ['capital', 'expense', 'revenue', 'refund'];
const STATUSES = ['lead', 'trial', 'active', 'churned'];
const PLANS = {
  start: { price: 6, ar: 'بداية', monthly: true },
  growth: { price: 15, ar: 'نمو', monthly: true },
  ramadan: { price: 9, ar: 'حزمة المواسم', monthly: false },
};
const CATEGORIES = {
  abaya: 'عبايات', perfume: 'عطور وبخور', sweets: 'حلويات', food: 'أكل بيتي', beauty: 'تجميل ومكياج',
  accessories: 'إكسسوارات', kids: 'ملابس أطفال', gifts: 'هدايا وتنسيق', cafe: 'كافيه', shop: 'محل صغير', other: 'أخرى',
};
const SOURCES = ['instagram', 'whatsapp', 'referral', 'dm', 'website', 'tiktok', 'snapchat', 'event', 'other'];
const STATUS_AR = { lead: 'مهتم (Lead)', trial: 'تجربة', active: 'نشط', churned: 'ملغي' };
const LAUNCH_DATE = '2026-12-08';
const MARKETING_CATEGORIES = ['marketing', 'ads', 'referral'];
const RENEWAL_DAYS = 30;

// Payment details are NOT hard-coded (public repo). Set env vars locally or edit the placeholder at send time.
const PAYMENT = {
  wamd: process.env.KABSHN_WAMD || '<<رقم ومض>>',
  bank: process.env.KABSHN_IBAN || '<<IBAN / اسم البنك>>',
};

// ---------------------------------------------------------------- CSV
class CsvError extends Error {}

/** RFC-4180 parser. Strict: throws on malformed quoting so a corrupt file is never silently "fixed". */
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let fieldStart = true;
  let afterQuote = false;
  let line = 1;
  const endField = () => { row.push(field); field = ''; fieldStart = true; afterQuote = false; };
  const endRow = () => { endField(); rows.push(row); row = []; line++; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; afterQuote = true; }
      } else {
        if (c === '\n') line++;
        field += c;
      }
      continue;
    }
    if (c === ',') { endField(); continue; }
    if (c === '\r') { if (text[i + 1] === '\n') i++; endRow(); continue; }
    if (c === '\n') { endRow(); continue; }
    if (afterQuote) throw new CsvError(`CSV: نص بعد علامة التنصيص المغلقة (سطر ${line})`);
    if (c === '"') {
      if (!fieldStart) throw new CsvError(`CSV: علامة تنصيص في منتصف حقل غير منصّص (سطر ${line})`);
      inQuotes = true; fieldStart = false; continue;
    }
    fieldStart = false;
    field += c;
  }
  if (inQuotes) throw new CsvError('CSV: علامة تنصيص غير مغلقة حتى نهاية الملف');
  if (field !== '' || row.length || afterQuote) endRow();
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

function csvField(v) {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function csvLine(values) { return values.map(csvField).join(','); }

function stringifyCSV(header, objects) {
  return [csvLine(header), ...objects.map((o) => csvLine(header.map((h) => o[h])))].join('\n') + '\n';
}

/** Reads a CSV file into objects, validating the header exactly. */
function readTable(file, expectedHeader) {
  const text = fs.readFileSync(file, 'utf8');
  const rows = parseCSV(text);
  if (!rows.length) throw new CsvError(`${file}: الملف فاضي (بدون عناوين أعمدة)`);
  const header = rows[0].map((h) => h.trim());
  if (expectedHeader && header.join(',') !== expectedHeader.join(',')) {
    throw new CsvError(`${file}: عناوين الأعمدة غير مطابقة.\n  المتوقع: ${expectedHeader.join(',')}\n  الموجود: ${header.join(',')}`);
  }
  return rows.slice(1).map((r, idx) => {
    if (r.length > header.length) throw new CsvError(`${file}: الصف ${idx + 2} فيه أعمدة زيادة (${r.length} بدل ${header.length})`);
    const o = {};
    header.forEach((h, j) => { o[h] = (r[j] === undefined ? '' : r[j]).trim(); });
    return o;
  });
}

/** Atomic full rewrite (temp file + rename). */
function writeTable(file, header, objects) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, stringifyCSV(header, objects), 'utf8');
  fs.renameSync(tmp, file);
}

/** Validates the whole file first, then appends rows (keeps human edits/format intact). */
function appendRows(file, header, objects) {
  if (!fs.existsSync(file)) return writeTable(file, header, objects);
  readTable(file, header); // throws if the existing file is malformed -> nothing written
  let existing = fs.readFileSync(file, 'utf8');
  const prefix = existing.length && !existing.endsWith('\n') ? '\n' : '';
  fs.appendFileSync(file, prefix + objects.map((o) => csvLine(header.map((h) => o[h]))).join('\n') + '\n', 'utf8');
}

// ---------------------------------------------------------------- money (integer fils, 1 KWD = 1000 fils)
function parseKwd(str) {
  const s = String(str).trim();
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const [w, f = ''] = s.split('.');
  return Number(w) * 1000 + Number((f + '000').slice(0, 3));
}
function fmtKwd(fils) {
  const neg = fils < 0;
  const a = Math.round(Math.abs(fils));
  return `${neg ? '-' : ''}${Math.floor(a / 1000)}.${String(a % 1000).padStart(3, '0')}`;
}

// ---------------------------------------------------------------- dates (YYYY-MM-DD, UTC arithmetic)
function isISODate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function diffDays(a, b) { // b - a in days
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}
function todayKuwait() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuwait', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function monthStart(iso) { return iso.slice(0, 8) + '01'; }

// ---------------------------------------------------------------- CLI args & paths
function parseArgs(argv, booleans = []) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    let key = a.slice(2);
    let val;
    const eq = key.indexOf('=');
    if (eq >= 0) { val = key.slice(eq + 1); key = key.slice(0, eq); }
    else if (booleans.includes(key)) val = true;
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) val = argv[++i];
    else val = true;
    out[key] = val;
  }
  return out;
}

/** --data DIR reads DIR/customers.csv (and DIR/ledger.csv if present). --customers/--ledger override. */
function resolvePaths(args) {
  const dataDir = typeof args.data === 'string' ? path.resolve(args.data) : null;
  const customers = typeof args.customers === 'string' ? path.resolve(args.customers)
    : dataDir ? path.join(dataDir, 'customers.csv') : path.join(OPS_DIR, 'customers.csv');
  let ledger = path.join(FINANCE_DIR, 'ledger.csv');
  if (typeof args.ledger === 'string') ledger = path.resolve(args.ledger);
  else if (dataDir && fs.existsSync(path.join(dataDir, 'ledger.csv'))) ledger = path.join(dataDir, 'ledger.csv');
  return { dataDir, customers, ledger };
}

function privateHint(args) {
  const priv = path.join(OPS_DIR, 'private', 'customers.csv');
  if (!args.data && !args.customers && fs.existsSync(priv)) {
    return 'تنبيه: يوجد ملف عملاء خاص في company/ops/private — شغّل السكربت مع --data company/ops/private لقراءة البيانات الحقيقية.';
  }
  return null;
}

function isExample(c) {
  return String(c.customer_id || '').toUpperCase() === 'EXAMPLE' || /^EXAMPLE/i.test(String(c.notes || ''));
}

function loadCustomers(file) { return readTable(file, CUSTOMER_HEADER).filter((c) => !isExample(c)); }
function loadLedger(file) { return readTable(file, LEDGER_HEADER); }

function planName(p) { return PLANS[p] ? PLANS[p].ar : p; }

module.exports = {
  OPS_DIR, COMPANY_DIR, FINANCE_DIR, LEDGER_HEADER, CUSTOMER_HEADER, LEDGER_TYPES, STATUSES, PLANS, CATEGORIES,
  SOURCES, STATUS_AR, LAUNCH_DATE, MARKETING_CATEGORIES, RENEWAL_DAYS, PAYMENT, CsvError,
  parseCSV, csvField, csvLine, stringifyCSV, readTable, writeTable, appendRows,
  parseKwd, fmtKwd, isISODate, addDays, diffDays, todayKuwait, monthStart,
  parseArgs, resolvePaths, privateHint, isExample, loadCustomers, loadLedger, planName,
};
