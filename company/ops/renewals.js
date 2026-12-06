#!/usr/bin/env node
'use strict';
// Kabshn renewals & customer messages: due/overdue renewals, welcome, day-3 follow-up, win-back.
// Prints ready-to-paste WhatsApp messages in Kuwaiti dialect.
// Usage: node company/ops/renewals.js [--days 3] [--data company/ops/private] [--id C001] [--today YYYY-MM-DD] [--templates]

const L = require('./lib');

const SIGN = '— فريق كابشن';

function payLines() {
  return [
    'طرق الدفع:',
    `• ومض على الرقم: ${L.PAYMENT.wamd}`,
    `• أو تحويل بنكي: ${L.PAYMENT.bank}`,
    'وبعد التحويل ارسلوا لنا صورة الإيصال هني وبس.',
  ].join('\n');
}

function whenText(n) {
  if (n === 0) return 'اليوم';
  if (n === 1) return 'باچر';
  if (n === 2) return 'بعد يومين';
  if (n <= 10) return `بعد ${n} أيام`;
  return `بعد ${n} يوم`;
}

function pkg(c) { return `«${L.planName(c.plan)}» (${c.price_kwd} د.ك${L.PLANS[c.plan] && L.PLANS[c.plan].monthly ? ' بالشهر' : ''})`; }

function renewalMessage(c, daysLeft) {
  const name = c.business_name;
  if (c.status === 'trial') {
    return [
      `هلا والله ${name}، شلونكم؟ عساكم بخير`,
      `فترة التجربة مع كابشن ${daysLeft < 0 ? `خلصت من ${-daysLeft} ${-daysLeft === 1 ? 'يوم' : 'أيام'}` : `تخلص ${whenText(daysLeft)}`} (${c.renewal_date}).`,
      `إن شاء الله عجبكم المحتوى! لو تبون تكملون معانا، باقة ${pkg(c)} تشمل 30 كابشن جاهز وتقويم نشر وهاشتاقات وردود رسائل، وتوصلكم خلال 24 ساعة من الدفع.`,
      payLines(),
      'وإذا في شي ما عجبكم قولوا لنا بكل صراحة، رايكم يهمنا وايد.',
      SIGN,
    ].join('\n');
  }
  if (daysLeft < 0) {
    return [
      `هلا والله ${name}، عساكم بخير`,
      `ترى اشتراككم في باقة ${pkg(c)} خلص من ${-daysLeft} ${-daysLeft === 1 ? 'يوم' : 'أيام'} (${c.renewal_date})، وما نبي ينقطع عليكم المحتوى خصوصاً والمواسم جاية.`,
      'لو تبون تجددون، أول ما يوصلنا التحويل نجهز باقة الشهر الجاي ونرسلها لكم خلال 24 ساعة إن شاء الله.',
      payLines(),
      'ولو في أي ملاحظة على الباقة الماضية أو تبون تغيرون الباقة، قولوا لنا ونضبطها لكم.',
      SIGN,
    ].join('\n');
  }
  return [
    `هلا والله ${name}، شلونكم؟ عساكم بخير`,
    `حبينا نذكركم إن اشتراككم في باقة ${pkg(c)} يتجدد ${whenText(daysLeft)} بتاريخ ${c.renewal_date}.`,
    'عشان يوصلكم محتوى الشهر الجاي بدون انقطاع:',
    payLines(),
    'وإذا عندكم منتجات جديدة أو عروض أو مناسبة جاية، قولوا لنا من الحين ونحطها في الباقة.',
    `مشكورين على ثقتكم وما تقصرون ${SIGN}`,
  ].join('\n');
}

function welcomeMessage(c) {
  const monthly = L.PLANS[c.plan] && L.PLANS[c.plan].monthly;
  return [
    `يا هلا ومرحبا ${c.business_name}! نورتونا في كابشن`,
    `وصلنا تحويلكم، ومشكورين على ثقتكم. باقة ${pkg(c)} بتوصلكم هني على الواتساب خلال 24 ساعة كحد أقصى، وفيها:`,
    monthly
      ? '• 30 كابشن جاهز للنسخ باللهجة الكويتية\n• تقويم نشر 30 يوم مربوط بمواسم الكويت\n• هاشتاقات تناسب مجالكم\n• ردود جاهزة لأسئلة الزباين في الخاص'
      : '• كابشنات رمضان والقرقيعان والعيد جاهزة للنسخ\n• تقويم نشر للموسم كامل\n• هاشتاقات موسمية تناسب مجالكم\n• ردود جاهزة لطلبات العيد في الخاص',
    'عشان نضبطها لكم 100%، ياليت ترسلون لنا:',
    '1) أهم 3 منتجات عندكم وأسعارها',
    '2) أي عرض أو مناسبة جاية',
    '3) أسلوبكم: رسمي ولا خفيف ودلع؟',
    'وترى الشهر الأول عليه ضمان: إذا ما عجبكم نرجع لكم فلوسكم كاملة.',
    SIGN,
  ].join('\n');
}

function followUpMessage(c) {
  return [
    `هلا ${c.business_name}، شلونكم؟`,
    'حبينا نتطمن: شلون الباقة معاكم؟ نزلتوا أول البوستات؟',
    'إذا تبون نعدل أي كابشن أو نغير الأسلوب، ارسلوا لنا رقم البوست والتعديل اللي تبونه ونرجعه لكم بنفس اليوم.',
    'وترى عندنا: كل عميل يجيب لنا عميل جديد ياخذ شهر مجاني',
    SIGN,
  ].join('\n');
}

function winBackMessage(c) {
  return [
    `هلا والله ${c.business_name}، عساكم بخير؟ اشتقنا لكم!`,
    'حبينا نسألكم بكل صراحة: شنو الشي اللي ما عجبكم في كابشن؟ رايكم يفرق معانا وايد ونطور عليه.',
    `ولو تبون ترجعون، رمضان والقرقيعان والعيد قربوا وهذا أكثر وقت يبيع فيه الانستقرام. عندنا «${L.planName('ramadan')}» بـ ${L.PLANS.ramadan.price} د.ك مرة وحدة بس، أو ترجعون لباقة ${pkg(c)} وقت ما تبون.`,
    'ردوا علينا بكلمة "أبي" ونجهز لكم كل شي.',
    SIGN,
  ].join('\n');
}

const placeholder = (plan, status = 'active') => ({
  customer_id: 'CXXX', business_name: '{اسم المشروع}', plan, price_kwd: L.fmtKwd(L.PLANS[plan].price * 1000),
  renewal_date: '{تاريخ التجديد}', status,
});

/** Returns the work list for a given day. */
function plan(customers, today, days = 3) {
  const list = customers.filter((c) => !L.isExample(c));
  const renewals = list
    .filter((c) => (c.status === 'active' || c.status === 'trial') && L.PLANS[c.plan] && L.PLANS[c.plan].monthly && L.isISODate(c.renewal_date))
    .map((c) => ({ c, daysLeft: L.diffDays(today, c.renewal_date) }))
    .filter((x) => x.daysLeft <= days)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  const welcome = list.filter((c) => (c.status === 'active' || c.status === 'trial') && L.isISODate(c.start_date)
    && L.diffDays(c.start_date, today) >= 0 && L.diffDays(c.start_date, today) <= 1);
  const followUp = list.filter((c) => (c.status === 'active' || c.status === 'trial') && L.isISODate(c.start_date)
    && L.diffDays(c.start_date, today) === 3);
  const winBack = list.filter((c) => c.status === 'churned');
  return { renewals, welcome, followUp, winBack };
}

function render(p, today, days) {
  const out = [];
  const block = (title, c, msg) => {
    out.push(`\n--- ${title} · ${c.customer_id} · ${c.business_name} · ${L.planName(c.plan)}${c.whatsapp_last4 && c.whatsapp_last4 !== '-' ? ` · واتساب ****${c.whatsapp_last4}` : ''} ---`);
    out.push(msg);
  };
  out.push(`=== كابشن · رسائل اليوم (${today}) — تجديدات خلال ${days} أيام أو متأخرة ===`);
  out.push(`تجديدات: ${p.renewals.length} · ترحيب: ${p.welcome.length} · متابعة يوم 3: ${p.followUp.length} · استرجاع ملغين: ${p.winBack.length}`);
  if (p.renewals.length) out.push('\n######## التجديدات ########');
  p.renewals.forEach(({ c, daysLeft }) => block(daysLeft < 0 ? `متأخر ${-daysLeft} يوم` : `يتجدد ${whenText(daysLeft)}`, c, renewalMessage(c, daysLeft)));
  if (p.welcome.length) out.push('\n######## ترحيب بالعملاء الجدد ########');
  p.welcome.forEach((c) => block('ترحيب', c, welcomeMessage(c)));
  if (p.followUp.length) out.push('\n######## متابعة اليوم الثالث ########');
  p.followUp.forEach((c) => block('متابعة يوم 3', c, followUpMessage(c)));
  if (p.winBack.length) out.push('\n######## استرجاع العملاء الملغين (Win-back) ########');
  p.winBack.forEach((c) => block('استرجاع', c, winBackMessage(c)));
  if (!p.renewals.length && !p.welcome.length && !p.followUp.length && !p.winBack.length) {
    out.push('\nما في رسائل مطلوبة اليوم. (استخدم --templates لعرض القوالب العامة)');
  }
  return out.join('\n');
}

function renderTemplates() {
  return [
    '=== قوالب عامة (استبدل ما بين {} قبل الإرسال) ===',
    '\n--- ترحيب / تسليم (عميل جديد) ---', welcomeMessage(placeholder('growth')),
    '\n--- ترحيب (حزمة رمضان) ---', welcomeMessage(placeholder('ramadan')),
    '\n--- متابعة اليوم الثالث ---', followUpMessage(placeholder('growth')),
    '\n--- تذكير تجديد (قبل 3 أيام) ---', renewalMessage(placeholder('growth'), 3),
    '\n--- تجديد متأخر ---', renewalMessage(placeholder('start'), -2),
    '\n--- نهاية التجربة ---', renewalMessage(placeholder('growth', 'trial'), 1),
    '\n--- استرجاع عميل ملغي ---', winBackMessage(placeholder('start', 'churned')),
  ].join('\n');
}

function main() {
  const args = L.parseArgs(process.argv.slice(2), ['templates', 'help']);
  if (args.help) {
    console.log('الاستخدام: node company/ops/renewals.js [--days 3] [--data company/ops/private] [--id C001] [--today YYYY-MM-DD] [--templates]');
    return;
  }
  const today = args.today === undefined ? L.todayKuwait() : String(args.today);
  if (!L.isISODate(today)) { console.error('خطأ: --today لازم يكون بصيغة YYYY-MM-DD'); process.exit(1); }
  const days = args.days === undefined ? 3 : Number(args.days);
  if (!Number.isInteger(days) || days < 0 || days > 60) { console.error('خطأ: --days لازم يكون رقم صحيح بين 0 و 60'); process.exit(1); }
  if (args.templates) { console.log(renderTemplates()); return; }
  const paths = L.resolvePaths(args);
  const hint = L.privateHint(args);
  if (hint) console.error(hint);
  let customers;
  try { customers = L.loadCustomers(paths.customers); } catch (e) { console.error(`خطأ: ${e.message}`); process.exit(1); }
  if (typeof args.id === 'string') {
    const id = args.id.toUpperCase();
    customers = customers.filter((c) => c.customer_id === id);
    if (!customers.length) { console.error(`خطأ: العميل ${id} غير موجود`); process.exit(1); }
  }
  console.log(render(plan(customers, today, days), today, days));
}

if (require.main === module) main();
module.exports = { plan, render, renderTemplates, renewalMessage, welcomeMessage, followUpMessage, winBackMessage, whenText };
