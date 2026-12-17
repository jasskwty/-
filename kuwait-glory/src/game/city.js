// طبقة "المدينة والظل": منشآت جديدة، الحياة الليلية، شبكات التوزيع السرية، جيل كروي جديد، وأحداث القصة
// (إضافة فوق اللعبة القديمة بدون تعديل أنظمتها)
import { chance, clamp, money, pick, rand, randInt, uid } from './util';
import { addNews, adj, posBonus, spend } from './helpers';
import { makePlayer } from './data';

// ===== تأثيرات عامة =====
export function fx(s, e = {}) {
  const c = s.city;
  if (e.t) s.nation.treasury = Math.round((s.nation.treasury + e.t) * 10) / 10;
  if (e.pop) adj(s, 'popularity', e.pop);
  if (e.loy) adj(s, 'loyalty', e.loy);
  if (e.rep) adj(s, 'reputation', e.rep);
  if (e.mil) adj(s, 'military', e.mil);
  if (e.elec) adj(s, 'electricity', e.elec);
  if (e.oil) adj(s, 'kuwaitOil', e.oil);
  if (e.opp) s.opposition.power = clamp(s.opposition.power + e.opp, 0, 100);
  if (e.fear) s.fear = clamp(s.fear + e.fear, 0, 100);
  if (e.heat && c) c.drugs.heat = clamp(c.drugs.heat + e.heat, 0, 100);
  if (e.addict && c) c.addiction = clamp(c.addiction + e.addict, 0, 100);
  if (e.youth && c) c.youthMood = clamp(c.youthMood + e.youth, 0, 100);
  if (e.crime && c) c.crime = clamp(c.crime + e.crime, 0, 100);
  if (e.club) s.club.morale = clamp(s.club.morale + e.club, 0, 100);
  if (e.nat) s.national.morale = clamp(s.national.morale + e.nat, 0, 100);
}

export function cityLog(s, text) {
  const c = s.city;
  c.log.unshift({ day: s.day, text });
  if (c.log.length > 25) c.log.length = 25;
}

// ===== المنشآت الجديدة =====
// m: تأثير شهري لكل مستوى · inc: دخل شهري لكل مستوى (مليون $)
export const BUILDINGS = {
  // الحياة الليلية والترفيه
  nightclub: { g: 'الحياة الليلية', name: 'مرقص ونادي ليلي', max: 6, cost: (l) => 38 + l * 30, days: 15, inc: 4, m: { youth: 1.2, rep: -0.15, opp: 0.25, crime: 0.4 }, desc: '+4M/شهر · الشباب مبسوطين · يزعّل المحافظين' },
  lounge: { g: 'الحياة الليلية', name: 'لاونج وكافيهات فخمة', max: 6, cost: (l) => 22 + l * 15, days: 10, inc: 2, m: { youth: 0.8, pop: 0.15 }, desc: '+2M/شهر · +رضا الشباب' },
  casino: { g: 'الحياة الليلية', name: 'كازينو عالمي', max: 3, cost: (l) => 180 + l * 135, days: 50, inc: 15, m: { rep: -0.4, opp: 0.6, crime: 0.8 }, desc: '+15M/شهر · غسيل أموال (-حرارة) · غضب ديني' },
  beach: { g: 'الحياة الليلية', name: 'منتجع شاطئي وحفلات بحرية', max: 4, cost: (l) => 90 + l * 60, days: 30, inc: 6, m: { youth: 0.6, rep: 0.1 }, desc: '+6M/شهر · سياحة' },
  // خدمات الشعب
  hospital: { g: 'خدمات الشعب', name: 'مستشفى تخصصي', max: 5, cost: (l) => 105 + l * 60, days: 40, inc: 0, m: { pop: 0.5, addict: -1.2 }, desc: '+0.5 رضا/شهر · علاج الإدمان' },
  university: { g: 'خدمات الشعب', name: 'جامعة عالمية', max: 4, cost: (l) => 135 + l * 90, days: 60, inc: 2, m: { rep: 0.35, youth: 0.3 }, desc: '+سمعة · مواهب' },
  housing: { g: 'خدمات الشعب', name: 'مدينة إسكانية', max: 6, cost: (l) => 120 + l * 60, days: 45, inc: 0, m: { pop: 0.8 }, desc: '+0.8 رضا/شهر' },
  metro: { g: 'خدمات الشعب', name: 'مترو الكويت', max: 3, cost: (l) => 225 + l * 150, days: 90, inc: 2, m: { pop: 0.6, rep: 0.15 }, desc: '+رضا · +سمعة' },
  desal: { g: 'خدمات الشعب', name: 'محطة تحلية وكهرباء', max: 4, cost: (l) => 150 + l * 90, days: 50, inc: 0, m: { elec: 1.2, pop: 0.2 }, desc: '+1.2 كهرباء/شهر' },
  mosque: { g: 'خدمات الشعب', name: 'جامع كبير ومراكز دينية', max: 4, cost: (l) => 45 + l * 30, days: 20, inc: 0, m: { opp: -0.5, pop: 0.2, crime: -0.3 }, desc: '-معارضة · يوازن المراقص' },
  police: { g: 'خدمات الشعب', name: 'مراكز شرطة حديثة', max: 5, cost: (l) => 60 + l * 38, days: 25, inc: 0, m: { crime: -1.2, opp: -0.2 }, desc: '-جريمة · لكن تكشف شبكاتك أسرع!' },
  // الاقتصاد
  airport: { g: 'الاقتصاد', name: 'مطار دولي ضخم', max: 3, cost: (l) => 300 + l * 180, days: 80, inc: 11, m: { rep: 0.2 }, desc: '+11M/شهر سياحة وطيران' },
  port: { g: 'الاقتصاد', name: 'ميناء تجاري', max: 4, cost: (l) => 210 + l * 120, days: 70, inc: 9, m: {}, desc: '+9M/شهر · طريق تهريب بحري' },
  mall: { g: 'الاقتصاد', name: 'مول عملاق', max: 5, cost: (l) => 105 + l * 60, days: 35, inc: 5, m: { pop: 0.2, youth: 0.3 }, desc: '+5M/شهر · غسيل أموال' },
  tech: { g: 'الاقتصاد', name: 'مدينة تقنية', max: 3, cost: (l) => 330 + l * 225, days: 100, inc: 18, m: { rep: 0.4 }, desc: '+18M/شهر بدون نفط' },
  refinery: { g: 'الاقتصاد', name: 'مصفاة بتروكيماويات', max: 3, cost: (l) => 240 + l * 135, days: 70, inc: 8, m: { oil: 0.4 }, desc: '+8M · يبطّئ نضوب النفط' },
  bourse: { g: 'الاقتصاد', name: 'بورصة ومركز مالي', max: 3, cost: (l) => 195 + l * 150, days: 60, inc: 0, m: { rep: 0.2 }, desc: 'عائد 0.4% من الخزينة شهرياً (لين 40M لكل مستوى)' },
  media: { g: 'الاقتصاد', name: 'مدينة إعلامية', max: 3, cost: (l) => 135 + l * 90, days: 45, inc: 4, m: { rep: 0.3, opp: -0.3 }, desc: '+4M · تلميع صورتك' },
  // القوة
  base: { g: 'القوة والأمن', name: 'قاعدة عسكرية', max: 5, cost: (l) => 165 + l * 105, days: 50, inc: 0, m: { mil: 5, loy: 0.3 }, desc: '+5 قوة/شهر · +ولاء' },
  prison: { g: 'القوة والأمن', name: 'سجن مركزي محصّن', max: 3, cost: (l) => 90 + l * 60, days: 30, inc: 0, m: { opp: -0.7, fear: 1, rep: -0.2 }, desc: '-معارضة · +خوف' },
  intelhq: { g: 'القوة والأمن', name: 'مقر استخبارات سري', max: 3, cost: (l) => 150 + l * 120, days: 45, inc: 0, m: { heat: -1.5, opp: -0.3 }, desc: '-حرارة الشبكات · كشف المؤامرات' },
  // الرياضة والجيل الجديد
  arena: { g: 'الرياضة', name: 'مجمع رياضي أولمبي', max: 3, cost: (l) => 180 + l * 120, days: 60, inc: 3, m: { nat: 1, pop: 0.2 }, desc: '+معنويات المنتخب' },
};

// ===== شبكة التوزيع السرية (خيالية) =====
export const AREAS = [
  { id: 'capital', name: 'العاصمة' },
  { id: 'hawalli', name: 'حولي' },
  { id: 'farwaniya', name: 'الفروانية' },
  { id: 'jahra', name: 'الجهراء' },
  { id: 'ahmadi', name: 'الأحمدي' },
  { id: 'mubarak', name: 'مبارك الكبير' },
];
export const NETWORK_NAMES = ['شبكة «الظل»', 'شبكة «العقرب»', 'شبكة «الليل الطويل»'];
export const areaCost = (lvl) => 15 + lvl * 15;
export const routeCost = (c) => Math.round(40 + c.defense * 0.25);

// ===== الجيل الكروي الجديد =====
export const YOUTH = {
  schools: { name: 'مدارس كروية بكل منطقة', max: 5, cost: (l) => 30 + l * 22, desc: '+عدد المواهب' },
  league: { name: 'دوري ناشئين وطني', max: 5, cost: (l) => 38 + l * 30, desc: '+تطور المواهب' },
  scouts: { name: 'كشافة بالمدارس والفرجان', max: 5, cost: (l) => 22 + l * 15, desc: '+فرصة المواهب الخارقة' },
  camps: { name: 'معسكرات بأوروبا', max: 5, cost: (l) => 60 + l * 45, desc: '+سقف الموهبة' },
  elite: { name: 'أكاديمية النخبة الوطنية', max: 3, cost: (l) => 180 + l * 150, desc: 'جيل ذهبي · موهبة كل شهر' },
};
const BOYS = ['عبدالعزيز', 'مشاري', 'فيصل', 'حمود', 'بدر', 'طلال', 'يعقوب', 'عيسى', 'سلمان', 'راشد', 'نايف', 'زياد', 'عذبي', 'دعيج', 'مساعد', 'شملان', 'جراح', 'ثامر'];
const FAMS = ['العنزي', 'الشمري', 'الهاجري', 'العجمي', 'الكندري', 'الرومي', 'البناي', 'الدوسري', 'الفضلي', 'الصالح', 'المطوع', 'الخرافي', 'القطان', 'الحربي'];

export function makeCity() {
  return {
    b: {}, // مستويات المنشآت
    builds: [], // قيد الإنشاء
    drugs: { name: pick(NETWORK_NAMES), areas: {}, routes: {}, heat: 0, total: 0, busts: 0, active: false },
    youth: { prog: {}, prospects: [], graduated: 0, golden: false },
    addiction: 5,
    youthMood: 50,
    crime: 15,
    arcs: {}, // تقدم القصص المتسلسلة
    seen: {}, // آخر ظهور لكل حدث
    stats: { income: 0, events: 0 },
    log: [],
    lastIncome: 0,
  };
}
export const lvl = (s, k) => s.city?.b[k] || 0;
export const buildingNow = (s, k) => s.city.builds.find((x) => x.key === k);

export function cityBuild(s, key) {
  const B = BUILDINGS[key];
  const l = lvl(s, key);
  if (!B || l >= B.max || buildingNow(s, key)) return false;
  const cost = B.cost(l);
  if (s.nation.treasury < cost) return false;
  spend(s, cost);
  s.city.builds.push({ key, done: s.day + B.days, start: s.day });
  addNews(s, `🏗️ بدء إنشاء «${B.name}» (المستوى ${l + 1}) بتكلفة ${money(cost)}`, 'econ');
  return true;
}

// ===== الشبكة =====
export function netTotal(s) {
  const d = s.city.drugs;
  return Object.values(d.areas).reduce((a, b) => a + b, 0) + Object.values(d.routes).reduce((a, b) => a + b, 0) * 2;
}
export function netAction(s, kind, id) {
  const d = s.city.drugs;
  const n = s.nation;
  if (kind === 'area') {
    const l = d.areas[id] || 0;
    if (l >= 5 || !AREAS.find((a) => a.id === id)) return false;
    const cost = areaCost(l);
    if (n.treasury < cost) return false;
    spend(s, cost);
    d.areas[id] = l + 1;
    d.active = true;
    fx(s, { heat: 3 + l });
    cityLog(s, `🕶️ ${d.name} تتوسع في ${AREAS.find((a) => a.id === id).name} (المستوى ${l + 1})`);
  } else if (kind === 'route') {
    const c = s.countries.find((x) => x.id === id);
    if (!c || (d.routes[id] || 0) >= 3) return false;
    const cost = routeCost(c);
    if (n.treasury < cost) return false;
    spend(s, cost);
    d.routes[id] = (d.routes[id] || 0) + 1;
    d.active = true;
    fx(s, { heat: 5 });
    if (!c.occupied) c.hostility = clamp(c.hostility + 4, 0, 100);
    cityLog(s, `🚤 خط تهريب جديد إلى ${c.name}`);
  } else if (kind === 'bribe') {
    const cost = 20 + Math.round(d.heat * 0.6);
    if (n.treasury < cost || d.heat <= 0) return false;
    spend(s, cost);
    fx(s, { heat: -18 });
    cityLog(s, '💼 رشاوى لضباط المكافحة: الحرارة تنخفض');
  } else if (kind === 'launder') {
    const fronts = lvl(s, 'casino') * 2 + lvl(s, 'mall') + lvl(s, 'nightclub') * 0.5 + lvl(s, 'port');
    if (fronts < 1 || n.treasury < 10) return false;
    spend(s, 10);
    fx(s, { heat: -Math.min(25, 6 + fronts * 3) });
    cityLog(s, '🧺 غسيل أموال عبر المشاريع الواجهة');
  } else if (kind === 'scapegoat') {
    if (d.heat < 20) return false;
    fx(s, { heat: -30, fear: 4, rep: -1 });
    const a = Object.keys(d.areas).find((k) => d.areas[k] > 0);
    if (a) d.areas[a] -= 1;
    cityLog(s, '🎭 التضحية بأحد الموزعين: اعتقال استعراضي أمام الإعلام');
    addNews(s, '🚔 الداخلية تعلن ضبط عصابة توزيع كبرى… والرئيس يشيد بجهود الشرطة', 'politics');
  } else if (kind === 'shutdown') {
    d.areas = {};
    d.routes = {};
    d.active = false;
    fx(s, { heat: -40 });
    cityLog(s, '🧯 إغلاق الشبكة بالكامل ومحو الأدلة');
  } else return false;
  return true;
}

// ===== الجيل الكروي الجديد =====
export function youthInvest(s, key) {
  const Y = YOUTH[key];
  const y = s.city.youth;
  const l = y.prog[key] || 0;
  if (!Y || l >= Y.max) return false;
  const cost = Y.cost(l);
  if (s.nation.treasury < cost) return false;
  spend(s, cost);
  y.prog[key] = l + 1;
  cityLog(s, `⚽ مشروع الجيل الجديد: «${Y.name}» المستوى ${l + 1}`);
  return true;
}
function newProspect(s) {
  const y = s.city.youth;
  const p = y.prog;
  const scoutLuck = (p.scouts || 0) * 0.04 + (p.elite || 0) * 0.08;
  const wonder = chance(0.03 + scoutLuck);
  const pot = clamp(Math.round(62 + (p.camps || 0) * 4 + (p.elite || 0) * 6 + (p.league || 0) * 2 + rand(-6, 8) + (wonder ? 14 : 0)), 55, 97);
  const pr = {
    id: uid('y'),
    name: `${pick(BOYS)} ${pick(FAMS)}`,
    pos: pick(['GK', 'DF', 'DF', 'MF', 'MF', 'FW', 'FW']),
    age: randInt(14, 16),
    rating: Math.round(rand(30, 40) + (p.league || 0) * 1.5),
    potential: pot,
    wonder,
    born: s.day,
  };
  y.prospects.unshift(pr);
  if (y.prospects.length > 18) y.prospects.length = 18;
  if (wonder) addNews(s, `🌟 الكشافة يكتشفون موهبة خارقة: ${pr.name} (${pr.age} سنة، سقف ${pr.potential})!`, 'national');
}
export function promoteProspect(s, id, to) {
  const y = s.city.youth;
  const pr = y.prospects.find((x) => x.id === id);
  if (!pr || pr.rating < 45) return false;
  const pl = makePlayer({ name: pr.name, pos: pr.pos, rating: pr.rating, age: Math.max(17, pr.age), kuwaiti: true, origin: 'academy' });
  pl.potential = pr.potential;
  pl.wage = 0.05;
  if (to === 'club') {
    if (s.squad.length >= 32) return false;
    s.squad.push(pl);
  } else s.natPool.push(pl);
  y.prospects = y.prospects.filter((x) => x.id !== id);
  y.graduated++;
  addNews(s, `🎓 ${pr.name} (${pr.rating}، سقف ${pr.potential}) يتخرج من مشروع الجيل الجديد إلى ${to === 'club' ? s.club.name : 'المنتخب'}`, 'national');
  return true;
}

// ===== يومياً =====
export function dailyCity(s) {
  const c = s.city;
  if (!c) return;
  const done = c.builds.filter((x) => s.day >= x.done);
  if (done.length) {
    c.builds = c.builds.filter((x) => s.day < x.done);
    done.forEach((x) => {
      c.b[x.key] = (c.b[x.key] || 0) + 1;
      addNews(s, `🎉 افتتاح «${BUILDINGS[x.key].name}» (المستوى ${c.b[x.key]})`, 'econ');
      if (x.key === 'nightclub' && c.b.nightclub === 1) addNews(s, '🪩 أول مرقص رسمي بالكويت يفتح أبوابه… طوابير الشباب للصبح والمحافظون غاضبون', 'politics');
    });
  }
}

// ===== شهرياً =====
export function monthlyCity(s) {
  const c = s.city;
  if (!c) return;
  let income = 0;
  // المنشآت
  Object.entries(c.b).forEach(([k, l]) => {
    const B = BUILDINGS[k];
    if (!B || !l) return;
    income += (B.inc || 0) * l * (['airport', 'beach', 'casino'].includes(k) ? 0.6 + s.nation.electricity / 250 : 1);
    const m = {};
    Object.entries(B.m).forEach(([e, v]) => (m[e] = v * l));
    fx(s, m);
  });
  if (lvl(s, 'bourse')) income += Math.min(40, Math.max(0, s.nation.treasury) * 0.004) * lvl(s, 'bourse');
  // الشبكة السرية
  const d = c.drugs;
  const tot = netTotal(s);
  if (tot > 0) {
    const netInc = tot * 4 * (1 + lvl(s, 'nightclub') * 0.06) * (1 - d.heat / 250);
    income += netInc;
    const shield = 1 - Math.min(0.6, posBonus(s, 'police') * 0.25 + posBonus(s, 'intel') * 0.2 + posBonus(s, 'interior') * 0.15);
    const heatGain = (tot * 0.9 + lvl(s, 'police') * 0.8) * shield - lvl(s, 'casino') * 1.2
    fx(s, { heat: Math.max(0.3, heatGain), addict: tot * 0.35, crime: tot * 0.15 });
    c.stats.netIncome = Math.round(netInc);
  } else {
    fx(s, { heat: -4 });
    c.stats.netIncome = 0;
  }
  // آثار المجتمع
  if (c.addiction > 30) fx(s, { pop: -(c.addiction - 30) / 40 });
  if (c.crime > 50) fx(s, { pop: -(c.crime - 50) / 30, rep: -0.3 });
  if (c.youthMood > 70) fx(s, { pop: 0.4 });
  if (c.youthMood < 30) fx(s, { opp: 0.5 });
  c.youthMood = clamp(c.youthMood + (50 - c.youthMood) * 0.04, 0, 100);
  c.crime = clamp(c.crime + (15 - c.crime) * 0.03, 0, 100);
  c.addiction = clamp(c.addiction - 0.4, 0, 100);
  s.nation.treasury = Math.round((s.nation.treasury + income) * 10) / 10;
  c.lastIncome = Math.round(income);
  // الجيل الجديد
  const y = c.youth;
  const p = y.prog;
  const prog = Object.values(p).reduce((a, b) => a + b, 0);
  if (prog > 0) {
    const n = (p.schools || 0) >= 3 ? 2 : 1;
    for (let i = 0; i < n; i++) if (chance(0.45 + (p.schools || 0) * 0.1 + (p.elite || 0) * 0.15)) newProspect(s);
    y.prospects.forEach((pr) => {
      if (pr.rating < pr.potential) pr.rating = Math.min(pr.potential, pr.rating + rand(1, 2.2) + (p.league || 0) * 0.35 + (p.camps || 0) * 0.3);
      pr.rating = Math.round(pr.rating * 10) / 10;
      if ((s.day - pr.born) % 365 < 30) pr.age = Math.min(19, pr.age + (chance(0.08) ? 1 : 0));
    });
    if (!y.golden && y.prospects.filter((x) => x.potential >= 85).length >= 4) {
      y.golden = true;
      fx(s, { pop: 6, nat: 15 });
      addNews(s, '🏅 الصحافة العالمية: «الكويت تصنع جيلاً ذهبياً» — 4 مواهب بسقف 85+ في مشروع الجيل الجديد', 'national');
    }
  }
}
