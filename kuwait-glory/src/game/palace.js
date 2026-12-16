// القصر: الزوجات الأربع، الأبناء والمناصب، العلاقات السرية، المعجبون وحسابات التواصل (كل الأسماء خيالية)
import { chance, clamp, money, pick, rand, randInt, uid } from './util';
import { addNews, adj, posBonus, pushModal, spend } from './helpers';
import { makePlayer } from './data';

export const MAX_WIVES = 4;
export const GROW_DAYS = 90; // من الولادة إلى الدكتوراه في 3 أشهر فقط
export const ADULT_AGE = 28; // عمر التخرج من الدكتوراه

const WOMEN = ['نوف', 'دانة', 'شهد', 'ريم', 'لولوة', 'غلا', 'جود', 'مريم', 'سارة', 'هيا', 'العنود', 'لطيفة', 'شيخة', 'حصة', 'روان', 'لمى', 'جنى', 'فجر', 'ديمة', 'بشاير'];
const BOYS = ['محمد', 'فهد', 'سعود', 'ناصر', 'مبارك', 'جابر', 'سالم', 'عبدالله', 'خالد', 'بدر', 'حمد', 'يوسف'];
const GIRLS = ['نورة', 'فاطمة', 'منيرة', 'دلال', 'شيماء', 'أمل', 'هند', 'سلوى', 'لجين', 'رهف'];
const FAMILY = ['العتيبي', 'المطيري', 'الرشيد', 'السالم', 'الخالد', 'البدر', 'الصباح', 'الغانم', 'الحمد', 'الفهد'];

export const POSITIONS = {
  defense: { name: 'وزير الدفاع', desc: '+قوة عسكرية وولاء شهرياً' },
  finance: { name: 'وزير المالية', desc: '+دخل شهري' },
  sport: { name: 'وزير الرياضة', desc: '+معنويات وهيبة النادي والمنتخب' },
  foreign: { name: 'وزير الخارجية', desc: '+فرص الاندماج وتأييد الخليج' },
  interior: { name: 'وزير الداخلية', desc: '-قوة المعارضة · +رضا' },
  intel: { name: 'رئيس الاستخبارات', desc: '+نجاح الاغتيالات · -خطر الفضائح' },
  crown: { name: 'ولي العهد', desc: '+ولاء الجيش · -المعارضة' },
  pm: { name: 'رئيس مجلس الوزراء', desc: '+رضا ودخل' },
  chief: { name: 'رئيس الأركان', desc: '+قوة عسكرية كبيرة' },
  guard: { name: 'قائد الحرس الوطني', desc: '+ولاء الجيش' },
  oil: { name: 'وزير النفط', desc: '+دخل من النفط' },
  bank: { name: 'محافظ البنك المركزي', desc: '+دخل شهري' },
  health: { name: 'وزير الصحة', desc: '+رضا · علاج الرئيس أرخص' },
  edu: { name: 'وزير التربية والتعليم', desc: '+هيبة الدولة' },
  housing: { name: 'وزير الإسكان', desc: '+رضا الشعب' },
  media: { name: 'وزير الإعلام', desc: '+متابعين · -أثر الفضائح' },
  tourism: { name: 'وزير السياحة', desc: '+دخل حسب الفنادق' },
  gulf: { name: 'وزير شؤون الخليج', desc: '+تأييد الوحدة الخليجية' },
  un: { name: 'مندوب الكويت في الأمم المتحدة', desc: '+سمعة · -عداء الدول' },
  fa: { name: 'رئيس اتحاد الكرة', desc: '+معنويات وهيبة المنتخب' },
  clubpres: { name: 'رئيس مجلس إدارة النادي', desc: '+ميزانية النادي' },
  police: { name: 'مدير الأمن العام', desc: '-المعارضة' },
  ambassador: { name: 'سفير الكويت في أوروبا', desc: '+علاقات أوروبا' },
};

// كل المناصب: الوزارات + محافظو الدول المحتلة والمندمجة
export function allPositions(s) {
  const out = { ...POSITIONS };
  s.countries.forEach((c) => {
    if (c.occupied) out[`gov_${c.id}`] = { name: `حاكم ${c.name}`, desc: `-اضطراب ${c.name} · +دخل منها`, gov: c.id };
  });
  return out;
}

const TRAITS = [
  { key: 'smart', name: 'ذكي', skill: [65, 95] },
  { key: 'brave', name: 'شجاع', skill: [55, 85] },
  { key: 'athlete', name: 'رياضي موهوب', skill: [45, 75] },
  { key: 'spoiled', name: 'مدلل', skill: [15, 45] },
  { key: 'greedy', name: 'طمّاع', skill: [40, 70] },
  { key: 'calm', name: 'رزين', skill: [50, 80] },
];

const WIFE_BG = [
  { key: 'princess', name: 'أميرة', desc: 'مصاهرة مع دولة: علاقة +40 وفرصة اندماج أعلى' },
  { key: 'media', name: 'نجمة إعلامية', desc: '+متابعين ومعجبين · +3 رضا' },
  { key: 'merchant', name: 'ابنة تاجر كبير', desc: 'عائلتها تستثمر +150M' },
  { key: 'tribe', name: 'ابنة قبيلة كبرى', desc: '+6 ولاء الجيش · -6 معارضة' },
  { key: 'doctor', name: 'طبيبة', desc: 'تحمي صحة الرئيس' },
  { key: 'athlete', name: 'بطلة رياضية', desc: '+هيبة رياضية · أبناء موهوبون' },
];

export function makeFamily() {
  return { wives: [], children: [], candidates: [], candDay: -1, illness: null, affairs: 0, secretKids: 0 };
}

export function makeSocial() {
  return {
    followers: { laqta: 1.2, tagreeda: 0.9, wamda: 0.6 },
    fanClub: 15,
    feed: [],
    fans: [],
    lastWins: 0,
  };
}

export const PLATFORMS = {
  laqta: { name: 'لقطة', desc: 'صور' },
  tagreeda: { name: 'تغريدة', desc: 'منشورات' },
  wamda: { name: 'ومضة', desc: 'فيديوهات قصيرة' },
};

export function childAge(s, k) {
  const d = s.day - k.born;
  return d <= GROW_DAYS ? (d / GROW_DAYS) * ADULT_AGE : ADULT_AGE + (d - GROW_DAYS) / 365;
}
export const daysToPhd = (s, k) => Math.max(0, GROW_DAYS - (s.day - k.born));
export function stageOf(age) {
  if (age < 6) return 'طفل';
  if (age < 12) return 'المدرسة';
  if (age < 18) return 'الثانوية';
  if (age < 22) return 'البكالوريوس';
  if (age < 24) return 'الماجستير';
  if (age < ADULT_AGE) return 'الدكتوراه';
  return 'دكتور';
}
export const graduateDaily = (s, k) => graduate(s, k);
function graduate(s, k) {
  if (k.adult || childAge(s, k) < ADULT_AGE) return;
  k.adult = true;
  k.skill = Math.min(99, k.skill + 12);
  k.name = k.name.startsWith('د.') ? k.name : `د. ${k.name}`;
  addNews(s, `🎓 ${k.name} ينهي الدكتوراه بامتياز ويصبح جاهزاً لتولي المناصب`, 'politics');
}
export const totalFollowers = (s) => Object.values(s.social.followers).reduce((a, b) => a + b, 0);

// ===== الزواج =====
export function refreshCandidates(s) {
  const f = s.family;
  const free = s.countries.filter((c) => !c.occupied && !c.marriage);
  f.candidates = Array.from({ length: 4 }, () => {
    const bg = pick(WIFE_BG);
    const cand = { id: uid('w'), name: `${pick(WOMEN)} ${pick(FAMILY)}`, bg: bg.key, bgName: bg.name, desc: bg.desc, kwd: randInt(3, 8) * 1000 };
    if (bg.key !== 'princess' && chance(0.4)) {
      const ex = pick(FAMILY);
      cand.divorcee = true;
      cand.kwd = randInt(2, 5) * 1000;
      cand.kids = Array.from({ length: randInt(1, 3) }, () => {
        const boy = chance(0.5);
        return { name: `${boy ? pick(BOYS) : pick(GIRLS)} ${ex}`, boy, age: randInt(4, 26) };
      });
    }
    if (bg.key === 'princess' && free.length) {
      const c = pick(free);
      cand.cid = c.id;
      cand.name = `الأميرة ${pick(WOMEN)}`;
      cand.bgName = `أميرة من ${c.name}`;
      cand.kwd = 10000;
    } else if (bg.key === 'princess') {
      cand.bg = 'merchant';
      cand.bgName = 'ابنة تاجر كبير';
      cand.desc = WIFE_BG[2].desc;
    }
    return cand;
  });
  f.candDay = s.day;
}

// المهر بالدينار الكويتي (حد أقصى 10,000) ويتحول لملايين الدولار
export const KWD = 3.3 / 1e6;
export const dowryOf = (c) => (c.kwd ?? 5000) * KWD;

export function marry(s, id) {
  const f = s.family;
  const c = f.candidates.find((x) => x.id === id);
  if (!c || f.wives.length >= MAX_WIVES || s.nation.treasury < dowryOf(c)) return false;
  spend(s, dowryOf(c));
  f.candidates = f.candidates.filter((x) => x.id !== id);
  f.wives.push({ id: c.id, name: c.name, bg: c.bg, bgName: c.bgName, cid: c.cid || null, happiness: 75, married: s.day, divorcee: !!c.divorcee, fanId: c.fanId || null, nights: 0 });
  (c.kids || []).forEach((sk) => {
    const t = pick(TRAITS);
    s.family.children.push({
      id: uid('k'),
      name: sk.name,
      boy: sk.boy,
      born: s.day - Math.round(Math.min(sk.age, ADULT_AGE - 0.1) / ADULT_AGE * GROW_DAYS) - (sk.age >= ADULT_AGE ? 1 : 0),
      mother: c.name,
      motherId: c.id,
      step: true,
      trait: t.key,
      traitName: t.name,
      skill: randInt(...t.skill),
      position: null,
      player: false,
      secret: false,
    });
  });
  if (c.kids?.length) addNews(s, `👨‍👩‍👧 ${c.kids.length} من أبناء ${c.name} ينتقلون للقصر الرئاسي`, 'politics');
  f.wives.forEach((w) => w.id !== c.id && (w.happiness = clamp(w.happiness - 12, 0, 100)));
  adj(s, 'popularity', 3);
  if (c.bg === 'princess' && c.cid) {
    const country = s.countries.find((x) => x.id === c.cid);
    if (country) {
      country.marriage = true;
      country.hostility = clamp(country.hostility - 40, 0, 100);
    }
  } else if (c.bg === 'media') {
    Object.keys(s.social.followers).forEach((k) => (s.social.followers[k] *= 1.25));
    s.social.fanClub += 20;
    adj(s, 'popularity', 3);
  } else if (c.bg === 'merchant') s.nation.treasury += 150;
  else if (c.bg === 'tribe') {
    adj(s, 'loyalty', 6);
    s.opposition.power = clamp(s.opposition.power - 6, 0, 100);
  } else if (c.bg === 'athlete') {
    s.national.prestige = Math.min(100, s.national.prestige + 4);
    s.club.prestige = Math.min(100, s.club.prestige + 3);
  }
  addNews(s, `💍 زفاف أسطوري: الرئيس ${s.president.name} يتزوج ${c.name} (${c.bgName})`, 'politics');
  post(s, 'laqta', pick(WOMEN), 'ألف مبروك يا ريس 💍🎉 الله يتمم عليكم');
  return true;
}

export function pamper(s, wid) {
  const w = s.family.wives.find((x) => x.id === wid);
  if (!w || s.nation.treasury < 0.002) return false;
  spend(s, 500 * KWD);
  w.happiness = clamp(w.happiness + 18, 0, 100);
  return true;
}

export function divorce(s, wid) {
  const f = s.family;
  const w = f.wives.find((x) => x.id === wid);
  if (!w) return false;
  f.wives = f.wives.filter((x) => x.id !== wid);
  spend(s, 5000 * KWD);
  adj(s, 'popularity', -3);
  if (w.cid) {
    const c = s.countries.find((x) => x.id === w.cid);
    if (c && !c.occupied) {
      c.marriage = false;
      c.hostility = clamp(c.hostility + 30, 0, 100);
    }
  }
  addNews(s, `💔 الرئيس يطلّق ${w.name}. الصحف الصفراء تحتفل`, 'politics');
  return true;
}

// عيال الرئيس من صلبه: أغلبهم أولاد وكفاءتهم عالية جداً
const GOOD_TRAITS = TRAITS.filter((x) => x.key !== 'spoiled' && x.key !== 'greedy');
function newChild(s, mother, secret = false, own = true) {
  const boy = chance(0.5); // ولد أو بنت عشوائي
  const t = own ? pick(GOOD_TRAITS) : pick(TRAITS);
  const athleteMom = mother?.bg === 'athlete';
  const trait = athleteMom && chance(0.5) ? TRAITS[2] : t;
  const k = {
    id: uid('k'),
    name: `${boy ? pick(BOYS) : pick(GIRLS)} ${s.president.name}`,
    boy,
    born: s.day,
    mother: mother?.name || 'علاقة سرية',
    motherId: mother?.id || null,
    trait: trait.key,
    traitName: trait.name,
    skill: own ? randInt(85, 99) : randInt(...trait.skill),
    own,
    position: null,
    player: false,
    secret,
  };
  s.family.children.push(k);
  return k;
}

export function appoint(s, kid, pos) {
  const k = s.family.children.find((x) => x.id === kid);
  if (k) graduate(s, k);
  const P = allPositions(s);
  if (!k || childAge(s, k) < ADULT_AGE || (pos && !P[pos])) return false;
  s.family.children.forEach((x) => x.position === pos && (x.position = null));
  k.position = pos || null;
  if (pos) {
    adj(s, 'reputation', -1);
    addNews(s, `👑 مرسوم: تعيين ${k.name} ${P[pos].name}`, 'politics');
  }
  return true;
}

export function joinClub(s, kid) {
  const k = s.family.children.find((x) => x.id === kid);
  if (!k || k.player || !k.boy || k.trait !== 'athlete' || childAge(s, k) < 17 || s.squad.length >= 32) return false;
  k.player = true;
  const age = Math.floor(childAge(s, k));
  const p = makePlayer({ name: k.name, pos: pick(['FW', 'MF', 'DF']), rating: 52 + k.skill * 0.3, age: Math.min(Math.max(age, 18), 24), kuwaiti: true, origin: 'academy' });
  p.potential = Math.min(96, p.rating + 18);
  p.wage = 0.1;
  s.squad.push(p);
  addNews(s, `⚽ ابن الرئيس ${k.name} ينضم للفريق الأول في ${s.club.name}!`, 'club');
  return true;
}

// ===== العلاقات خارج الزواج =====
export const AFFAIRS = {
  secret: { name: 'علاقة سرية', cost: 0.01, cd: 7, scandal: 0.12, ill: 0.05, kid: 0.3 },
  paid: { name: 'بائعة هوى', cost: 0.001, cd: 3, scandal: 0.07, ill: 0.12, kid: 0.15 },
};

export function affair(s, kind = 'secret') {
  const f = s.family;
  const A = AFFAIRS[kind] || AFFAIRS.secret;
  const cdKey = `affair_${kind}`;
  if (s.cooldowns[cdKey] && s.day < s.cooldowns[cdKey]) return false;
  s.cooldowns[cdKey] = s.day + A.cd;
  spend(s, A.cost);
  f.affairs++;
  s.club.morale = Math.min(100, s.club.morale + 3);
  const who = kind === 'paid' ? `بائعة هوى (${pick(['لارا', 'ميلا', 'جيسي', 'روزا', 'نانسي'])})` : pick(WOMEN);
  nightRisks(s, who, A);
  return true;
}

// مخاطر أي ليلة خارج الزواج (بلا تفاصيل)
export function nightRisks(s, who, A) {
  const f = s.family;
  const protect = f.wives.some((w) => w.bg === 'doctor') ? 0.5 : 1;
  const intel = 1 - posBonus(s, 'intel') * 0.3;
  let text = `ليلة سرية مع ${who}... `;
  let ok = true;
  if (chance(A.scandal * intel)) {
    ok = false;
    adj(s, 'popularity', -6);
    s.opposition.power = clamp(s.opposition.power + 5, 0, 100);
    f.wives.forEach((w) => (w.happiness = clamp(w.happiness - 25, 0, 100)));
    addNews(s, `📸 فضيحة: صور مسربة للرئيس مع ${who} تجتاح حسابات التواصل!`, 'politics');
    text += 'لكن الصور تسربت!';
  }
  if (!f.illness && chance(A.ill * protect)) {
    ok = false;
    f.illness = { name: 'إيدز', since: s.day };
    s.president.skills.stamina = Math.max(20, s.president.skills.stamina - 15);
    addNews(s, '🏥 تقارير طبية سرية: الرئيس يخضع لعلاج طويل من مرض منقول', 'politics');
    text += ' والتحاليل أكدت الإصابة بمرض خطير.';
  }
  if (chance(A.kid)) {
    pushModal(s, {
      type: 'lovechild',
      title: `👶 ${who} حامل من الرئيس!`,
      icon: 'star',
      text: `${who} تواصلت مع مكتب الرئاسة: الطفل في الطريق، وهي تهدد بالحديث للإعلام إذا تجاهلتها.`,
      data: { who },
      options: [
        { label: 'الاعتراف بالطفل', hint: 'ينضم للعائلة · -5 رضا · الزوجات يغضبن' },
        { label: 'دعم سري شهري', hint: '300 د.ك/شهر · خطر التسريب لاحقاً' },
        { label: 'الإنكار التام', hint: '45% فضيحة كبرى' },
      ],
    });
  }
  s.lastAction = { ok, text };
}

export function resolveLoveChild(s, d, i) {
  const f = s.family;
  if (i === 0) {
    const k = newChild(s, { name: d.who });
    k.mother = `${d.who} (خارج الزواج)`;
    adj(s, 'popularity', -5);
    f.wives.forEach((w) => (w.happiness = clamp(w.happiness - 15, 0, 100)));
    addNews(s, `👶 الرئيس يعترف رسمياً بطفله ${k.name}`, 'politics');
  } else if (i === 1) {
    f.secretKids++;
    newChild(s, { name: d.who }, true);
  } else if (chance(0.45)) {
    adj(s, 'popularity', -9);
    adj(s, 'reputation', -5);
    s.opposition.power = clamp(s.opposition.power + 8, 0, 100);
    addNews(s, `📺 ${d.who} تظهر على الهواء مع طفلها: "هذا ابن الرئيس!"`, 'politics');
  }
}

export function treat(s) {
  const f = s.family;
  const cost = Math.round(60 * (1 - 0.5 * Math.min(1, posBonus(s, 'health'))));
  if (!f.illness || s.nation.treasury < cost) return false;
  spend(s, cost);
  if (chance(0.35)) {
    f.illness = null;
    addNews(s, '🩺 الأطباء: حالة الرئيس الصحية مستقرة تماماً', 'politics');
    s.lastAction = { ok: true, text: 'العلاج نجح' };
  } else s.lastAction = { ok: false, text: 'العلاج مستمر... حاول لاحقاً' };
  return true;
}

// ===== حسابات التواصل والمعجبون =====
const FAN_LINES = [
  'يا عساك على القوة يا ريس 😍🔥',
  'هدف الرئيس أمس خرافي!! ⚽👑',
  'أكبر معجبة فيك من سنين 🥹💙',
  'متى توقّع لي على القميص؟ 🙏',
  'الكويت فوق الجميع 🇰🇼🇰🇼',
  'والله ما في مثلك قائد 💪',
  'طقطقتك على المنافسين أسطورية 😂',
  'نبي صورة جماعية مع المعجبين!! 📸',
  'أنا من نادي المعجبين رقم واحد 🏆',
  'وش هالكاريزما 😳🔥',
];
const HATER_LINES = ['متى ترجع الكهرباء طيب؟ 🙄', 'ركز على الشعب مو الكورة', 'هذا كله استعراض 😒'];

function post(s, platform, who, text) {
  s.social.feed.unshift({ id: uid('f'), day: s.day, platform, who, text });
  if (s.social.feed.length > 14) s.social.feed.length = 14;
}

export function seedFans(s) {
  for (let i = 0; i < 6; i++) addFan(s);
}

export function addFan(s) {
  const fans = s.social.fans;
  const name = `${pick(WOMEN)}${chance(0.5) ? ' ' + pick(['_kw', '.q8', '22', '_fan', '.10']) : ''}`;
  if (fans.some((f) => f.name === name)) return;
  fans.unshift({ id: uid('fan'), name, hue: randInt(0, 359), level: randInt(1, 3), since: s.day });
  if (fans.length > 12) fans.length = 12;
}

export const POSTS = {
  win: { name: 'احتفال بالفوز', cd: 5, desc: '+4% متابعين · +3 معنويات' },
  speech: { name: 'خطاب وطني', cd: 7, desc: '+2 رضا · +2% متابعين' },
  family: { name: 'صورة عائلية', cd: 10, desc: '+3 رضا (يتطلب زوجة)' },
  troll: { name: 'طقطقة على الخصوم', cd: 7, desc: '+7% متابعين · -2 سمعة' },
  giveaway: { name: `مسابقة للجمهور (${money(10)})`, cd: 15, desc: '+8% متابعين · +2 رضا · معجبون جدد' },
  meet: { name: `لقاء المعجبين (${money(5)})`, cd: 20, desc: '+30 ألف في نادي المعجبين · +معنويات' },
};

export function socialPost(s, kind) {
  const P = POSTS[kind];
  const key = `post_${kind}`;
  if (!P || (s.cooldowns[key] && s.day < s.cooldowns[key])) return false;
  if (kind === 'family' && !s.family.wives.length) return false;
  if (kind === 'giveaway' && s.nation.treasury < 10) return false;
  s.cooldowns[key] = s.day + P.cd;
  const fl = s.social.followers;
  const grow = (pct) => Object.keys(fl).forEach((k) => (fl[k] = Math.round(fl[k] * (1 + pct * rand(0.7, 1.3)) * 100) / 100));
  const plat = pick(Object.keys(PLATFORMS));
  if (kind === 'win') {
    grow(0.04);
    s.club.morale = Math.min(100, s.club.morale + 3);
  } else if (kind === 'speech') {
    grow(0.02);
    adj(s, 'popularity', 2);
  } else if (kind === 'family') {
    adj(s, 'popularity', 3);
    grow(0.02);
  } else if (kind === 'troll') {
    grow(0.07);
    adj(s, 'reputation', -2);
    const c = pick(s.countries.filter((x) => !x.occupied));
    if (c) c.hostility = clamp(c.hostility + 6, 0, 100);
  } else if (kind === 'giveaway') {
    spend(s, 10);
    grow(0.08);
    adj(s, 'popularity', 2);
    addFan(s);
    addFan(s);
  } else if (kind === 'meet') {
    spend(s, 5);
    s.social.fanClub += 30;
    s.club.morale = Math.min(100, s.club.morale + 4);
    s.national.morale = Math.min(100, s.national.morale + 4);
    addFan(s);
  }
  for (let i = 0; i < 2; i++) {
    const hater = chance(s.nation.popularity < 40 ? 0.4 : 0.12);
    post(s, plat, `${pick(WOMEN)}${chance(0.4) ? '_' + randInt(1, 99) : ''}`, hater ? pick(HATER_LINES) : pick(FAN_LINES));
  }
  s.lastAction = { ok: true, text: `نشرت على ${PLATFORMS[plat].name}: ${P.name}` };
  return true;
}

export const sponsorIncome = (s) => totalFollowers(s) * 0.9 + s.social.fanClub * 0.02;

// ===== شهرياً =====
export function monthlyPalace(s) {
  const f = s.family;
  const n = s.nation;
  if (s.day - f.candDay >= 60 || !f.candidates.length) refreshCandidates(s);
  // الزوجات
  f.wives.forEach((w) => (w.happiness = clamp(w.happiness - 2 - (f.wives.length - 1) * 0.5, 0, 100)));
  const unhappy = f.wives.find((w) => w.happiness < 15);
  if (unhappy && chance(0.3)) {
    addNews(s, `💔 ${unhappy.name} تطلب الطلاق وتغادر القصر!`, 'politics');
    divorce(s, unhappy.id);
  }
  // الولادات
  f.wives.forEach((w) => {
    const nights = w.monthNights || 0;
    w.monthNights = 0;
    if (chance(Math.min(0.45, 0.02 + nights * 0.014))) {
      const k = newChild(s, w);
      w.happiness = clamp(w.happiness + 10, 0, 100);
      adj(s, 'popularity', 1);
      addNews(s, `👶 ولادة ${k.boy ? 'الأمير' : 'الأميرة'} ${k.name} من ${w.name}`, 'politics');
    }
  });
  // الدعم السري
  if (f.secretKids) {
    spend(s, f.secretKids * 300 * KWD);
    if (chance(0.04 * f.secretKids)) {
      adj(s, 'popularity', -6);
      f.wives.forEach((w) => (w.happiness = clamp(w.happiness - 20, 0, 100)));
      addNews(s, '📰 تحقيق صحفي يكشف أطفالاً سريين للرئيس!', 'politics');
      s.family.children.forEach((k) => (k.secret = false));
      f.secretKids = 0;
    }
  }
  // المرض
  if (f.illness) {
    spend(s, 10);
    s.president.skills.stamina = Math.max(20, s.president.skills.stamina - 1);
    if (chance(0.05)) {
      adj(s, 'popularity', -5);
      addNews(s, '🏥 تسريب: الرئيس مريض! شائعات حول قدرته على الحكم', 'politics');
    }
  }
  // بلوغ الأبناء
  f.children.forEach((k) => graduate(s, k));
  // المناصب
  const b = (p) => posBonus(s, p);
  if (b('defense')) {
    adj(s, 'military', 3 * b('defense'));
    adj(s, 'loyalty', 1 * b('defense'));
  }
  if (b('finance')) n.treasury += Math.round(25 * b('finance'));
  if (b('sport')) {
    s.club.morale = Math.min(100, s.club.morale + 3 * b('sport'));
    s.club.prestige = Math.min(100, s.club.prestige + 0.4 * b('sport'));
  }
  if (b('foreign')) {
    s.countries.forEach((c) => !c.occupied && (c.hostility = clamp(c.hostility - 0.8 * b('foreign'), 0, 100)));
    if (s.gcc && !s.gcc.unified) s.gcc.members.forEach((m) => (s.gcc.support[m] = clamp(s.gcc.support[m] + 0.6 * b('foreign'), 0, 100)));
  }
  if (b('interior')) {
    s.opposition.power = clamp(s.opposition.power - 1.5 * b('interior'), 0, 100);
    adj(s, 'popularity', 0.5 * b('interior'));
  }
  const ss = s.social.followers;
  if (b('crown')) {
    adj(s, 'loyalty', 2 * b('crown'));
    s.opposition.power = clamp(s.opposition.power - 1 * b('crown'), 0, 100);
  }
  if (b('pm')) {
    adj(s, 'popularity', 1 * b('pm'));
    n.treasury += Math.round(10 * b('pm'));
  }
  if (b('chief')) adj(s, 'military', 4 * b('chief'));
  if (b('guard')) adj(s, 'loyalty', 2 * b('guard'));
  if (b('oil')) n.treasury += Math.round((10 + n.kuwaitOil * 0.3) * b('oil'));
  if (b('bank')) n.treasury += Math.round(15 * b('bank'));
  if (b('health')) adj(s, 'popularity', 1 * b('health'));
  if (b('edu')) adj(s, 'reputation', 1 * b('edu'));
  if (b('housing')) adj(s, 'popularity', 1.5 * b('housing'));
  if (b('media')) {
    Object.keys(ss).forEach((k) => (ss[k] = Math.round(ss[k] * (1 + 0.03 * b('media')) * 100) / 100));
    s.social.fanClub += Math.round(3 * b('media'));
  }
  if (b('tourism')) n.treasury += Math.round((5 + (s.projects?.hotels || 0) * 3) * b('tourism'));
  if (b('gulf') && s.gcc && !s.gcc.unified) s.gcc.members.forEach((m) => (s.gcc.support[m] = clamp(s.gcc.support[m] + 1 * b('gulf'), 0, 100)));
  if (b('un')) {
    adj(s, 'reputation', 1 * b('un'));
    s.countries.forEach((c) => !c.occupied && (c.hostility = clamp(c.hostility - 0.4 * b('un'), 0, 100)));
  }
  if (b('fa')) {
    s.national.morale = Math.min(100, s.national.morale + 3 * b('fa'));
    s.national.prestige = Math.min(100, s.national.prestige + 0.4 * b('fa'));
  }
  if (b('clubpres')) s.club.budget = (s.club.budget || 0) + Math.round(5 * b('clubpres'));
  if (b('police')) s.opposition.power = clamp(s.opposition.power - 1 * b('police'), 0, 100);
  if (b('ambassador')) s.countries.forEach((c) => !c.occupied && c.region === 'eu' && (c.hostility = clamp(c.hostility - 1 * b('ambassador'), 0, 100)));
  // حكّام الدول المحتلة
  f.children.forEach((k) => {
    if (!k.position?.startsWith('gov_')) return;
    const c = s.countries.find((x) => x.id === k.position.slice(4));
    if (!c || !c.occupied) {
      k.position = null;
      return;
    }
    c.unrest = clamp(c.unrest - 6 * (k.skill / 70), 0, 100);
    n.treasury += Math.round((2 + c.loot * 0.01) * (k.skill / 70));
  });
  // أحفاد من الأبناء المتزوجين
  f.children.forEach((k) => {
    if (k.spouse && !k.grand && f.children.length < 90 && chance(0.04)) {
      const g = newChild(s, { name: k.boy ? k.spouse : k.name, id: null }, false, false);
      g.grand = true;
      g.name = `${g.boy ? pick(BOYS) : pick(GIRLS)} ${k.boy ? k.name.replace(/^د\. /, '').split(' ')[0] : k.spouse.split(' ')[0]}`;
      g.parent = k.name;
      addNews(s, `👶 حفيد جديد للرئيس: ${g.name} ابن ${k.name}`, 'politics');
    }
  });
  f.children.forEach((k) => {
    if (k.position && (k.trait === 'spoiled' || k.trait === 'greedy') && chance(0.08)) {
      adj(s, 'popularity', -4);
      if (k.trait === 'greedy') spend(s, 40);
      addNews(s, `😬 فضيحة: ${k.name} (${allPositions(s)[k.position]?.name || 'مسؤول'}) ${k.trait === 'greedy' ? 'متهم باختلاس 40 مليون' : 'يحطم سيارة فارهة في شارع الخليج'}`, 'politics');
    }
  });
  // المتابعون والمعجبون
  const so = s.social;
  const wins = s.stats.wins - so.lastWins;
  so.lastWins = s.stats.wins;
  const g = 0.01 + wins * 0.012 + (n.popularity - 50) / 2000 + s.trophies.length * 0.004;
  Object.keys(so.followers).forEach((k) => (so.followers[k] = Math.max(0.1, Math.round(so.followers[k] * (1 + g * rand(0.6, 1.4)) * 100) / 100)));
  so.fanClub = Math.max(5, Math.round(so.fanClub * (1 + g)));
  if (chance(0.5)) addFan(s);
  // معجبة ترسل لك رسالة خاصة
  const dms = so.fans.length ? randInt(2, 4) : 0;
  for (let i = 0; i < dms; i++) {
    const fan = pick(so.fans);
    s.chats = s.chats || {};
    const log = (s.chats[fan.id] = s.chats[fan.id] || []);
    if (chance(0.55)) log.push({ from: 'them', text: pick(['ليتني أم عيالك 🥺💍', 'تصورت لك 📸 ليتني أم عيالك يا ريس', 'هذي صورتي الجديدة 🙈 عجبتك؟', 'لبست لك الأزرق عشان المنتخب 💙📸', 'ليتني أم عيالك والله 😭']), day: s.day, photo: fan.name });
    else log.push({ from: 'them', text: pick(['يا ريس شفت مباراة النادي؟ تجنننن 😍', 'ممكن ترد علي مرة وحدة بس؟ 🥺', 'أنا أكبر معجبة فيك والله 💙', 'متى بتزور منطقتنا؟ 🙈', 'صورتك الأخيرة طلعت خرافية 🔥', 'لو تبي تتزوج الخامسة... أنا موجودة 😳']), day: s.day });
    if (log.length > 12) log.splice(0, log.length - 12);
    fan.unread = true;
  }
  if (chance(0.6)) post(s, pick(Object.keys(PLATFORMS)), pick(WOMEN), pick(FAN_LINES));
}

// ===== لقاء يومي مع الزوجات: من تكون أم ولدك؟ =====
const NIGHT_LINES = ['جهزت لك عشاك المفضل الليلة 🍽️', 'الليلة دوري، لا تنسى 😌', 'شفتك بالأخبار اليوم... كنت وسيم 😍', 'العيال يسألون عنك', 'أبي أعطيك خبر حلو قريب 🤭', 'وحشتني يا بو العيال ❤️'];
export function wifeMessage(s, w) {
  return NIGHT_LINES[(s.day + w.name.length) % NIGHT_LINES.length];
}
export function setWish(s, wish) {
  if (!['boy', 'girl', 'any'].includes(wish)) return false;
  s.family.wish = wish;
  return true;
}
export function chooseNight(s, wid) {
  const f = s.family;
  const w = f.wives.find((x) => x.id === wid);
  if (!w) return false;
  f.night = wid;
  f.nightDay = s.day;
  return true;
}
export function dailyPalace(s) {
  const f = s.family;
  if (!f.night) return;
  const w = f.wives.find((x) => x.id === f.night);
  if (!w) {
    f.night = null;
    return;
  }
  w.nights = (w.nights || 0) + 1;
  w.monthNights = (w.monthNights || 0) + 1;
  w.happiness = clamp(w.happiness + 0.6, 0, 100);
  f.wives.forEach((o) => o.id !== w.id && (o.happiness = clamp(o.happiness - 0.12, 0, 100)));
}

// ===== تزويج الأبناء =====
export const KID_WEDDING_KWD = 3000;
export const canWed = (s, k) => k && !k.spouse && childAge(s, k) >= 18;
export function spouseOptions(s, k) {
  if (!canWed(s, k)) return [];
  const opts = [];
  // أبناء الزوجات من أزواج سابقين (ليسوا إخوة بالدم) يتزوجون عيالك
  s.family.children.forEach((o) => {
    if (o.id === k.id || o.boy === k.boy || !canWed(s, o)) return;
    const sameMother = o.motherId && o.motherId === k.motherId;
    const blood = !o.step && !k.step; // كلاهما من صلب الرئيس
    if (!sameMother && !blood && !o.grand && !k.grand) opts.push({ kind: 'family', id: o.id, label: `${o.name} (ابن/بنت ${o.mother})` });
  });
  s.countries
    .filter((c) => !c.occupied && !c.marriage)
    .sort((a, b) => b.defense - a.defense)
    .slice(0, 12)
    .forEach((c) => opts.push({ kind: 'country', id: c.id, label: `${k.boy ? 'أميرة' : 'أمير'} من ${c.name} (مصاهرة سياسية)` }));
  opts.push({ kind: 'local', id: 'tribe', label: `${k.boy ? 'ابنة' : 'ابن'} قبيلة كويتية كبرى` });
  opts.push({ kind: 'local', id: 'merchant', label: `${k.boy ? 'ابنة' : 'ابن'} أكبر تاجر بالكويت` });
  return opts;
}
export function kidMarry(s, kid, kind, oid) {
  const f = s.family;
  const k = f.children.find((x) => x.id === kid);
  if (!canWed(s, k) || s.nation.treasury < KID_WEDDING_KWD * KWD) return false;
  const opt = spouseOptions(s, k).find((o) => o.kind === kind && o.id === oid);
  if (!opt) return false;
  spend(s, KID_WEDDING_KWD * KWD);
  if (kind === 'family') {
    const o = f.children.find((x) => x.id === oid);
    k.spouse = o.name;
    o.spouse = k.name;
    f.wives.forEach((w) => (w.happiness = clamp(w.happiness + 8, 0, 100)));
    addNews(s, `💍 فرحة القصر: زواج ${k.name} من ${o.name}`, 'politics');
  } else if (kind === 'country') {
    const c = s.countries.find((x) => x.id === oid);
    k.spouse = `${k.boy ? pick(WOMEN) : pick(BOYS)} (${c.name})`;
    k.spouseCid = c.id;
    c.marriage = true;
    c.hostility = clamp(c.hostility - 30, 0, 100);
    adj(s, 'reputation', 2);
    addNews(s, `💍 مصاهرة سياسية: ${k.name} يتزوج من الأسرة الحاكمة في ${c.name}`, 'politics');
  } else {
    k.spouse = `${k.boy ? pick(WOMEN) : pick(BOYS)} ${pick(FAMILY)}`;
    if (oid === 'tribe') {
      adj(s, 'loyalty', 4);
      s.opposition.power = clamp(s.opposition.power - 3, 0, 100);
    } else s.nation.treasury += 60;
    addNews(s, `💍 زواج ${k.name} من ${k.spouse}`, 'politics');
  }
  adj(s, 'popularity', 2);
  return true;
}

// زواج مباشر من أي بنت باللعبة (معجبة، سكرتيرة، بنت حاكم...)
export function marryDirect(s, cand) {
  const f = s.family;
  if (f.wives.length >= MAX_WIVES) return 'full';
  if (f.wives.some((w) => (cand.fanId && w.fanId === cand.fanId) || (cand.secCid && w.secCid === cand.secCid))) return 'already';
  if (s.nation.treasury < dowryOf(cand)) return 'money';
  const c = { id: uid('w'), ...cand };
  f.candidates.unshift(c);
  if (!marry(s, c.id)) {
    f.candidates = f.candidates.filter((x) => x.id !== c.id);
    return 'money';
  }
  const w = f.wives.find((x) => x.id === c.id);
  if (w) {
    w.fanId = cand.fanId || null;
    w.secCid = cand.secCid || null;
  }
  return 'ok';
}
