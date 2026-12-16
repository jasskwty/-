// الحرب الطويلة: حملات عسكرية ومعارك إقليم بعد إقليم في كل دول العالم
import { chance, clamp, money, rand } from './util';
import { addNews, adj, pushModal, spend } from './helpers';
import { confiscatedPlayers } from './data';

export const KUWAIT_POS = { lon: 47.5, lat: 29.3 };
export const MIN_WAR_LOYALTY = 30;
export const BATTLE_EVERY = 4;
export const FORCE_OPTIONS = [
  { key: 0.3, label: 'حملة محدودة' },
  { key: 0.5, label: 'حملة واسعة' },
  { key: 0.75, label: 'حرب شاملة' },
];

// خطوط الإنزال البحري والجوي البعيدة
const NAVAL = {
  brazil: ['senegal', 'portugal', 'spain', 'morocco', 'nigeria'],
  argentina: ['brazil', 'uruguay', 'southafrica'],
  uruguay: ['brazil', 'argentina'],
  usa: ['uk', 'japan', 'mexico', 'canada', 'portugal'],
  canada: ['uk', 'usa'],
  mexico: ['usa', 'colombia', 'venezuela', 'spain'],
  venezuela: ['senegal', 'colombia', 'brazil', 'mexico'],
  colombia: ['venezuela', 'mexico', 'brazil'],
  australia: ['indonesia', 'japan', 'india'],
  indonesia: ['india', 'china', 'australia'],
  southafrica: ['ethiopia', 'nigeria', 'india'],
  japan: ['skorea', 'china'],
  skorea: ['china', 'japan'],
};

export const dist = (a, b) => Math.hypot(a.lon - b.lon, a.lat - b.lat);
export const isOwned = (c) => c.occupied || c.captured > 0;
export const warOf = (s, cid) => s.wars.find((w) => w.cid === cid);

// القواعد التي ننطلق منها: الكويت + ما نحتله + الحلفاء
export function bases(s) {
  return [KUWAIT_POS, ...s.countries.filter((c) => isOwned(c) || c.allied)];
}

export function canReach(s, c) {
  if (c.occupied) return true;
  const bs = bases(s);
  if (bs.some((b) => dist(b, c) <= 31)) return true;
  const links = NAVAL[c.id] || [];
  return s.countries.some((o) => links.includes(o.id) && (isOwned(o) || o.allied));
}

export const declareCost = (c) => Math.round(25 + c.defense * 0.45);
// الجيش الميداني للعدو أصغر من دفاعه الكلي، والجماعات المسلحة والعقوبات تنهكه
export function enemyField(s, c) {
  const ins = 1 - (c.insurgency || 0) / 220;
  const sanc = c.sanctionedByUs ? 0.92 : 1;
  return Math.round(c.defense * 0.66 * ins * sanc);
}

export function battleOdds(s, w) {
  const c = s.countries.find((x) => x.id === w.cid);
  const atk = attackPower(s, w);
  const capital = c.captured === c.provinces.length - 1;
  const def = w.enemy * (capital ? 1.2 : 1) * houthiBoost(s, c);
  return clamp(atk / (atk + def), 0.08, 0.92);
}

function houthiBoost(s, c) {
  if (c.id !== 'yemen' || !s.houthis || s.houthis.status === 'destroyed' || s.houthis.status === 'allied') return 1;
  return c.captured >= 2 ? 1 + s.houthis.strength / 120 : 1;
}

function attackPower(s, w) {
  const n = s.nation;
  const allies = s.countries.filter((o) => o.allied && !o.occupied).reduce((a, o) => a + o.defense * 0.05, 0);
  const air = w.airUntil && s.day < w.airUntil ? 1.15 : 1;
  return (w.force * (0.8 + n.loyalty / 250) + allies) * 1.1 * air;
}

// تقدير فرصة أول معركة قبل إعلان الحرب
export function previewOdds(s, c, frac) {
  const w = { cid: c.id, force: Math.round(s.nation.military * frac), enemy: enemyField(s, c), airUntil: 0 };
  return battleOdds(s, w);
}

export function declareWar(s, cid, frac) {
  const c = s.countries.find((x) => x.id === cid);
  const n = s.nation;
  if (!c || c.occupied || c.allied || warOf(s, cid) || n.loyalty < MIN_WAR_LOYALTY || !canReach(s, c)) return false;
  if (c.annexed) return false;
  const cost = declareCost(c);
  if (n.treasury < cost) return false;
  const force = Math.round(n.military * frac);
  if (force < 10) return false;
  spend(s, cost);
  adj(s, 'military', -force);
  c.hostility = 100;
  c.sanctionedByUs = false;
  const enemy = enemyField(s, c);
  s.wars.push({ cid, force, force0: force, enemy, enemy0: enemy, startDay: s.day, nextDay: s.day + 2, progress: 0, log: [], battles: 0, airUntil: 0, airReady: 0 });
  s.stats.invasions++;
  adj(s, 'reputation', c.insurgency > 50 ? -2 : -4);
  s.opposition.power = Math.min(100, s.opposition.power + 2);
  // الجيران يتوجسون
  s.countries.forEach((o) => {
    if (o.id !== c.id && !o.occupied && dist(o, c) < 25) o.hostility = clamp(o.hostility + 4, 0, 100);
  });
  if (s.gcc && s.gcc.members.includes(c.id)) s.gcc.members.forEach((m) => (s.gcc.support[m] = clamp(s.gcc.support[m] - 12, 0, 100)));
  addNews(s, `⚔️ عاجل: الكويت تعلن الحرب على ${c.name}! ${force} ألف جندي يعبرون الحدود نحو ${c.provinces[c.captured]}`, 'war');
  return true;
}

function logBattle(w, entry) {
  w.log.unshift(entry);
  if (w.log.length > 6) w.log.length = 6;
}

function captureProvince(s, c, w) {
  const share = 1 / c.provinces.length;
  const name = c.provinces[c.captured];
  c.captured++;
  w.progress = 0;
  const loot = Math.round(c.loot * share * 0.7);
  s.nation.treasury += loot;
  adj(s, 'kuwaitOil', c.oil * share);
  adj(s, 'electricity', c.power * share);
  adj(s, 'loyalty', 1.5);
  adj(s, 'popularity', 1);
  adj(s, 'reputation', -1);
  if (c.id === 'yemen' && c.captured >= c.provinces.length && s.houthis && s.houthis.status !== 'allied') s.houthis.status = 'destroyed';
  addNews(s, `🚩 سقوط ${name} في يد القوات الكويتية! غنائم ${money(loot)} (${c.captured}/${c.provinces.length} من ${c.name})`, 'war');
}

function conquer(s, c, w, how) {
  const rest = c.provinces.length - c.captured;
  const share = rest / c.provinces.length;
  s.nation.treasury += Math.round(c.loot * share * 0.7);
  adj(s, 'kuwaitOil', c.oil * share);
  adj(s, 'electricity', c.power * share);
  c.captured = c.provinces.length;
  c.occupied = true;
  c.unrest = 18;
  c.insurgency = 0;
  c.funded = false;
  s.nation.military += Math.round(w.force);
  s.wars = s.wars.filter((x) => x !== w);
  adj(s, 'loyalty', 5);
  adj(s, 'popularity', 3);
  adj(s, 'reputation', -4);
  s.countries.forEach((o) => {
    if (o.occupied || o.id === c.id || dist(o, c) > 25) return;
    o.hostility = clamp(o.hostility + 8, 0, 100);
    o.defense += 3;
  });
  if (c.id === 'yemen' && s.houthis) s.houthis.status = 'destroyed';
  addNews(s, `🎖️ ${how === 'surrender' ? 'استسلام' : 'سقوط عاصمة'} ${c.name}! العلم الكويتي يرفرف فوق ${c.provinces[c.provinces.length - 1]}`, 'war');
  s.lastAction = { ok: true, text: `تم احتلال ${c.name} بالكامل` };
  pushModal(s, {
    type: 'conquest',
    title: `🎖️ ${c.name} تحت السيطرة الكويتية`,
    icon: 'medal',
    text: `بعد ${w.battles} معركة و${s.day - w.startDay} يوماً من القتال، ${how === 'surrender' ? 'وقّعت حكومة ' + c.name + ' وثيقة الاستسلام' : 'سقطت العاصمة ' + c.provinces[c.provinces.length - 1]}. عادت ${Math.round(w.force)} ألف جندي للجيش. ماذا نفعل بالبلد؟`,
    data: { cid: c.id },
    options: [
      { label: 'تجنيد إجباري فوراً', hint: `+${Math.round(c.manpower * 0.5)} قوة · -6 سمعة · +20 اضطراب` },
      { label: 'مصادرة نجوم الكرة', hint: `${c.talent >= 70 ? 4 : 3} لاعبين بتقييم ~${c.talent} للنادي والمنتخب` },
      { label: 'الاثنين معاً', hint: 'أقصى استفادة · غضب شعبي كبير' },
      { label: 'لاحقاً', hint: 'نقرر من غرفة العمليات' },
    ],
  });
}

export function resolveConquest(s, d, i) {
  if (i === 0 || i === 2) conscript(s, d.cid);
  if (i === 1 || i === 2) confiscate(s, d.cid);
}

function defeat(s, c, w) {
  s.nation.military += Math.round(w.force);
  s.wars = s.wars.filter((x) => x !== w);
  const lost = c.captured > 0 ? c.provinces[c.captured - 1] : null;
  c.captured = Math.max(0, c.captured - 1);
  adj(s, 'loyalty', -9);
  adj(s, 'popularity', -6);
  adj(s, 'reputation', -2);
  c.hostility = 100;
  addNews(s, `💥 انهيار الحملة الكويتية في ${c.name}! انسحاب الفلول${lost ? ` وخسارة ${lost}` : ''}`, 'war');
  s.lastAction = { ok: false, text: `هزيمة في ${c.name}` };
}

function battle(s, w) {
  const c = s.countries.find((x) => x.id === w.cid);
  const prov = c.provinces[c.captured];
  const p = battleOdds(s, w);
  w.battles++;
  // العدو يعزز صفوفه تدريجياً
  w.enemy = Math.min(w.enemy0 * 1.2, w.enemy + c.defense * 0.012);
  if (chance(p)) {
    const dmg = w.enemy * rand(0.15, 0.27);
    const loss = w.force * rand(0.03, 0.07);
    w.enemy -= dmg;
    w.force -= loss;
    const gain = rand(34, 58) * clamp(p * 1.6, 0.7, 1.4);
    w.progress = Math.min(100, w.progress + gain);
    logBattle(w, { day: s.day, prov, win: true, txt: `نصر في معركة ${prov}: العدو خسر ${Math.round(dmg)} وخسرنا ${Math.round(loss)}` });
    if (w.progress >= 100) captureProvince(s, c, w);
  } else {
    const loss = w.force * rand(0.08, 0.15);
    const dmg = w.enemy * rand(0.03, 0.07);
    w.force -= loss;
    w.enemy -= dmg;
    w.progress = Math.max(0, w.progress - 12);
    logBattle(w, { day: s.day, prov, win: false, txt: `تراجع أمام ${prov}: خسرنا ${Math.round(loss)} والعدو ${Math.round(dmg)}` });
  }
  if (c.captured >= c.provinces.length) return conquer(s, c, w, 'capital');
  if (w.enemy <= w.enemy0 * 0.12) return conquer(s, c, w, 'surrender');
  if (w.force <= Math.max(4, w.force0 * 0.12)) return defeat(s, c, w);
}

export function processWars(s) {
  [...s.wars].forEach((w) => {
    if (s.day >= w.nextDay) {
      w.nextDay = s.day + BATTLE_EVERY;
      battle(s, w);
    }
  });
}

export function warAction(s, cid, kind) {
  const w = warOf(s, cid);
  if (!w) return false;
  const c = s.countries.find((x) => x.id === cid);
  const n = s.nation;
  if (kind === 'reinforce') {
    const add = Math.round(Math.min(n.military - 5, Math.max(10, n.military * 0.25)));
    if (add < 5) return false;
    adj(s, 'military', -add);
    w.force += add;
    w.force0 = Math.max(w.force0, w.force * 0.8);
    addNews(s, `🚚 تعزيزات: ${add} ألف جندي إضافي يتجهون إلى جبهة ${c.name}`, 'war');
  } else if (kind === 'air') {
    if (s.day < (w.airReady || 0) || n.treasury < 40) return false;
    spend(s, 40);
    w.enemy *= 0.88;
    w.airUntil = s.day + 8;
    w.airReady = s.day + 12;
    adj(s, 'reputation', -2);
    addNews(s, `✈️ غارات جوية كويتية مكثفة على مواقع ${c.name} قرب ${c.provinces[c.captured]}`, 'war');
  } else if (kind === 'ceasefire') {
    n.military += Math.round(w.force);
    s.wars = s.wars.filter((x) => x !== w);
    adj(s, 'reputation', 3);
    c.hostility = 90;
    addNews(s, `🕊️ هدنة مع ${c.name}${c.captured ? `: الكويت تحتفظ بـ${c.provinces.slice(0, c.captured).join('، ')}` : ''}`, 'war');
  } else return false;
  return true;
}

// تكلفة الحروب الشهرية وإرهاقها
export function monthlyWars(s) {
  if (s.wars.length) {
    adj(s, 'popularity', -0.6 * s.wars.length);
    s.opposition.power = Math.min(100, s.opposition.power + 0.4 * s.wars.length);
  }
}

// ====== أفعال الاحتلال ======
export function conscript(s, cid) {
  const c = s.countries.find((x) => x.id === cid);
  if (!c || !c.occupied || c.conscripted) return false;
  c.conscripted = true;
  c.unrest = Math.min(100, c.unrest + 20);
  adj(s, 'military', c.manpower * 0.5);
  s.nation.manpower += c.manpower;
  adj(s, 'reputation', -6);
  adj(s, 'popularity', -1);
  addNews(s, `🪖 فرض التجنيد الإجباري في ${c.name}: انضمام ${c.manpower} ألف مجند للجيش الكويتي`, 'war');
  return true;
}

export function confiscate(s, cid) {
  const c = s.countries.find((x) => x.id === cid);
  if (!c || !c.occupied || c.confiscated) return false;
  c.confiscated = true;
  c.unrest = Math.min(100, c.unrest + 10);
  const ps = confiscatedPlayers(c).map((p) => ({ ...p, eligible: true, wage: Math.round(p.wage * 0.5 * 100) / 100 }));
  s.squad.push(...ps);
  adj(s, 'reputation', -5);
  const nt = Object.values(s.teams).find((t) => t.kind === 'nation' && (t.country === c.id || t.name === c.name || (c.id === 'uk' && t.name === 'إنجلترا')));
  if (nt) {
    nt.penalty = (nt.penalty || 0) + 7;
    nt.rating = Math.max(35, nt.rating - 7);
  }
  addNews(s, `⚽ ضم ${ps.length} من نجوم ${c.name} إلى ${s.club.name} والمنتخب: ${ps.map((p) => p.name).join('، ')}`, 'transfer');
  return true;
}
