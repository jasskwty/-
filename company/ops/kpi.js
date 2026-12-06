#!/usr/bin/env node
'use strict';
// Kabshn KPI report: reads ledger.csv + customers.csv, prints KPIs and writes finance/KPI_REPORT.md (Arabic, RTL).
// Usage: node company/ops/kpi.js [--data company/ops/private] [--ledger F] [--customers F] [--out F] [--today YYYY-MM-DD] [--no-write]

const fs = require('fs');
const path = require('path');
const L = require('./lib');

const MILESTONES = [
  { key: 'monthly_net', label: 'صافي ربح شهري ≥ 50 د.ك (يوم 45–60)', target: 50000 },
  { key: 'cumulative_profit', label: 'أرباح تراكمية 200 د.ك (إثبات الجدوى)', target: 200000 },
  { key: 'monthly_revenue', label: 'إيراد شهري 3,000 د.ك (هدف 12 شهر)', target: 3000000 },
];
const LTV_FALLBACK_MONTHS = 12; // used when churn is 0 or unknown
const LTV_MAX_MONTHS = 24; // cap so a tiny churn doesn't explode LTV
const CHURN_ALERT = 0.30;
const CAC_ALERT_RATIO = 0.40;
const PAYING_MIN = 3;
const PAYING_DEADLINE_DAYS = 30;

const hasApproval = (s) => /ceo/i.test(s || '') && /finance/i.test(s || '');

function computeKpis(ledgerRows, customerRows, opts = {}) {
  const today = opts.today || L.todayKuwait();
  const mStart = L.monthStart(today);
  const launch = opts.launchDate || L.LAUNCH_DATE;
  const dataWarnings = [];

  // ---- ledger
  const ledger = [];
  ledgerRows.forEach((r, i) => {
    const fils = L.parseKwd(r.amount_kwd);
    const problems = [];
    if (!L.isISODate(r.date)) problems.push('تاريخ غير صالح');
    if (!L.LEDGER_TYPES.includes(r.type)) problems.push(`نوع غير معروف "${r.type}"`);
    if (fils === null) problems.push(`مبلغ غير صالح "${r.amount_kwd}"`);
    if (problems.length) { dataWarnings.push(`ledger صف ${i + 2}: ${problems.join('، ')} — تم تجاهله`); return; }
    if (r.date > today) dataWarnings.push(`ledger صف ${i + 2}: تاريخ مستقبلي ${r.date}`);
    ledger.push({ ...r, fils, row: i + 2 });
  });
  const sum = (pred) => ledger.filter(pred).reduce((a, r) => a + r.fils, 0);
  const inMonth = (r) => r.date >= mStart && r.date <= today;
  const capital = sum((r) => r.type === 'capital');
  const revenue = sum((r) => r.type === 'revenue');
  const refunds = sum((r) => r.type === 'refund');
  const expenses = sum((r) => r.type === 'expense');
  const netRevenue = revenue - refunds;
  const cash = capital + revenue - refunds - expenses;
  const netProfit = netRevenue - expenses;
  const month = {
    revenue: sum((r) => r.type === 'revenue' && inMonth(r)),
    refunds: sum((r) => r.type === 'refund' && inMonth(r)),
    expenses: sum((r) => r.type === 'expense' && inMonth(r)),
  };
  month.netRevenue = month.revenue - month.refunds;
  month.net = month.netRevenue - month.expenses;

  // ---- paying customers (from money actually received, net of refunds)
  const perCustomer = new Map();
  for (const r of ledger) {
    if (!r.customer_id || r.customer_id === '-' || !['revenue', 'refund'].includes(r.type)) continue;
    const c = perCustomer.get(r.customer_id) || { net: 0, first: null, firstDate: null };
    if (r.type === 'revenue') {
      c.net += r.fils;
      if (!c.firstDate || r.date < c.firstDate) { c.firstDate = r.date; c.first = r.fils; }
    } else c.net -= r.fils;
    perCustomer.set(r.customer_id, c);
  }
  const paying = [...perCustomer.entries()].filter(([, c]) => c.net > 0);
  const payingCount = paying.length;
  const payingBy = (date) => paying.filter(([, c]) => c.firstDate <= date).length;
  const avgFirstPayment = payingCount ? paying.reduce((a, [, c]) => a + c.first, 0) / payingCount : null;

  // ---- customers
  const customers = customerRows.filter((c) => !L.isExample(c));
  customers.forEach((c) => {
    if (!L.STATUSES.includes(c.status)) dataWarnings.push(`customers ${c.customer_id}: حالة غير معروفة "${c.status}"`);
    if (!L.PLANS[c.plan]) dataWarnings.push(`customers ${c.customer_id}: باقة غير معروفة "${c.plan}"`);
    if (L.parseKwd(c.price_kwd) === null && c.status !== 'lead') dataWarnings.push(`customers ${c.customer_id}: سعر غير صالح "${c.price_kwd}"`);
  });
  const byStatus = Object.fromEntries(L.STATUSES.map((s) => [s, 0]));
  const byPlan = Object.fromEntries(Object.keys(L.PLANS).map((p) => [p, 0]));
  customers.forEach((c) => { if (c.status in byStatus) byStatus[c.status]++; if (c.plan in byPlan) byPlan[c.plan]++; });

  const isSub = (c) => L.PLANS[c.plan] && L.PLANS[c.plan].monthly;
  const activeSubs = customers.filter((c) => c.status === 'active' && isSub(c));
  const mrr = activeSubs.reduce((a, c) => a + (L.parseKwd(c.price_kwd) || 0), 0);
  const arpu = activeSubs.length ? mrr / activeSubs.length : null;

  // Churn this month: churned subscribers whose last renewal_date (= churn date) falls in this month,
  // divided by subscribers that were paying at the start of the month.
  const churnedThisMonth = customers.filter((c) => isSub(c) && c.status === 'churned'
    && L.isISODate(c.renewal_date) && c.renewal_date >= mStart && c.renewal_date <= today);
  const base = customers.filter((c) => isSub(c) && L.isISODate(c.start_date) && c.start_date < mStart
    && (c.status === 'active' || (c.status === 'churned' && L.isISODate(c.renewal_date) && c.renewal_date >= mStart)));
  const churnRate = base.length ? churnedThisMonth.length / base.length : null;

  let ltv = null;
  let ltvMethod = '';
  if (arpu !== null) {
    if (churnRate) {
      const months = Math.min(1 / churnRate, LTV_MAX_MONTHS);
      ltv = arpu * months;
      ltvMethod = months === LTV_MAX_MONTHS ? `ARPU × ${LTV_MAX_MONTHS} شهر (سقف)` : 'ARPU ÷ نسبة الإلغاء';
    } else {
      ltv = arpu * LTV_FALLBACK_MONTHS;
      ltvMethod = `ARPU × ${LTV_FALLBACK_MONTHS} شهر (افتراض لعدم وجود إلغاء بعد)`;
    }
  }

  const marketing = sum((r) => r.type === 'expense' && L.MARKETING_CATEGORIES.includes(r.category));
  const cac = payingCount ? marketing / payingCount : null;
  const cacRatio = cac !== null && avgFirstPayment ? cac / avgFirstPayment : null;

  // ---- milestones
  const values = { monthly_net: month.net, cumulative_profit: netProfit, monthly_revenue: month.netRevenue };
  const milestones = MILESTONES.map((m) => ({ ...m, current: values[m.key],
    pct: Math.max(0, Math.min(100, (values[m.key] / m.target) * 100)) }));

  // ---- pivot triggers (BUSINESS_MODEL.md)
  const deadline = L.addDays(launch, PAYING_DEADLINE_DAYS);
  const triggers = [];
  if (today < deadline) {
    triggers.push({ key: 'paying', status: 'watch', label: `عملاء دافعين ≥ ${PAYING_MIN} بعد 30 يوم من الإطلاق`,
      detail: `الحالي ${payingCount}/${PAYING_MIN} — باقي ${L.diffDays(today, deadline)} يوم (الموعد ${deadline})` });
  } else {
    const n = payingBy(deadline);
    triggers.push({ key: 'paying', status: n < PAYING_MIN ? 'alert' : 'ok', label: `عملاء دافعين ≥ ${PAYING_MIN} بعد 30 يوم من الإطلاق`,
      detail: `${n} عميل دافع حتى ${deadline} (الحالي ${payingCount})` });
  }
  triggers.push(churnRate === null
    ? { key: 'churn', status: 'watch', label: 'الإلغاء الشهري ≤ 30%', detail: 'لا توجد قاعدة مشتركين من الشهر الماضي بعد' }
    : { key: 'churn', status: churnRate > CHURN_ALERT ? 'alert' : 'ok', label: 'الإلغاء الشهري ≤ 30%',
      detail: `${(churnRate * 100).toFixed(1)}% (${churnedThisMonth.length} من ${base.length})` });
  triggers.push(cacRatio === null
    ? { key: 'cac', status: 'watch', label: 'CAC ≤ 40% من أول دفعة', detail: 'لا يوجد عملاء دافعين بعد' }
    : { key: 'cac', status: cacRatio > CAC_ALERT_RATIO ? 'alert' : 'ok', label: 'CAC ≤ 40% من أول دفعة',
      detail: `CAC ${L.fmtKwd(cac)} = ${(cacRatio * 100).toFixed(1)}% من متوسط أول دفعة ${L.fmtKwd(avgFirstPayment)}` });

  // ---- budget guard
  const budget = [];
  for (const r of ledger) {
    if ((r.type === 'expense' || r.type === 'refund') && !hasApproval(r.approved_by)) {
      budget.push(`صف ${r.row} (${r.date}، ${r.type === 'expense' ? 'مصروف' : 'استرجاع'} ${L.fmtKwd(r.fils)} د.ك، "${r.description}"): الاعتماد "${r.approved_by || '—'}" لا يحتوي CEO و Finance معاً`);
    }
    if (r.type === 'expense' && r.category === 'domain' && payingBy(r.date) < PAYING_MIN) {
      budget.push(`صف ${r.row}: مصروف دومين قبل الوصول إلى ${PAYING_MIN} عملاء دافعين (سياسة نموذج العمل)`);
    }
  }
  if (expenses > capital + revenue) budget.push(`إجمالي المصروفات ${L.fmtKwd(expenses)} يتجاوز رأس المال + الإيرادات ${L.fmtKwd(capital + revenue)}`);
  if (cash < 0) budget.push(`النقد المتوفر بالسالب: ${L.fmtKwd(cash)} د.ك`);

  return {
    today, monthStart: mStart, launch, dataWarnings, capital, revenue, refunds, netRevenue, expenses, cash, netProfit, month,
    mrr, activeSubs: activeSubs.length, arpu, churn: { churned: churnedThisMonth.length, base: base.length, rate: churnRate },
    ltv, ltvMethod, cac: { marketing, payingCustomers: payingCount, value: cac, avgFirstPayment, ratio: cacRatio },
    counts: { byStatus, byPlan, total: customers.length }, milestones, triggers, budget,
  };
}

// ---------------------------------------------------------------- rendering
const k = (fils) => (fils === null ? '—' : `${L.fmtKwd(fils)} د.ك`);
const bar = (pct, w = 20) => { const f = Math.round((pct / 100) * w); return '█'.repeat(f) + '░'.repeat(w - f); };
const ICON = { ok: '✅ سليم', alert: '🚨 إنذار', watch: '⏳ متابعة' };

function renderMarkdown(r) {
  const lines = [];
  const p = (s = '') => lines.push(s);
  p('<div dir="rtl">');
  p();
  p('# تقرير المؤشرات — كابشن · Kabshn');
  p();
  p(`> تاريخ التقرير: **${r.today}** · الشهر الحالي من ${r.monthStart} · تاريخ الإطلاق ${r.launch}`);
  p('> مولَّد آلياً بواسطة `node company/ops/kpi.js` — لا تعدّل هذا الملف يدوياً.');
  p();
  p('## المال');
  p();
  p('| المؤشر | القيمة |');
  p('|---|---|');
  p(`| النقد المتوفر | **${k(r.cash)}** |`);
  p(`| رأس المال | ${k(r.capital)} |`);
  p(`| إجمالي الإيرادات | ${k(r.revenue)} |`);
  p(`| المبالغ المستردة | ${k(r.refunds)} |`);
  p(`| إجمالي المصروفات | ${k(r.expenses)} |`);
  p(`| صافي الربح التراكمي | **${k(r.netProfit)}** |`);
  p(`| صافي ربح هذا الشهر | ${k(r.month.net)} |`);
  p();
  p('## الاشتراكات والعملاء');
  p();
  p('| المؤشر | القيمة |');
  p('|---|---|');
  p(`| الإيراد الشهري المتكرر (MRR) | **${k(r.mrr)}** (${r.activeSubs} اشتراك نشط) |`);
  p(`| متوسط الإيراد لكل عميل (ARPU) | ${r.arpu === null ? '—' : k(r.arpu)} |`);
  p(`| نسبة الإلغاء هذا الشهر | ${r.churn.rate === null ? '— (لا توجد قاعدة بعد)' : `${(r.churn.rate * 100).toFixed(1)}% (${r.churn.churned} من ${r.churn.base})`} |`);
  p(`| القيمة الدائمة للعميل (LTV) | ${r.ltv === null ? '—' : `${k(r.ltv)} — ${r.ltvMethod}`} |`);
  p(`| تكلفة اكتساب العميل (CAC) | ${r.cac.value === null ? '—' : k(r.cac.value)} (تسويق ${k(r.cac.marketing)} ÷ ${r.cac.payingCustomers} عميل دافع) |`);
  p();
  p('| الحالة | العدد |   | الباقة | العدد |');
  p('|---|---|---|---|---|');
  const st = L.STATUSES;
  const pl = Object.keys(L.PLANS);
  for (let i = 0; i < Math.max(st.length, pl.length); i++) {
    const s = st[i]; const q = pl[i];
    p(`| ${s ? L.STATUS_AR[s] : ''} | ${s ? r.counts.byStatus[s] : ''} |   | ${q ? L.planName(q) : ''} | ${q ? r.counts.byPlan[q] : ''} |`);
  }
  p(`| **المجموع** | **${r.counts.total}** |   |  |  |`);
  p();
  p('## التقدم نحو الأهداف');
  p();
  for (const m of r.milestones) {
    p(`- **${m.label}**<br>\`${bar(m.pct)}\` ${m.pct.toFixed(1)}% — ${k(m.current)} من ${k(m.target)}`);
  }
  p();
  p('## مؤشرات الإنذار (Pivot Triggers)');
  p();
  p('| المؤشر | الحالة | التفاصيل |');
  p('|---|---|---|');
  for (const t of r.triggers) p(`| ${t.label} | ${ICON[t.status]} | ${t.detail} |`);
  if (r.triggers.some((t) => t.status === 'alert')) {
    p();
    p('> 🚨 **مؤشر إنذار فعّال → اجتماع إعادة تقييم فوري** (البدائل في `FOUNDING_MEETING.md`).');
  }
  p();
  p('## حارس الميزانية');
  p();
  if (!r.budget.length) p('- ✅ كل المصروفات معتمدة من CEO + Finance، والمصروف ضمن رأس المال + الإيرادات.');
  else r.budget.forEach((b) => p(`- ⚠️ ${b}`));
  if (r.dataWarnings.length) {
    p();
    p('## ملاحظات على البيانات');
    p();
    r.dataWarnings.forEach((w) => p(`- ${w}`));
  }
  p();
  p('</div>');
  return lines.join('\n') + '\n';
}

function renderConsole(r) {
  const out = [];
  const p = (s = '') => out.push(s);
  p(`=== كابشن · تقرير المؤشرات (${r.today}) ===`);
  p(`النقد المتوفر:          ${k(r.cash)}`);
  p(`إجمالي الإيرادات:        ${k(r.revenue)}  (مسترد ${k(r.refunds)})`);
  p(`إجمالي المصروفات:        ${k(r.expenses)}`);
  p(`صافي الربح التراكمي:     ${k(r.netProfit)}`);
  p(`صافي ربح هذا الشهر:      ${k(r.month.net)}`);
  p(`MRR:                    ${k(r.mrr)}  (${r.activeSubs} اشتراك نشط)`);
  p(`ARPU:                   ${r.arpu === null ? '—' : k(r.arpu)}`);
  p(`الإلغاء هذا الشهر:       ${r.churn.rate === null ? '—' : (r.churn.rate * 100).toFixed(1) + '%'}`);
  p(`LTV:                    ${r.ltv === null ? '—' : k(r.ltv) + ' (' + r.ltvMethod + ')'}`);
  p(`CAC:                    ${r.cac.value === null ? '—' : k(r.cac.value)}`);
  p(`العملاء حسب الحالة:      ${L.STATUSES.map((s) => `${L.STATUS_AR[s]}=${r.counts.byStatus[s]}`).join(' · ')}`);
  p(`العملاء حسب الباقة:      ${Object.keys(L.PLANS).map((q) => `${L.planName(q)}=${r.counts.byPlan[q]}`).join(' · ')}`);
  p('--- الأهداف ---');
  r.milestones.forEach((m) => p(`${bar(m.pct)} ${m.pct.toFixed(1).padStart(5)}%  ${m.label}`));
  p('--- مؤشرات الإنذار ---');
  r.triggers.forEach((t) => p(`[${ICON[t.status]}] ${t.label}: ${t.detail}`));
  p('--- حارس الميزانية ---');
  if (!r.budget.length) p('سليم ✅');
  r.budget.forEach((b) => p(`⚠️  ${b}`));
  r.dataWarnings.forEach((w) => p(`ملاحظة بيانات: ${w}`));
  return out.join('\n');
}

function main() {
  const args = L.parseArgs(process.argv.slice(2), ['no-write', 'help']);
  if (args.help) {
    console.log('الاستخدام: node company/ops/kpi.js [--data company/ops/private] [--ledger ملف] [--customers ملف] [--out ملف] [--today YYYY-MM-DD] [--no-write]');
    return;
  }
  if (args.today && !L.isISODate(args.today)) { console.error('خطأ: --today لازم يكون بصيغة YYYY-MM-DD'); process.exit(1); }
  const paths = L.resolvePaths(args);
  const hint = L.privateHint(args);
  if (hint) console.error(hint);
  let report;
  try {
    report = computeKpis(L.loadLedger(paths.ledger), L.loadCustomers(paths.customers), { today: args.today });
  } catch (e) {
    console.error(`خطأ: ${e.message}`);
    process.exit(1);
  }
  console.log(renderConsole(report));
  if (!args['no-write']) {
    const out = typeof args.out === 'string' ? path.resolve(args.out) : path.join(L.FINANCE_DIR, 'KPI_REPORT.md');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, renderMarkdown(report), 'utf8');
    console.log(`\nتم حفظ التقرير: ${path.relative(process.cwd(), out) || out}`);
  }
}

if (require.main === module) main();
module.exports = { computeKpis, renderMarkdown, renderConsole, bar, hasApproval, MILESTONES };
