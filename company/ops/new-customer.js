#!/usr/bin/env node
'use strict';
// Kabshn CRM CLI: add a customer (auto ID), renew a subscription, or mark a churn.
// Writes customers.csv (and ledger.csv with --paid) safely: validates both files before writing anything.

const fs = require('fs');
const path = require('path');
const L = require('./lib');

const USAGE = `الاستخدام:
  إضافة عميل:
    node company/ops/new-customer.js --name "اسم المشروع" --category abaya --plan growth --source instagram \\
         [--ig @handle] [--wa 1234] [--ref C001] [--price 15] [--date YYYY-MM-DD] [--status lead|trial|active] \\
         [--notes "..."] [--paid [--receipt WAMD-123]] [--data company/ops/private] [--dry-run]
  تجديد اشتراك (أو تحويل Lead/تجربة إلى مشترك):   node company/ops/new-customer.js --renew C001 [--paid] [--date YYYY-MM-DD] [--receipt ...] [--data ...]
  تسجيل إلغاء:    node company/ops/new-customer.js --churn C001 [--notes "السبب"] [--data ...]

  الفئات:  ${Object.keys(L.CATEGORIES).join(', ')}
  الباقات: ${Object.entries(L.PLANS).map(([k, v]) => `${k} (${v.price} د.ك)`).join(', ')}
  المصادر: ${L.SOURCES.join(', ')}
  --wa: اكتب آخر 4 أرقام فقط (لو كتبت الرقم كامل نحفظ آخر 4 أرقام فقط).`;

class InputError extends Error {}

function nextId(customers) {
  let max = 0;
  for (const c of customers) {
    const m = /^C(\d+)$/.exec(c.customer_id || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return 'C' + String(max + 1).padStart(3, '0');
}

function renewalDate(plan, startDate) {
  if (!L.PLANS[plan] || !L.PLANS[plan].monthly) return '';
  return L.addDays(startDate, L.RENEWAL_DAYS);
}

/** Next renewal date when a renewal payment arrives on payDate. Keeps the cycle unless > 7 days late. */
function nextRenewal(currentRenewal, payDate) {
  const base = L.isISODate(currentRenewal) && L.diffDays(currentRenewal, payDate) <= 7 ? currentRenewal : payDate;
  return L.addDays(base, L.RENEWAL_DAYS);
}

function str(v, name) {
  if (v === undefined) return undefined;
  if (v === true) throw new InputError(`--${name} يحتاج قيمة`);
  const s = String(v).trim();
  if (/[\r\n]/.test(s)) throw new InputError(`--${name}: ممنوع أسطر جديدة`);
  return s;
}

function buildCustomer(args, existing, today) {
  const name = str(args.name, 'name');
  if (!name) throw new InputError('--name مطلوب');
  if (name.length > 80) throw new InputError('--name طويل جداً (أكثر من 80 حرف)');
  const category = str(args.category, 'category');
  if (!L.CATEGORIES[category]) throw new InputError(`--category غير صالح "${category}". المسموح: ${Object.keys(L.CATEGORIES).join(', ')}`);
  const plan = str(args.plan, 'plan');
  if (!L.PLANS[plan]) throw new InputError(`--plan غير صالح "${plan}". المسموح: ${Object.keys(L.PLANS).join(', ')}`);
  const source = str(args.source, 'source');
  if (!L.SOURCES.includes(source)) throw new InputError(`--source غير صالح "${source}". المسموح: ${L.SOURCES.join(', ')}`);

  let instagram = '-';
  if (args.ig !== undefined) {
    const ig = str(args.ig, 'ig').replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) throw new InputError(`--ig غير صالح "${args.ig}" (حروف إنجليزية/أرقام/نقطة/_ فقط)`);
    instagram = '@' + ig.toLowerCase();
    if (existing.some((c) => (c.instagram || '').toLowerCase() === instagram) && !args.force) {
      throw new InputError(`الحساب ${instagram} مسجل مسبقاً. استخدم --force لو متأكد`);
    }
  }

  let last4 = '-';
  if (args.wa !== undefined) {
    const digits = String(args.wa).replace(/\D/g, '');
    if (digits.length < 4) throw new InputError('--wa لازم يحتوي 4 أرقام على الأقل');
    last4 = digits.slice(-4);
  }

  let referredBy = '-';
  if (args.ref !== undefined) {
    const ref = str(args.ref, 'ref').toUpperCase();
    if (!/^C\d{3,}$/.test(ref)) throw new InputError(`--ref غير صالح "${args.ref}" (مثال: C001)`);
    if (!existing.some((c) => c.customer_id === ref)) throw new InputError(`--ref: العميل ${ref} غير موجود`);
    referredBy = ref;
  }

  let priceFils = L.PLANS[plan].price * 1000;
  if (args.price !== undefined) {
    priceFils = L.parseKwd(args.price);
    if (priceFils === null) throw new InputError(`--price غير صالح "${args.price}"`);
  }

  const startDate = args.date === undefined ? today : str(args.date, 'date');
  if (!L.isISODate(startDate)) throw new InputError(`--date غير صالح "${args.date}" (YYYY-MM-DD)`);

  let status = args.status === undefined ? (args.paid ? 'active' : 'lead') : str(args.status, 'status');
  if (!L.STATUSES.includes(status) || status === 'churned') throw new InputError(`--status غير صالح "${status}" (lead|trial|active)`);
  if (args.paid && status !== 'active') throw new InputError('--paid يعني أن الحالة active');

  const notes = args.notes === undefined ? '' : str(args.notes, 'notes');
  const dated = status !== 'lead';
  const customer = {
    customer_id: nextId(existing), business_name: name, instagram, whatsapp_last4: last4, category, plan,
    price_kwd: L.fmtKwd(priceFils), start_date: dated ? startDate : '', renewal_date: dated ? renewalDate(plan, startDate) : '',
    status, source, referred_by: referredBy, notes,
  };
  const warnings = [];
  if (source === 'referral' && referredBy === '-') warnings.push('المصدر "referral" بدون --ref: تذكر تسجّل مين جاب العميل عشان شهره المجاني');
  return { customer, priceFils, warnings };
}

function revenueRow(customer, fils, date, receipt, kind) {
  const plan = L.PLANS[customer.plan];
  const description = !plan.monthly ? `${plan.ar} (مرة واحدة)` : kind === 'renew' ? `تجديد باقة ${plan.ar}` : `باقة ${plan.ar} — الشهر الأول`;
  return {
    date, type: 'revenue', amount_kwd: L.fmtKwd(fils), category: plan.monthly ? 'subscription' : 'ramadan_pack',
    description, customer_id: customer.customer_id, approved_by: 'CEO+Finance', receipt_ref: receipt || '-',
  };
}

function loadAll(paths) {
  const all = fs.existsSync(paths.customers) ? L.readTable(paths.customers, L.CUSTOMER_HEADER) : [];
  if (fs.existsSync(paths.ledger)) L.readTable(paths.ledger, L.LEDGER_HEADER); // validate before any write
  return all;
}

function run(argv, today = L.todayKuwait()) {
  const args = L.parseArgs(argv, ['paid', 'dry-run', 'force', 'help']);
  if (args.help || argv.length === 0) return { message: USAGE };
  if (args.today !== undefined) {
    if (!L.isISODate(args.today)) throw new InputError('--today لازم يكون بصيغة YYYY-MM-DD');
    today = args.today;
  }
  const paths = L.resolvePaths(args);
  const all = loadAll(paths);
  const real = all.filter((c) => !L.isExample(c));
  const receipt = args.receipt === undefined ? '-' : str(args.receipt, 'receipt');
  const log = [];

  if (args.renew !== undefined || args.churn !== undefined) {
    const id = String(args.renew !== undefined ? args.renew : args.churn).toUpperCase();
    const c = all.find((x) => x.customer_id === id && !L.isExample(x));
    if (!c) throw new InputError(`العميل ${id} غير موجود`);
    const date = args.date === undefined ? today : str(args.date, 'date');
    if (!L.isISODate(date)) throw new InputError(`--date غير صالح "${args.date}"`);
    let ledgerRow = null;
    if (args.renew !== undefined) {
      if (!L.PLANS[c.plan] || !L.PLANS[c.plan].monthly) throw new InputError(`${id}: الباقة "${c.plan}" مرة واحدة ولا تتجدد — سجّلها كعميل/طلب جديد`);
      const old = c.renewal_date;
      const converting = c.status === 'lead' || c.status === 'trial'; // first payment of a lead/trial
      c.renewal_date = converting ? L.addDays(date, L.RENEWAL_DAYS) : nextRenewal(old, date);
      if (converting) c.start_date = date;
      if (!L.isISODate(c.start_date)) c.start_date = date;
      c.status = 'active';
      log.push(`تم تجديد ${id}: موعد التجديد ${old || '—'} ← ${c.renewal_date}`);
      if (args.paid) {
        const fils = L.parseKwd(c.price_kwd);
        if (fils === null) throw new InputError(`${id}: السعر في customers.csv غير صالح "${c.price_kwd}"`);
        if (fils > 0) ledgerRow = revenueRow(c, fils, date, receipt, converting ? 'new' : 'renew');
      }
    } else {
      c.status = 'churned';
      if (!L.isISODate(c.renewal_date)) c.renewal_date = date;
      if (args.notes !== undefined) c.notes = [c.notes, `إلغاء ${date}: ${str(args.notes, 'notes')}`].filter(Boolean).join(' | ');
      log.push(`تم تسجيل ${id} كعميل ملغي (تاريخ الإلغاء المعتمد = ${c.renewal_date})`);
    }
    if (!args['dry-run']) {
      L.writeTable(paths.customers, L.CUSTOMER_HEADER, all);
      if (ledgerRow) L.appendRows(paths.ledger, L.LEDGER_HEADER, [ledgerRow]);
    }
    if (ledgerRow) log.push(`قيد إيراد ${ledgerRow.amount_kwd} د.ك في ${path.relative(process.cwd(), paths.ledger)}`);
    return { message: log.join('\n'), customer: c, ledgerRow, paths };
  }

  const { customer, priceFils, warnings } = buildCustomer(args, real, today);
  const ledgerRow = args.paid && priceFils > 0 ? revenueRow(customer, priceFils, customer.start_date, receipt, 'new') : null;
  if (!args['dry-run']) {
    L.appendRows(paths.customers, L.CUSTOMER_HEADER, [customer]);
    if (ledgerRow) L.appendRows(paths.ledger, L.LEDGER_HEADER, [ledgerRow]);
  }
  log.push(`${args['dry-run'] ? '[تجربة — لم يُحفظ شيء] ' : ''}تمت إضافة ${customer.customer_id} — ${customer.business_name} · باقة ${L.planName(customer.plan)} · ${customer.price_kwd} د.ك · الحالة ${customer.status}`);
  log.push(customer.renewal_date ? `موعد التجديد: ${customer.renewal_date} (تذكير يوم ${L.addDays(customer.renewal_date, -3)})` : 'بدون تجديد (حزمة مرة واحدة أو Lead)');
  if (ledgerRow) log.push(`قيد إيراد ${ledgerRow.amount_kwd} د.ك (CEO+Finance) في ${path.relative(process.cwd(), paths.ledger)}`);
  warnings.forEach((w) => log.push(`تنبيه: ${w}`));
  if (!args.data && !args.customers) log.push('تنبيه: الملف المستهدف هو الملف العام company/ops/customers.csv — للبيانات الحقيقية استخدم --data company/ops/private');
  return { message: log.join('\n'), customer, ledgerRow, paths };
}

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)).message);
  } catch (e) {
    console.error(`خطأ: ${e.message}`);
    if (e instanceof InputError) console.error('\n' + USAGE);
    process.exit(1);
  }
}

module.exports = { nextId, renewalDate, nextRenewal, buildCustomer, revenueRow, run, InputError };
