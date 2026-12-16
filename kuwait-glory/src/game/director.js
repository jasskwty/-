// وضع المالك: الرئيس يموّل فقط، والمدير الرياضي والمدرب يديرون النادي
import { money } from './util';
import { addNews, spend } from './helpers';
import { makeMarket } from './data';
import { FACILITY_COST } from './facilities';

export const FUNDING = [
  { label: 'بدون', amount: 0 },
  { label: 'أساسي', amount: 15 },
  { label: 'طموح', amount: 40 },
  { label: 'ضخم', amount: 80 },
  { label: 'خيالي', amount: 150 },
];

export function logDirector(s, text) {
  s.club.log = s.club.log || [];
  s.club.log.unshift({ day: s.day, text });
  if (s.club.log.length > 10) s.club.log.length = 10;
}

export function inject(s, amount) {
  if (s.nation.treasury < amount) return false;
  spend(s, amount);
  s.club.budget = (s.club.budget || 0) + amount;
  logDirector(s, `💰 الرئيس يضخ ${money(amount)} في ميزانية النادي`);
  return true;
}

// يُستدعى شهرياً: المدير يصرف الميزانية بذكاء
export function monthlyDirector(s, { pickXI, transferTerms, valueFor }) {
  if (!s.ownerMode) return;
  const c = s.club;
  const fund = FUNDING[c.funding ?? 1].amount;
  if (fund) {
    spend(s, fund);
    c.budget = (c.budget || 0) + fund;
  }
  // تحديث المرافق
  const order = ['training', 'medical', 'academy', 'stadium'];
  const fac = order.filter((k) => c.facilities[k] < 5).sort((a, b) => c.facilities[a] - c.facilities[b])[0];
  if (fac) {
    const cost = FACILITY_COST[c.facilities[fac]];
    if (c.budget >= cost * 2.5) {
      c.budget -= cost;
      c.facilities[fac]++;
      logDirector(s, `🏗️ تطوير المرافق (${fac === 'training' ? 'التدريب' : fac === 'medical' ? 'الطبي' : fac === 'academy' ? 'الأكاديمية' : 'الملعب'}) للمستوى ${c.facilities[fac]}`);
    }
  }
  // الصفقات
  if ((c.funding ?? 1) >= 3) s.market = makeMarket(Math.min(4, Math.floor(c.prestige / 25)), true);
  let bought = 0;
  const market = [...s.market].sort((a, b) => b.rating - a.rating);
  for (const p of market) {
    if (bought >= 2 || s.squad.length >= 30) break;
    const xi = pickXI(s.squad, c.formation, []);
    const same = xi.filter((x) => x.slot === p.pos);
    const weakest = same.length ? Math.min(...same.map((x) => x.rating)) : 0;
    if (p.rating < weakest + 3) continue;
    const t = transferTerms(s, p);
    if (t.fee > c.budget) continue;
    c.budget -= t.fee;
    s.market = s.market.filter((x) => x.id !== p.id);
    s.squad.push({ ...p, wage: t.wage, bargain: false });
    c.prestige = Math.min(100, c.prestige + (p.rating >= 85 ? 2 : 0.5));
    bought++;
    logDirector(s, `✍️ التعاقد مع ${p.name} (${p.rating}) مقابل ${money(t.fee)}`);
    addNews(s, `✍️ المدير الرياضي لـ${c.name} يضم ${p.name} (${p.rating})`, 'transfer');
  }
  // بيع الفائض
  while (s.squad.length > 28) {
    const xiIds = new Set(pickXI(s.squad, c.formation, []).map((x) => x.id));
    const out = s.squad.filter((p) => !xiIds.has(p.id)).sort((a, b) => a.rating - b.rating)[0];
    if (!out) break;
    const fee = Math.round(valueFor(out.rating, out.age) * 0.7 * 10) / 10;
    s.squad = s.squad.filter((p) => p.id !== out.id);
    c.budget += fee;
    logDirector(s, `💸 بيع ${out.name} (${out.rating}) بـ${money(fee)}`);
  }
  c.budget = Math.round(c.budget * 10) / 10;
}
