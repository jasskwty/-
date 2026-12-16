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
  { id: 'iraq', name: 'العراق', lon: 44, lat: 33, defense: 91, oil: 26, power: 10, loot: 420, manpower: 60, talent: 69, region: 'ar', provinces: ['البصرة', 'الناصرية', 'بغداد', 'الموصل'] },
  { id: 'ksa', name: 'السعودية', lon: 45, lat: 24, defense: 127, oil: 38, power: 12, loot: 950, manpower: 80, talent: 73, region: 'ar', provinces: ['الأحساء', 'الدمام', 'الرياض', 'حائل', 'جدة'] },
  { id: 'iran', name: 'إيران', lon: 53, lat: 32, defense: 140, oil: 32, power: 14, loot: 620, manpower: 95, talent: 75, region: 'ar', provinces: ['عبادان', 'الأهواز', 'شيراز', 'أصفهان', 'طهران'] },
  { id: 'qatar', name: 'قطر', lon: 51.2, lat: 25.3, defense: 60, oil: 14, power: 24, loot: 780, manpower: 12, talent: 70, region: 'ar', provinces: ['الوكرة', 'الدوحة'] },
  { id: 'uae', name: 'الإمارات', lon: 54.5, lat: 24, defense: 81, oil: 20, power: 16, loot: 880, manpower: 18, talent: 68, region: 'ar', provinces: ['الشارقة', 'دبي', 'أبوظبي'] },
  { id: 'bahrain', name: 'البحرين', lon: 50.5, lat: 26, defense: 39, oil: 5, power: 6, loot: 160, manpower: 8, talent: 62, region: 'ar', provinces: ['المحرق', 'المنامة'] },
  { id: 'oman', name: 'عُمان', lon: 57, lat: 21, defense: 68, oil: 12, power: 8, loot: 260, manpower: 20, talent: 64, region: 'ar', provinces: ['صحار', 'نزوى', 'مسقط'] },
  { id: 'jordan', name: 'الأردن', lon: 36, lat: 31, defense: 73, oil: 1, power: 5, loot: 130, manpower: 30, talent: 67, region: 'ar', provinces: ['إربد', 'الزرقاء', 'عمّان'] },
  { id: 'syria', name: 'سوريا', lon: 38, lat: 35, defense: 65, oil: 4, power: 4, loot: 70, manpower: 40, talent: 62, region: 'ar', provinces: ['دير الزور', 'حلب', 'حمص', 'دمشق'] },
  { id: 'yemen', name: 'اليمن', lon: 47, lat: 15.5, defense: 57, oil: 6, power: 3, loot: 50, manpower: 45, talent: 55, region: 'ar', provinces: ['حضرموت', 'عدن', 'تعز', 'صنعاء'] },
  { id: 'lebanon', name: 'لبنان', lon: 35.8, lat: 33.9, defense: 45, oil: 0, power: 3, loot: 120, manpower: 10, talent: 58, region: 'ar', provinces: ['صور', 'بيروت'] },
  { id: 'turkey', name: 'تركيا', lon: 35, lat: 39, defense: 260, oil: 2, power: 10, loot: 700, manpower: 120, talent: 78, region: 'eu', provinces: ['ديار بكر', 'أنقرة', 'إزمير', 'إسطنبول'] },
  { id: 'egypt', name: 'مصر', lon: 30, lat: 27, defense: 220, oil: 8, power: 10, loot: 500, manpower: 150, talent: 76, region: 'ar', provinces: ['أسوان', 'الأقصر', 'الإسكندرية', 'القاهرة'] },
  { id: 'sudan', name: 'السودان', lon: 30, lat: 15, defense: 90, oil: 4, power: 2, loot: 90, manpower: 60, talent: 54, region: 'af', provinces: ['بورتسودان', 'الخرطوم'] },
  { id: 'libya', name: 'ليبيا', lon: 17, lat: 27, defense: 70, oil: 22, power: 6, loot: 450, manpower: 15, talent: 60, region: 'ar', provinces: ['بنغازي', 'مصراتة', 'طرابلس'] },
  { id: 'tunisia', name: 'تونس', lon: 9, lat: 34, defense: 70, oil: 1, power: 3, loot: 110, manpower: 15, talent: 73, region: 'ar', provinces: ['صفاقس', 'تونس العاصمة'] },
  { id: 'algeria', name: 'الجزائر', lon: 3, lat: 28, defense: 150, oil: 20, power: 8, loot: 480, manpower: 50, talent: 76, region: 'ar', provinces: ['ورقلة', 'وهران', 'الجزائر العاصمة'] },
  { id: 'morocco', name: 'المغرب', lon: -6, lat: 32, defense: 140, oil: 0, power: 5, loot: 300, manpower: 45, talent: 83, region: 'ar', provinces: ['مراكش', 'فاس', 'الرباط'] },
  { id: 'senegal', name: 'السنغال', lon: -14, lat: 14, defense: 60, oil: 0, power: 2, loot: 60, manpower: 15, talent: 79, region: 'af', provinces: ['تييس', 'داكار'] },
  { id: 'nigeria', name: 'نيجيريا', lon: 8, lat: 9, defense: 170, oil: 25, power: 4, loot: 380, manpower: 130, talent: 77, region: 'af', provinces: ['كانو', 'لاغوس', 'أبوجا'] },
  { id: 'ethiopia', name: 'إثيوبيا', lon: 39, lat: 9, defense: 130, oil: 0, power: 3, loot: 80, manpower: 90, talent: 52, region: 'af', provinces: ['هرر', 'أديس أبابا'] },
  { id: 'southafrica', name: 'جنوب أفريقيا', lon: 24, lat: -29, defense: 160, oil: 0, power: 10, loot: 420, manpower: 50, talent: 66, region: 'af', provinces: ['كيب تاون', 'ديربان', 'جوهانسبرغ'] },
  { id: 'afghanistan', name: 'أفغانستان', lon: 66, lat: 34, defense: 90, oil: 0, power: 1, loot: 30, manpower: 50, talent: 45, region: 'as', provinces: ['قندهار', 'هرات', 'كابل'] },
  { id: 'pakistan', name: 'باكستان', lon: 70, lat: 30, defense: 300, oil: 0, power: 6, loot: 220, manpower: 200, talent: 50, region: 'as', provinces: ['كراتشي', 'لاهور', 'إسلام آباد'] },
  { id: 'india', name: 'الهند', lon: 78, lat: 21, defense: 420, oil: 3, power: 14, loot: 900, manpower: 400, talent: 55, region: 'as', provinces: ['مومباي', 'كلكتا', 'بنغالور', 'دلهي'] },
  { id: 'kazakhstan', name: 'كازاخستان', lon: 67, lat: 48, defense: 100, oil: 15, power: 8, loot: 350, manpower: 20, talent: 60, region: 'as', provinces: ['أتيراو', 'ألماتي', 'أستانا'] },
  { id: 'russia', name: 'روسيا', lon: 45, lat: 58, defense: 800, oil: 40, power: 25, loot: 1600, manpower: 300, talent: 74, region: 'eu', provinces: ['القوقاز', 'فولغوغراد', 'سانت بطرسبرغ', 'سيبيريا', 'موسكو'] },
  { id: 'ukraine', name: 'أوكرانيا', lon: 31, lat: 49, defense: 220, oil: 1, power: 8, loot: 260, manpower: 80, talent: 72, region: 'eu', provinces: ['أوديسا', 'خاركيف', 'كييف'] },
  { id: 'greece', name: 'اليونان', lon: 22, lat: 39, defense: 110, oil: 0, power: 4, loot: 260, manpower: 20, talent: 70, region: 'eu', provinces: ['سالونيك', 'أثينا'] },
  { id: 'italy', name: 'إيطاليا', lon: 12.5, lat: 42, defense: 330, oil: 1, power: 12, loot: 1100, manpower: 90, talent: 85, region: 'eu', provinces: ['نابولي', 'روما', 'ميلانو'] },
  { id: 'spain', name: 'إسبانيا', lon: -3.7, lat: 40, defense: 330, oil: 0, power: 12, loot: 1000, manpower: 80, talent: 91, region: 'eu', provinces: ['إشبيلية', 'برشلونة', 'مدريد'] },
  { id: 'portugal', name: 'البرتغال', lon: -8, lat: 39.5, defense: 120, oil: 0, power: 5, loot: 350, manpower: 20, talent: 88, region: 'eu', provinces: ['بورتو', 'لشبونة'] },
  { id: 'france', name: 'فرنسا', lon: 2.3, lat: 47, defense: 420, oil: 0, power: 18, loot: 1400, manpower: 110, talent: 92, region: 'eu', provinces: ['مرسيليا', 'ليون', 'باريس'] },
  { id: 'germany', name: 'ألمانيا', lon: 10, lat: 51, defense: 400, oil: 0, power: 18, loot: 1600, manpower: 110, talent: 88, region: 'eu', provinces: ['ميونخ', 'هامبورغ', 'برلين'] },
  { id: 'netherlands', name: 'هولندا', lon: 5, lat: 52, defense: 140, oil: 3, power: 8, loot: 700, manpower: 25, talent: 86, region: 'eu', provinces: ['روتردام', 'أمستردام'] },
  { id: 'uk', name: 'بريطانيا', lon: -1.5, lat: 53, defense: 430, oil: 6, power: 14, loot: 1400, manpower: 90, talent: 90, region: 'eu', provinces: ['مانشستر', 'ليفربول', 'لندن'] },
  { id: 'poland', name: 'بولندا', lon: 19, lat: 52, defense: 200, oil: 0, power: 8, loot: 450, manpower: 60, talent: 76, region: 'eu', provinces: ['كراكوف', 'وارسو'] },
  { id: 'china', name: 'الصين', lon: 105, lat: 33, defense: 850, oil: 8, power: 30, loot: 2500, manpower: 600, talent: 63, region: 'as', provinces: ['كاشغر', 'تشنغدو', 'شنغهاي', 'قوانغتشو', 'بكين'] },
  { id: 'skorea', name: 'كوريا الجنوبية', lon: 127.5, lat: 36.5, defense: 300, oil: 0, power: 12, loot: 900, manpower: 70, talent: 78, region: 'as', provinces: ['بوسان', 'سيول'] },
  { id: 'japan', name: 'اليابان', lon: 138, lat: 36, defense: 380, oil: 0, power: 14, loot: 1500, manpower: 80, talent: 80, region: 'as', provinces: ['فوكوكا', 'أوساكا', 'طوكيو'] },
  { id: 'indonesia', name: 'إندونيسيا', lon: 113, lat: -2, defense: 220, oil: 10, power: 8, loot: 400, manpower: 200, talent: 52, region: 'as', provinces: ['سورابايا', 'جاكرتا'] },
  { id: 'australia', name: 'أستراليا', lon: 134, lat: -25, defense: 260, oil: 4, power: 10, loot: 900, manpower: 40, talent: 76, region: 'eu', provinces: ['بيرث', 'سيدني', 'كانبرا'] },
  { id: 'usa', name: 'الولايات المتحدة', lon: -98, lat: 39, defense: 1000, oil: 30, power: 30, loot: 3000, manpower: 500, talent: 78, region: 'eu', provinces: ['كاليفورنيا', 'تكساس', 'نيويورك', 'واشنطن'] },
  { id: 'canada', name: 'كندا', lon: -100, lat: 58, defense: 260, oil: 20, power: 14, loot: 1000, manpower: 60, talent: 75, region: 'eu', provinces: ['فانكوفر', 'تورونتو', 'أوتاوا'] },
  { id: 'mexico', name: 'المكسيك', lon: -102, lat: 23, defense: 200, oil: 12, power: 6, loot: 450, manpower: 120, talent: 78, region: 'sa', provinces: ['غوادالاخارا', 'مكسيكو سيتي'] },
  { id: 'colombia', name: 'كولومبيا', lon: -74, lat: 4.5, defense: 140, oil: 6, power: 4, loot: 250, manpower: 60, talent: 81, region: 'sa', provinces: ['ميديلين', 'بوغوتا'] },
  { id: 'venezuela', name: 'فنزويلا', lon: -66, lat: 7, defense: 110, oil: 30, power: 4, loot: 300, manpower: 40, talent: 60, region: 'sa', provinces: ['ماراكايبو', 'كاراكاس'] },
  { id: 'brazil', name: 'البرازيل', lon: -50, lat: -12, defense: 330, oil: 8, power: 12, loot: 900, manpower: 250, talent: 91, region: 'sa', provinces: ['ريو دي جانيرو', 'ساو باولو', 'برازيليا'] },
  { id: 'argentina', name: 'الأرجنتين', lon: -64, lat: -34, defense: 200, oil: 4, power: 6, loot: 450, manpower: 60, talent: 92, region: 'sa', provinces: ['روساريو', 'بوينس آيرس'] },
  { id: 'uruguay', name: 'الأوروغواي', lon: -56, lat: -33, defense: 50, oil: 0, power: 2, loot: 90, manpower: 8, talent: 83, region: 'sa', provinces: ['مونتيفيديو'] },
];

const INSURGENCY = { yemen: 45, syria: 30, libya: 25, sudan: 30, afghanistan: 35, iraq: 12, nigeria: 15 };

export function makeCountries() {
  return COUNTRIES.map((c) => ({
    ...c,
    hostility: randInt(25, 55),
    occupied: false,
    conscripted: false,
    confiscated: false,
    unrest: 0,
    captured: 0,
    sanctioning: false,
    allied: false,
    annexed: false,
    funded: false,
    sanctionedByUs: false,
    insurgency: INSURGENCY[c.id] || 0,
    cd: {},
    ruler: `${pick(['سالم', 'منصور', 'راشد', 'عادل', 'كمال', 'فاروق', 'هاني', 'بشير', 'جلال', 'نبيل'])} «${pick(['البرق', 'الصارم', 'الأمين', 'الداهية', 'العتيد', 'الصلب'])}»`,
    puppet: false,
    marriage: false,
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
        region: country.region || 'ar',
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

// أعلام الدول (رموز إيموجي)
const ISO = { iraq: 'IQ', ksa: 'SA', iran: 'IR', qatar: 'QA', uae: 'AE', bahrain: 'BH', oman: 'OM', jordan: 'JO', syria: 'SY', yemen: 'YE', lebanon: 'LB', turkey: 'TR', egypt: 'EG', sudan: 'SD', libya: 'LY', tunisia: 'TN', algeria: 'DZ', morocco: 'MA', senegal: 'SN', nigeria: 'NG', ethiopia: 'ET', southafrica: 'ZA', afghanistan: 'AF', pakistan: 'PK', india: 'IN', kazakhstan: 'KZ', russia: 'RU', ukraine: 'UA', greece: 'GR', italy: 'IT', spain: 'ES', portugal: 'PT', france: 'FR', germany: 'DE', netherlands: 'NL', uk: 'GB', poland: 'PL', china: 'CN', skorea: 'KR', japan: 'JP', indonesia: 'ID', australia: 'AU', usa: 'US', canada: 'CA', mexico: 'MX', colombia: 'CO', venezuela: 'VE', brazil: 'BR', argentina: 'AR', uruguay: 'UY', kuwait: 'KW' };
export function flagOf(id) {
  const code = ISO[id];
  if (!code) return '🏳️';
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
