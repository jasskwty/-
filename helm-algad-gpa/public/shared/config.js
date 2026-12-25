// ملف الإعدادات المشترك بين الحاسبة والسيرفر.
// الأوزان وسلّم التقديرات مطابقة لملف «حاسبة المعدل التراكمي 2026/2027». أي تعديل يصير هنا فقط.
// morningOnly: true  => المادة تنشال تلقائياً في الدراسة المسائية والمنازل.

export const LINKS = {
  group10: 'https://chat.whatsapp.com/L0zRqg9OikLKBxJuSug43D',
  group11: 'https://chat.whatsapp.com/GTcKndC3CZeEg5l43JwhEc',
  group12: 'https://chat.whatsapp.com/FIDhvcQZpDS5RdXLUPjuhD',
  group12a: 'https://chat.whatsapp.com/GUyPNF0ddNBAcSqyWrHaHk', // الثاني عشر أدبي
  qudurat: 'https://chat.whatsapp.com/DpDwCJUN1edDo09YSpET6o',
  channel: 'https://whatsapp.com/channel/0029Vb94Rnb8fewtDaCu692R',
  // المرحلة المتوسطة
  // قروب السادس مسكّر: الزر يودي للتواصل على رقم المراجعات
  midGroup6Closed: true,
  midGroup6: 'https://chat.whatsapp.com/I3HAsCUWngq9DHao6SoPLD',
  midGroup7: 'https://chat.whatsapp.com/EV2TJlKXVVvKdKEtpFEQSW',
  midGroup8: 'https://chat.whatsapp.com/J1UIWZApFvgFdLuyvBaaDx',
  midGroup9: 'https://chat.whatsapp.com/J0UWfakH8Ds1SjLwM19pg1',
  midChannel: 'https://whatsapp.com/channel/0029VbDqhgjIXnloaxMkkm0v',
  finalReview: 'https://wa.me/96555846498',
  instagram: 'https://www.instagram.com/r6rd',
  tiktok: 'https://www.tiktok.com/@r6rd.studu',
};

export const CONTACT = { phone: '55846498', instagram: 'r6rd', tiktok: 'r6rd.studu' };

// هوية الموقع: الاسم والألوان اللي تطلع في بطاقة النتيجة. لنسخة عميل ثاني تتغير هني بس.
export const BRAND = {
  name: 'حلم الغد',
  badge: '✦ حلم الغد',
  cardFooter: 'احسب معدلك مع حلم الغد',
  cardContact: 'واتساب 55846498 · Instagram: r6rd',
  fileName: 'نتيجتي-حلم-الغد.png',
  fonts: { title: "'Lalezar', 'Tajawal', sans-serif", body: "'Tajawal', sans-serif" },
  card: {
    bg: ['#f4ecfd', '#faf2f7', '#fdeee6'],
    cornerRing: '#f6a98d', corner: '#4b2a86', glow: 'rgba(239,139,108,.18)',
    title: '#35185f', badge: '#4b2a86', accent: '#ef8b6c', ink: '#2a1747', muted: '#7a6a93',
    box: '#ffffff', list: 'rgba(255,255,255,.85)', line: '#e7dcf6', ringTrack: '#ece2f8', good: '#4caa52',
    footer: '#35185f', footerBorder: '#f6a98d', footerTitle: '#f6a98d', footerText: '#ffffff',
  },
};

// الوحدات (الوزن النسبي) مأخوذة من ملف «حاسبة المعدل التراكمي 2026/2027».
const S = (key, name, weight, morningOnly = false) => ({ key, name, weight, ...(morningOnly && { morningOnly }) });
const PE = S('pe', 'التربية البدنية', 20, true);
const PC = (name) => S('computer', name, 20, true);
const FREE1 = S('free1', 'مادة حرة 1', 20, true);
const FREE2 = S('free2', 'مادة حرة 2', 20, true);

function tenth(explore) {
  return [
    S('islamic', 'التربية الإسلامية والقرآن الكريم', 1), S('arabic', 'اللغة العربية', 2),
    S('english', 'اللغة الإنجليزية', 2), S('math', 'الرياضيات', 2),
    S('science', 'العلوم (فيزياء / كيمياء / أحياء)', 2), S('social', 'الاجتماعيات (تاريخ الكويت)', 1),
    S('explore', explore, 1), S('flex', 'المهارات الرقمية والبدنية (FLEX)', 1),
  ];
}

// المرحلة المتوسطة (ملف «حاسبة نسبة المرحلة المتوسطة»): 6 مواد، النسبة = المجموع ÷ العظمى
function mid() {
  return [
    S('quran', 'القرآن الكريم', 100), S('islamic', 'التربية الإسلامية', 100),
    S('arabic', 'اللغة العربية', 100), S('english', 'اللغة الإنجليزية', 100),
    S('math', 'الرياضيات', 100), S('science', 'العلوم', 100),
    S('social', 'الدراسات الاجتماعية', 100), S('computer', 'الحاسوب', 100),
    S('pe', 'التربية البدنية', 100), S('art', 'التربية الفنية', 100),
    S('music', 'التربية الموسيقية / الاختيار الحر', 100),
  ];
}
const MID = (label) => ({ label, scale: 'mid', subjects: mid() });

export const TRACKS = {
  m6: MID('السادس'), m7: MID('السابع'), m8: MID('الثامن'), m9: MID('التاسع'),
  // العاشر العادي (النظام القديم: أوزان بالوحدات 80/60/40…)
  '10': {
    label: 'العاشر',
    subjects: [
      S('math', 'الرياضيات', 80), S('arabic', 'اللغة العربية', 60), S('chemistry', 'الكيمياء', 60),
      S('physics', 'الفيزياء', 60), S('islamic', 'التربية الإسلامية', 60), S('english', 'اللغة الإنجليزية', 60),
      S('biology', 'الأحياء', 40), S('social', 'تاريخ الكويت (الاجتماعيات)', 40), S('quran', 'القرآن الكريم', 20),
      PC('الحاسوب (المعلوماتية)'), PE,
    ],
  },
  // العاشر نظام المسارات 2026/2027: المعدل بالوحدات وله سلّم تقديرات خاص
  '10t': {
    label: 'عاشر مسارات · الفصل الأول',
    scale: 'tracks',
    subjects: tenth('استكشاف 1 (مقرر المسارات)'),
  },
  '10tb': {
    label: 'عاشر مسارات · الفصل الثاني',
    scale: 'tracks',
    subjects: tenth('استكشاف 2 (مقرر المسارات)'),
  },
  '11s': {
    label: 'الحادي عشر علمي',
    subjects: [
      S('math', 'الرياضيات', 100), S('arabic', 'اللغة العربية', 80), S('english', 'اللغة الإنجليزية', 80),
      S('chemistry', 'الكيمياء', 80), S('physics', 'الفيزياء', 80), S('biology', 'الأحياء', 60),
      S('geology', 'الجيولوجيا', 60), S('islamic', 'التربية الإسلامية', 80), S('quran', 'القرآن الكريم', 20),
      PC('الحاسوب'), PE, FREE1, FREE2,
    ],
  },
  '11a': {
    label: 'الحادي عشر أدبي',
    subjects: [
      S('arabic', 'اللغة العربية', 80), S('english', 'اللغة الإنجليزية', 80), S('french', 'اللغة الفرنسية', 80),
      S('history', 'التاريخ', 80), S('geography', 'الجغرافيا', 80), S('psychology', 'علم النفس والاجتماع', 60),
      S('islamic', 'التربية الإسلامية', 80), S('statistics', 'الإحصاء', 40), S('quran', 'القرآن الكريم', 20),
      PC('الحاسوب'), PE, FREE1, FREE2,
    ],
  },
  '12s': {
    label: 'الثاني عشر علمي',
    subjects: [
      S('math', 'الرياضيات', 100), S('chemistry', 'الكيمياء', 80), S('physics', 'الفيزياء', 80),
      S('biology', 'الأحياء', 80), S('arabic', 'اللغة العربية', 80), S('english', 'اللغة الإنجليزية', 80),
      S('islamic', 'التربية الإسلامية', 40), S('quran', 'القرآن الكريم', 20), PE,
      PC('الحاسوب'), S('constitution', 'الدستور', 20), FREE1, FREE2,
    ],
  },
  '12a': {
    label: 'الثاني عشر أدبي',
    subjects: [
      S('arabic', 'اللغة العربية', 80), S('english', 'اللغة الإنجليزية', 80), S('french', 'اللغة الفرنسية', 80),
      S('history', 'التاريخ', 80), S('geography', 'الجغرافيا', 80), S('philosophy', 'الفلسفة', 60),
      S('islamic', 'التربية الإسلامية', 40), S('statistics', 'الإحصاء', 40), S('quran', 'القرآن الكريم', 20),
      PC('الحاسوب'), S('constitution', 'الدستور', 20), PE, FREE1, FREE2,
    ],
  },
};

// سلّم التقديرات المعتمد — مطابق للائحة التنظيمية الشاملة للتعليم (وزارة التربية 2026، المادة الثالثة)
export const GPA_SCALE = [
  { min: 97, letter: 'A+', points: 4.0, label: 'ممتاز مرتفع' },
  { min: 94, letter: 'A', points: 3.8, label: 'ممتاز' },
  { min: 90, letter: 'A-', points: 3.65, label: 'ممتاز منخفض' },
  { min: 87, letter: 'B+', points: 3.45, label: 'جيد جداً مرتفع' },
  { min: 84, letter: 'B', points: 3.3, label: 'جيد جداً' },
  { min: 80, letter: 'B-', points: 3.15, label: 'جيد جداً منخفض' },
  { min: 77, letter: 'C+', points: 2.95, label: 'جيد مرتفع' },
  { min: 74, letter: 'C', points: 2.8, label: 'جيد' },
  { min: 70, letter: 'C-', points: 2.65, label: 'جيد منخفض' },
  { min: 67, letter: 'D+', points: 2.45, label: 'مقبول مرتفع' },
  { min: 64, letter: 'D', points: 2.3, label: 'مقبول' },
  { min: 60, letter: 'D-', points: 2.15, label: 'مقبول منخفض' },
  { min: 50, letter: 'E', points: 1.95, label: 'مجتاز' },
  { min: 0, letter: 'F', points: 0.0, label: 'راسب' },
];

// سلّم العاشر (نظام المسارات)
export const GPA_SCALE_10 = [
  { min: 97, letter: 'A+', points: 4.0, label: 'امتياز مرتفع' },
  { min: 94, letter: 'A', points: 3.85, label: 'امتياز' },
  { min: 90, letter: 'A-', points: 3.7, label: 'امتياز منخفض' },
  { min: 85, letter: 'B+', points: 3.3, label: 'جيد جداً مرتفع' },
  { min: 80, letter: 'B', points: 3.0, label: 'جيد جداً' },
  { min: 75, letter: 'B-', points: 2.7, label: 'جيد جداً منخفض' },
  { min: 70, letter: 'C+', points: 2.3, label: 'جيد مرتفع' },
  { min: 65, letter: 'C', points: 2.0, label: 'جيد' },
  { min: 60, letter: 'C-', points: 1.7, label: 'جيد منخفض' },
  { min: 55, letter: 'D+', points: 1.3, label: 'مقبول' },
  { min: 50, letter: 'D', points: 1.0, label: 'مقبول منخفض' },
  { min: 0, letter: 'F', points: 0.0, label: 'راسب' },
];

// سلّم تقديرات المتوسط (من ملف المتوسط): نسبة مئوية بدون GPA رسمي
export const GPA_SCALE_MID = [
  { min: 90, letter: 'ممتاز', points: 4.0, label: 'ممتاز' },
  { min: 80, letter: 'جيد جداً', points: 3.0, label: 'جيد جداً' },
  { min: 70, letter: 'جيد', points: 2.0, label: 'جيد' },
  { min: 50, letter: 'مقبول', points: 1.0, label: 'مقبول' },
  { min: 0, letter: 'ضعيف', points: 0.0, label: 'ضعيف / دور ثانٍ' },
];

export function scaleFor(track) {
  if (TRACKS[track] && TRACKS[track].scale === 'mid') return GPA_SCALE_MID;
  return TRACKS[track] && TRACKS[track].scale === 'tracks' ? GPA_SCALE_10 : GPA_SCALE;
}

export const PASS_MARK = 50;
export const MAX_RESIT_SUBJECTS = 3;

export const CUMULATIVE_WEIGHTS = { g10: 0.1, g11: 0.2, g12: 0.7 };

export const DETAIL_PARTS = [
  { key: 'work', name: 'الأعمال', max: 25 },
  { key: 'short', name: 'القصير', max: 15 },
  { key: 'final', name: 'النهائي', max: 60 },
];

export function trackKey(grade, section) {
  if (grade === '10') return '10';
  // عاشر مسارات: زر القسم يصير اختيار الفصل (s = الأول، a = الثاني)
  if (grade === '10t') return section === 'a' ? '10tb' : '10t';
  return `${grade}${section === 'a' ? 'a' : 's'}`;
}

export function activeSubjects(grade, section, study) {
  const t = TRACKS[trackKey(grade, section)];
  return t.subjects.filter((s) => !(study === 'evening' && s.morningOnly));
}

export function gradeFor(score, scale = GPA_SCALE) {
  return scale.find((g) => score >= g.min) || scale[scale.length - 1];
}

// scores: { key: number(0..100) | null }
export function computeResult(subjects, scores, scale = GPA_SCALE) {
  let wSum = 0, wScore = 0, wPoints = 0, total = 0, filled = 0, failed = 0;
  for (const s of subjects) {
    const v = scores[s.key];
    if (typeof v !== 'number' || Number.isNaN(v)) continue;
    filled++;
    total += v;
    if (v < PASS_MARK) failed++;
    wSum += s.weight;
    wScore += v * s.weight;
    wPoints += gradeFor(v, scale).points * s.weight;
  }
  if (!filled) return null;
  const percent = wScore / wSum;
  return {
    filled,
    count: subjects.length,
    total,
    maxTotal: filled * 100,
    percent,
    gpa: wPoints / wSum,
    // العاشر مسارات: التقدير العام من المعدل (GPA) مثل ملف الإكسل
    ...(() => {
      const g = scale === GPA_SCALE_10
        ? scale.find((x) => wPoints / wSum >= x.points) || scale[scale.length - 1]
        : gradeFor(percent, scale);
      return { letter: g.letter, label: g.label };
    })(),
    scale,
    failed,
    // ناجح / دور ثاني (1-3 مواد) / راسب (أكثر من 3)
    status: failed === 0 ? 'pass' : failed <= MAX_RESIT_SUBJECTS ? 'resit' : 'fail',
  };
}

// مثل ملف الإكسل: إذا صف ناقص ينحسب التراكمي من الصفوف المدخلة بس
export function cumulative(v) {
  let sum = 0, w = 0;
  for (const [k, wt] of Object.entries(CUMULATIVE_WEIGHTS)) {
    if (typeof v[k] !== 'number' || Number.isNaN(v[k])) continue;
    sum += v[k] * wt; w += wt;
  }
  return w ? sum / w : null;
}

export function neededIn12({ g10, g11, target }) {
  const w = CUMULATIVE_WEIGHTS;
  return (target - g10 * w.g10 - g11 * w.g11) / w.g12;
}

// قاعدة Supabase (اتصال مباشر من المتصفح، بدون سيرفر) — لعدّ الزيارات واللوحة
export const SB = {
  url: 'https://zewfbbjxkhjsvxmzupmc.supabase.co',
  key: 'sb_publishable_lt4LzY4Qe40xqrxOqjOFdA_Vv_tT1Yi',
};
