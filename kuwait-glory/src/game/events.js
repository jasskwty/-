// الأحداث العشوائية والقرارات المصيرية
import { chance, pick, randInt, rand, money } from './util';
import { addNews, adj, spend } from './helpers';
import { makePlayer, valueFor } from './data';

const hostileCountries = (s) => s.countries.filter((c) => !c.occupied);

export const EVENTS = {
  sanctions: {
    weight: (s) => (hostileCountries(s).length ? 1.4 + s.countries.filter((c) => c.occupied).length * 0.3 : 0),
    build: (s) => {
      const c = pick(hostileCountries(s).sort((a, b) => b.hostility - a.hostility).slice(0, 4));
      return {
        title: `عقوبات اقتصادية من ${c.name}`,
        icon: 'sanction',
        text: `أعلنت ${c.name} حزمة عقوبات ضد الكويت تستهدف صادرات النفط المتبقية، متهمةً الرئيس بزعزعة استقرار المنطقة. الأسواق تترقب ردكم.`,
        data: { cid: c.id },
        options: [
          { label: 'تقديم تنازلات مالية', hint: `-${money(80)} · تخفيف العداء` },
          { label: 'تجاهل العقوبات', hint: 'خفض دخل النفط 15% لأربعة أشهر' },
          { label: 'التهديد العسكري', hint: 'ينجح إذا كان جيشك أقوى · -4 سمعة' },
        ],
      };
    },
    resolve: (s, d, i) => {
      const c = s.countries.find((x) => x.id === d.cid);
      if (i === 0) {
        spend(s, 80);
        c.hostility = Math.max(0, c.hostility - 18);
        addNews(s, `الكويت تقدم تنازلات مالية لـ${c.name} لرفع العقوبات`, 'econ');
      } else if (i === 1) {
        s.sanctions.push({ cid: c.id, name: c.name, months: 4, pct: 0.15 });
        adj(s, 'reputation', -1);
        addNews(s, `عقوبات ${c.name} تدخل حيز التنفيذ: انخفاض صادرات النفط الكويتية`, 'war');
      } else {
        adj(s, 'reputation', -4);
        if (s.nation.military > c.defense) {
          c.hostility += 10;
          addNews(s, `${c.name} تتراجع عن العقوبات بعد استعراض القوة العسكرية الكويتية`, 'war');
        } else {
          s.sanctions.push({ cid: c.id, name: c.name, months: 6, pct: 0.25 });
          addNews(s, `${c.name} تسخر من التهديد الكويتي وتشدد العقوبات`, 'war');
        }
      }
    },
  },
  sabotage: {
    weight: () => 1.1,
    build: (s) => {
      const c = pick(hostileCountries(s).length ? hostileCountries(s) : s.countries);
      return {
        title: 'مخطط تخريبي ضد النادي',
        icon: 'shield',
        text: `رصدت الاستخبارات مخططاً تموّله جهات في ${c.name} لتسميم وجبات لاعبي ${s.club.name} قبل المباريات المهمة وإثارة الفوضى في غرفة الملابس.`,
        data: {},
        options: [
          { label: 'تفعيل جهاز الاستخبارات', hint: `-${money(40)} · إحباط المخطط` },
          { label: 'تجاهل التحذير', hint: 'خطر إصابات وانهيار المعنويات' },
        ],
      };
    },
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 40);
        addNews(s, 'الاستخبارات الكويتية تحبط مخططاً لتخريب النادي الحكومي', 'club');
      } else {
        const victims = [...s.squad].sort(() => Math.random() - 0.5).slice(0, 2);
        victims.forEach((p) => (p.injured = randInt(18, 40)));
        s.club.morale = Math.max(10, s.club.morale - 14);
        addNews(s, `تسمم غذائي غامض يضرب النادي: إصابة ${victims.map((v) => v.name).join(' و')}`, 'club');
      }
    },
  },
  media: {
    weight: () => 1,
    build: () => ({
      title: 'حملة إعلامية دولية',
      icon: 'tv',
      text: 'قنوات عالمية تبث وثائقياً بعنوان "الرئيس الذي يلعب بالنار" يتهمك بشراء البطولات وتهديد الجيران. الحملة تنتشر كالنار في الهشيم.',
      data: {},
      options: [
        { label: 'شركة علاقات عامة عالمية', hint: `-${money(60)} · +2 سمعة` },
        { label: 'حملة مضادة في الإعلام الرسمي', hint: '+3 رضا شعبي · -3 سمعة' },
        { label: 'التجاهل', hint: '-6 سمعة' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 60);
        adj(s, 'reputation', 2);
      } else if (i === 1) {
        adj(s, 'popularity', 3);
        adj(s, 'reputation', -3);
      } else adj(s, 'reputation', -6);
      addNews(s, 'وثائقي "الرئيس الذي يلعب بالنار" يثير جدلاً واسعاً', 'politics');
    },
  },
  blackout: {
    weight: (s) => (s.nation.electricity < 55 ? 2.2 : 0),
    build: (s) => ({
      title: 'احتجاجات انقطاع الكهرباء',
      icon: 'zap',
      text: `انقطاعات متكررة للكهرباء (الطاقة المتاحة ${Math.round(s.nation.electricity)}%) في عز الحر. المتظاهرون يحيطون بقصر الرئاسة ويهتفون: "نريد مكيفات لا بطولات!"`,
      data: {},
      options: [
        { label: 'استيراد كهرباء طارئ', hint: `-${money(150)} · +15 كهرباء · +3 رضا` },
        { label: 'قمع الاحتجاجات', hint: '-4 رضا · -5 سمعة · +2 ولاء' },
        { label: 'خطاب تلفزيوني عاطفي', hint: '-5 رضا' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 150);
        adj(s, 'electricity', 15);
        adj(s, 'popularity', 3);
      } else if (i === 1) {
        adj(s, 'popularity', -4);
        adj(s, 'reputation', -5);
        adj(s, 'loyalty', 2);
      } else adj(s, 'popularity', -5);
      addNews(s, 'الشارع الكويتي يغلي بسبب أزمة الكهرباء', 'econ');
    },
  },
  revolt: {
    weight: (s) => (s.countries.some((c) => c.occupied && c.unrest > 35) ? 2.5 : 0),
    build: (s) => {
      const c = s.countries.filter((x) => x.occupied).sort((a, b) => b.unrest - a.unrest)[0];
      return {
        title: `تمرد في ${c.name}`,
        icon: 'flame',
        text: `اندلعت انتفاضة شعبية واسعة في ${c.name} المحتلة (الاضطراب ${Math.round(c.unrest)}%). المتمردون يسيطرون على حقول النفط ويطالبون برحيل القوات الكويتية.`,
        data: { cid: c.id },
        options: [
          { label: 'إرسال تعزيزات عسكرية', hint: '-10 قوة عسكرية · -3 سمعة' },
          { label: 'شراء ولاء الزعماء المحليين', hint: `-${money(110)} · -30 اضطراب` },
          { label: 'الانسحاب', hint: 'خسارة الإقليم · +6 سمعة · -6 ولاء' },
        ],
      };
    },
    resolve: (s, d, i) => {
      const c = s.countries.find((x) => x.id === d.cid);
      if (i === 0) {
        adj(s, 'military', -10);
        adj(s, 'reputation', -3);
        c.unrest = 12;
        addNews(s, `القوات الكويتية تخمد التمرد في ${c.name}`, 'war');
      } else if (i === 1) {
        spend(s, 110);
        c.unrest = Math.max(0, c.unrest - 30);
        addNews(s, `صفقة سرية مع زعماء ${c.name} تهدئ الأوضاع`, 'war');
      } else {
        c.occupied = false;
        c.captured = 0;
        c.annexed = false;
        c.unrest = 0;
        c.hostility = 90;
        adj(s, 'reputation', 6);
        adj(s, 'loyalty', -6);
        addNews(s, `انسحاب القوات الكويتية من ${c.name}`, 'war');
      }
    },
  },
  star: {
    weight: () => 1,
    build: (s) => {
      const p = makePlayer({ pos: pick(['MF', 'FW', 'DF']), rating: rand(78, 89), age: randInt(23, 30), kuwaiti: false, region: pick(['eu', 'sa', 'af']), nation: 'أوروبا', origin: 'star' });
      const fee = Math.round(valueFor(p.rating, p.age) * 0.6);
      return {
        title: 'نجم عالمي يطرق الباب',
        icon: 'star',
        text: `وكيل النجم ${p.name} (تقييم ${p.rating}) يعرض انتقاله إلى ${s.club.name} بخصم كبير، بعد خلاف مع ناديه الأوروبي. "موكلي يحب المغامرة... والمال".`,
        data: { player: p, fee },
        options: [
          { label: `التعاقد مقابل ${money(fee)}`, hint: `راتب ${money(p.wage * 1.4)} شهرياً` },
          { label: 'رفض العرض', hint: 'لا شيء' },
        ],
      };
    },
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, d.fee);
        const p = { ...d.player, wage: Math.round(d.player.wage * 1.4 * 100) / 100 };
        s.squad.push(p);
        addNews(s, `صفقة مدوية! ${p.name} ينضم إلى ${s.club.name}`, 'transfer');
      }
    },
  },
  generals: {
    weight: (s) => (s.nation.loyalty < 55 ? 1.8 : 0.3),
    build: () => ({
      title: 'الجنرالات يطالبون بزيادة الرواتب',
      icon: 'medal',
      text: 'وفد من كبار قادة الجيش يطلب لقاءً عاجلاً: "سيدي الرئيس، الجنود يرون الملايين تُصرف على لاعبي الكرة بينما رواتبهم مجمدة".',
      data: {},
      options: [
        { label: 'صرف مكافآت فورية', hint: `-${money(120)} · +12 ولاء` },
        { label: 'رفض الطلب', hint: '-10 ولاء' },
        { label: 'إقالة المتذمرين', hint: '+4 ولاء · -5 رضا · -4 سمعة' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 120);
        adj(s, 'loyalty', 12);
      } else if (i === 1) adj(s, 'loyalty', -10);
      else {
        adj(s, 'loyalty', 4);
        adj(s, 'popularity', -5);
        adj(s, 'reputation', -4);
      }
      addNews(s, 'توتر في أروقة وزارة الدفاع حول رواتب الجيش', 'politics');
    },
  },
  oilfind: {
    weight: (s) => (s.nation.kuwaitOil < 70 ? 0.45 : 0),
    build: () => ({
      title: 'اكتشاف جيب نفطي صغير',
      icon: 'droplet',
      text: 'مهندسو شركة النفط الوطنية يعثرون على جيب نفطي منسي في الصحراء الغربية. قد يكون آخر اكتشاف في تاريخ الكوكب!',
      data: {},
      options: [
        { label: 'استثمار في استخراج متقدم', hint: `-${money(100)} · +12% نفط` },
        { label: 'استخراج تقليدي سريع', hint: '+6% نفط' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 100);
        adj(s, 'kuwaitOil', 12);
      } else adj(s, 'kuwaitOil', 6);
      addNews(s, 'اكتشاف نفطي جديد في الكويت يشعل الأسواق العالمية', 'econ');
    },
  },
  fifa: {
    weight: (s) => (s.stats.intimidations >= 3 ? 1.6 : 0),
    build: (s) => ({
      title: 'تحقيق من الفيفا',
      icon: 'gavel',
      text: `لجنة الانضباط في الفيفا تفتح تحقيقاً في ${s.stats.intimidations} حالة "نظرات رئاسية مريبة" تجاه الحكام.`,
      data: {},
      options: [
        { label: 'دفع غرامة وتسوية ودية', hint: `-${money(50)}` },
        { label: 'إنكار كل شيء', hint: '-8 سمعة' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) spend(s, 50);
      else adj(s, 'reputation', -8);
      s.stats.intimidations = 0;
      addNews(s, 'الفيفا يغلق ملف ترهيب الحكام بعد تسوية مثيرة للجدل', 'politics');
    },
  },
  summit: {
    weight: (s) => (s.worldOil < 80 ? 0.8 : 0),
    build: () => ({
      title: 'قمة الطاقة العالمية الطارئة',
      icon: 'globe',
      text: 'زعماء العالم يجتمعون في جنيف لمواجهة نضوب النفط. يُعرض على الكويت الانضمام لتحالف الطاقة الشمسية.',
      data: {},
      options: [
        { label: 'الانضمام للتحالف', hint: `-${money(150)} · +8 سمعة · محطة شمسية` },
        { label: 'مقاطعة القمة', hint: '+2 رضا · -3 سمعة' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 150);
        adj(s, 'reputation', 8);
        s.nation.solar = Math.min(5, s.nation.solar + 1);
        adj(s, 'electricity', 6);
        addNews(s, 'الكويت تنضم إلى تحالف الطاقة الشمسية العالمي', 'econ');
      } else {
        adj(s, 'popularity', 2);
        adj(s, 'reputation', -3);
        addNews(s, 'الكويت تقاطع قمة الطاقة وتواصل نهجها المستقل', 'politics');
      }
    },
  },
  natstar: {
    weight: (s) => (s.day > 200 ? 0.9 : 0),
    build: () => {
      const p = makePlayer({ pos: pick(['MF', 'FW', 'DF', 'GK']), rating: rand(74, 86), age: randInt(24, 30), kuwaiti: false, region: pick(['sa', 'af', 'eu']), nation: 'مجنّس', origin: 'naturalized' });
      return {
        title: 'عرض تجنيس للمنتخب',
        icon: 'flag',
        text: `اللاعب ${p.name} (تقييم ${p.rating}) لم يُستدعَ أبداً لمنتخب بلاده، ويعرض الحصول على الجنسية الكويتية واللعب للمنتخب الوطني فقط.`,
        data: { player: p },
        options: [
          { label: 'إصدار مرسوم تجنيس', hint: `-${money(45)} · -2 سمعة` },
          { label: 'رفض', hint: 'لا شيء' },
        ],
      };
    },
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 45);
        adj(s, 'reputation', -2);
        s.natPool.push({ ...d.player, eligible: true, nation: 'الكويت (مجنّس)' });
        addNews(s, `مرسوم أميري... عفواً رئاسي: تجنيس ${d.player.name} لتمثيل المنتخب`, 'national');
      }
    },
  },
  coup: {
    weight: (s) => (s.nation.loyalty < 25 || s.nation.popularity < 25 ? 3.5 : 0),
    build: () => ({
      title: '⚠️ تحذير: مؤامرة انقلابية',
      icon: 'alert',
      text: 'تقارير استخباراتية مؤكدة عن اجتماعات سرية بين ضباط وناشطين للإطاحة بك. الوقت ينفد يا سيادة الرئيس!',
      data: {},
      options: [
        { label: 'منح شعبية وعسكرية عاجلة', hint: `-${money(220)} · +10 رضا · +10 ولاء` },
        { label: 'إعلان الأحكام العرفية', hint: '+9 ولاء · -8 رضا · -8 سمعة' },
      ],
    }),
    resolve: (s, d, i) => {
      if (i === 0) {
        spend(s, 220);
        adj(s, 'popularity', 10);
        adj(s, 'loyalty', 10);
      } else {
        adj(s, 'loyalty', 9);
        adj(s, 'popularity', -8);
        adj(s, 'reputation', -8);
      }
      addNews(s, 'الرئيس يتحرك لإحباط مؤامرة انقلابية', 'politics');
    },
  },
};

export function rollRandomEvent(s) {
  if (!chance(0.62)) return null;
  const keys = Object.keys(EVENTS);
  const weights = keys.map((k) => EVENTS[k].weight(s));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (let i = 0; i < keys.length; i++) {
    r -= weights[i];
    if (r <= 0) return { type: 'event', key: keys[i], ...EVENTS[keys[i]].build(s) };
  }
  return null;
}

// ====== حدث اليويفا الخاص ======
export function uefaCost(s) {
  const occ = s.countries.filter((c) => c.occupied).length;
  return Math.round(450 * (1 + (100 - s.nation.reputation) / 70) + occ * 70);
}

export function buildUefaModal(s) {
  const cost = uefaCost(s);
  const pressure = Math.min(0.9, 0.25 + s.nation.military / 500 + s.nation.reputation / 260);
  return {
    type: 'uefa',
    title: '🇪🇺 عرض دبلوماسي تاريخي من اليويفا',
    icon: 'trophy',
    text: `بعد تتويج ${s.club.name} بدوري أبطال آسيا وتأهل المنتخب لنهائيات كأس آسيا، وافق الاتحاد الأوروبي على مناقشة إدخال النادي الكويتي في تصفيات دوري أبطال أوروبا بشكل استثنائي... بشروط. سمعتك العالمية (${Math.round(s.nation.reputation)}%) تحدد ثمن الصفقة.`,
    data: { cost, pressure },
    options: [
      { label: `دفع "رسوم الاستثمار" ${money(cost)}`, hint: 'قبول فوري مضمون', disabled: s.nation.treasury < cost },
      { label: 'الضغط السياسي والنفوذ', hint: `فرصة النجاح ${Math.round(pressure * 100)}% · -10 سمعة` },
      { label: 'صفقة طاقة: 20% من النفط الكويتي', hint: `-20% نفط · -${money(Math.round(cost * 0.35))}`, disabled: s.nation.kuwaitOil < 20 || s.nation.treasury < cost * 0.35 },
      { label: 'تأجيل القرار', hint: 'سيُعاد العرض الشهر القادم' },
    ],
  };
}

export function resolveUefa(s, d, i) {
  const unlock = (how) => {
    s.flags.uefaUnlocked = true;
    s.flags.uefaPending = false;
    addNews(s, `🇪🇺 رسمياً: اليويفا يقبل ${s.club.name} في دوري أبطال أوروبا (${how})`, 'club');
    s.club.prestige = Math.min(100, s.club.prestige + 10);
  };
  if (i === 0) {
    spend(s, d.cost);
    unlock('صفقة استثمارية ضخمة');
  } else if (i === 1) {
    adj(s, 'reputation', -10);
    if (chance(d.pressure)) unlock('ضغط سياسي');
    else {
      s.flags.uefaRetryMonth = s.monthIndex + 1;
      addNews(s, 'اليويفا يرفض الضغوط الكويتية... والعرض ما زال مطروحاً', 'politics');
    }
  } else if (i === 2) {
    adj(s, 'kuwaitOil', -20);
    spend(s, Math.round(d.cost * 0.35));
    unlock('صفقة طاقة');
  } else {
    s.flags.uefaRetryMonth = s.monthIndex + 1;
  }
}
