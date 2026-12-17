// نظام الحكم والدستور: شكل الدولة، الانتخابات (والتزوير)، البرلمان، القوانين، وحكم الدول التابعة
// (طبقة إضافية فوق اللعبة)
import { chance, clamp, money, pick } from './util';
import { addNews, pushModal, spend } from './helpers';
import { fx } from './city';

export const SYSTEMS = {
  republic: { name: 'جمهورية', state: 'جمهورية الكويت', title: 'الرئيس', elections: true, parl: true, m: { rep: 0.3 }, desc: 'انتخابات رئاسية كل سنة · برلمان · +سمعة' },
  constmon: { name: 'ملكية دستورية', state: 'مملكة الكويت الدستورية', title: 'الملك', elections: false, parl: true, m: { rep: 0.4, opp: -0.3 }, desc: 'ملك + برلمان قوي · أعلى سمعة · معارضة أهدى' },
  emirate: { name: 'إمارة', state: 'إمارة الكويت', title: 'الأمير', elections: false, parl: true, m: { loy: 0.4 }, desc: 'حكم وراثي ومجلس أمة · +ولاء' },
  kingdom: { name: 'مملكة', state: 'مملكة الكويت', title: 'الملك', elections: false, parl: false, m: { loy: 0.6, rep: -0.2, opp: 0.2 }, desc: 'ملكية مطلقة بمراسيم · +ولاء · -سمعة' },
  sultanate: { name: 'سلطنة', state: 'سلطنة الكويت', title: 'السلطان', elections: false, parl: false, m: { loy: 0.7, fear: 0.5, rep: -0.3, opp: 0.3 }, desc: 'سلطة مطلقة · +خوف وولاء · -سمعة' },
  military: { name: 'حكم عسكري', state: 'الكويت (المجلس العسكري)', title: 'القائد الأعلى', elections: false, parl: false, m: { mil: 4, loy: 0.8, rep: -0.6, opp: 0.5, fear: 1 }, desc: '+قوة كل شهر · الجيش معك · العالم يكرهك' },
  empire: { name: 'إمبراطورية', state: 'الإمبراطورية الكويتية', title: 'الإمبراطور', elections: false, parl: false, need: 10, m: { mil: 6, loy: 0.5, rep: -0.5, opp: 0.4 }, desc: 'تحتاج 10 دول تابعة · +6 قوة شهرياً' },
};

export const LAWS = {
  emergency: { name: 'قانون الطوارئ', m: { fear: 1.5, opp: -1, rep: -0.5, pop: -0.3 }, desc: '-معارضة · +خوف · -سمعة' },
  press: { name: 'حرية الصحافة', m: { rep: 0.6, opp: 0.4 }, desc: '+سمعة · المعارضة أعلى صوت' },
  censor: { name: 'رقابة الإنترنت', m: { opp: -0.6, youth: -0.8, rep: -0.3 }, desc: '-معارضة · الشباب يتضايقون' },
  conscription: { name: 'التجنيد الإجباري', m: { mil: 4, pop: -0.3, youth: -0.5 }, desc: '+4 قوة/شهر' },
  incometax: { name: 'ضريبة الدخل', m: { t: 35, pop: -0.7 }, desc: '+35M/شهر · -رضا' },
  fuel: { name: 'دعم الوقود والكهرباء', m: { t: -25, pop: 0.8 }, desc: '-25M/شهر · +رضا' },
  partyban: { name: 'حظر الأحزاب', m: { opp: -0.8, rep: -0.4 }, desc: '-معارضة · -سمعة' },
  curfew: { name: 'حظر تجول ليلي', m: { crime: -2, youth: -1.5, pop: -0.3 }, desc: '-جريمة · يقتل الحياة الليلية' },
  nightlife: { name: 'ترخيص الحياة الليلية', m: { youth: 1, t: 8, opp: 0.3 }, desc: '+شباب · +8M · غضب المحافظين' },
  sharia: { name: 'قوانين محافظة', m: { opp: -0.5, youth: -0.6, crime: -0.6 }, desc: '-معارضة دينية · -جريمة' },
  welfare: { name: 'رواتب ومكافآت للمواطنين', m: { t: -40, pop: 1.2 }, desc: '-40M · +1.2 رضا/شهر' },
  freezone: { name: 'مناطق اقتصادية حرة', m: { t: 20, rep: 0.2 }, desc: '+20M/شهر' },
  deathpenalty: { name: 'إعدام تجار الممنوعات', m: { heat: 2, crime: -1, fear: 0.5, rep: -0.3 }, desc: '-جريمة (وشبكتك بخطر!)' },
  dualcit: { name: 'تجنيس مفتوح للرياضيين', m: { rep: -0.1 }, desc: 'التجنيس دايماً ينجح', flag: 'easyNat' },
};

export const VASSAL = {
  province: { name: 'محافظة كويتية', m: (c) => ({ unrest: 1.5, tribute: 1 }), desc: 'دمج كامل · اضطراب أعلى' },
  emirate: { name: 'إمارة تابعة', m: () => ({ unrest: -1.5, tribute: 0.7 }), desc: 'أمير موالي · اضطراب أقل · إتاوة أقل' },
  republic: { name: 'جمهورية دمية', m: () => ({ unrest: -0.5, tribute: 0.85, rep: 0.05 }), desc: 'انتخابات شكلية · سمعة أحسن' },
  kingdom: { name: 'مملكة تابعة (ولدك ملك)', m: () => ({ unrest: -2, tribute: 0.8 }), desc: 'يحتاج ولد بالغ · أهدى شي' },
  military: { name: 'حكم عسكري مباشر', m: () => ({ unrest: -3, tribute: 1.2, rep: -0.1 }), desc: 'قمع · إتاوة أعلى · سمعة أسوأ' },
  colony: { name: 'مستعمرة نهب', m: () => ({ unrest: 3, tribute: 1.8, rep: -0.15 }), desc: 'نهب كامل · تمرد سريع' },
};

export function makeGov() {
  return { system: 'republic', changed: -999, laws: {}, parl: 55, nextElection: 330, elections: 0, rigged: 0, exposedRig: 0, vassals: {}, presTitle: null };
}

export const govOf = (s) => SYSTEMS[s.gov?.system] || SYSTEMS.republic;
export const vassalCount = (s) => s.countries.filter((c) => c.occupied).length;
export const changeCost = (key) => (key === 'republic' || key === 'constmon' ? 60 : 120);

export function setSystem(s, key) {
  const g = s.gov;
  const S = SYSTEMS[key];
  if (!S || g.system === key || s.day - g.changed < 180) return false;
  if (S.need && vassalCount(s) < S.need) return false;
  const cost = changeCost(key);
  if (s.nation.treasury < cost) return false;
  spend(s, cost);
  const old = SYSTEMS[g.system];
  g.system = key;
  g.changed = s.day;
  // ردة فعل التحول
  if (!S.elections && old.elections) fx(s, { rep: -6, opp: 6, loy: 4 });
  if (S.elections && !old.elections) fx(s, { rep: 6, pop: 4, loy: -3 });
  if (S.elections) g.nextElection = s.day + 365;
  addNews(s, `👑 تحول تاريخي: الكويت تصبح «${S.state}» و${s.president.name} يحمل لقب «${S.title}»`, 'politics');
  return true;
}

export function toggleLaw(s, key) {
  const g = s.gov;
  const L = LAWS[key];
  if (!L) return false;
  const on = !g.laws[key];
  const S = govOf(s);
  // في الأنظمة البرلمانية: البرلمان لازم يوافق
  if (S.parl) {
    const pass = clamp(g.parl / 100 + 0.1, 0.1, 0.97);
    if (s.nation.treasury < 5) return false;
    spend(s, 5);
    if (!chance(pass)) {
      addNews(s, `🏛️ البرلمان يرفض ${on ? 'إقرار' : 'إلغاء'} «${L.name}» (الموالين ${Math.round(g.parl)}%)`, 'politics');
      s.lastAction = { ok: false, text: 'البرلمان رفض' };
      return true;
    }
  }
  g.laws[key] = on;
  addNews(s, `📜 ${S.parl ? 'البرلمان يقر' : 'مرسوم'}: ${on ? 'تطبيق' : 'إلغاء'} «${L.name}»`, 'politics');
  return true;
}

export function parlAction(s, kind) {
  const g = s.gov;
  if (kind === 'buy') {
    if (s.nation.treasury < 40) return false;
    spend(s, 40);
    g.parl = clamp(g.parl + 8, 0, 100);
    fx(s, { rep: -0.5 });
    addNews(s, '💼 نواب "يغيرون قناعاتهم" فجأة وينضمون لكتلة الحكومة', 'politics');
  } else if (kind === 'dissolve') {
    g.parl = 70;
    fx(s, { rep: -5, opp: 7 });
    addNews(s, '🏛️ مرسوم بحل البرلمان والدعوة لانتخابات جديدة', 'politics');
  } else return false;
  return true;
}

export function setVassal(s, cid, key) {
  const c = s.countries.find((x) => x.id === cid);
  const V = VASSAL[key];
  if (!c || !c.occupied || !V) return false;
  if (key === 'kingdom' && !s.family.children.some((k) => k.adult && !k.position)) return false;
  if (key === 'kingdom') {
    const k = s.family.children.find((x) => x.adult && !x.position);
    k.position = `gov_${c.id}`;
  }
  s.gov.vassals[cid] = key;
  addNews(s, `🗺️ ${c.name} تصبح «${V.name}» تحت حكم ${govOf(s).state}`, 'politics');
  return true;
}

// ===== الانتخابات =====
function electionModal(s) {
  const n = s.nation;
  const base = clamp(0.25 + n.popularity / 100 * 0.7 - s.opposition.power / 300, 0.05, 0.9);
  const g = s.gov;
  return {
    type: 'gov',
    title: '🗳️ الانتخابات الرئاسية',
    icon: 'gavel',
    text: `جات الانتخابات (رقم ${g.elections + 1}). استطلاعات الرأي تعطيك ${Math.round(base * 100)}% فرصة فوز بانتخابات نزيهة. المعارضة ترشح مرشح قوي.`,
    data: { kind: 'election', base },
    options: [
      { label: 'انتخابات نزيهة', hint: `فرصة ${Math.round(base * 100)}% · إذا فزت +سمعة كبيرة` },
      { label: `حملة انتخابية ضخمة (${money(80)})`, hint: `فرصة ${Math.round(Math.min(0.95, base + 0.2) * 100)}%` },
      { label: 'تزوير خفيف', hint: `فرصة 85% · خطر انكشاف ${Math.round(clamp(0.15 + g.rigged * 0.07, 0, 0.7) * 100)}%` },
      { label: 'تزوير كامل 99.9%', hint: `فوز مضمون · -8 سمعة · خطر انكشاف ${Math.round(clamp(0.35 + g.rigged * 0.07, 0, 0.85) * 100)}%` },
      { label: 'إلغاء الانتخابات', hint: '-12 سمعة · +12 معارضة · تأجيل سنة' },
    ],
  };
}

function lossModal(s) {
  return {
    type: 'gov',
    title: '😱 خسرت الانتخابات!',
    icon: 'alert',
    text: 'النتائج الأولية تقول إن مرشح المعارضة فاز. الشعب ينتظر تسليم السلطة.',
    data: { kind: 'lost' },
    options: [
      { label: 'إلغاء النتائج بحجة "التلاعب"', hint: '-15 سمعة · +15 معارضة · -5 رضا' },
      { label: 'إعادة فرز "مدروسة"', hint: 'فرصة 60% تقلبها · خطر فضيحة' },
      { label: 'تقاسم السلطة (رئيس وزراء معارض)', hint: '-البرلمان · +سمعة · تكمل حكم' },
      { label: 'تحويل الدولة لإمارة فوراً', hint: 'ما في انتخابات بعد اليوم · -10 سمعة' },
    ],
  };
}

export function resolveGov(s, d, i) {
  const g = s.gov;
  if (d.kind === 'election') {
    g.elections++;
    g.nextElection = s.day + 365;
    let win;
    if (i === 0) win = chance(d.base);
    else if (i === 1) {
      spend(s, 80);
      win = chance(Math.min(0.95, d.base + 0.2));
    } else if (i === 2 || i === 3) {
      g.rigged++;
      win = i === 3 || chance(0.85);
      const exp = clamp((i === 3 ? 0.35 : 0.15) + g.rigged * 0.07, 0, 0.85);
      if (i === 3) fx(s, { rep: -8 });
      if (chance(exp)) {
        g.exposedRig++;
        fx(s, { rep: -12, opp: 15, pop: -8 });
        addNews(s, '📹 فيديو مسرب يكشف تزوير الانتخابات! مظاهرات بالشوارع', 'politics');
      }
    } else {
      fx(s, { rep: -12, opp: 12 });
      addNews(s, '🚫 مرسوم بتأجيل الانتخابات "لظروف أمنية"', 'politics');
      return;
    }
    if (win) {
      const pct = i === 3 ? 99.9 : Math.round(51 + Math.random() * 25);
      if (i <= 1) fx(s, { rep: 6, pop: 4, opp: -6 });
      g.parl = clamp(g.parl + (i >= 2 ? 15 : 6), 0, 100);
      addNews(s, `🗳️ فوز ${s.president.name} بالانتخابات بنسبة ${pct}%`, 'politics');
    } else pushModal(s, lossModal(s));
  } else if (d.kind === 'lost') {
    if (i === 0) fx(s, { rep: -15, opp: 15, pop: -5 });
    else if (i === 1) {
      if (chance(0.6)) addNews(s, '🧮 إعادة الفرز تقلب النتيجة لصالح الرئيس!', 'politics');
      else {
        fx(s, { rep: -10, opp: 12 });
        addNews(s, '📹 فضيحة إعادة الفرز تنتشر عالمياً', 'politics');
      }
    } else if (i === 2) {
      g.parl = clamp(g.parl - 25, 0, 100);
      fx(s, { rep: 8, opp: -10 });
      g.laws.press = true;
      addNews(s, '🤝 تقاسم السلطة: زعيم المعارضة رئيساً للوزراء', 'politics');
    } else {
      g.system = 'emirate';
      g.changed = s.day;
      fx(s, { rep: -10, opp: 8 });
      addNews(s, '👑 الكويت تتحول لإمارة… ونهاية الانتخابات الرئاسية', 'politics');
    }
  }
}

// ===== شهرياً =====
export function monthlyGov(s) {
  const g = s.gov;
  if (!g) return;
  const S = govOf(s);
  const add = (m) => {
    const e = { ...m };
    fx(s, e);
  };
  add(S.m);
  Object.entries(g.laws).forEach(([k, on]) => on && LAWS[k] && add(LAWS[k].m));
  // البرلمان يميل مع الرضا
  if (S.parl) g.parl = clamp(g.parl + (s.nation.popularity - 55) / 30 - s.opposition.power / 120, 0, 100);
  // الدول التابعة
  s.countries.forEach((c) => {
    const key = g.vassals[c.id];
    if (!key || !c.occupied) return;
    const e = VASSAL[key].m(c);
    c.unrest = clamp(c.unrest + e.unrest, 0, 100);
    s.nation.treasury = Math.round((s.nation.treasury + c.loot * 0.025 * (e.tribute - 1)) * 10) / 10;
    if (e.rep) fx(s, { rep: e.rep });
  });
  // الانتخابات
  if (S.elections && s.day >= g.nextElection) pushModal(s, electionModal(s));
}
