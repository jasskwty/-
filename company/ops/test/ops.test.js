'use strict';
// Zero-dependency tests for Kabshn ops scripts. Run: node company/ops/test/ops.test.js
// Uses node:test + node:assert (built into Node >= 18). Never touches the real CSVs: works on temp copies.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const OPS = path.resolve(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures');
const L = require('../lib');
const { computeKpis, renderMarkdown, hasApproval } = require('../kpi');
const NC = require('../new-customer');
const R = require('../renewals');

const TODAY = '2027-01-20';
const fixtureKpis = (opts = {}) => computeKpis(L.loadLedger(path.join(FIX, 'ledger.csv')), L.loadCustomers(path.join(FIX, 'customers.csv')), { today: TODAY, ...opts });

const TMP_DIRS = [];
process.on('exit', () => TMP_DIRS.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const mkTmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); TMP_DIRS.push(d); return d; };

function tmpCopy() {
  const dir = mkTmp('kabshn-ops-');
  fs.copyFileSync(path.join(FIX, 'ledger.csv'), path.join(dir, 'ledger.csv'));
  fs.copyFileSync(path.join(FIX, 'customers.csv'), path.join(dir, 'customers.csv'));
  return dir;
}
const node = (script, args) => spawnSync(process.execPath, [path.join(OPS, script), ...args], { encoding: 'utf8' });

// ------------------------------------------------------------ CSV
test('CSV: parses quoted commas, escaped quotes, newlines, CRLF, BOM, Arabic', () => {
  const text = '﻿a,b,c\r\n"مرحبا, يا هلا","قال ""هلا""","سطر1\nسطر2"\r\n,,\n';
  assert.deepEqual(L.parseCSV(text), [['a', 'b', 'c'], ['مرحبا, يا هلا', 'قال "هلا"', 'سطر1\nسطر2'], ['', '', '']]);
  assert.deepEqual(L.parseCSV('x,y'), [['x', 'y']]); // no trailing newline
  assert.deepEqual(L.parseCSV('"",a\n'), [['', 'a']]);
});

test('CSV: malformed input throws instead of being silently accepted', () => {
  assert.throws(() => L.parseCSV('a,"unterminated\n'), L.CsvError);
  assert.throws(() => L.parseCSV('a,b"c\n'), L.CsvError);
  assert.throws(() => L.parseCSV('"a"x,b\n'), L.CsvError);
});

test('CSV: write/parse roundtrip with Arabic + commas + quotes + newlines + spaces', () => {
  const header = ['id', 'name', 'notes'];
  const rows = [
    { id: 'C001', name: 'عبايات "الريم", الجهراء', notes: 'سطر أول\nسطر ثاني' },
    { id: 'C002', name: ' مسافة في البداية', notes: '=SUM(1,2)' },
    { id: 'C003', name: 'بخور، ومسك', notes: '' },
  ];
  const text = L.stringifyCSV(header, rows);
  const parsed = L.parseCSV(text);
  assert.deepEqual(parsed[0], header);
  assert.deepEqual(parsed.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]]))), rows);
  assert.equal(L.csvField('a,b'), '"a,b"');
  assert.equal(L.csvField('قال "هلا"'), '"قال ""هلا"""');
  assert.equal(L.csvField('عادي'), 'عادي');
});

test('CSV: readTable rejects a wrong header and extra columns', () => {
  const dir = mkTmp('kabshn-csv-');
  const f = path.join(dir, 'x.csv');
  fs.writeFileSync(f, 'date,type\n2026-12-06,capital\n');
  assert.throws(() => L.readTable(f, L.LEDGER_HEADER), /عناوين الأعمدة/);
  fs.writeFileSync(f, 'a,b\n1,2,3\n');
  assert.throws(() => L.readTable(f, ['a', 'b']), /أعمدة زيادة/);
});

test('seed files are valid and EXAMPLE row is ignored', () => {
  const ledger = L.loadLedger(path.join(L.FINANCE_DIR, 'ledger.csv'));
  assert.equal(ledger[0].type, 'capital');
  assert.equal(L.parseKwd(ledger[0].amount_kwd), 10000);
  assert.equal(L.readTable(path.join(OPS, 'customers.csv'), L.CUSTOMER_HEADER).length, 1);
  assert.equal(L.loadCustomers(path.join(OPS, 'customers.csv')).length, 0);
});

// ------------------------------------------------------------ money & dates
test('money: KWD parsing/formatting in integer fils', () => {
  assert.equal(L.parseKwd('10.000'), 10000);
  assert.equal(L.parseKwd('6'), 6000);
  assert.equal(L.parseKwd('1.5'), 1500);
  assert.equal(L.parseKwd('0.125'), 125);
  for (const bad of ['abc', '-1', '1.2345', '', '1,000']) assert.equal(L.parseKwd(bad), null, bad);
  assert.equal(L.fmtKwd(3500), '3.500');
  assert.equal(L.fmtKwd(-250), '-0.250');
  assert.equal(L.fmtKwd(12750), '12.750');
});

test('dates: validation and day math across month/year/leap boundaries', () => {
  assert.ok(L.isISODate('2028-02-29'));
  assert.ok(!L.isISODate('2027-02-29'));
  assert.ok(!L.isISODate('2027-1-5'));
  assert.equal(L.addDays('2026-12-08', 30), '2027-01-07');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2027-01-31', 30), '2027-03-02');
  assert.equal(L.diffDays('2027-01-20', '2027-01-14'), -6);
  assert.equal(L.monthStart('2027-01-20'), '2027-01-01');
});

// ------------------------------------------------------------ IDs & renewals
test('ID generation: C001…, ignores EXAMPLE/foreign IDs, grows past 999', () => {
  assert.equal(NC.nextId([]), 'C001');
  assert.equal(NC.nextId([{ customer_id: 'EXAMPLE' }, { customer_id: 'C009' }, { customer_id: 'C002' }]), 'C010');
  assert.equal(NC.nextId([{ customer_id: 'C999' }]), 'C1000');
  assert.equal(NC.nextId([{ customer_id: 'X5' }]), 'C001');
});

test('renewal date math: +30 days, ramadan is one-off, late renewals restart the cycle', () => {
  assert.equal(NC.renewalDate('growth', '2026-12-08'), '2027-01-07');
  assert.equal(NC.renewalDate('start', '2027-01-31'), '2027-03-02');
  assert.equal(NC.renewalDate('ramadan', '2027-01-05'), '');
  assert.equal(NC.nextRenewal('2027-01-21', '2027-01-20'), '2027-02-20'); // early: keep cycle
  assert.equal(NC.nextRenewal('2027-01-14', '2027-01-20'), '2027-02-13'); // 6 days late: keep cycle
  assert.equal(NC.nextRenewal('2027-01-01', '2027-01-20'), '2027-02-19'); // 19 days late: restart from payment
  assert.equal(NC.nextRenewal('', '2027-01-20'), '2027-02-19');
});

test('buildCustomer: validation, last-4 privacy, defaults', () => {
  const existing = L.loadCustomers(path.join(FIX, 'customers.csv'));
  const base = { name: 'تجربة', category: 'abaya', plan: 'growth', source: 'instagram' };
  const { customer } = NC.buildCustomer({ ...base, wa: '+965 9876 5432', ig: '@New.Shop', paid: true }, existing, TODAY);
  assert.equal(customer.customer_id, 'C009');
  assert.equal(customer.whatsapp_last4, '5432');
  assert.equal(customer.instagram, '@new.shop');
  assert.equal(customer.price_kwd, '15.000');
  assert.equal(customer.status, 'active');
  assert.equal(customer.renewal_date, '2027-02-19');
  const lead = NC.buildCustomer(base, existing, TODAY).customer;
  assert.equal(lead.status, 'lead');
  assert.equal(lead.renewal_date, '');
  const bad = [
    [{ ...base, name: undefined }, /--name/], [{ ...base, category: 'cars' }, /--category/], [{ ...base, plan: 'gold' }, /--plan/],
    [{ ...base, source: 'tv' }, /--source/], [{ ...base, ig: '@bad handle!' }, /--ig/], [{ ...base, ref: 'C404' }, /غير موجود/],
    [{ ...base, wa: '12' }, /--wa/], [{ ...base, price: '-3' }, /--price/], [{ ...base, date: '2027-02-30' }, /--date/],
    [{ ...base, ig: '@fake_reem' }, /مسجل مسبقاً/], [{ ...base, paid: true, status: 'trial' }, /--paid/],
  ];
  for (const [args, re] of bad) assert.throws(() => NC.buildCustomer(args, existing, TODAY), re);
});

// ------------------------------------------------------------ KPI math
test('KPI: money totals on fixture data', () => {
  const r = fixtureKpis();
  assert.deepEqual(r.dataWarnings, []);
  assert.equal(r.capital, 10000);
  assert.equal(r.revenue, 81000);
  assert.equal(r.refunds, 6000);
  assert.equal(r.expenses, 6500);
  assert.equal(r.cash, 78500);
  assert.equal(r.netProfit, 68500);
  assert.deepEqual(r.month, { revenue: 39000, refunds: 6000, expenses: 1000, netRevenue: 33000, net: 32000 });
});

test('KPI: MRR, ARPU, churn, LTV, CAC, counts on fixture data', () => {
  const r = fixtureKpis();
  assert.equal(r.mrr, 51000); // C001 15 + C004 15 + C005 6 + C007 15 (ramadan & trial excluded)
  assert.equal(r.activeSubs, 4);
  assert.equal(r.arpu, 12750);
  assert.deepEqual(r.churn, { churned: 1, base: 4, rate: 0.25 });
  assert.equal(r.ltv, 51000); // 12.750 / 0.25
  assert.equal(r.cac.marketing, 3000);
  assert.equal(r.cac.payingCustomers, 5); // C002 fully refunded -> not paying
  assert.equal(r.cac.value, 600);
  assert.equal(r.cac.avgFirstPayment, 12000);
  assert.deepEqual(r.counts.byStatus, { lead: 1, trial: 1, active: 5, churned: 1 });
  assert.deepEqual(r.counts.byPlan, { start: 3, growth: 4, ramadan: 1 });
  assert.equal(r.counts.total, 8);
  assert.deepEqual(r.milestones.map((m) => Number(m.pct.toFixed(2))), [64, 34.25, 1.1]);
});

test('KPI: pivot triggers and budget guard', () => {
  const r = fixtureKpis();
  assert.deepEqual(r.triggers.map((t) => t.status), ['ok', 'ok', 'ok']);
  assert.equal(r.budget.length, 1);
  assert.match(r.budget[0], /صف 6/);
  assert.ok(hasApproval('CEO+Finance') && hasApproval('ceo / finance') && !hasApproval('CEO') && !hasApproval(''));

  // Before the 30-day deadline -> watch; after it with < 3 paying -> alert.
  const early = fixtureKpis({ today: '2026-12-20' });
  assert.equal(early.triggers[0].status, 'watch');
  const ledger = [
    { date: '2026-12-06', type: 'capital', amount_kwd: '10.000', category: 'capital', description: '', customer_id: '-', approved_by: 'founder', receipt_ref: '-' },
    { date: '2026-12-10', type: 'revenue', amount_kwd: '6.000', category: 'subscription', description: '', customer_id: 'C001', approved_by: 'CEO+Finance', receipt_ref: '-' },
    { date: '2026-12-11', type: 'expense', amount_kwd: '5.000', category: 'marketing', description: 'x', customer_id: '-', approved_by: 'CEO+Finance', receipt_ref: '-' },
    { date: '2026-12-12', type: 'expense', amount_kwd: '3.500', category: 'domain', description: 'd', customer_id: '-', approved_by: 'CEO+Finance', receipt_ref: '-' },
    { date: '2026-12-13', type: 'expense', amount_kwd: '20.000', category: 'tools', description: 'y', customer_id: '-', approved_by: 'CEO+Finance', receipt_ref: '-' },
  ];
  const customers = [
    { customer_id: 'C001', plan: 'start', price_kwd: '6.000', start_date: '2026-11-10', renewal_date: '2027-01-09', status: 'churned' },
  ];
  const bad = computeKpis(ledger, customers, { today: '2027-01-20' });
  const t = Object.fromEntries(bad.triggers.map((x) => [x.key, x.status]));
  assert.deepEqual(t, { paying: 'alert', churn: 'alert', cac: 'alert' });
  assert.ok(bad.budget.some((b) => /دومين/.test(b)));
  assert.ok(bad.budget.some((b) => /يتجاوز رأس المال/.test(b)));
  assert.ok(bad.budget.some((b) => /بالسالب/.test(b)));
  assert.ok(renderMarkdown(bad).includes('اجتماع إعادة تقييم فوري'));
});

test('KPI: empty data and invalid rows are handled safely', () => {
  const r = computeKpis([{ date: '2026-12-06', type: 'capital', amount_kwd: '10.000' }, { date: 'x', type: 'gift', amount_kwd: 'abc' }], [], { today: '2026-12-06' });
  assert.equal(r.cash, 10000);
  assert.equal(r.arpu, null);
  assert.equal(r.ltv, null);
  assert.equal(r.cac.value, null);
  assert.equal(r.dataWarnings.length, 1);
  const md = renderMarkdown(r);
  assert.ok(md.startsWith('<div dir="rtl">'));
});

// ------------------------------------------------------------ renewals & messages
test('renewals: due/overdue list, welcome, follow-up, win-back on fixtures', () => {
  const p = R.plan(L.loadCustomers(path.join(FIX, 'customers.csv')), TODAY, 3);
  assert.deepEqual(p.renewals.map((x) => [x.c.customer_id, x.daysLeft]), [['C007', -6], ['C005', 1]]);
  assert.deepEqual(p.welcome.map((c) => c.customer_id), ['C008']);
  assert.deepEqual(p.followUp.map((c) => c.customer_id), []);
  assert.deepEqual(p.winBack.map((c) => c.customer_id), ['C002']);
  assert.equal(R.plan(L.loadCustomers(path.join(FIX, 'customers.csv')), '2027-01-13', 3).followUp[0].customer_id, 'C004');
  const msg = R.renewalMessage(p.renewals[1].c, 1);
  assert.match(msg, /باچر/);
  assert.match(msg, /بداية/);
  assert.match(msg, /6\.000/);
  assert.match(msg, /ومض/);
  assert.match(R.renewalMessage(p.renewals[0].c, -6), /خلص من 6/);
  assert.match(R.winBackMessage(p.winBack[0]), /رمضان/);
});

// ------------------------------------------------------------ end-to-end CLI on temp copies
test('E2E: new-customer --paid appends valid rows to customers.csv and ledger.csv', () => {
  const dir = tmpCopy();
  const name = 'مشغل "ورد", السالمية';
  const res = node('new-customer.js', ['--name', name, '--category', 'gifts', '--plan', 'growth', '--source', 'referral',
    '--ig', '@ward_shop', '--ref', 'c001', '--wa', '99887766', '--paid', '--receipt', 'WAMD-777', '--data', dir, '--today', TODAY]);
  assert.equal(res.status, 0, res.stderr);
  const cs = L.readTable(path.join(dir, 'customers.csv'), L.CUSTOMER_HEADER);
  const c = cs[cs.length - 1];
  assert.equal(c.customer_id, 'C009');
  assert.equal(c.business_name, name);
  assert.equal(c.whatsapp_last4, '7766');
  assert.equal(c.referred_by, 'C001');
  assert.equal(c.renewal_date, '2027-02-19');
  const lg = L.readTable(path.join(dir, 'ledger.csv'), L.LEDGER_HEADER);
  const row = lg[lg.length - 1];
  assert.deepEqual([row.type, row.amount_kwd, row.customer_id, row.approved_by, row.receipt_ref, row.date], ['revenue', '15.000', 'C009', 'CEO+Finance', 'WAMD-777', TODAY]);
  assert.ok(!row.description.includes('ورد'), 'ledger must not contain the business name');

  // Ramadan one-off: no renewal date
  const ram = node('new-customer.js', ['--name', 'حلويات رمضان', '--category', 'sweets', '--plan', 'ramadan', '--source', 'instagram', '--paid', '--data', dir, '--today', TODAY]);
  assert.equal(ram.status, 0, ram.stderr);
  const c10 = L.readTable(path.join(dir, 'customers.csv'), L.CUSTOMER_HEADER).pop();
  assert.equal(c10.customer_id, 'C010');
  assert.equal(c10.renewal_date, '');
  assert.equal(L.readTable(path.join(dir, 'ledger.csv'), L.LEDGER_HEADER).pop().category, 'ramadan_pack');
});

test('E2E: renew / churn / lead conversion update rows; invalid input changes nothing', () => {
  const dir = tmpCopy();
  const get = (id) => L.readTable(path.join(dir, 'customers.csv'), L.CUSTOMER_HEADER).find((c) => c.customer_id === id);
  let r = node('new-customer.js', ['--renew', 'C005', '--paid', '--data', dir, '--today', TODAY]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(get('C005').renewal_date, '2027-02-20');
  assert.equal(L.readTable(path.join(dir, 'ledger.csv'), L.LEDGER_HEADER).pop().description, 'تجديد باقة بداية');
  r = node('new-customer.js', ['--churn', 'C007', '--notes', 'ما عندها وقت, بترجع بعد رمضان', '--data', dir, '--today', TODAY]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(get('C007').status, 'churned');
  assert.match(get('C007').notes, /بترجع بعد رمضان/);
  assert.match(get('C001').business_name, /"الريم", الجهراء/); // untouched rows survive a rewrite
  r = node('new-customer.js', ['--renew', 'C006', '--paid', '--data', dir, '--today', TODAY]); // lead -> active
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual([get('C006').status, get('C006').start_date, get('C006').renewal_date], ['active', TODAY, '2027-02-19']);
  assert.match(L.readTable(path.join(dir, 'ledger.csv'), L.LEDGER_HEADER).pop().description, /الشهر الأول/);

  const before = [fs.readFileSync(path.join(dir, 'customers.csv'), 'utf8'), fs.readFileSync(path.join(dir, 'ledger.csv'), 'utf8')];
  for (const args of [['--name', 'x', '--category', 'nope', '--plan', 'growth', '--source', 'instagram'], ['--renew', 'C003', '--paid'], ['--renew', 'C404']]) {
    r = node('new-customer.js', [...args, '--data', dir, '--today', TODAY]);
    assert.equal(r.status, 1, args.join(' '));
  }
  // A corrupt ledger blocks the write to customers.csv too.
  fs.appendFileSync(path.join(dir, 'ledger.csv'), '2027-01-20,revenue,"broken\n');
  r = node('new-customer.js', ['--name', 'x', '--category', 'other', '--plan', 'start', '--source', 'dm', '--paid', '--data', dir, '--today', TODAY]);
  assert.equal(r.status, 1);
  assert.equal(fs.readFileSync(path.join(dir, 'customers.csv'), 'utf8'), before[0]);
});

test('E2E: kpi.js writes an RTL Arabic report; renewals.js prints messages', () => {
  const dir = tmpCopy();
  const out = path.join(dir, 'KPI_REPORT.md');
  const k = node('kpi.js', ['--data', dir, '--out', out, '--today', TODAY]);
  assert.equal(k.status, 0, k.stderr);
  assert.match(k.stdout, /78\.500/);
  const md = fs.readFileSync(out, 'utf8');
  assert.ok(md.startsWith('<div dir="rtl">'));
  for (const s of ['النقد المتوفر', 'MRR', 'مؤشرات الإنذار', 'حارس الميزانية', '█']) assert.ok(md.includes(s), s);
  const rn = node('renewals.js', ['--data', dir, '--today', TODAY]);
  assert.equal(rn.status, 0, rn.stderr);
  for (const s of ['C007', 'C005', 'C008', 'C002', 'ومض', 'تحويل بنكي']) assert.ok(rn.stdout.includes(s), s);
  assert.ok(!rn.stdout.includes('EXAMPLE'));
  const tpl = node('renewals.js', ['--templates']);
  assert.equal(tpl.status, 0);
  assert.match(tpl.stdout, /استرجاع عميل ملغي/);
});
