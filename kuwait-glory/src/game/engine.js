// المحرك الرئيسي: الوقت، الاقتصاد، البطولات، شروط الفوز والخسارة
import { DAYS_TOTAL, DAYS_YEAR, chance, clamp, doyOf, money, rand, randInt, shuffle, yearOf } from './util';
import { ASIAN_CLUBS, ASIAN_NATIONS, EURO_CLUBS, KUWAIT_CLUBS, WORLD_NATIONS, makeCountries, makeMarket, makeNationalPool, makePlayer, makeStartingSquad, valueFor } from './data';
import { computeTable, firstKOTies, groupStageComplete, makeComp, nextKOTies, tieWinner, upcomingFor } from './competitions';
import { clubStrength, clubXI, nationalSquad, nationalStrength, quickSim, winnerOf } from './match';
import { addNews, adj, pushModal, spend, teamName } from './helpers';
import { buildUefaModal, rollRandomEvent } from './events';
import { makeOpposition, maybeCoalition, monthlyOpposition } from './opposition';
import { monthlyThreats, monthlyWars, processWars } from './war';
import { makeGcc, makeHouthis, monthlyDiplomacy, weeklyGcc } from './diplomacy';
import { makeSecretaries } from './contacts';
import { monthlyDirector } from './director';
import { dailyCity, makeCity, monthlyCity } from './city';
import { monthlyEvents2, rearmArcs } from './events2';
import { makeGov, monthlyGov } from './gov';
import { pickXI } from './match';
import { dailyPalace, seedFans, graduateDaily, makeFamily, makeSocial, monthlyPalace, refreshCandidates, sponsorIncome } from './palace';
import { HOST_BONUS, makeHosting, makeProjects, monthlyProjects, processBuilds, projectsIncome } from './projects';

export const SAVE_VERSION = 5;

// ============ إنشاء لعبة جديدة ============
export function createGame({ presidentName = 'جاسم', clubName = 'نادي الدولة الرياضي' } = {}) {
  const teams = {};
  KUWAIT_CLUBS.forEach((t, i) => (teams[`kw${i}`] = { id: `kw${i}`, name: t.name, rating: t.rating, base: t.rating, region: 'kw', kind: 'club' }));
  ASIAN_CLUBS.forEach((t, i) => (teams[`ac${i}`] = { id: `ac${i}`, name: t.name, rating: t.rating, base: t.rating, region: 'as', kind: 'club' }));
  EURO_CLUBS.forEach((t, i) => (teams[`ec${i}`] = { id: `ec${i}`, name: t.name, rating: t.rating, base: t.rating, region: 'eu', kind: 'club' }));
  ASIAN_NATIONS.forEach((t, i) => (teams[`an${i}`] = { id: `an${i}`, name: t.name, rating: t.rating, base: t.rating, region: 'as', kind: 'nation', country: t.country || null }));
  WORLD_NATIONS.forEach((t, i) => (teams[`wn${i}`] = { id: `wn${i}`, name: t.name, rating: t.rating, base: t.rating, region: 'eu', kind: 'nation' }));

  const s = {
    version: SAVE_VERSION,
    day: 0,
    speed: 0,
    status: 'playing',
    endReason: null,
    president: { name: presidentName, charm: 92, pos: 'FW', skills: { shooting: 52, passing: 48, stamina: 46, leadership: 68, prestige: 74 }, xp: 0, level: 1, points: 2, apps: 0, goals: 0, trainReady: 0 },
    ownerMode: true,
    autoNational: true,
    club: { name: clubName, funding: 2, budget: 120, log: [], morale: 55, formation: '4-3-3', tactic: 'balanced', prestige: 8, facilities: { training: 1, stadium: 1, academy: 1, medical: 1 } },
    national: { morale: 55, formation: '4-4-2', tactic: 'balanced', prestige: 10 },
    squad: makeStartingSquad(),
    natPool: makeNationalPool(),
    market: makeMarket(0),
    nation: { treasury: 1800, kuwaitOil: 100, electricity: 100, popularity: 62, loyalty: 68, reputation: 52, military: 100, manpower: 120, armyPay: 1, solar: 0 },
    worldOil: 100,
    opposition: makeOpposition(),
    fear: 0,
    sanctions: [],
    countries: makeCountries(),
    wars: [],
    gcc: makeGcc(),
    houthis: makeHouthis(),
    projects: makeProjects(),
    builds: [],
    hosting: makeHosting(),
    nationName: 'الكويت',
    family: makeFamily(),
    social: makeSocial(),
    teams,
    comps: {},
    flags: { aclNext: false, acfNext: false, wcfNext: false, acQualified: false, aclWon: false, uefaUnlocked: false, uefaPending: false, uefaRetryMonth: null, uclWon: false, wcWon: false },
    trophies: [],
    news: [],
    modals: [],
    pending: [],
    recent: [],
    stats: { wins: 0, draws: 0, losses: 0, invasions: 0, intimidations: 0, decrees: 0 },
    monthIndex: 0,
    cooldowns: {},
    lastBudget: null,
    history: [],
    oilAlerts: [],
  };
  setupYear(s, 1);
  refreshCandidates(s);
  s.secretaries = makeSecretaries(s.countries);
  s.city = makeCity();
  s.gov = makeGov();
  seedFans(s);
  s.chats = {};
  addNews(s, `الرئيس ${presidentName} يتولى تدريب ${clubName} ويعلن: "سنحكم العالم بالكرة قبل أن ينضب النفط"`, 'politics');
  addNews(s, 'خبراء الطاقة: نفط الكوكب سينضب تماماً خلال 5 سنوات فقط', 'econ');
  pushModal(s, {
    type: 'intro',
    title: 'إحاطة سرية من غرفة العمليات',
    text: '',
  });
  return s;
}

// ============ إعداد البطولات السنوية ============
const LEAGUE_DAYS = Array.from({ length: 18 }, (_, i) => 10 + i * 16);
const CONT_GROUP_DAYS = [18, 50, 82, 114, 146, 178];

function drift(s) {
  Object.values(s.teams).forEach((t) => {
    const penalty = t.penalty || 0;
    t.rating = clamp(Math.round(t.base + rand(-3, 3) - penalty + (t.kind === 'club' && t.region === 'kw' ? (yearOf(s.day) - 1) * 1.8 : 0)), 35, 95);
  });
}

function idsBy(s, prefix) {
  return Object.values(s.teams).filter((t) => t.id.startsWith(prefix));
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export function setupYear(s, y) {
  // أرشفة
  if (Object.keys(s.comps).length) {
    s.history.push({ year: y - 1, comps: Object.values(s.comps).map((c) => ({ name: c.name, winner: c.winner ? teamName(s, c.winner) : '-', userPos: c.finalPos })) });
  }
  s.comps = {};
  if (y > 1) yearlyAging(s);
  drift(s);
  const kw = idsBy(s, 'kw').map((t) => t.id);
  s.comps.league = makeComp({ id: 'league', name: `الدوري الكويتي الممتاز ${2029 + y}`, short: 'الدوري الكويتي', kind: 'club', year: y, groups: [['CLUB', ...kw]], double: true, groupDays: LEAGUE_DAYS, advance: 0, userTeam: 'CLUB', prize: 15 });

  if (s.flags.uefaUnlocked) {
    const euro = idsBy(s, 'ec').sort((a, b) => a.rating - b.rating);
    const opp = euro[randInt(0, 5)];
    const rest = shuffle(euro.filter((t) => t.id !== opp.id)).sort((a, b) => b.rating - a.rating).slice(0, 31).map((t) => t.id);
    const all = shuffle(['CLUB', ...rest]);
    s.comps.ucl = makeComp({
      id: 'ucl',
      name: `دوري أبطال أوروبا ${2029 + y}`,
      short: 'أبطال أوروبا',
      kind: 'club',
      year: y,
      groups: chunk(all, 4),
      double: true,
      groupDays: CONT_GROUP_DAYS,
      advance: 2,
      koRounds: [
        { name: 'دور الـ16', day: 210 },
        { name: 'ربع النهائي', day: 242 },
        { name: 'نصف النهائي', day: 274 },
        { name: 'النهائي', day: 306 },
      ],
      userTeam: 'CLUB',
      prize: 200,
      qualifier: { day: 2, h: 'CLUB', a: opp.id, res: null },
    });
    addNews(s, `قرعة الملحق الأوروبي: ${s.club.name} يواجه ${opp.name}`, 'club');
  } else if (s.flags.aclNext) {
    const asian = shuffle(idsBy(s, 'ac')).slice(0, 15).map((t) => t.id);
    s.comps.acl = makeComp({
      id: 'acl',
      name: `دوري أبطال آسيا ${2029 + y}`,
      short: 'أبطال آسيا',
      kind: 'club',
      year: y,
      groups: chunk(shuffle(['CLUB', ...asian]), 4),
      double: true,
      groupDays: CONT_GROUP_DAYS,
      advance: 2,
      koRounds: [
        { name: 'ربع النهائي', day: 210 },
        { name: 'نصف النهائي', day: 242 },
        { name: 'النهائي', day: 274 },
      ],
      userTeam: 'CLUB',
      prize: 60,
    });
  }
  s.flags.aclNext = false;

  const asiaN = idsBy(s, 'an').sort((a, b) => b.rating - a.rating);
  // تصفيات كأس آسيا: السنوات 1 و3
  if (y % 2 === 1) {
    const opps = shuffle(asiaN.slice(8, 22)).slice(0, 3).map((t) => t.id);
    s.comps.acq = makeComp({ id: 'acq', name: `تصفيات كأس آسيا ${2030 + y}`, short: 'تصفيات كأس آسيا', kind: 'nation', year: y, groups: [['KUW', ...opps]], double: true, groupDays: [35, 75, 115, 215, 255, 299], advance: 2, userTeam: 'KUW', prize: 5 });
  }
  // نهائيات كأس آسيا: السنوات 2 و4
  if (y % 2 === 0 && (s.flags.acfNext || s.hosting?.acf === y)) {
    if (s.hosting?.acf === y) s.flags.acQualified = true;
    const t = asiaN.slice(0, 15).map((x) => x.id);
    s.comps.acf = makeComp({
      id: 'acf',
      name: `نهائيات كأس آسيا ${2029 + y}`,
      short: 'كأس آسيا',
      kind: 'nation',
      year: y,
      groups: chunk(shuffle(['KUW', ...t]), 4),
      double: false,
      groupDays: [41, 45, 49],
      advance: 2,
      koRounds: [
        { name: 'ربع النهائي', day: 55 },
        { name: 'نصف النهائي', day: 61 },
        { name: 'النهائي', day: 67 },
      ],
      userTeam: 'KUW',
      prize: 25,
    });
    s.flags.acfNext = false;
  }
  // تصفيات كأس العالم: السنوات 2 و4
  if (y % 2 === 0 && s.hosting?.wc !== y + 1) {
    const opps = shuffle(asiaN.slice(3, 13)).slice(0, 3).map((t) => t.id);
    s.comps.wcq = makeComp({ id: 'wcq', name: `التصفيات الآسيوية لكأس العالم ${2030 + y}`, short: 'تصفيات المونديال', kind: 'nation', year: y, groups: [['KUW', ...opps]], double: true, groupDays: [105, 135, 195, 225, 265, 315], advance: 2, userTeam: 'KUW', prize: 10 });
  }
  // نهائيات كأس العالم: السنوات 3 و5
  if (y % 2 === 1 && y >= 3 && (s.flags.wcfNext || s.hosting?.wc === y)) {
    const asia = asiaN.slice(0, 7).map((t) => t.id);
    const world = idsBy(s, 'wn').sort((a, b) => b.rating - a.rating).slice(0, 24).map((t) => t.id);
    s.comps.wcf = makeComp({
      id: 'wcf',
      name: `كأس العالم ${2029 + y}`,
      short: 'كأس العالم',
      kind: 'nation',
      year: y,
      groups: chunk(shuffle(['KUW', ...asia, ...world]), 4),
      double: false,
      groupDays: [151, 155, 159],
      advance: 2,
      koRounds: [
        { name: 'دور الـ16', day: 165 },
        { name: 'ربع النهائي', day: 171 },
        { name: 'نصف النهائي', day: 177 },
        { name: 'النهائي', day: 185 },
      ],
      userTeam: 'KUW',
      prize: 120,
    });
    s.flags.wcfNext = false;
  }
  if (y > 1) addNews(s, `انطلاق الموسم ${2029 + y}: ${Object.values(s.comps).map((c) => c.short).join(' · ')}`, 'club');
}

function yearlyAging(s) {
  const age = (p) => {
    p.age += 1;
    if (p.age >= 31) p.rating = Math.max(30, p.rating - randInt(0, p.age >= 34 ? 4 : 2));
  };
  s.squad.forEach(age);
  s.natPool.forEach(age);
  const retired = s.squad.filter((p) => p.age >= 37);
  if (retired.length) addNews(s, `اعتزال ${retired.map((p) => p.name).join('، ')}`, 'club');
  s.squad = s.squad.filter((p) => p.age < 37);
  s.natPool = s.natPool.filter((p) => p.age < 36);
  // مواهب كويتية جديدة في الدوري
  for (let i = 0; i < 4; i++) s.natPool.push(makePlayer({ pos: ['DF', 'MF', 'FW', 'GK'][i], rating: rand(48, 62), age: randInt(18, 21), kuwaiti: true, origin: 'domestic' }));
}

// ============ اليوم ============
export function advanceDay(s) {
  if (s.status !== 'playing') return;
  s.day += 1;
  s.worldOil = Math.max(0, Math.round(100 * (1 - s.day / DAYS_TOTAL) * 100) / 100);
  const doy = doyOf(s.day);
  if (doy === 0) setupYear(s, yearOf(s.day));
  // تعافي الإصابات
  s.squad.forEach((p) => p.injured > 0 && p.injured--);
  s.natPool.forEach((p) => p.injured > 0 && p.injured--);
  processWars(s);
  processBuilds(s);
  if (s.day % 7 === 0) weeklyGcc(s);
  if (s.family) {
    s.family.children.forEach((k) => graduateDaily(s, k));
    dailyPalace(s);
  }
  dailyCity(s);
  if (s.day % 30 === 0) monthly(s);
  if (s.status !== 'playing') return;
  Object.values(s.comps).forEach((c) => processCompDay(s, c, doy));
  autoClubMatches(s);
  oilAlerts(s);
}

function oilAlerts(s) {
  [90, 75, 50, 30, 15, 5].forEach((th) => {
    if (s.worldOil <= th && !s.oilAlerts.includes(th)) {
      s.oilAlerts.push(th);
      addNews(s, `🛢️ عاجل: احتياطي نفط العالم ينخفض إلى ${th}%! أسعار البرميل تحطم الأرقام القياسية`, 'econ');
    }
  });
}

// ============ البطولات اليومية ============
function involvesUser(comp, f) {
  return f.h === comp.userTeam || f.a === comp.userTeam;
}

function ratingOf(s, id) {
  if (id === 'CLUB') return clubStrength(s);
  if (id === 'KUW') return nationalStrength(s);
  return s.teams[id]?.rating ?? 50;
}

function processCompDay(s, comp, doy) {
  if (comp.stage === 'done') return;
  if (comp.stage === 'qual' && comp.qualifier && doy === comp.qualifier.day && !comp.qualifier.res) {
    s.pending.push({ compId: comp.id, kind: 'qual' });
    return;
  }
  if (comp.stage === 'group') {
    const idx = comp.groupDays.indexOf(doy);
    if (idx < 0 || idx !== comp.md) return;
    comp.groups.forEach((g, gi) => {
      g.fixtures[idx].forEach((f, fi) => {
        if (involvesUser(comp, f)) s.pending.push({ compId: comp.id, kind: 'group', g: gi, md: idx, f: fi });
        else f.res = quickSim(ratingOf(s, f.h), ratingOf(s, f.a));
      });
    });
    comp.md++;
    tryFinalize(s, comp);
  } else if (comp.stage === 'ko') {
    const round = comp.koRounds[comp.koIndex];
    if (!round || round.day !== doy) return;
    const ties = comp.ko[comp.koIndex];
    if (ties.some((t) => t.res)) return;
    ties.forEach((t, ti) => {
      if (involvesUser(comp, t)) s.pending.push({ compId: comp.id, kind: 'ko', r: comp.koIndex, t: ti });
      else t.res = quickSim(ratingOf(s, t.h), ratingOf(s, t.a), true);
    });
    tryFinalize(s, comp);
  }
}

function tryFinalize(s, comp) {
  if (comp.stage === 'group' && groupStageComplete(comp)) {
    if (comp.koRounds.length) {
      const ties = firstKOTies(comp);
      comp.ko = [ties];
      comp.koIndex = 0;
      comp.stage = 'ko';
      const inKO = ties.some((t) => involvesUser(comp, t));
      if (!inKO && !comp.userOut) {
        comp.userOut = true;
        addNews(s, `💔 خروج ${teamName(s, comp.userTeam)} من دور المجموعات في ${comp.short}`, comp.kind === 'club' ? 'club' : 'national');
        afterUserLoss(s, comp);
      } else if (inKO) addNews(s, `✅ ${teamName(s, comp.userTeam)} يتأهل إلى ${comp.koRounds[0].name} في ${comp.short}`, comp.kind === 'club' ? 'club' : 'national');
    } else {
      comp.stage = 'done';
      onCompDone(s, comp);
    }
  } else if (comp.stage === 'ko') {
    const ties = comp.ko[comp.koIndex];
    if (!ties || !ties.every((t) => t.res)) return;
    if (comp.koIndex === comp.koRounds.length - 1) {
      comp.winner = tieWinner(ties[0]);
      comp.stage = 'done';
      onCompDone(s, comp);
    } else {
      const next = nextKOTies(ties);
      comp.ko.push(next);
      comp.koIndex++;
    }
  }
}

function afterUserLoss(s, comp) {
  if (comp.kind === 'club') s.club.morale = Math.max(10, s.club.morale - 8);
  else s.national.morale = Math.max(10, s.national.morale - 8);
}

function addTrophy(s, comp) {
  s.trophies.push({ name: comp.short, year: 2029 + comp.year, kind: comp.kind });
}

function onCompDone(s, comp) {
  const user = comp.userTeam;
  if (!comp.koRounds.length) {
    const table = computeTable(comp.groups[0]);
    comp.finalPos = table.findIndex((r) => r.id === user) + 1;
    comp.winner = table[0].id;
  }
  const won = comp.winner === user;
  if ((comp.id === 'acf' && s.hosting?.acf === comp.year) || (comp.id === 'wcf' && s.hosting?.wc === comp.year)) {
    const rev = comp.id === 'wcf' ? 650 : 260;
    s.nation.treasury += rev;
    adj(s, 'popularity', 8);
    addNews(s, `🏟️ ختام ${comp.short} على أرض الكويت: إيرادات الاستضافة ${money(rev)}`, 'econ');
  }
  if (won) {
    s.nation.treasury += comp.prize;
    if (comp.id !== 'acq' && comp.id !== 'wcq') addTrophy(s, comp);
  }
  switch (comp.id) {
    case 'league':
      if (won) {
        addNews(s, `🏆 ${s.club.name} بطلاً للدوري الكويتي! احتفالات في شوارع العاصمة`, 'club');
        adj(s, 'popularity', 6);
        s.club.prestige = Math.min(100, s.club.prestige + 7);
      } else addNews(s, `انتهى الدوري: ${s.club.name} في المركز ${comp.finalPos}. البطل ${teamName(s, comp.winner)}`, 'club');
      if (comp.finalPos <= 2 && !s.flags.uefaUnlocked) {
        s.flags.aclNext = true;
        addNews(s, `🌏 ${s.club.name} يحجز مقعده في دوري أبطال آسيا للموسم القادم`, 'club');
      }
      break;
    case 'acl':
      if (won) {
        s.flags.aclWon = true;
        addNews(s, `🏆🌏 تاريخي! ${s.club.name} بطلاً لدوري أبطال آسيا!`, 'club');
        adj(s, 'popularity', 10);
        adj(s, 'reputation', 4);
        s.club.prestige = Math.min(100, s.club.prestige + 15);
      } else addNews(s, `${teamName(s, comp.winner)} يتوج بدوري أبطال آسيا`, 'club');
      break;
    case 'ucl':
      if (won) {
        s.flags.uclWon = true;
        addNews(s, `🏆🇪🇺 لا يُصدّق! ${s.club.name} يعتلي عرش أوروبا ويتوج بدوري أبطال أوروبا!`, 'club');
        adj(s, 'popularity', 15);
        adj(s, 'reputation', 10);
        s.club.prestige = 100;
      } else addNews(s, `${teamName(s, comp.winner)} بطل دوري أبطال أوروبا`, 'club');
      break;
    case 'acq': {
      const pos = comp.finalPos;
      if (pos <= 2) {
        s.flags.acQualified = true;
        s.flags.acfNext = true;
        addNews(s, `🇰🇼 منتخب الكويت يتأهل إلى نهائيات كأس آسيا! (المركز ${pos})`, 'national');
        adj(s, 'popularity', 5);
      } else addNews(s, `خيبة أمل: منتخب الكويت يفشل في التأهل لنهائيات كأس آسيا (المركز ${pos})`, 'national');
      break;
    }
    case 'acf':
      if (won) {
        addNews(s, `🏆 منتخب الكويت بطلاً لكأس آسيا!`, 'national');
        adj(s, 'popularity', 8);
        s.national.prestige += 12;
      } else addNews(s, `${teamName(s, comp.winner)} يتوج بكأس آسيا`, 'national');
      break;
    case 'wcq':
      if (comp.finalPos <= 2) {
        s.flags.wcfNext = true;
        addNews(s, `🌍 الكويت إلى نهائيات كأس العالم! الأمة تحتفل حتى الفجر`, 'national');
        adj(s, 'popularity', 8);
      } else addNews(s, `💔 منتخب الكويت يخرج من تصفيات كأس العالم (المركز ${comp.finalPos})`, 'national');
      break;
    case 'wcf':
      if (won) {
        s.flags.wcWon = true;
        addNews(s, `🏆🌍 المعجزة تتحقق! الكويت بطلة كأس العالم!`, 'national');
        adj(s, 'popularity', 20);
        adj(s, 'reputation', 10);
      } else addNews(s, `${teamName(s, comp.winner)} بطل كأس العالم`, 'national');
      break;
    default:
  }
  checkUefa(s);
  checkVictory(s);
}

export function checkUefa(s) {
  const f = s.flags;
  if (f.aclWon && f.acQualified && !f.uefaUnlocked && !f.uefaPending) {
    f.uefaPending = true;
    pushModal(s, buildUefaModal(s));
  }
}

function checkVictory(s) {
  if (s.flags.uclWon && s.flags.wcWon && s.status === 'playing' && !s.flags.glory) {
    s.flags.glory = true;
    addNews(s, '🏆🏆 المجد الكامل: دوري أبطال أوروبا وكأس العالم في خزائن الكويت!', 'club');
    pushModal(s, {
      type: 'info',
      title: '🏆 حققت المجد الكامل!',
      icon: 'star',
      text: 'فزت بدوري أبطال أوروبا مع النادي وكأس العالم مع المنتخب. اسمك صار أسطورة — واللعبة لا نهائية، تقدر تكمل تحكم وتحتل وتبني للأبد.',
      options: [{ label: 'كمّل الحكم 👑', hint: '' }],
    });
  }
}

export function endGame(s, status, reason) {
  s.status = status;
  s.endReason = reason;
  s.speed = 0;
  s.pending = [];
}

// ============ إعداد مباراة المستخدم ============
export function pendingFixture(s, pend) {
  const comp = s.comps[pend.compId];
  if (!comp) return null;
  if (pend.kind === 'qual') return { comp, fx: comp.qualifier, stage: 'الملحق التأهيلي', knockout: true };
  if (pend.kind === 'group') return { comp, fx: comp.groups[pend.g].fixtures[pend.md][pend.f], stage: comp.groups.length > 1 ? `${comp.groups[pend.g].name} - الجولة ${pend.md + 1}` : `الجولة ${pend.md + 1}`, knockout: false };
  return { comp, fx: comp.ko[pend.r][pend.t], stage: comp.koRounds[pend.r].name, knockout: true };
}

export function matchSetup(s, pend) {
  const pf = pendingFixture(s, pend);
  if (!pf) return null;
  const { comp, fx, stage, knockout } = pf;
  const isClub = comp.kind === 'club';
  const userId = comp.userTeam;
  const userSide = fx.h === userId ? 'h' : 'a';
  const oppId = userSide === 'h' ? fx.a : fx.h;
  const hosting = !isClub && ((comp.id === 'acf' && s.hosting?.acf === comp.year) || (comp.id === 'wcf' && s.hosting?.wc === comp.year));
  const userStr = (isClub ? clubStrength(s) : nationalStrength(s)) + (hosting ? HOST_BONUS : 0);
  const oppStr = ratingOf(s, oppId);
  const userXI = isClub ? clubXI(s) : nationalSquad(s).xi;
  return {
    compId: comp.id,
    compName: comp.name,
    stage,
    knockout,
    neutral: knockout && !hosting,
    isClub,
    homeName: teamName(s, fx.h),
    awayName: teamName(s, fx.a),
    homeStr: userSide === 'h' ? userStr : oppStr,
    awayStr: userSide === 'h' ? oppStr : userStr,
    userSide,
    userXI,
    oppRegion: s.teams[oppId]?.region || 'eu',
    tactic: isClub ? s.club.tactic : s.national.tactic,
    isFinal: stage === 'النهائي',
  };
}

// وضع المالك: مباريات النادي تُلعب تلقائياً بإدارة المدرب
export function autoClubMatches(s) {
  for (let i = 0; i < s.pending.length; ) {
    const p = s.pending[i];
    const kind = s.comps[p.compId]?.kind;
    const auto = (kind === 'club' && s.ownerMode) || (kind !== 'club' && s.autoNational);
    if (!auto) {
      i++;
      continue;
    }
    s.pending.splice(i, 1);
    s.pending.unshift(p);
    const ms = matchSetup(s, p);
    if (!ms) {
      s.pending.shift();
      continue;
    }
    const r = quickSim(ms.homeStr, ms.awayStr, ms.knockout);
    applyUserResult(s, { ...r, scorers: [] });
    s.clubPlayed = true;
  }
}

export function applyUserResult(s, result) {
  const pend = s.pending[0];
  if (!pend) return;
  const pf = pendingFixture(s, pend);
  s.pending.shift();
  if (!pf) return;
  const { comp, fx, stage } = pf;
  fx.res = { hg: result.hg, ag: result.ag, pens: result.pens || null };
  const userSide = fx.h === comp.userTeam ? 'h' : 'a';
  const w = winnerOf(fx.res);
  const outcome = w === 'd' ? 'D' : w === userSide ? 'W' : 'L';
  const isClub = comp.kind === 'club';
  const team = isClub ? s.club : s.national;
  const ug = userSide === 'h' ? result.hg : result.ag;
  const og = userSide === 'h' ? result.ag : result.hg;
  const oppName = teamName(s, userSide === 'h' ? fx.a : fx.h);
  const big = ['acl', 'ucl', 'acf', 'wcf'].includes(comp.id);
  if (outcome === 'W') {
    s.stats.wins++;
    team.morale = Math.min(100, team.morale + 6);
    adj(s, 'popularity', isClub ? 0.8 : 1.6);
    if (isClub) s.club.prestige = Math.min(100, s.club.prestige + (big ? 1.5 : 0.4));
    if (big) s.nation.treasury += comp.id === 'ucl' ? 8 : 3;
  } else if (outcome === 'L') {
    s.stats.losses++;
    team.morale = Math.max(5, team.morale - 7);
    adj(s, 'popularity', isClub ? -1 : -2);
  } else {
    s.stats.draws++;
    team.morale = Math.max(5, team.morale - 1);
  }
  // الرئيس
  const pr = s.president;
  if (!s.ownerMode) {
  pr.apps++;
  pr.goals += result.presGoals || 0;
  pr.xp += 30 + (result.presGoals || 0) * 40 + (outcome === 'W' ? 20 : 0) + (big ? 20 : 0);
  let need = 120 + pr.level * 60;
  while (pr.xp >= need) {
    pr.xp -= need;
    pr.level++;
    pr.points += 3;
    addNews(s, `👑 الرئيس يرتقي للمستوى ${pr.level} كلاعب! (+3 نقاط مهارة)`, 'club');
    need = 120 + pr.level * 60;
  }
  }
  // سجلات اللاعبين
  const roster = isClub ? s.squad : [...s.squad, ...s.natPool];
  (result.xiIds || []).forEach((id) => {
    const p = roster.find((x) => x.id === id);
    if (p) p.apps++;
  });
  (result.scorers || []).forEach((sc) => {
    if (sc.side !== userSide || sc.isPresident) return;
    const p = roster.find((x) => x.id === sc.id);
    if (p) p.goals++;
  });
  if (result.usedIntimidation) {
    s.stats.intimidations++;
    adj(s, 'reputation', -2);
    if (chance(0.15)) {
      adj(s, 'reputation', -6);
      addNews(s, '📹 فضيحة: كاميرات تلتقط الرئيس وهو يهدد الحكم بإشارات مريبة!', 'politics');
    }
  }
  if (result.usedDecree) s.stats.decrees++;
  // إصابات
  const injP = 0.14 - s.club.facilities.medical * 0.02;
  if (isClub && chance(injP) && s.squad.length) {
    const p = s.squad[randInt(0, s.squad.length - 1)];
    p.injured = randInt(6, 35) - s.club.facilities.medical * 2;
    if (p.injured > 0) addNews(s, `🩹 إصابة ${p.name} وغيابه ${p.injured} يوماً`, 'club');
  }
  const pens = result.pens ? ` (ترجيح ${userSide === 'h' ? result.pens.h : result.pens.a}-${userSide === 'h' ? result.pens.a : result.pens.h})` : '';
  const who = teamName(s, comp.userTeam);
  const verb = outcome === 'W' ? 'يفوز على' : outcome === 'L' ? 'يخسر أمام' : 'يتعادل مع';
  addNews(s, `${outcome === 'W' ? '✅' : outcome === 'L' ? '❌' : '➖'} ${who} ${verb} ${oppName} ${ug}-${og}${pens} · ${comp.short}`, isClub ? 'club' : 'national');
  s.recent.unshift({ day: s.day, comp: comp.short, opp: oppName, ug, og, pens: result.pens ? pens : '', outcome, kind: comp.kind, stage });
  if (s.recent.length > 30) s.recent.length = 30;

  // الملحق الأوروبي
  if (pend.kind === 'qual') {
    if (outcome === 'W') {
      comp.stage = 'group';
      addNews(s, `🇪🇺 ${s.club.name} يعبر الملحق ويدخل دور المجموعات في دوري أبطال أوروبا!`, 'club');
    } else {
      comp.groups.forEach((g) => {
        g.teams = g.teams.map((t) => (t === 'CLUB' ? fx.a : t));
        g.fixtures.forEach((md) =>
          md.forEach((f) => {
            if (f.h === 'CLUB') f.h = fx.a;
            if (f.a === 'CLUB') f.a = fx.a;
          })
        );
      });
      comp.userOut = true;
      comp.stage = 'group';
      addNews(s, `💔 ${s.club.name} يودع الملحق الأوروبي. المحاولة القادمة في الموسم المقبل`, 'club');
    }
    return;
  }
  if (pend.kind === 'ko' && outcome === 'L' && !comp.userOut) {
    comp.userOut = true;
    addNews(s, `💔 ${who} يودع ${comp.short} من ${stage}`, isClub ? 'club' : 'national');
    afterUserLoss(s, comp);
  }
  tryFinalize(s, comp);
}

// ============ الشهر ============
export function computeBudget(s) {
  const n = s.nation;
  const priceMult = 1 + 2.2 * (1 - s.worldOil / 100);
  const sanctionPct = Math.min(0.6, s.sanctions.reduce((a, x) => a + x.pct, 0));
  const oil = 240 * (n.kuwaitOil / 100) * priceMult * (1 - sanctionPct);
  const tribute = s.countries.reduce((a, c) => a + (c.occupied ? c.loot * 0.025 : c.captured ? (c.loot * 0.02 * c.captured) / c.provinces.length : 0), 0);
  const projects = projectsIncome(s);
  const allies = s.countries.filter((c) => c.allied && !c.occupied).reduce((a, c) => a + c.loot * 0.012, 0);
  const sport = s.club.prestige * 0.9 + s.club.facilities.stadium * 6 + s.national.prestige * 0.4;
  const tourism = n.reputation * 0.55 * (0.4 + n.electricity / 170);
  const social = sponsorIncome(s);
  const income = oil + tribute + sport + tourism + projects + allies + social;
  const state = 85;
  const army = n.military * 0.42 + n.armyPay * 22 + s.countries.filter((c) => c.occupied && !c.annexed).length * 7 + s.countries.filter((c) => c.annexed).length * 3;
  const wars = s.wars.reduce((a, w) => a + w.force * 0.25, 0);
  const funding = s.countries.filter((c) => c.funded).reduce((a, c) => a + Math.round(8 + c.defense * 0.04), 0) + (s.houthis?.status === 'funded' ? 15 : 0);
  const wages = s.squad.reduce((a, p) => a + p.wage, 0);
  const facilities = Object.values(s.club.facilities).reduce((a, l) => a + l * 1.5, 0);
  const expense = state + army + wages + facilities + wars + funding;
  return { oil, tribute, sport, tourism, projects, allies, social, income, state, army, wars, funding, wages, facilities, expense, net: income - expense, priceMult, sanctionPct };
}

function monthly(s) {
  s.monthIndex++;
  const n = s.nation;
  const b = computeBudget(s);
  s.lastBudget = b;
  n.treasury = Math.round((n.treasury + b.net) * 10) / 10;
  // الموارد
  adj(s, 'kuwaitOil', -2.3);
  const elecDrop = Math.max(0.3, 1.7 - n.solar * 0.35 + (n.kuwaitOil < 15 ? 1.3 : 0) + (s.worldOil < 30 ? 0.8 : 0));
  adj(s, 'electricity', -elecDrop);
  // الرضا والولاء
  let pop = -0.4;
  if (n.electricity < 45) pop -= 2;
  if (n.electricity < 25) pop -= 2.5;
  if (n.treasury < 0) pop -= 6;
  if (n.kuwaitOil < 10) pop -= 1.2;
  adj(s, 'popularity', pop);
  let loy = -0.8 + n.armyPay * 0.55;
  if (n.treasury < 0) loy -= 7;
  adj(s, 'loyalty', loy);
  if (n.reputation < 65) adj(s, 'reputation', 0.5);
  // المعنويات تعود للمتوسط
  s.club.morale += (55 - s.club.morale) * 0.15;
  s.national.morale += (55 - s.national.morale) * 0.15;
  // العقوبات
  s.sanctions.forEach((x) => x.months--);
  s.sanctions = s.sanctions.filter((x) => x.months > 0);
  // الأراضي المحتلة
  s.countries.forEach((c) => {
    if (c.occupied) c.unrest = clamp(c.unrest + (c.annexed ? 0.5 : 3) - s.fear / 40 + (c.conscripted ? 3 : 0) + (c.confiscated ? 1 : 0), 0, 100);
    else c.hostility = clamp(c.hostility + rand(-2, 3), 0, 100);
  });
  // تطور اللاعبين
  const tr = s.club.facilities.training;
  s.squad.forEach((p) => {
    if (p.rating >= p.potential) return;
    const pChance = p.age <= 23 ? 0.22 + tr * 0.08 : p.age <= 29 ? 0.06 + tr * 0.03 : 0;
    if (chance(pChance)) p.rating++;
  });
  s.natPool.forEach((p) => {
    if (p.rating < p.potential && p.age <= 24 && chance(0.15)) p.rating++;
  });
  // أكاديمية الناشئين كل 3 أشهر
  if (s.monthIndex % 3 === 0) {
    const ac = s.club.facilities.academy;
    const p = makePlayer({ pos: ['DF', 'MF', 'FW', 'GK'][randInt(0, 3)], rating: rand(40, 48) + ac * 4, age: randInt(17, 19), kuwaiti: true, origin: 'academy' });
    p.potential = Math.min(95, p.rating + randInt(8, 14) + ac * 3);
    p.wage = 0.05;
    if (s.squad.length < 30) {
      s.squad.push(p);
      addNews(s, `🌱 الأكاديمية تصعّد الموهبة ${p.name} (${p.rating}) للفريق الأول`, 'club');
    } else s.natPool.push(p);
  }
  // تحديث السوق كل شهرين
  if (s.monthIndex % 2 === 0) s.market = makeMarket(Math.min(4, Math.floor(s.club.prestige / 25)));
  // تحذيرات
  if (n.kuwaitOil <= 20 && !s.oilAlerts.includes('kw20')) {
    s.oilAlerts.push('kw20');
    addNews(s, '⚠️ تحذير: احتياطي النفط الكويتي تحت 20%! الحل: احتلال حقول جديدة أو مجد رياضي سريع', 'econ');
  }
  if (n.treasury < 0) addNews(s, `🚨 عجز في الخزينة: ${money(n.treasury)} - الشعب والجيش غاضبون`, 'econ');
  // نهاية اللعبة؟
  if (n.loyalty <= 0) return endGame(s, 'lost', 'army');
  if (n.popularity <= 0) return endGame(s, 'lost', 'people');
  if (n.treasury < -1200) return endGame(s, 'lost', 'bankrupt');
  monthlyWars(s);
  monthlyThreats(s);
  monthlyDiplomacy(s);
  monthlyProjects(s);
  monthlyPalace(s);
  monthlyDirector(s, { pickXI, transferTerms, valueFor });
  monthlyOpposition(s);
  if (s.opposition.power >= 100) return endGame(s, 'lost', 'revolution');
  if (n.popularity <= 0) return endGame(s, 'lost', 'people');
  if (n.loyalty <= 0) return endGame(s, 'lost', 'army');
  maybeCoalition(s);
  // عرض اليويفا المؤجل
  if (s.flags.uefaRetryMonth && s.monthIndex >= s.flags.uefaRetryMonth && !s.flags.uefaUnlocked) {
    s.flags.uefaRetryMonth = null;
    pushModal(s, buildUefaModal(s));
  }
  // طبقة المدينة والقصص الإضافية
  monthlyCity(s);
  monthlyGov(s);
  rearmArcs(s);
  monthlyEvents2(s);
  // حدث عشوائي
  const ev = rollRandomEvent(s);
  if (ev) pushModal(s, ev);
  s.autosave = true;
}

// ============ المباريات القادمة ============
export function userUpcoming(s, limit = 8) {
  const ys = (yearOf(s.day) - 1) * DAYS_YEAR;
  const all = [];
  Object.values(s.comps).forEach((c) => all.push(...upcomingFor(c, c.userTeam, ys)));
  return all.filter((m) => m.day >= s.day).sort((a, b) => a.day - b.day).slice(0, limit);
}

// ============ أسعار الانتقالات ============
export function transferTerms(s, p) {
  const rep = s.nation.reputation;
  const repMult = clamp(1 + (60 - rep) / 90, 0.75, 1.8);
  const prestigeGap = p.rating - 52 - s.club.prestige * 0.45 - (s.president.skills.prestige - 50) * 0.2;
  const demand = 1 + Math.max(0, prestigeGap) / 14;
  const fee = Math.round(valueFor(p.rating, p.age) * repMult * (p.bargain ? 0.55 : 1) * 10) / 10;
  const wage = Math.round(p.wage * demand * repMult * 100) / 100;
  return { fee, wage, crazy: demand > 1.7, demand };
}

export { ratingOf };

// ترقية الحفظ القديم لإصدار اللعبة الحالي
export function migrate(s) {
  if (!s) return s;
  const m = { ...s };
  if (!m.opposition) m.opposition = makeOpposition();
  if (m.fear === undefined) m.fear = 0;
  if ((m.version || 0) < 5) {
    const old = Object.fromEntries((m.countries || []).map((c) => [c.id, c]));
    m.countries = makeCountries().map((c) => {
      const o = old[c.id];
      if (!o) return c;
      return { ...c, hostility: o.hostility, occupied: o.occupied, conscripted: o.conscripted, confiscated: o.confiscated, unrest: o.unrest, defense: Math.max(c.defense, o.defense), captured: o.occupied ? c.provinces.length : 0 };
    });
  }
  if (!m.wars) m.wars = [];
  if (!m.gcc) m.gcc = makeGcc();
  if (!m.houthis) m.houthis = makeHouthis();
  if (!m.projects) m.projects = makeProjects();
  if (!m.builds) m.builds = [];
  if (!m.hosting) m.hosting = makeHosting();
  if (!m.nationName) m.nationName = 'الكويت';
  if (!m.family) m.family = makeFamily();
  if (!m.social) m.social = makeSocial();
  if (!m.secretaries) m.secretaries = makeSecretaries(m.countries);
  if (!m.chats) m.chats = {};
  if (!m.city) m.city = makeCity();
  if (!m.gov) m.gov = makeGov();
  if (m.social && !m.social.fans.length) seedFans(m);
  if (m.ownerMode === undefined) {
    m.ownerMode = true;
    m.club = { ...m.club, funding: 2, budget: m.club.budget ?? 120, log: m.club.log || [] };
  }
  if (m.president && m.president.charm === undefined) m.president = { ...m.president, charm: 92 };
  m.countries.forEach((c) => {
    if (!c.ruler) c.ruler = 'الحاكم الحالي';
    if (c.puppet === undefined) c.puppet = false;
    if (c.marriage === undefined) c.marriage = false;
  });
  m.version = SAVE_VERSION;
  if (m.autoNational === undefined) m.autoNational = true;
  if (m.gcc && m.gcc.pact === undefined) m.gcc = { ...m.gcc, pact: true };
  // ترقية عيال الرئيس من صلبه في الحفظ القديم: كفاءة عالية
  if (m.family && !m.family.ownBoost) {
    m.family = { ...m.family, ownBoost: true };
    m.family.children.forEach((k) => {
      if (k.step || k.grand) return;
      k.own = true;
      k.skill = Math.max(k.skill, 85 + Math.floor(Math.random() * 15));
      if (k.trait === 'spoiled' || k.trait === 'greedy') {
        k.trait = 'smart';
        k.traitName = 'ذكي';
      }
    });
  }
  // اللعبة صارت لا نهائية: الحفظ المنتهي بنفاد الوقت أو بالفوز يكمل
  if ((m.status === 'lost' && m.endReason === 'time') || m.status === 'won') {
    m.status = 'playing';
    m.endReason = null;
    if (m.flags?.uclWon && m.flags?.wcWon) m.flags = { ...m.flags, glory: true };
  }
  if (m.pending?.length) autoClubMatches(m);
  return m;
}
