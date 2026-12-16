// بيانات اللعبة الثابتة (أسماء خيالية للاعبين والأندية الأجنبية)
import { pick, randInt, rand, uid } from './util';

export const KUW_FIRST = ['فهد', 'بدر', 'خالد', 'مشعل', 'عبدالله', 'يوسف', 'حمد', 'سعود', 'ناصر', 'طلال', 'جاسم', 'مبارك', 'فيصل', 'سلمان', 'عبدالعزيز', 'راشد', 'نواف', 'بندر', 'عذبي', 'شبيب', 'حمود', 'مساعد', 'عيسى', 'محمد', 'أحمد', 'صالح', 'دعيج', 'ضاري', 'سالم', 'هادي'];
export const KUW_LAST = ['العنزي', 'المطيري', 'العجمي', 'الرشيدي', 'الشمري', 'الهاجري', 'الفضلي', 'الكندري', 'الصباغ', 'الدوسري', 'البلوشي', 'الخالدي', 'العازمي', 'الظفيري', 'السبيعي', 'الحربي', 'المويزري', 'الشطي', 'الرومي', 'البناي', 'القطان', 'الصانع', 'الفهد', 'المزيني'];

const FOREIGN_FIRST = {
  eu: ['ماركو', 'لوكاس', 'ألكسندر', 'جوليان', 'ماتيو', 'لوكا', 'نيكولا', 'كريستيان', 'إريك', 'تيو', 'فيكتور', 'رافائيل', 'أدريان', 'سيرجيو', 'هوغو', 'ليون', 'إميل', 'ياسبر', 'أندري', 'باولو'],
  sa: ['غابرييل', 'رودريغو', 'ماتياس', 'دييغو', 'فيليبي', 'برونو', 'ثياغو', 'خوان', 'إنزو', 'كايو', 'لياندرو', 'ريناتو'],
  af: ['موسى', 'إدريسا', 'سيكو', 'عمر', 'إيمانويل', 'كوفي', 'يايا', 'إسماعيلا', 'باكاري', 'ساديو'],
  as: ['هيروشي', 'كاين', 'مين جاي', 'تاكومي', 'سون وو', 'ريو', 'يونغ', 'داي'],
  ar: ['علي', 'حسين', 'كرار', 'مهند', 'ياسر', 'سلطان', 'عمر', 'معتز', 'ماجد', 'أكرم', 'زياد', 'محمود', 'سامي', 'وليد'],
};
const FOREIGN_LAST = {
  eu: ['فيليني', 'برانت', 'موريل', 'كوفاتش', 'ليندكفيست', 'دي سانتيس', 'هوفمان', 'لوران', 'بيتروف', 'نوفاك', 'فان دايك', 'مارتينيلي', 'شولتز', 'دوبوا', 'أوكونور', 'ريتشي', 'سفينسون', 'ماركوفيتش'],
  sa: ['سيلفا', 'فرنانديز', 'ألميدا', 'موراليس', 'كوستا', 'ريبيرو', 'غوميز', 'سواريز', 'باتيستا', 'منديز'],
  af: ['ديالو', 'كوناتي', 'مانسا', 'إيبويه', 'تراوري', 'أوكافور', 'سيسيه', 'باه', 'ندياي'],
  as: ['تاناكا', 'كيم', 'ساتو', 'بارك', 'ناكامورا', 'لي', 'يامادا', 'تشوي'],
  ar: ['الربيعي', 'الدوسري', 'الهاشمي', 'الزعبي', 'الخطيب', 'العبيدي', 'المنصوري', 'الكعبي', 'الحوسني', 'السعدي'],
};

export function kuwaitiName() {
  return `${pick(KUW_FIRST)} ${pick(KUW_LAST)}`;
}
export function foreignName(region = 'eu') {
  const r = FOREIGN_FIRST[region] ? region : 'eu';
  return `${pick(FOREIGN_FIRST[r])} ${pick(FOREIGN_LAST[r])}`;
}

export const POS = ['GK', 'DF', 'MF', 'FW'];
export const POS_AR = { GK: 'حارس', DF: 'مدافع', MF: 'وسط', FW: 'مهاجم' };

export function makePlayer({ name, pos, rating, age, kuwaiti, origin = 'local', region = 'eu', nation = 'الكويت' }) {
  const r = Math.round(rating);
  return {
    id: uid('p'),
    name: name || (kuwaiti ? kuwaitiName() : foreignName(region)),
    pos,
    rating: r,
    potential: Math.min(96, r + randInt(0, age < 23 ? 14 : age < 27 ? 6 : 1)),
    age,
    kuwaiti: !!kuwaiti,
    nation: kuwaiti ? 'الكويت' : nation,
    origin, // local | star | conscript | academy | naturalized | domestic
    wage: wageFor(r),
    injured: 0,
    apps: 0,
    goals: 0,
  };
}

// الراتب الشهري بالملايين
export function wageFor(r) {
  return Math.max(0.03, Math.round(((Math.max(0, r - 40) ** 2) / 520) * 100) / 100);
}
// القيمة السوقية بالملايين
export function valueFor(r, age = 26) {
  const base = (Math.max(0, r - 45) ** 2.15) / 22;
  const ageMult = age < 22 ? 1.3 : age < 27 ? 1.1 : age < 31 ? 0.9 : 0.55;
  return Math.max(0.2, Math.round(base * ageMult * 10) / 10);
}

const POS_BAG = ['GK', 'GK', 'DF', 'DF', 'DF', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW', 'FW', 'FW'];

export function makeStartingSquad() {
  const squad = [];
  POS_BAG.forEach((pos, i) => {
    const foreign = i % 7 === 3;
    squad.push(
      makePlayer({
        pos,
        rating: rand(36, 52),
        age: randInt(19, 33),
        kuwaiti: !foreign,
        region: 'ar',
        nation: foreign ? pick(['مصر', 'الأردن', 'سوريا']) : 'الكويت',
      })
    );
  });
  return squad;
}

// لاعبون كويتيون في أندية الدوري الأخرى (مخزون المنتخب)
export function makeNationalPool() {
  const arr = [];
  const bag = ['GK', 'GK', 'DF', 'DF', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW', 'FW', 'FW', 'DF', 'MF', 'FW', 'GK'];
  bag.forEach((pos) => arr.push({ ...makePlayer({ pos, rating: rand(46, 63), age: randInt(19, 32), kuwaiti: true, origin: 'domestic' }) }));
  return arr;
}

export const KUWAIT_CLUBS = [
  { name: 'القادسية', rating: 60 },
  { name: 'الكويت', rating: 59 },
  { name: 'العربي', rating: 57 },
  { name: 'السالمية', rating: 55 },
  { name: 'كاظمة', rating: 54 },
  { name: 'الجهراء', rating: 51 },
  { name: 'النصر', rating: 50 },
  { name: 'الفحيحيل', rating: 48 },
  { name: 'الساحل', rating: 46 },
];

export const ASIAN_CLUBS = [
  { name: 'عمالقة الرياض', rating: 78 },
  { name: 'نسور جدة', rating: 75 },
  { name: 'استقلال طهران الأزرق', rating: 72 },
  { name: 'نجوم الدوحة', rating: 73 },
  { name: 'فرسان أبوظبي', rating: 71 },
  { name: 'صقور العين', rating: 70 },
  { name: 'أساطير طوكيو', rating: 76 },
  { name: 'تنانين سيول', rating: 75 },
  { name: 'نمور أوراوا', rating: 72 },
  { name: 'شنغهاي الحمر', rating: 70 },
  { name: 'ملوك بغداد', rating: 66 },
  { name: 'طشقند الذهبي', rating: 65 },
  { name: 'نجوم مسقط', rating: 62 },
  { name: 'أسود عمّان', rating: 63 },
  { name: 'المنامة الأحمر', rating: 61 },
  { name: 'ملبورن الفضي', rating: 69 },
  { name: 'بانكوك الأزرق', rating: 60 },
  { name: 'هانوي النجمة', rating: 58 },
];

export const EURO_CLUBS = [
  { name: 'مدريد الإمبراطوري', rating: 92 },
  { name: 'كتالونيا الذهبي', rating: 90 },
  { name: 'بافاريا الأحمر', rating: 91 },
  { name: 'مانشستر السماوي', rating: 92 },
  { name: 'ميرسيسايد الأحمر', rating: 89 },
  { name: 'باريس الملكي', rating: 89 },
  { name: 'ميلانو الأسود', rating: 86 },
  { name: 'تورينو العجوز', rating: 84 },
  { name: 'لندن المدفعجية', rating: 88 },
  { name: 'لندن الزرق', rating: 85 },
  { name: 'دورتموند الأصفر', rating: 84 },
  { name: 'لشبونة النسور', rating: 82 },
  { name: 'بورتو التنانين', rating: 81 },
  { name: 'أمستردام الأبيض', rating: 80 },
  { name: 'نابولي الأزرق', rating: 84 },
  { name: 'روما الذئاب', rating: 81 },
  { name: 'مدريد الشعبي', rating: 85 },
  { name: 'لايبزيغ الثيران', rating: 82 },
  { name: 'ميلانو الأحمر', rating: 84 },
  { name: 'إشبيلية الأندلسي', rating: 79 },
  { name: 'آيندهوفن الضوئي', rating: 79 },
  { name: 'بروج الأزرق', rating: 77 },
  { name: 'سالزبورغ الثيران', rating: 77 },
  { name: 'غلاسكو الأخضر', rating: 76 },
  { name: 'إسطنبول الأصفر', rating: 77 },
  { name: 'إسطنبول الأسود', rating: 76 },
  { name: 'زغرب الأزرق', rating: 74 },
  { name: 'بلغراد النجم', rating: 74 },
  { name: 'كوبنهاغن الأبيض', rating: 74 },
  { name: 'ليفركوزن الأسود', rating: 86 },
  { name: 'نيوكاسل المكافح', rating: 83 },
  { name: 'مارسيليا الأولمبي', rating: 80 },
  { name: 'بيرغامو الأزرق', rating: 82 },
  { name: 'فيينا الخضراء', rating: 72 },
  { name: 'بازل الأحمر', rating: 73 },
];

// المنتخبات: الآسيوية والعالمية
export const ASIAN_NATIONS = [
  { name: 'اليابان', rating: 80 },
  { name: 'كوريا الجنوبية', rating: 78 },
  { name: 'إيران', rating: 77, country: 'iran' },
  { name: 'أستراليا', rating: 76 },
  { name: 'السعودية', rating: 73, country: 'ksa' },
  { name: 'قطر', rating: 71, country: 'qatar' },
  { name: 'العراق', rating: 69, country: 'iraq' },
  { name: 'أوزبكستان', rating: 69 },
  { name: 'الإمارات', rating: 67, country: 'uae' },
  { name: 'الأردن', rating: 67, country: 'jordan' },
  { name: 'عُمان', rating: 64, country: 'oman' },
  { name: 'الصين', rating: 63 },
  { name: 'البحرين', rating: 62, country: 'bahrain' },
  { name: 'سوريا', rating: 61, country: 'syria' },
  { name: 'تايلاند', rating: 59 },
  { name: 'فيتنام', rating: 58 },
  { name: 'فلسطين', rating: 58 },
  { name: 'كوريا الشمالية', rating: 57 },
  { name: 'طاجيكستان', rating: 56 },
  { name: 'لبنان', rating: 55 },
  { name: 'ماليزيا', rating: 54 },
  { name: 'الهند', rating: 52 },
  { name: 'اليمن', rating: 51, country: 'yemen' },
  { name: 'قيرغيزستان', rating: 53 },
];

export const WORLD_NATIONS = [
  { name: 'فرنسا', rating: 92 },
  { name: 'الأرجنتين', rating: 92 },
  { name: 'البرازيل', rating: 91 },
  { name: 'إنجلترا', rating: 90 },
  { name: 'إسبانيا', rating: 91 },
  { name: 'ألمانيا', rating: 88 },
  { name: 'البرتغال', rating: 88 },
  { name: 'هولندا', rating: 86 },
  { name: 'بلجيكا', rating: 84 },
  { name: 'إيطاليا', rating: 85 },
  { name: 'كرواتيا', rating: 83 },
  { name: 'الأوروغواي', rating: 83 },
  { name: 'المغرب', rating: 83 },
  { name: 'كولومبيا', rating: 81 },
  { name: 'الدنمارك', rating: 80 },
  { name: 'سويسرا', rating: 79 },
  { name: 'السنغال', rating: 79 },
  { name: 'الولايات المتحدة', rating: 78 },
  { name: 'المكسيك', rating: 78 },
  { name: 'نيجيريا', rating: 77 },
  { name: 'مصر', rating: 76 },
  { name: 'الإكوادور', rating: 77 },
  { name: 'صربيا', rating: 77 },
  { name: 'بولندا', rating: 76 },
  { name: 'كندا', rating: 75 },
  { name: 'الجزائر', rating: 76 },
  { name: 'تونس', rating: 73 },
  { name: 'غانا', rating: 73 },
];

// الدول المجاورة والمحيطة (خريطة الغزو)
export const COUNTRIES = [
  { id: 'iraq', name: 'العراق', defense: 91, oil: 26, power: 10, loot: 420, manpower: 60, talent: 69, region: 'ar', x: 38, y: 22 },
  { id: 'ksa', name: 'السعودية', defense: 127, oil: 38, power: 12, loot: 950, manpower: 80, talent: 73, region: 'ar', x: 42, y: 62 },
  { id: 'iran', name: 'إيران', defense: 140, oil: 32, power: 14, loot: 620, manpower: 95, talent: 75, region: 'ar', x: 72, y: 28 },
  { id: 'qatar', name: 'قطر', defense: 60, oil: 14, power: 24, loot: 780, manpower: 12, talent: 70, region: 'ar', x: 66, y: 60 },
  { id: 'uae', name: 'الإمارات', defense: 81, oil: 20, power: 16, loot: 880, manpower: 18, talent: 68, region: 'ar', x: 78, y: 70 },
  { id: 'bahrain', name: 'البحرين', defense: 39, oil: 5, power: 6, loot: 160, manpower: 8, talent: 62, region: 'ar', x: 60, y: 52 },
  { id: 'oman', name: 'عُمان', defense: 68, oil: 12, power: 8, loot: 260, manpower: 20, talent: 64, region: 'ar', x: 88, y: 82 },
  { id: 'jordan', name: 'الأردن', defense: 73, oil: 1, power: 5, loot: 130, manpower: 30, talent: 67, region: 'ar', x: 14, y: 30 },
  { id: 'syria', name: 'سوريا', defense: 65, oil: 4, power: 4, loot: 70, manpower: 40, talent: 62, region: 'ar', x: 20, y: 12 },
  { id: 'yemen', name: 'اليمن', defense: 57, oil: 6, power: 3, loot: 50, manpower: 45, talent: 55, region: 'ar', x: 50, y: 92 },
];

export function makeCountries() {
  return COUNTRIES.map((c) => ({
    ...c,
    hostility: randInt(25, 55),
    occupied: false,
    conscripted: false,
    confiscated: false,
    unrest: 0,
    sanctioning: false,
  }));
}

// يولّد لاعبين موهوبين من دولة محتلة
export function confiscatedPlayers(country) {
  const res = [];
  const positions = ['FW', 'MF', 'DF', 'MF', 'FW', 'GK'];
  const n = country.talent >= 70 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    res.push(
      makePlayer({
        pos: positions[i],
        rating: country.talent + rand(-3, 5),
        age: randInt(21, 29),
        kuwaiti: false,
        region: 'ar',
        nation: country.name,
        origin: 'conscript',
      })
    );
  }
  return res;
}

// سوق الانتقالات
export function makeMarket(level = 0, bargains = false) {
  const list = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const tier = Math.min(0.999, Math.random() + level * 0.07);
    let rating;
    if (tier < 0.35) rating = rand(55, 68);
    else if (tier < 0.7) rating = rand(66, 78);
    else if (tier < 0.92) rating = rand(76, 86);
    else rating = rand(85, 93);
    rating = Math.min(94, rating + level * 1.5);
    const region = pick(['eu', 'eu', 'sa', 'af', 'as', 'ar']);
    const p = makePlayer({
      pos: pick(['GK', 'DF', 'DF', 'MF', 'MF', 'FW', 'FW']),
      rating,
      age: randInt(19, 33),
      kuwaiti: false,
      region,
      nation: { eu: 'أوروبا', sa: 'أمريكا الجنوبية', af: 'أفريقيا', as: 'شرق آسيا', ar: 'الوطن العربي' }[region],
      origin: 'star',
    });
    p.bargain = bargains && Math.random() < 0.5;
    list.push(p);
  }
  // موهوبون كويتيون محليون
  for (let i = 0; i < 2; i++) {
    const p = makePlayer({ pos: pick(['DF', 'MF', 'FW']), rating: rand(52, 64), age: randInt(18, 23), kuwaiti: true, origin: 'domestic' });
    list.push(p);
  }
  return list;
}

export const FORMATIONS = {
  '4-3-3': { GK: 1, DF: 4, MF: 3, FW: 3 },
  '4-4-2': { GK: 1, DF: 4, MF: 4, FW: 2 },
  '3-5-2': { GK: 1, DF: 3, MF: 5, FW: 2 },
  '5-3-2': { GK: 1, DF: 5, MF: 3, FW: 2 },
};

export const TACTICS = {
  attack: { label: 'هجومي', atk: 1.28, def: 1.22 },
  balanced: { label: 'متوازن', atk: 1, def: 1 },
  defend: { label: 'دفاعي', atk: 0.74, def: 0.7 },
};
