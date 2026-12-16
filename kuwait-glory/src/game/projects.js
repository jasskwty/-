// مشاريع تدر الأموال: ملاعب، منتزهات، فنادق، مدينة ترفيه، حفلات غنائية، واستضافة البطولات
import { chance, clamp, money, pick, rand, yearOf } from './util';
import { addNews, adj, spend } from './helpers';

export const PROJECTS = {
  stadiums: { name: 'ملعب دولي جديد', icon: 'stadium', max: 5, cost: (l) => 110 * (l + 1), days: 45, desc: '+5M/شهر · +2 رضا · مطلوب للاستضافة' },
  parks: { name: 'منتزه عام', icon: 'park', max: 5, cost: (l) => 35 * (l + 1), days: 20, desc: '+4 رضا فوراً · +0.3 رضا/شهر · سياحة' },
  hotels: { name: 'فنادق ومنتجعات', icon: 'hotel', max: 4, cost: (l) => 80 * (l + 1), days: 40, desc: '+9M/شهر سياحة · يرفع أرباح الحفلات' },
  fun: { name: 'مدينة ترفيهية عملاقة', icon: 'fun', max: 3, cost: (l) => 200 * (l + 1), days: 75, desc: '+20M/شهر · +2 سمعة' },
  arms: { name: 'مصنع ذخيرة وطني', icon: 'arms', max: 3, cost: (l) => 130 * (l + 1), days: 60, desc: '+3 قوة عسكرية كل شهر' },
};

export function makeProjects() {
  return { stadiums: 0, parks: 0, hotels: 0, fun: 0, arms: 0 };
}

export const building = (s, key) => s.builds.find((b) => b.key === key);

export function startBuild(s, key) {
  const p = PROJECTS[key];
  const lvl = s.projects[key];
  if (!p || lvl >= p.max || building(s, key)) return false;
  const cost = p.cost(lvl);
  if (s.nation.treasury < cost) return false;
  spend(s, cost);
  s.builds.push({ key, done: s.day + p.days, start: s.day });
  addNews(s, `🏗️ وضع حجر الأساس لمشروع «${p.name}» (المرحلة ${lvl + 1}) بتكلفة ${money(cost)}`, 'econ');
  return true;
}

export function processBuilds(s) {
  const done = s.builds.filter((b) => s.day >= b.done);
  if (!done.length) return;
  s.builds = s.builds.filter((b) => s.day < b.done);
  done.forEach((b) => {
    s.projects[b.key]++;
    const p = PROJECTS[b.key];
    if (b.key === 'parks') adj(s, 'popularity', 4);
    if (b.key === 'stadiums') adj(s, 'popularity', 2);
    if (b.key === 'fun') adj(s, 'reputation', 2);
    addNews(s, `🎉 افتتاح «${p.name}» (المستوى ${s.projects[b.key]}) بحضور الرئيس`, 'econ');
  });
}

export function projectsIncome(s) {
  const pr = s.projects;
  const elec = 0.4 + s.nation.electricity / 170;
  return pr.stadiums * 5 + pr.parks * 2 + (pr.hotels * 9 + pr.fun * 20) * elec;
}

export function monthlyProjects(s) {
  const pr = s.projects;
  if (pr.parks) adj(s, 'popularity', pr.parks * 0.3);
  if (pr.arms) adj(s, 'military', pr.arms * 3);
}

// ===== الحفلات الغنائية (أسماء فنانين خيالية) =====
export const CONCERTS = {
  local: { name: 'حفل نجم محلي', cost: 20, min: 25, max: 55, pop: 4, rep: 0, cd: 15, singers: ['«بو فهد الطرب»', '«فرقة البحّارة»', '«نجمة الكويت»'] },
  arab: { name: 'حفل نجم عربي كبير', cost: 60, min: 70, max: 150, pop: 6, rep: 1, cd: 30, singers: ['«سلطان الطرب»', '«لؤلؤة الخليج»', '«قيصر المسرح»', '«صوت الصحراء»'] },
  global: { name: 'حفل نجم عالمي', cost: 150, min: 160, max: 380, pop: 8, rep: 3, cd: 60, needs: 1, singers: ['«ستار إكس»', '«ذا نوفا»', '«ليدي لونا»', '«بلاتينيوم»'] },
};

export function concertMult(s) {
  const pr = s.projects;
  return (1 + pr.parks * 0.05 + pr.fun * 0.12 + pr.hotels * 0.1 + pr.stadiums * 0.05) * (s.nation.electricity < 30 ? 0.5 : 1) * (0.8 + s.nation.reputation / 250);
}

export function holdConcert(s, key) {
  const c = CONCERTS[key];
  const cdKey = `concert_${key}`;
  if (!c || (s.cooldowns[cdKey] && s.day < s.cooldowns[cdKey]) || (c.needs && s.projects.stadiums < c.needs)) return false;
  if (s.nation.treasury < c.cost) return false;
  spend(s, c.cost);
  s.cooldowns[cdKey] = s.day + c.cd;
  const singer = pick(c.singers);
  if (chance(s.nation.electricity < 35 ? 0.3 : 0.08)) {
    const rev = Math.round(c.cost * 0.4);
    s.nation.treasury += rev;
    adj(s, 'popularity', -2);
    addNews(s, `😬 انقطاع الكهرباء يفسد حفل ${singer}! الجمهور يغادر غاضباً`, 'econ');
    s.lastAction = { ok: false, text: `فشل حفل ${singer}` };
    return true;
  }
  const rev = Math.round(rand(c.min, c.max) * concertMult(s));
  s.nation.treasury += rev;
  adj(s, 'popularity', c.pop);
  if (c.rep) adj(s, 'reputation', c.rep);
  addNews(s, `🎤 ${singer} يشعل الكويت بحفل أسطوري! أرباح ${money(rev - c.cost)} صافية`, 'econ');
  s.lastAction = { ok: true, text: `حفل ${singer}: +${money(rev)}` };
  return true;
}

// ===== استضافة البطولات =====
export function makeHosting() {
  return { gulfYear: 0, acf: null, wc: null, acfTried: 0, wcTried: 0 };
}

export function nextAcfYear(s) {
  const y = yearOf(s.day);
  return y % 2 === 0 ? y + 2 : y + 1;
}
export function nextWcYear(s) {
  const y = yearOf(s.day);
  return Math.max(3, y % 2 === 1 ? y + 2 : y + 1);
}

export function bidChance(s, kind) {
  const pr = s.projects;
  const rep = s.nation.reputation;
  if (kind === 'acf') return clamp(0.3 + rep / 250 + pr.stadiums * 0.08 + pr.hotels * 0.04, 0.05, 0.9);
  return clamp(0.15 + rep / 300 + pr.stadiums * 0.06 + pr.hotels * 0.04 + pr.fun * 0.05, 0.05, 0.85);
}

export const HOSTING = {
  gulf: { name: 'كأس الخليج', cost: 60, needs: 1 },
  acf: { name: 'كأس آسيا', cost: 120, needs: 2 },
  wc: { name: 'كأس العالم', cost: 280, needs: 4 },
};

export function hostAction(s, kind) {
  const h = s.hosting;
  const pr = s.projects;
  const y = yearOf(s.day);
  const H = HOSTING[kind];
  if (!H || pr.stadiums < H.needs || s.nation.treasury < H.cost) return false;
  if (kind === 'gulf') {
    if (h.gulfYear === y) return false;
    spend(s, H.cost);
    h.gulfYear = y;
    const rev = Math.round(90 + pr.stadiums * 25 + pr.hotels * 15);
    s.nation.treasury += rev;
    adj(s, 'popularity', 7);
    s.national.prestige = Math.min(100, s.national.prestige + 3);
    s.national.morale = Math.min(100, s.national.morale + 10);
    if (s.gcc && !s.gcc.unified) s.gcc.members.forEach((m) => (s.gcc.support[m] = clamp(s.gcc.support[m] + 3, 0, 100)));
    addNews(s, `🏟️ الكويت تستضيف كأس الخليج بنجاح باهر! إيرادات ${money(rev)} وأجواء احتفالية`, 'national');
    return true;
  }
  const target = kind === 'acf' ? nextAcfYear(s) : nextWcYear(s);
  const tried = kind === 'acf' ? 'acfTried' : 'wcTried';
  if (!target || h[kind] || (h[tried] && s.day < h[tried])) return false;
  spend(s, H.cost);
  if (chance(bidChance(s, kind))) {
    h[kind] = target;
    adj(s, 'popularity', kind === 'wc' ? 12 : 6);
    adj(s, 'reputation', kind === 'wc' ? 5 : 2);
    addNews(s, `🏆 رسمياً: الكويت تفوز بحق استضافة ${H.name} ${2029 + target}! المنتخب متأهل تلقائياً كمضيف`, 'national');
    s.lastAction = { ok: true, text: `فزنا باستضافة ${H.name}` };
  } else {
    h[tried] = s.day + 150;
    addNews(s, `😞 ملف الكويت لاستضافة ${H.name} يخسر التصويت`, 'national');
    s.lastAction = { ok: false, text: `خسرنا ملف ${H.name}` };
  }
  return true;
}

export const HOST_BONUS = 4;
