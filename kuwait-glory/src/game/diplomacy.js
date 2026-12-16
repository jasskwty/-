// الدبلوماسية: التحالفات، العقوبات، تمويل الجماعات، الانتفاضات، الضم، الحوثيون، ومجلس التعاون
import { chance, clamp, money, pick, rand, randInt } from './util';
import { addNews, adj, posBonus, pushModal, spend } from './helpers';
import { scandal } from './opposition';
import { absorb, canReach, warOf } from './war';
import { secretaryBonus } from './contacts';
import { makePlayer } from './data';

export const GCC_MEMBERS = ['ksa', 'qatar', 'uae', 'bahrain', 'oman'];
export const UNION_NAME = 'اتحاد الخليج العربي';

export const GROUP_NAMES = {
  yemen: 'الحوثيون',
  syria: 'ثوار البادية',
  iraq: 'جيش الجنوب الحر',
  iran: 'حركة الأحواز',
  libya: 'كتائب البرقة',
  sudan: 'قوات الصحراء',
  afghanistan: 'فصائل الجبال',
};
export const groupName = (c) => GROUP_NAMES[c.id] || `جبهة تحرير ${c.provinces[0]}`;

export function makeHouthis() {
  return { strength: 45, status: 'hostile', truceUntil: 0 };
}

export function makeGcc() {
  return {
    members: [...GCC_MEMBERS],
    support: { ksa: 32, qatar: 40, uae: 38, bahrain: 52, oman: 30 },
    agenda: 'economy',
    meetings: 0,
    unified: false,
    pact: true, // اتفاقية الحماية الخليجية الدائمة
    lastModalMonth: -1,
    last: null,
  };
}

// ===== تكاليف =====
export const giftCost = (c) => Math.round(15 + c.defense * 0.12);
export const allianceCost = (c) => Math.round(30 + c.defense * 0.25);
export const fundCost = (c) => Math.round(8 + c.defense * 0.04);
export const inciteCost = (c) => Math.round(30 + c.defense * 0.12);
// عروض الاندماج: أي دولة في العالم ممكن تندمج معنا
export const MERGE_OFFERS = {
  normal: { label: 'عرض اندماج', icon: '🤝', cost: (c) => Math.round(30 + c.loot * 0.35) },
  generous: { label: 'عرض سخي', icon: '💰', cost: (c) => Math.round(60 + c.loot * 0.8) },
  pressure: { label: 'اندماج بالضغط', icon: '🪖', cost: () => 30 },
};
export const annexCost = (c, tier = 'normal') => MERGE_OFFERS[tier].cost(c);
export function annexChance(s, c, tier = 'normal') {
  const rel = 100 - c.hostility;
  const mil = s.nation.military;
  const power = mil / (mil + c.defense);
  const ins = (c.insurgency || 0) / 300;
  // الدول الضعيفة والصغيرة تقبل أسهل، والحاكم الموالي والمصاهرة تفتح الباب
  const weak = clamp((160 - c.defense) / 260, 0, 0.45);
  const extra = (c.puppet ? 0.35 : 0) + (c.marriage ? 0.15 : 0) + posBonus(s, 'foreign') * 0.08 + secretaryBonus(s, c.id);
  if (tier === 'pressure') return clamp(0.04 + (power - 0.5) * 1.2 + rel / 400 + ins + weak * 0.6 + extra + (c.sanctionedByUs ? 0.08 : 0), 0.03, 0.92);
  const base = 0.02 + rel / 250 + (s.nation.reputation - 50) / 150 + (c.allied ? 0.15 : 0) + ins + (power - 0.5) * 0.5 + weak + extra + (s.gcc?.unified ? 0.05 : 0);
  return clamp(base + (tier === 'generous' ? 0.2 : 0), 0.03, 0.95);
}
export const integrateCost = (c) => Math.round(20 + c.loot * 0.25);

// ===== اغتيال الحاكم وتنصيب حاكم موالٍ =====
const RULER_FIRST = ['سالم', 'منصور', 'راشد', 'عادل', 'كمال', 'فاروق', 'هاني', 'بشير', 'جلال', 'نبيل', 'ماهر', 'رياض'];
const RULER_LAST = ['البرق', 'الفولاذي', 'الصارم', 'الأمين', 'الداهية', 'الهادئ', 'العتيد', 'الصلب'];
export const randomRuler = () => `${pick(RULER_FIRST)} «${pick(RULER_LAST)}»`;
export const coupCost = (c) => Math.round(40 + c.defense * 0.3);
export function coupChance(s, c) {
  return clamp(0.78 - c.defense / 1100 + s.fear / 400 + (c.insurgency || 0) / 400 + posBonus(s, 'intel') * 0.1, 0.12, 0.9);
}

const cdOk = (s, c, k) => !c.cd?.[k] || s.day >= c.cd[k];
const setCd = (s, c, k, days) => {
  c.cd = c.cd || {};
  c.cd[k] = s.day + days;
};
export const cdLeft = (s, c, k) => (c.cd?.[k] && s.day < c.cd[k] ? c.cd[k] - s.day : 0);

function exposeFunding(s, c) {
  c.funded = false;
  c.hostility = 100;
  c.exposed = true;
  addNews(s, `🕵️ فضيحة: ${c.name} تكشف وثائق تثبت تمويل الكويت لـ«${groupName(c)}»`, 'politics');
  scandal(s, `تمويل جماعات مسلحة في ${c.name}`);
}

export function diploAction(s, cid, kind, tierOf) {
  const c = s.countries.find((x) => x.id === cid);
  const n = s.nation;
  if (c && kind === 'integrate') {
    if (!c.occupied || c.annexed || c.unrest > 45 || n.treasury < integrateCost(c)) return false;
    spend(s, integrateCost(c));
    c.annexed = true;
    c.unrest = Math.max(0, c.unrest - 20);
    adj(s, 'reputation', 2);
    adj(s, 'popularity', 2);
    addNews(s, `🇰🇼 دمج رسمي: ${c.name} تصبح جزءاً من الدولة بحقوق مواطنة كاملة`, 'politics');
    return true;
  }
  if (!c || c.occupied) return false;
  const atWar = !!warOf(s, cid);
  switch (kind) {
    case 'gift': {
      if (atWar || !cdOk(s, c, 'gift')) return false;
      spend(s, giftCost(c));
      c.hostility = clamp(c.hostility - 14, 0, 100);
      setCd(s, c, 'gift', 20);
      if (s.gcc?.members.includes(c.id)) s.gcc.support[c.id] = clamp(s.gcc.support[c.id] + 4, 0, 100);
      addNews(s, `🎁 وفد كويتي يحمل هدايا واستثمارات إلى ${c.name}`, 'politics');
      return true;
    }
    case 'alliance': {
      if (atWar || c.allied || c.hostility > 35) return false;
      spend(s, allianceCost(c));
      c.allied = true;
      c.sanctionedByUs = false;
      if (c.funded) c.funded = false;
      adj(s, 'reputation', 2);
      addNews(s, `🤝 توقيع معاهدة تحالف عسكري واقتصادي بين الكويت و${c.name}`, 'politics');
      return true;
    }
    case 'unally': {
      if (!c.allied) return false;
      c.allied = false;
      c.hostility = clamp(c.hostility + 30, 0, 100);
      adj(s, 'reputation', -3);
      addNews(s, `💔 الكويت تفسخ تحالفها مع ${c.name}`, 'politics');
      return true;
    }
    case 'sanction': {
      if (atWar || c.allied) return false;
      c.sanctionedByUs = !c.sanctionedByUs;
      if (c.sanctionedByUs) {
        c.hostility = clamp(c.hostility + 15, 0, 100);
        adj(s, 'reputation', -1);
        addNews(s, `⛔ الكويت تفرض عقوبات اقتصادية شاملة على ${c.name}`, 'econ');
      } else addNews(s, `الكويت ترفع العقوبات عن ${c.name}`, 'econ');
      return true;
    }
    case 'fund': {
      if (atWar || c.allied) return false;
      c.funded = !c.funded;
      if (c.funded) {
        c.insurgency = Math.max(c.insurgency || 0, 8);
        addNews(s, `📡 تقارير غامضة عن صعود «${groupName(c)}» في ${c.name}`, 'politics');
      }
      return true;
    }
    case 'coup': {
      if (atWar || c.puppet || !cdOk(s, c, 'coup') || n.treasury < coupCost(c)) return false;
      spend(s, coupCost(c));
      setCd(s, c, 'coup', 120);
      const old = c.ruler;
      if (chance(coupChance(s, c))) {
        c.ruler = randomRuler();
        c.puppet = true;
        c.allied = true;
        c.hostility = 0;
        c.sanctionedByUs = false;
        c.funded = false;
        c.insurgency = Math.max(0, (c.insurgency || 0) - 30);
        s.fear = clamp(s.fear + 8, 0, 100);
        addNews(s, `🕯️ وفاة حاكم ${c.name} ${old} في ظروف غامضة... و${c.ruler} يتسلم السلطة ويعلن: "الكويت أختنا الكبرى"`, 'politics');
        s.lastAction = { ok: true, text: `${c.ruler} حاكم موالٍ في ${c.name}` };
        if (chance(0.2 - s.fear / 800)) scandal(s, `اغتيال حاكم ${c.name}`);
      } else {
        c.hostility = 100;
        addNews(s, `🚨 ${c.name} تحبط محاولة اغتيال الحاكم ${old}! أصابع الاتهام نحو الكويت`, 'politics');
        s.lastAction = { ok: false, text: `فشل اغتيال حاكم ${c.name}` };
        if (chance(0.5)) scandal(s, `محاولة اغتيال حاكم ${c.name}`);
      }
      return true;
    }
    case 'incite': {
      if (atWar || c.allied || !cdOk(s, c, 'incite')) return false;
      spend(s, inciteCost(c));
      c.insurgency = clamp((c.insurgency || 0) + 22, 0, 100);
      setCd(s, c, 'incite', 45);
      addNews(s, `🔥 انتفاضة شعبية مفاجئة تجتاح شوارع ${c.provinces[randInt(0, c.provinces.length - 1)]} في ${c.name}`, 'politics');
      if (chance(0.22 - s.fear / 600)) exposeFunding(s, c);
      return true;
    }
    case 'annex': {
      const tier = MERGE_OFFERS[tierOf] ? tierOf : 'normal';
      if (atWar || !cdOk(s, c, 'annex')) return false;
      const cost = annexCost(c, tier);
      if (n.treasury < cost) return false;
      spend(s, cost);
      setCd(s, c, 'annex', 90);
      if (chance(annexChance(s, c, tier))) {
        annexPeacefully(s, c, tier === 'pressure' ? 'اتفاقية اندماج تحت الضغط' : 'استفتاء شعبي');
        if (tier === 'pressure') {
          c.unrest = 30;
          adj(s, 'reputation', -6);
        }
      } else {
        c.hostility = clamp(c.hostility + (tier === 'pressure' ? 25 : tier === 'generous' ? 5 : 10), 0, 100);
        if (tier === 'generous') s.nation.treasury += Math.round(cost / 2);
        if (tier === 'pressure') adj(s, 'reputation', -4);
        addNews(s, `🗳️ ${c.name} ترفض الاندماج مع الكويت${tier === 'pressure' ? ' وتندد بالتهديد' : ''}`, 'politics');
        s.lastAction = { ok: false, text: `${c.name} رفضت الاندماج` };
      }
      return true;
    }
    default:
      return false;
  }
}

export function annexPeacefully(s, c, how) {
  c.occupied = true;
  c.annexed = true;
  c.allied = false;
  c.captured = c.provinces.length;
  c.unrest = 5;
  c.funded = false;
  c.insurgency = 0;
  c.sanctionedByUs = false;
  s.nation.treasury += Math.round(c.loot * 0.3);
  adj(s, 'kuwaitOil', c.oil);
  adj(s, 'electricity', c.power);
  adj(s, 'popularity', 4);
  addNews(s, `🇰🇼 ${c.name} تنضم رسمياً للدولة الكويتية عبر ${how}!`, 'politics');
  const got = absorb(s, c, true);
  s.lastAction = { ok: true, text: `${c.name} اندمجت معنا! ${got}` };
}

// ===== شهرياً: العقوبات والجماعات وطلبات المساعدة =====
export function monthlyDiplomacy(s) {
  let tradeLoss = 0;
  let modalShown = false;
  s.countries.forEach((c) => {
    if (c.occupied) return;
    if (c.allied) {
      c.hostility = clamp(c.hostility - 1, 0, 100);
    }
    if (c.sanctionedByUs) {
      c.defense = Math.max(15, Math.round(c.defense * 0.985));
      c.insurgency = clamp((c.insurgency || 0) + 2, 0, 100);
      c.hostility = clamp(c.hostility + 2, 0, 100);
      tradeLoss += 3;
    }
    if (c.funded) {
      c.insurgency = clamp((c.insurgency || 0) + rand(6, 10), 0, 100);
      if (chance(0.05 - s.fear / 2500)) exposeFunding(s, c);
    } else if (c.insurgency > 0) {
      c.insurgency = clamp(c.insurgency + (c.id === 'yemen' && s.houthis?.status === 'hostile' ? 0.5 : -1.5), 0, 100);
    }
    if (!modalShown && !warOf(s, c.id) && c.insurgency >= 40 && !c.allied && chance(0.22)) {
      pushModal(s, buildHelpModal(s, c));
      modalShown = true;
    }
    if (!modalShown && c.funded && c.insurgency >= 100) {
      pushModal(s, buildCollapseModal(s, c));
      modalShown = true;
    }
  });
  if (tradeLoss) spend(s, tradeLoss);
  monthlyHouthis(s);
  maybeMergeRequest(s, modalShown);
}

// دول تطلب الاندماج معنا من نفسها
function maybeMergeRequest(s, busy) {
  if (busy) return;
  const cands = s.countries.filter((c) => !c.occupied && !warOf(s, c.id) && (c.puppet || c.marriage || (c.hostility < 45 && c.defense < 130)));
  if (!cands.length) return;
  const c = cands.find((x) => x.puppet && chance(0.3)) || (chance(0.12 + s.nation.reputation / 800 + posBonus(s, 'foreign') * 0.05) ? pick(cands) : null);
  if (!c) return;
  const pkg = Math.round(20 + c.loot * 0.15);
  pushModal(s, {
    type: 'merge',
    title: `🤝 ${c.name} تطلب الاندماج مع الكويت!`,
    icon: 'globe',
    text: `${c.puppet ? `الحاكم الموالي ${c.ruler}` : `حكومة ${c.name}`} ترسل وفداً رسمياً: "نريد أن نكون جزءاً من الدولة الكويتية". شعبهم يطالب بحزمة تنمية ورواتب مثل المواطنين.`,
    data: { cid: c.id, pkg },
    options: [
      { label: 'قبول فوري', hint: `+نفط ${c.oil}% · ثروة · اضطراب بسيط` },
      { label: `قبول مع حزمة تنمية (${money(pkg)})`, hint: 'بلا اضطراب · +3 رضا · +2 سمعة', disabled: s.nation.treasury < pkg },
      { label: 'الاعتذار بلطف', hint: 'العلاقة تبقى طيبة' },
    ],
  });
}

export function resolveMerge(s, d, i) {
  const c = s.countries.find((x) => x.id === d.cid);
  if (!c || c.occupied) return;
  if (i === 0) {
    annexPeacefully(s, c, 'طلب رسمي من حكومتها');
    c.unrest = 15;
  } else if (i === 1) {
    spend(s, d.pkg);
    annexPeacefully(s, c, 'طلب رسمي وحزمة تنمية');
    c.unrest = 0;
    adj(s, 'popularity', 3);
    adj(s, 'reputation', 2);
  } else c.hostility = clamp(c.hostility - 5, 0, 100);
}

export function buildHelpModal(s, c) {
  const pay = Math.round(40 + c.loot * 0.12);
  const ours = c.funded;
  return {
    type: 'help',
    title: `📞 ${c.name} تطلب مساعدة الكويت`,
    icon: 'shield',
    text: `حكومة ${c.name} تواجه تمرد «${groupName(c)}» (قوة التمرد ${Math.round(c.insurgency)}%) وتعرض ${money(pay)} مقابل تدخل عسكري كويتي عاجل.${ours ? ' ملاحظة سرية: هذه الجماعة نموّلها نحن...' : ''}`,
    data: { cid: c.id, pay, ours },
    options: [
      ours
        ? { label: '🎭 "نتدخل" ونسحب جماعتنا بهدوء', hint: `+${money(pay)} · العداء -30 · +4 سمعة · خطر انكشاف` }
        : { label: 'إرسال قوات حقيقية', hint: `+${money(pay)} · -10 قوة · العداء -25 · +4 سمعة` },
      { label: 'المساومة على السعر', hint: `ربما ${money(Math.round(pay * 1.6))} · قد يلجؤون لغيرنا` },
      { label: 'رفض الطلب', hint: 'التمرد يستمر في إنهاك البلد' },
    ],
  };
}

export function resolveHelp(s, d, i) {
  const c = s.countries.find((x) => x.id === d.cid);
  if (!c) return;
  const help = (pay) => {
    s.nation.treasury += pay;
    adj(s, 'reputation', 4);
    c.hostility = clamp(c.hostility - (d.ours ? 30 : 25), 0, 100);
    if (d.ours) {
      c.funded = false;
      c.insurgency = 0;
      addNews(s, `🎭 "القوات الكويتية تسحق" «${groupName(c)}» في ${c.name} خلال أيام! حكومة ${c.name} تدفع ${money(pay)} وتشكر الكويت`, 'war');
      if (chance(0.15 - s.fear / 900)) exposeFunding(s, c);
    } else {
      adj(s, 'military', -10);
      c.insurgency = Math.max(0, c.insurgency - 45);
      addNews(s, `🪖 القوات الكويتية تساعد ${c.name} ضد «${groupName(c)}» مقابل ${money(pay)}`, 'war');
    }
  };
  if (i === 0) help(d.pay);
  else if (i === 1) {
    if (chance(0.55)) help(Math.round(d.pay * 1.6));
    else {
      c.hostility = clamp(c.hostility + 10, 0, 100);
      addNews(s, `${c.name} ترفض الابتزاز الكويتي وتطلب المساعدة من دولة أخرى`, 'politics');
    }
  } else {
    c.hostility = clamp(c.hostility + 5, 0, 100);
  }
}

export function buildCollapseModal(s, c) {
  return {
    type: 'collapse',
    title: `💣 سقوط حكومة ${c.name}`,
    icon: 'flame',
    text: `«${groupName(c)}» المدعومة سراً من الكويت أسقطت حكومة ${c.name} وسيطرت على العاصمة ${c.provinces[c.provinces.length - 1]}. قادتها ينتظرون أوامرك.`,
    data: { cid: c.id },
    options: [
      { label: 'تنصيب حكومة موالية', hint: 'حليف دائم بعداء 0 · جزية شهرية' },
      { label: 'ضم البلد للكويت', hint: `+نفط ${c.oil}% · -10 سمعة · اضطراب مرتفع` },
      { label: 'التبرؤ من الجماعة', hint: '+3 سمعة · البلد يغرق في الفوضى (دفاعه ينهار)' },
    ],
  };
}

export function resolveCollapse(s, d, i) {
  const c = s.countries.find((x) => x.id === d.cid);
  if (!c) return;
  c.funded = false;
  if (i === 0) {
    c.allied = true;
    c.hostility = 0;
    c.insurgency = 10;
    c.sanctionedByUs = false;
    addNews(s, `👔 حكومة جديدة موالية للكويت تتسلم السلطة في ${c.name}`, 'politics');
  } else if (i === 1) {
    annexPeacefully(s, c, 'انقلاب مدعوم');
    c.annexed = false;
    c.unrest = 45;
    adj(s, 'reputation', -10);
  } else {
    c.defense = Math.round(c.defense * 0.5);
    c.insurgency = 60;
    adj(s, 'reputation', 3);
    addNews(s, `${c.name} تغرق في الفوضى بعد سقوط الحكومة`, 'politics');
  }
}

// ===== الحوثيون =====
function monthlyHouthis(s) {
  const h = s.houthis;
  if (!h || h.status === 'destroyed') return;
  const yemen = s.countries.find((c) => c.id === 'yemen');
  if (yemen?.occupied) {
    h.status = 'destroyed';
    return;
  }
  if (h.status === 'funded') {
    h.strength = clamp(h.strength + 3, 0, 100);
    // يضربون خصوم الكويت
    const targets = s.countries.filter((c) => !c.occupied && !c.allied && c.hostility > 50 && ['ksa', 'uae', 'oman', 'iran'].includes(c.id));
    if (targets.length && chance(0.5)) {
      const t = pick(targets);
      t.defense = Math.max(15, t.defense - 4);
      addNews(s, `🚀 الحوثيون يطلقون مسيّرات على منشآت في ${t.name}`, 'war');
    }
    if (chance(0.06)) {
      addNews(s, '🕵️ تسريبات تكشف دعماً كويتياً للحوثيين', 'politics');
      scandal(s, 'دعم الحوثيين سراً');
      h.status = 'hostile';
    }
  } else if (h.status === 'hostile') {
    h.strength = clamp(h.strength + 1, 0, 100);
    if (chance(0.13 + h.strength / 600)) pushModal(s, buildHouthiModal(s));
  } else if (h.status === 'truce' && s.day > h.truceUntil) {
    h.status = 'hostile';
    addNews(s, '⚠️ انتهاء الهدنة مع الحوثيين', 'war');
  }
}

export function buildHouthiModal(s) {
  const h = s.houthis;
  return {
    type: 'houthi',
    title: '🚀 مسيّرات حوثية تستهدف الكويت',
    icon: 'alert',
    text: `جماعة الحوثي (القوة ${Math.round(h.strength)}) أطلقت مسيّرات على ناقلات النفط الكويتية في بحر العرب وتهدد بضرب المنشآت. التأمين البحري يرتفع والأسواق قلقة.`,
    data: {},
    options: [
      { label: 'ضربات جوية انتقامية', hint: `-${money(50)} · -12 قوة الحوثيين · -2 سمعة` },
      { label: 'هدنة مدفوعة (6 أشهر)', hint: `-${money(70)}` },
      { label: 'تمويلهم سراً ضد خصومنا', hint: `-${money(15)}/شهر · يضربون أعداءك · خطر فضيحة` },
      { label: 'التجاهل', hint: '-3% نفط كويتي · -3 رضا' },
    ],
  };
}

export function resolveHouthi(s, d, i) {
  const h = s.houthis;
  if (i === 0) {
    spend(s, 50);
    h.strength = clamp(h.strength - 12, 0, 100);
    adj(s, 'reputation', -2);
    adj(s, 'popularity', 2);
    addNews(s, '✈️ مقاتلات كويتية تقصف مواقع الحوثيين', 'war');
  } else if (i === 1) {
    spend(s, 70);
    h.status = 'truce';
    h.truceUntil = s.day + 180;
    addNews(s, '🕊️ هدنة سرية بين الكويت والحوثيين بوساطة عُمانية', 'war');
  } else if (i === 2) {
    h.status = 'funded';
    addNews(s, '📦 شحنات غامضة تصل موانئ الحديدة...', 'politics');
  } else {
    adj(s, 'kuwaitOil', -3);
    adj(s, 'popularity', -3);
    addNews(s, '🔥 حريق في ناقلة كويتية بعد هجوم حوثي', 'war');
  }
}

export function houthiAction(s, kind) {
  const h = s.houthis;
  if (!h || h.status === 'destroyed') return false;
  if (kind === 'strike') {
    if (s.nation.treasury < 50) return false;
    resolveHouthi(s, {}, 0);
    if (h.status === 'funded' || h.status === 'truce') h.status = 'hostile';
  } else if (kind === 'truce') {
    if (h.status === 'truce') return false;
    resolveHouthi(s, {}, 1);
  } else if (kind === 'fund') {
    h.status = h.status === 'funded' ? 'hostile' : 'funded';
    if (h.status === 'funded') addNews(s, '📦 شحنات غامضة تصل موانئ الحديدة...', 'politics');
  } else return false;
  return true;
}

// ===== مجلس التعاون الخليجي: اجتماع أسبوعي =====
export const GCC_AGENDAS = {
  economy: { label: 'التكامل الاقتصادي', desc: '+1 تأييد للجميع', cost: 5 },
  defense: { label: 'الدفاع المشترك', desc: '+0.8 تأييد · +2 قوة عسكرية', cost: 8 },
  sport: { label: 'دوري ومنتخب خليجي', desc: '+0.6 تأييد · +هيبة رياضية · +رضا', cost: 4 },
  currency: { label: 'العملة الخليجية الموحدة', desc: '+2 للمؤيدين (≥50) · -1.5 للمتحفظين', cost: 10 },
  lobby: { label: 'رشاوى للوفود المتحفظة', desc: '+3.5 لأضعف دولتين تأييداً', cost: 30 },
  vote: { label: 'طرح الوحدة للتصويت', desc: 'تنجح إذا كل الأعضاء ≥60 والمتوسط ≥70', cost: 0 },
};

export const gccActive = (s) => (s.gcc ? s.gcc.members.filter((m) => !s.countries.find((c) => c.id === m)?.occupied) : []);
export function gccAvg(s) {
  const act = gccActive(s);
  if (!act.length) return 100;
  return act.reduce((a, m) => a + s.gcc.support[m], 0) / act.length;
}

export function weeklyGcc(s) {
  const g = s.gcc;
  if (!g || g.unified) return;
  const act = gccActive(s);
  if (!act.length) return unify(s);
  g.meetings++;
  const ag = GCC_AGENDAS[g.agenda] || GCC_AGENDAS.economy;
  if (s.nation.treasury < ag.cost) g.agenda = 'economy';
  spend(s, GCC_AGENDAS[g.agenda].cost);
  const add = (m, v) => (g.support[m] = clamp(g.support[m] + v, 0, 100));
  const base = (s.nation.reputation - 50) / 60 - (s.wars.some((w) => g.members.includes(w.cid)) ? 4 : 0) - g.members.filter((m) => s.countries.find((c) => c.id === m)?.occupied && !s.countries.find((c) => c.id === m)?.annexed).length * 0.6;
  let text = '';
  switch (g.agenda) {
    case 'defense':
      act.forEach((m) => add(m, 0.8 + base + (s.houthis?.status === 'hostile' ? 0.6 : 0)));
      adj(s, 'military', 2);
      text = 'اتفاق على مناورات عسكرية مشتركة';
      break;
    case 'sport':
      act.forEach((m) => add(m, 0.6 + base));
      s.national.prestige = Math.min(100, s.national.prestige + 0.4);
      adj(s, 'popularity', 0.6);
      text = 'إطلاق بطولة خليجية جديدة للأندية والمنتخبات';
      break;
    case 'currency':
      act.forEach((m) => add(m, (g.support[m] >= 50 ? 2 : -1.5) + base));
      text = 'نقاشات ساخنة حول العملة الخليجية الموحدة';
      break;
    case 'lobby': {
      const low = [...act].sort((a, b) => g.support[a] - g.support[b]).slice(0, 2);
      low.forEach((m) => add(m, 3.5 + base));
      act.forEach((m) => !low.includes(m) && add(m, base));
      text = 'لقاءات سرية مع الوفود المتحفظة';
      break;
    }
    case 'vote': {
      const ok = act.every((m) => g.support[m] >= 60) && gccAvg(s) >= 70;
      if (ok) return unify(s);
      act.forEach((m) => add(m, g.support[m] < 50 ? -4 : -1));
      g.agenda = 'economy';
      text = 'التصويت على الوحدة يفشل! الدول المتحفظة تنزعج';
      break;
    }
    default:
      act.forEach((m) => add(m, 1 + base));
      text = 'توقيع اتفاقيات تكامل اقتصادي';
  }
  act.forEach((m) => {
    const c = s.countries.find((x) => x.id === m);
    if (c) c.hostility = clamp(100 - g.support[m] - 10, 0, 100);
  });
  g.last = { day: s.day, text };
  addNews(s, `📅 الاجتماع الخليجي الأسبوعي #${g.meetings}: ${text} · متوسط التأييد للوحدة ${Math.round(gccAvg(s))}%`, 'politics');
  if (g.lastModalMonth !== s.monthIndex && chance(0.2)) {
    g.lastModalMonth = s.monthIndex;
    pushModal(s, buildGccModal(s, act));
  }
}

const GCC_ISSUES = [
  (s, m, c) => ({ text: `${c.name} تطالب بأن تكون عاصمة الاتحاد المقترح على أرضها.`, options: [{ label: 'الموافقة', hint: `+12 تأييد ${c.name} · -3 للبقية` }, { label: 'الرفض: الكويت هي العاصمة', hint: `-8 تأييد ${c.name} · +2 للبقية` }, { label: `تعويض مالي (${money(60)})`, hint: `+6 تأييد ${c.name}` }] }),
  (s, m, c) => ({ text: `${c.name} تشترط دعم الكويت لاستضافتها بطولة كبرى مقابل تأييد الوحدة.`, options: [{ label: 'دعم ملفها', hint: `+10 تأييد ${c.name} · -2 سمعة رياضية` }, { label: 'الرفض', hint: `-6 تأييد ${c.name}` }, { label: `تمويل مشترك (${money(60)})`, hint: `+8 تأييد ${c.name}` }] }),
  (s, m, c) => ({ text: `خلاف حدودي قديم بين الكويت و${c.name} يعود للواجهة في الاجتماع.`, options: [{ label: 'التنازل عن الأرض', hint: `+12 تأييد ${c.name} · -4 رضا` }, { label: 'التمسك بالحدود', hint: `-7 تأييد ${c.name} · +2 رضا` }, { label: `استثمار مشترك (${money(60)})`, hint: `+6 تأييد ${c.name}` }] }),
];

export function buildGccModal(s, act) {
  const m = pick(act);
  const c = s.countries.find((x) => x.id === m);
  const issue = pick(GCC_ISSUES)(s, m, c);
  return { type: 'gcc', title: `🏛️ قضية ساخنة في الاجتماع الخليجي`, icon: 'globe', text: issue.text, data: { m }, options: issue.options.map((o, i) => ({ ...o, disabled: i === 2 && s.nation.treasury < 60 })) };
}

export function resolveGcc(s, d, i) {
  const g = s.gcc;
  const add = (m, v) => (g.support[m] = clamp(g.support[m] + v, 0, 100));
  const others = gccActive(s).filter((x) => x !== d.m);
  if (i === 0) {
    add(d.m, 12);
    others.forEach((o) => add(o, -2));
    adj(s, 'popularity', -2);
  } else if (i === 1) {
    add(d.m, -7);
    others.forEach((o) => add(o, 2));
    adj(s, 'popularity', 2);
  } else {
    spend(s, 60);
    add(d.m, 7);
  }
}

export function unify(s) {
  const g = s.gcc;
  g.unified = true;
  const joined = [];
  g.members.forEach((m) => {
    const c = s.countries.find((x) => x.id === m);
    if (!c) return;
    if (!c.occupied) {
      annexPeacefully(s, c, 'إعلان الوحدة الخليجية');
      joined.push(c.name);
    }
    const nt = Object.values(s.teams).find((t) => t.country === m);
    if (nt) nt.rating = Math.max(40, nt.rating - 6);
  });
  // مواطنو الاتحاد مؤهلون لتمثيل المنتخب
  for (let i = 0; i < 8; i++) {
    s.natPool.push(makePlayer({ pos: ['GK', 'DF', 'DF', 'MF', 'MF', 'FW', 'FW', 'DF'][i], rating: rand(66, 76), age: randInt(21, 28), kuwaiti: true, region: 'ar', nation: UNION_NAME, origin: 'union' }));
  }
  adj(s, 'popularity', 15);
  adj(s, 'reputation', 8);
  adj(s, 'loyalty', 8);
  s.nation.military += 120;
  s.nationName = UNION_NAME;
  addNews(s, `🌟 تاريخي: إعلان قيام «${UNION_NAME}»! ${joined.join('، ')} تتوحد مع الكويت في دولة واحدة`, 'politics');
  pushModal(s, {
    type: 'info',
    title: `🌟 قيام ${UNION_NAME}`,
    icon: 'star',
    text: `بعد ${g.meetings} اجتماعاً أسبوعياً، صوتت دول الخليج على الوحدة الكاملة. الجيوش والنفط والملاعب والمواهب أصبحت تحت قيادتك: +120 قوة عسكرية، نفط وكهرباء الخليج، و8 لاعبين خليجيين مؤهلين للمنتخب.`,
    options: [{ label: 'عاش الاتحاد!', hint: '' }],
  });
}

export function setAgenda(s, key) {
  if (!s.gcc || !GCC_AGENDAS[key]) return false;
  s.gcc.agenda = key;
  return true;
}

export { canReach };
