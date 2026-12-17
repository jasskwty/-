// المعارضة الداخلية، الاغتيالات، ورفض التجنيس
import { chance, clamp, money, pick, randInt, uid } from './util';
import { addNews, adj, pushModal, spend } from './helpers';

const LEADER_POOL = [
  { name: '«أبو ناصر»', title: 'زعيم كتلة المعارضة البرلمانية', influence: 30 },
  { name: '«الصقر الحر»', title: 'مدوّن معارض مجهول الهوية', influence: 22 },
  { name: 'الجنرال «ذيب»', title: 'جنرال متقاعد ناقم يتواصل مع الضباط', influence: 26, army: true },
  { name: '«أبو مشاري»', title: 'رجل أعمال يموّل المعارضة سراً', influence: 24 },
  { name: 'الشيخة «نوف»', title: 'ناشطة حقوقية ذات شعبية واسعة', influence: 28 },
  { name: '«المهندس»', title: 'منظّم إضرابات عمال النفط', influence: 25 },
  { name: 'الدكتور «راكان»', title: 'أكاديمي يقود الطلاب في الشارع', influence: 21 },
  { name: 'العقيد «سهم»', title: 'ضابط منشق في المنفى', influence: 27, army: true },
];

export function makeOpposition() {
  return {
    power: 18,
    leaders: LEADER_POOL.slice(0, 3).map((l) => ({ ...l, id: uid('o'), status: 'active' })),
    used: 3,
    assassinations: 0,
  };
}

export const activeLeaders = (s) => s.opposition.leaders.filter((l) => l.status === 'active');

// تكاليف وفرص أفعال الرئيس ضد المعارضين
export const bribeCost = (l) => Math.round(60 + l.influence * 4);
export function exposureChance(s) {
  return clamp(0.3 + s.opposition.assassinations * 0.1 - s.fear / 400, 0.2, 0.85);
}

export function scandal(s, what) {
  adj(s, 'reputation', -15);
  adj(s, 'popularity', -10);
  s.opposition.power = clamp(s.opposition.power + 18, 0, 100);
  const free = s.countries.filter((c) => !c.occupied);
  for (let i = 0; i < 2 && free.length; i++) {
    const c = free.splice(randInt(0, free.length - 1), 1)[0];
    s.sanctions.push({ cid: c.id, name: c.name, months: 6, pct: 0.15 });
  }
  addNews(s, `📹 فضيحة عالمية: تسريبات تربط الرئيس بـ${what}! عقوبات دولية ومظاهرات غاضبة`, 'politics');
}

export function oppositionAction(s, id, kind) {
  const l = s.opposition.leaders.find((x) => x.id === id);
  if (!l || l.status !== 'active') return false;
  const o = s.opposition;
  if (kind === 'bribe') {
    const cost = bribeCost(l);
    if (s.nation.treasury < cost) return false;
    spend(s, cost);
    l.status = 'bought';
    o.power = clamp(o.power - l.influence * 0.4, 0, 100);
    addNews(s, `💼 ${l.name} يعلن فجأة "مراجعة مواقفه" ويعتزل السياسة`, 'politics');
  } else if (kind === 'arrest') {
    if (s.nation.loyalty < 40) return false;
    l.status = 'jailed';
    o.power = clamp(o.power - l.influence * 0.5, 0, 100);
    adj(s, 'reputation', -6);
    adj(s, 'popularity', -4);
    s.fear = clamp(s.fear + 6, 0, 100);
    addNews(s, `🚔 اعتقال ${l.name} بتهمة "تهديد الأمن الوطني"`, 'politics');
  } else if (kind === 'kill') {
    l.status = 'dead';
    o.assassinations++;
    o.power = clamp(o.power - l.influence * 0.8, 0, 100);
    s.fear = clamp(s.fear + 15, 0, 100);
    adj(s, 'reputation', -8);
    addNews(s, `🕯️ وفاة ${l.name} في "حادث غامض"... السلطات تنفي أي شبهة جنائية`, 'politics');
    if (chance(exposureChance(s))) scandal(s, `تصفية ${l.name}`);
  } else return false;
  return true;
}

export function monthlyOpposition(s) {
  const o = s.opposition;
  const n = s.nation;
  const active = activeLeaders(s);
  const occupied = s.countries.filter((c) => c.occupied && !c.annexed).length;
  const conscripted = s.countries.filter((c) => c.conscripted).length;
  let d = 0.4 + (55 - n.popularity) / 14 + Math.min(5, occupied * 0.4) + Math.min(4, conscripted * 0.35) + active.reduce((a, l) => a + l.influence, 0) / 60 - s.fear / 22;
  if (n.treasury < 0) d += 3;
  if (n.electricity < 30) d += 1.5;
  o.power = clamp(Math.round((o.power + d) * 10) / 10, 0, 100);
  // آثار المعارضة
  adj(s, 'popularity', -o.power / 45);
  if (active.some((l) => l.army)) adj(s, 'loyalty', -o.power / 60);
  s.fear = clamp(s.fear - 1.5, 0, 100);
  // ظهور قادة جدد
  if (active.length < 3 && chance(0.35)) {
    const base = LEADER_POOL[o.used % LEADER_POOL.length];
    o.used++;
    const l = { ...base, id: uid('o'), status: 'active', influence: Math.min(45, base.influence + Math.round(o.power / 6) + o.assassinations * 2) };
    o.leaders.push(l);
    addNews(s, `📢 وجه معارض جديد: ${l.name}، ${l.title}`, 'politics');
  }
  if (o.power >= 60 && chance(0.4)) addNews(s, '✊ مظاهرات ضخمة للمعارضة في ساحة الإرادة تطالب برحيل الرئيس', 'politics');
}

// ====== رفض التجنيس ======
export function naturalizeChance(s, p) {
  if (s.gov?.laws?.dualcit) return 0.97;
  return clamp(0.97 - Math.max(0, p.rating - 68) * 0.018 + (s.nation.reputation - 50) / 200 + s.club.prestige / 250 + s.fear / 150 + (s.gcc?.unified ? 0.06 : 0), 0.25, 0.97);
}

export function buildRefusalModal(s, p) {
  const bribe = Math.round(30 + p.rating * 1.5);
  const better = Math.min(0.95, naturalizeChance(s, p) + 0.3);
  return {
    type: 'refusal',
    title: `${p.name} يرفض الجنسية الكويتية`,
    icon: 'flag',
    text: `رفض ${p.name} (تقييم ${p.rating}) مرسوم التجنيس علناً، وصرّح لصحيفة بلاده: "لن أخون منتخب وطني مهما دفعوا". التصريح انتشر وأحرج الرئاسة.`,
    data: { pid: p.id, bribe, better },
    options: [
      { label: `مضاعفة الإغراءات (${money(bribe)})`, hint: `فرصة القبول ${Math.round(better * 100)}% · إن رفض سيطلب الرحيل`, disabled: s.nation.treasury < bribe },
      { label: 'اغتياله ليكون عبرة للآخرين', hint: `يخسره الفريق · +20 خوف · -12 سمعة · خطر فضيحة ${Math.round(exposureChance(s) * 100)}%` },
      { label: 'احترام قراره', hint: 'لا يمكن طلب تجنيسه قبل 6 أشهر' },
    ],
  };
}

export function resolveRefusal(s, d, i) {
  const idx = s.squad.findIndex((x) => x.id === d.pid);
  const p = s.squad[idx];
  if (!p) return;
  if (i === 0) {
    spend(s, d.bribe);
    if (chance(d.better)) {
      p.eligible = true;
      addNews(s, `📜 بعد مفاوضات "مقنعة" ${p.name} يقبل الجنسية الكويتية`, 'national');
    } else {
      s.squad.splice(idx, 1);
      s.club.morale = Math.max(5, s.club.morale - 6);
      addNews(s, `✈️ ${p.name} يرفض مجدداً ويفسخ عقده ويغادر الكويت غاضباً`, 'transfer');
    }
  } else if (i === 1) {
    s.squad.splice(idx, 1);
    s.opposition.assassinations++;
    s.fear = clamp(s.fear + 20, 0, 100);
    adj(s, 'reputation', -12);
    s.club.morale = Math.max(5, s.club.morale - 12);
    addNews(s, `🕯️ العثور على ${p.name} متوفياً في "حادث سير غامض". الأجانب في النادي يلتزمون الصمت`, 'politics');
    if (chance(exposureChance(s))) scandal(s, `مقتل اللاعب ${p.name}`);
  } else {
    p.refusedUntil = s.day + 180;
    s.club.morale = Math.min(100, s.club.morale + 2);
  }
}

// ====== هجوم مضاد من تحالف الجيران ======
export function coalitionStrength(s) {
  return coalitionAround(s, null).str;
}

function coalitionAround(s, target) {
  const occ = s.countries.filter((c) => c.occupied && !c.annexed);
  const t = target || occ[randInt(0, Math.max(0, occ.length - 1))];
  if (!t) return { str: 0, t: null };
  const near = s.countries.filter((c) => !c.occupied && !c.allied && Math.hypot(c.lon - t.lon, c.lat - t.lat) <= 28).sort((a, b) => b.defense - a.defense);
  return { str: Math.round((near[0]?.defense || 0) * 0.5 + (near[1]?.defense || 0) * 0.35), t };
}

export function buildCoalitionModal(s) {
  const { str, t: target } = coalitionAround(s, null);
  return {
    type: 'coalition',
    title: '⚔️ تحالف عسكري يهاجم الكويت',
    icon: 'alert',
    text: `دول الجوار شكّلت تحالفاً عسكرياً (القوة ${str}) وتتقدم لتحرير ${target.name}. جيشك الحالي بقوة ${Math.round(s.nation.military)}.`,
    data: { str, cid: target.id },
    options: [
      { label: 'المواجهة العسكرية', hint: `فرصة النصر ${Math.round(clamp(0.5 + (s.nation.military - str) / (s.nation.military + str), 0.1, 0.9) * 100)}% · الخسارة تعني فقدان ${target.name}` },
      { label: `دفع تعويضات (${money(250)})`, hint: 'التحالف يتراجع مؤقتاً', disabled: s.nation.treasury < 250 },
      { label: `الانسحاب من ${target.name}`, hint: '+6 سمعة · -8 ولاء' },
    ],
  };
}

export function resolveCoalition(s, d, i) {
  const c = s.countries.find((x) => x.id === d.cid);
  const free = () => {
    c.occupied = false;
    c.captured = 0;
    c.annexed = false;
    c.unrest = 0;
    c.hostility = 100;
  };
  if (i === 0) {
    const p = clamp(0.5 + (s.nation.military - d.str) / (s.nation.military + d.str), 0.1, 0.9);
    if (chance(p)) {
      adj(s, 'military', -d.str * 0.2);
      adj(s, 'loyalty', 5);
      adj(s, 'popularity', 4);
      addNews(s, `🎖️ الجيش الكويتي يصد هجوم التحالف ويحتفظ بـ${c.name}`, 'war');
    } else {
      adj(s, 'military', -d.str * 0.35);
      adj(s, 'loyalty', -12);
      adj(s, 'popularity', -8);
      spend(s, 200);
      free();
      addNews(s, `💥 هزيمة قاسية: التحالف يحرر ${c.name} ويكبد الكويت خسائر فادحة`, 'war');
    }
  } else if (i === 1) {
    spend(s, 250);
    addNews(s, 'الكويت تدفع تعويضات سرية لوقف هجوم التحالف', 'war');
  } else {
    free();
    adj(s, 'reputation', 6);
    adj(s, 'loyalty', -8);
    addNews(s, `🕊️ انسحاب القوات الكويتية من ${c.name} تحت ضغط التحالف`, 'war');
  }
}

export function maybeCoalition(s) {
  const occ = s.countries.filter((c) => c.occupied && !c.annexed).length;
  if (!occ) return;
  if (chance(Math.min(0.22, 0.04 + occ * 0.025))) {
    const m = buildCoalitionModal(s);
    if (m.data.str > 15) pushModal(s, m);
  }
}
