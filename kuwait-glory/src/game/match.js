// محرك القوة والمباريات
import { clamp, chance, pick, poisson, weightedPick } from './util';
import { FORMATIONS, TACTICS, foreignName, kuwaitiName } from './data';

export const PRES_ID = 'president';

export function presidentRating(pr) {
  const s = pr.skills;
  return Math.round(s.shooting * 0.33 + s.passing * 0.27 + s.stamina * 0.22 + s.leadership * 0.09 + s.prestige * 0.09);
}

export function presidentAsPlayer(s) {
  return {
    id: PRES_ID,
    name: `الرئيس ${s.president.name}`,
    pos: s.president.pos,
    rating: presidentRating(s.president),
    age: 41,
    kuwaiti: true,
    nation: 'الكويت',
    origin: 'president',
    wage: 0,
    injured: 0,
    apps: s.president.apps,
    goals: s.president.goals,
    isPresident: true,
    shooting: s.president.skills.shooting,
  };
}

export const isEligible = (p) => p.kuwaiti || p.eligible;

// يختار أفضل تشكيلة مع إجبار الرئيس على اللعب
export function pickXI(players, formation = '4-3-3', forced = [PRES_ID]) {
  const slots = { ...FORMATIONS[formation] };
  const avail = players.filter((p) => !p.injured);
  const xi = [];
  const used = new Set();
  forced.forEach((id) => {
    const p = avail.find((x) => x.id === id);
    if (p && slots[p.pos] > 0) {
      xi.push({ ...p, slot: p.pos, eff: p.rating });
      slots[p.pos]--;
      used.add(p.id);
    } else if (p) {
      // ضع الرئيس في أي خانة متاحة
      const k = ['FW', 'MF', 'DF'].find((k2) => slots[k2] > 0);
      if (k) {
        xi.push({ ...p, slot: k, eff: p.rating - 4 });
        slots[k]--;
        used.add(p.id);
      }
    }
  });
  const sorted = [...avail].sort((a, b) => b.rating - a.rating);
  ['GK', 'DF', 'MF', 'FW'].forEach((pos) => {
    for (const p of sorted) {
      if (slots[pos] <= 0) break;
      if (used.has(p.id) || p.pos !== pos) continue;
      xi.push({ ...p, slot: pos, eff: p.rating });
      slots[pos]--;
      used.add(p.id);
    }
  });
  // سد النقص بلاعبين خارج مراكزهم
  ['GK', 'DF', 'MF', 'FW'].forEach((pos) => {
    for (const p of sorted) {
      if (slots[pos] <= 0) break;
      if (used.has(p.id)) continue;
      xi.push({ ...p, slot: pos, eff: p.rating - (pos === 'GK' || p.pos === 'GK' ? 20 : 8) });
      slots[pos]--;
      used.add(p.id);
    }
  });
  // خانات فارغة تماماً = لاعب شبابي ضعيف
  Object.entries(slots).forEach(([pos, n]) => {
    for (let i = 0; i < n; i++) xi.push({ id: 'filler' + pos + i, name: 'لاعب ناشئ', pos, slot: pos, rating: 30, eff: 30 });
  });
  const order = { GK: 0, DF: 1, MF: 2, FW: 3 };
  return xi.sort((a, b) => order[a.slot] - order[b.slot]);
}

export function xiAverage(xi) {
  if (!xi.length) return 30;
  return xi.reduce((t, p) => t + p.eff, 0) / xi.length;
}

export function clubPlayers(s) {
  return s.ownerMode ? [...s.squad] : [presidentAsPlayer(s), ...s.squad];
}

export function clubXI(s) {
  return pickXI(clubPlayers(s), s.club.formation);
}

export function clubStrength(s) {
  const xi = clubXI(s);
  const base = xiAverage(xi);
  const morale = (s.club.morale - 50) / 10;
  const lead = (s.president.skills.leadership - 50) / 14;
  const fac = s.club.facilities.training * 0.4;
  return Math.round((base + morale + lead + fac) * 10) / 10;
}

export function nationalPlayers(s) {
  const club = clubPlayers(s).filter(isEligible);
  return [...club, ...s.natPool];
}

export function nationalSquad(s) {
  // أفضل 23 لاعباً مؤهلاً
  const all = nationalPlayers(s).filter((p) => !p.injured);
  const xi = pickXI(all, s.national.formation);
  const ids = new Set(xi.map((p) => p.id));
  const bench = all.filter((p) => !ids.has(p.id)).sort((a, b) => b.rating - a.rating).slice(0, 12);
  return { xi, bench };
}

export function nationalStrength(s) {
  const { xi } = nationalSquad(s);
  const base = xiAverage(xi);
  const morale = (s.national.morale - 50) / 10;
  const lead = (s.president.skills.leadership - 50) / 12;
  return Math.round((base + morale + lead) * 10) / 10;
}

// ====== محاكاة سريعة لمباريات الذكاء الاصطناعي ======
function xgPair(a, b, homeAdv = 0.12) {
  const diff = (a - b) / 10;
  const xa = 1.3 * Math.exp(0.36 * diff) + homeAdv;
  const xb = 1.3 * Math.exp(-0.36 * diff);
  return [clamp(xa, 0.15, 5), clamp(xb, 0.15, 5)];
}

export function quickSim(ra, rb, knockout = false) {
  const [xa, xb] = xgPair(ra + (Math.random() * 6 - 3), rb + (Math.random() * 6 - 3));
  const hg = poisson(xa);
  const ag = poisson(xb);
  let pens = null;
  if (knockout && hg === ag) pens = shootout(ra, rb).score;
  return { hg, ag, pens };
}

export function shootout(ra, rb) {
  let h = 0;
  let a = 0;
  const pH = clamp(0.75 + (ra - rb) / 200, 0.6, 0.9);
  const pA = clamp(0.75 + (rb - ra) / 200, 0.6, 0.9);
  const log = [];
  for (let i = 0; i < 5; i++) {
    const sh = chance(pH);
    const sa = chance(pA);
    h += sh ? 1 : 0;
    a += sa ? 1 : 0;
    log.push([sh, sa]);
  }
  let guard = 0;
  while (h === a && guard++ < 20) {
    const sh = chance(pH);
    const sa = chance(pA);
    h += sh ? 1 : 0;
    a += sa ? 1 : 0;
    log.push([sh, sa]);
  }
  if (h === a) h++;
  return { score: { h, a }, log };
}

export const winnerOf = (r) => {
  if (r.hg > r.ag) return 'h';
  if (r.ag > r.hg) return 'a';
  if (r.pens) return r.pens.h > r.pens.a ? 'h' : 'a';
  return 'd';
};

// ====== المباراة المباشرة ======
const opponentNames = (region) => {
  const arr = [];
  const pos = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW'];
  pos.forEach((p) => arr.push({ name: region === 'kw' ? kuwaitiName() : foreignName(region), pos: p }));
  return arr;
};

export function createLiveMatch(cfg) {
  // cfg: {homeName, awayName, homeStr, awayStr, userSide, userXI, oppRegion, knockout, neutral, tactic}
  return {
    ...cfg,
    oppXI: opponentNames(cfg.oppRegion || 'eu'),
    minute: 0,
    hg: 0,
    ag: 0,
    events: [{ minute: 0, type: 'info', text: `صافرة البداية! ${cfg.homeName} ضد ${cfg.awayName}` }],
    poss: 'h',
    possCount: { h: 0, a: 0 },
    progress: 50, // تقدم الكرة من منظور الفريق صاحب الأرض (0 مرماه، 100 مرمى الخصم)
    lateral: 50,
    shots: { h: 0, a: 0 },
    decreeUntil: -1,
    decreeUsed: false,
    intimidation: false,
    intimidationUsed: false,
    red: { h: 0, a: 0 },
    yellow: { h: 0, a: 0 },
    scorers: [],
    presGoals: 0,
    pens: null,
    penLog: null,
    flash: null,
    done: false,
  };
}

function sideXI(m, side) {
  return side === m.userSide ? m.userXI : m.oppXI;
}

function pickScorer(m, side) {
  const xi = sideXI(m, side);
  return weightedPick(xi, (p) => {
    const slot = p.slot || p.pos;
    let w = { GK: 0.02, DF: 0.5, MF: 1.6, FW: 3.2 }[slot] ?? 1;
    if (p.isPresident) w *= 1 + (p.shooting || 50) / 45;
    return w;
  });
}

const GOAL_LINES = [
  (n, t) => `⚽ هدددف! ${n} يسدد صاروخية في الشباك! ${t} يتقدم!`,
  (n) => `⚽ هدف رائع من ${n} بعد مجهود فردي مذهل!`,
  (n) => `⚽ رأسية متقنة من ${n} تسكن الزاوية البعيدة!`,
  (n) => `⚽ ${n} ينفرد بالحارس ويضعها بهدوء في المرمى!`,
  (n) => `⚽ كرة مرتدة يتابعها ${n} بقوة داخل الشباك!`,
];
const PRES_GOAL_LINES = [
  (n) => `⚽👑 يا للروعة! ${n} يسجل بنفسه! المدرجات تهتز والهتافات تعم الملعب!`,
  (n) => `⚽👑 هدف رئاسي! ${n} يراوغ اثنين ويسدد في الزاوية! مرسوم كروي خالد!`,
];
const CHANCE_LINES = [
  (t) => `⚡ هجمة خطيرة من ${t} على الجهة اليمنى...`,
  (t) => `⚡ ${t} يضغط بقوة ويحاصر الخصم في منطقته!`,
  (t) => `⚡ عرضية خطيرة من ${t} يبعدها الدفاع بصعوبة!`,
  (t) => `⚡ تمريرة بينية ذكية من ${t} تكاد تصل للمهاجم!`,
];
const SHOT_LINES = [
  (n) => `🧤 تسديدة قوية من ${n} يتصدى لها الحارس ببراعة!`,
  (n) => `🥅 ${n} يسدد... الكرة تمر بجوار القائم!`,
  (n) => `🥅 قذيفة من ${n} ترتطم بالعارضة!`,
  (n) => `🧤 ${n} يحاول من بعيد والحارس في المكان المناسب.`,
];
const QUIET_LINES = [
  'تبادل للكرات في منتصف الملعب.',
  'الفريقان يتحسسان مواقعهما.',
  'إيقاع اللعب يهدأ قليلاً.',
  'بناء هجمة من الخلف بصبر.',
  'الجماهير تشعل الأجواء في المدرجات.',
];

export function liveXG(m) {
  const userIsHome = m.userSide === 'h';
  let hs = m.homeStr;
  let as = m.awayStr;
  if (m.minute <= m.decreeUntil) {
    if (userIsHome) hs += 7;
    else as += 7;
  }
  let [xh, xa] = xgPair(hs, as, m.neutral ? 0 : 0.12);
  const t = TACTICS[m.tactic] || TACTICS.balanced;
  if (userIsHome) {
    xh *= t.atk;
    xa *= t.def;
  } else {
    xa *= t.atk;
    xh *= t.def;
  }
  xh *= Math.pow(0.78, m.red.h) * Math.pow(1.12, m.red.a);
  xa *= Math.pow(0.78, m.red.a) * Math.pow(1.12, m.red.h);
  return { xh, xa, hs, as };
}

export function stepMinute(prev) {
  if (prev.done) return prev;
  const m = { ...prev, events: [...prev.events], scorers: [...prev.scorers], shots: { ...prev.shots }, red: { ...prev.red }, yellow: { ...prev.yellow }, possCount: { ...prev.possCount }, flash: null };
  m.minute += 1;
  const { xh, xa, hs, as } = liveXG(m);
  const t = TACTICS[m.tactic] || TACTICS.balanced;
  let pHome = 0.5 + (hs - as) * 0.011;
  const tacticPoss = m.tactic === 'attack' ? 0.05 : m.tactic === 'defend' ? -0.07 : 0;
  pHome += m.userSide === 'h' ? tacticPoss : -tacticPoss;
  pHome = clamp(pHome, 0.25, 0.75);
  if (!chance(0.55)) m.poss = chance(pHome) ? 'h' : 'a';
  m.possCount[m.poss]++;
  const att = m.poss;
  const def = att === 'h' ? 'a' : 'h';
  const attName = att === 'h' ? m.homeName : m.awayName;
  const xg = att === 'h' ? xh : xa;
  const share = att === 'h' ? pHome : 1 - pHome;
  const pGoal = xg / 90 / share;

  // حركة الكرة
  const dir = att === 'h' ? 1 : -1;
  m.progress = clamp(m.progress + dir * (8 + Math.random() * 18), 5, 95);
  m.lateral = clamp(m.lateral + (Math.random() * 40 - 20), 10, 90);
  let event = null;
  const r = Math.random();
  if (r < pGoal) {
    const sc = pickScorer(m, att);
    if (att === 'h') m.hg++;
    else m.ag++;
    m.shots[att]++;
    m.progress = 50;
    m.lateral = 50;
    m.poss = def;
    const isPres = !!sc.isPresident;
    if (isPres) m.presGoals++;
    m.scorers.push({ side: att, name: sc.name, minute: m.minute, isPresident: isPres, id: sc.id });
    const line = isPres ? pick(PRES_GOAL_LINES)(sc.name) : pick(GOAL_LINES)(sc.name, attName);
    event = { type: 'goal', side: att, text: `${line} (${m.hg} - ${m.ag})` };
    m.flash = { type: 'goal', side: att, name: sc.name, isPresident: isPres };
  } else if (r < pGoal * 3.2) {
    const sc = pickScorer(m, att);
    m.shots[att]++;
    m.progress = att === 'h' ? 90 : 10;
    event = { type: 'save', side: att, text: pick(SHOT_LINES)(sc.name) };
  } else if (r < pGoal * 3.2 + 0.07 * (att === m.userSide ? t.atk : 1)) {
    m.progress = att === 'h' ? clamp(m.progress, 72, 92) : clamp(m.progress, 8, 28);
    event = { type: 'chance', side: att, text: pick(CHANCE_LINES)(attName) };
  } else if (Math.random() < 0.032) {
    // مخالفة وبطاقة على الفريق المدافع
    const offender = pick(sideXI(m, def).filter((p) => (p.slot || p.pos) !== 'GK'));
    const defName = def === 'h' ? m.homeName : m.awayName;
    if (def === m.userSide && m.intimidation) {
      event = { type: 'info', side: def, text: `🟨❌ الحكم يهم بإشهار البطاقة لـ ${offender.name}... ثم يتراجع مرتبكاً بعد نظرة من الرئيس!` };
    } else if (chance(0.06)) {
      m.red[def]++;
      event = { type: 'red', side: def, text: `🟥 بطاقة حمراء! طرد ${offender.name} من ${defName}!` };
    } else {
      m.yellow[def]++;
      event = { type: 'yellow', side: def, text: `🟨 بطاقة صفراء لـ ${offender.name} (${defName}) بعد تدخل عنيف.` };
    }
  } else if (m.minute % 9 === 0) {
    event = { type: 'quiet', text: pick(QUIET_LINES) };
  }
  if (m.minute === 45) m.events.push({ minute: 45, type: 'info', text: `⏸️ نهاية الشوط الأول: ${m.homeName} ${m.hg} - ${m.ag} ${m.awayName}` });
  if (event) m.events.push({ minute: m.minute, ...event });
  if (m.minute >= 90) {
    if (m.knockout && m.hg === m.ag) {
      const so = shootout(hs, as);
      m.pens = so.score;
      m.penLog = so.log;
      m.events.push({ minute: 90, type: 'info', text: `⏱️ التعادل يفرض نفسه... إلى ركلات الترجيح!` });
      m.events.push({
        minute: 120,
        type: 'goal',
        side: so.score.h > so.score.a ? 'h' : 'a',
        text: `🎯 ركلات الترجيح: ${m.homeName} ${so.score.h} - ${so.score.a} ${m.awayName}`,
      });
    }
    m.events.push({ minute: 90, type: 'info', text: `🏁 صافرة النهاية: ${m.homeName} ${m.hg} - ${m.ag} ${m.awayName}${m.pens ? ` (ترجيح ${m.pens.h}-${m.pens.a})` : ''}` });
    m.done = true;
  }
  if (m.events.length > 80) m.events = m.events.slice(-80);
  return m;
}

export function isHighlightMinute(m) {
  const last = m.events[m.events.length - 1];
  return last && last.minute === m.minute && ['goal', 'save', 'red', 'chance'].includes(last.type);
}

export function finishInstant(m) {
  let cur = m;
  while (!cur.done) cur = stepMinute(cur);
  return cur;
}

export function matchResultFrom(m) {
  return {
    hg: m.hg,
    ag: m.ag,
    pens: m.pens,
    scorers: m.scorers,
    presGoals: m.presGoals,
    usedIntimidation: m.intimidationUsed,
    usedDecree: m.decreeUsed,
    red: m.red,
  };
}
