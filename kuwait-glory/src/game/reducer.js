// مدير الحالة: كل أفعال اللاعب تمر من هنا
import { chance, clamp, money } from './util';
import { addNews, adj, spend } from './helpers';
import { advanceDay, applyUserResult, autoClubMatches, checkUefa, createGame, endGame, migrate, transferTerms } from './engine';
import { buildRefusalModal, naturalizeChance, oppositionAction, resolveCoalition, resolveRefusal } from './opposition';
import { EVENTS, resolveUefa } from './events';
import { resolveEvent2 } from './events2';
import { parlAction, resolveGov, setSystem, setVassal, toggleLaw } from './gov';
import { cityBuild, netAction, promoteProspect, youthInvest } from './city';
import { makeMarket, valueFor } from './data';
import { confiscate, conscript, declareWar, resolveConquest, resolveInvasion, warAction, FORCE_OPTIONS } from './war';
import { diploAction, houthiAction, resolveMerge, resolveCollapse, resolveGcc, resolveHelp, resolveHouthi, setAgenda } from './diplomacy';
import { chat, resolveVisit, visit } from './contacts';
import { affair, appoint, chooseNight, setWish, divorce, joinClub, kidMarry, marry, pamper, resolveLoveChild, socialPost, treat } from './palace';
import { holdConcert, hostAction, startBuild } from './projects';

import { FACILITY_COST, FACILITY_NAMES } from './facilities';
import { FUNDING, inject } from './director';
export { FACILITY_COST, FACILITY_NAMES };

export { MIN_WAR_LOYALTY } from './war';

function blocked(s) {
  return s.status !== 'playing' || s.pending.length > 0 || s.modals.length > 0;
}

function runDays(s, maxDays, stopOnMatch = true) {
  for (let i = 0; i < maxDays; i++) {
    s.clubPlayed = false;
    advanceDay(s);
    if (s.status !== 'playing') break;
    if (s.modals.length) break;
    if (stopOnMatch && (s.pending.length || s.clubPlayed)) break;
  }
}

const cooldownOk = (s, key) => !s.cooldowns[key] || s.day >= s.cooldowns[key];

export function reducer(state, action) {
  if (action.type === 'NEW_GAME') return createGame(action.payload);
  if (action.type === 'LOAD') return migrate(action.payload);
  if (!state) return state;
  const s = structuredClone(state);
  s.autosave = false;
  const n = s.nation;

  switch (action.type) {
    case 'SPEED':
      s.speed = action.speed;
      return s;
    case 'TICK':
      if (blocked(s) || s.speed === 0) return state;
      runDays(s, 1);
      return s;
    case 'ADVANCE': {
      if (blocked(s)) return state;
      const map = { match: 400, week: 7, month: 30 };
      runDays(s, map[action.mode] || 1);
      return s;
    }
    case 'MATCH_DONE':
      applyUserResult(s, action.result);
      return s;
    case 'RESOLVE_MODAL': {
      const m = s.modals.shift();
      if (!m) return state;
      if (m.type === 'event') EVENTS[m.key]?.resolve(s, m.data, action.option);
      if (m.type === 'uefa') resolveUefa(s, m.data, action.option);
      if (m.type === 'refusal') resolveRefusal(s, m.data, action.option);
      if (m.type === 'coalition') resolveCoalition(s, m.data, action.option);
      if (m.type === 'conquest') resolveConquest(s, m.data, action.option);
      if (m.type === 'invasion') resolveInvasion(s, m.data, action.option);
      if (m.type === 'x') resolveEvent2(s, m.data, action.option, m);
      if (m.type === 'gov') resolveGov(s, m.data, action.option);
      if (m.type === 'help') resolveHelp(s, m.data, action.option);
      if (m.type === 'collapse') resolveCollapse(s, m.data, action.option);
      if (m.type === 'houthi') resolveHouthi(s, m.data, action.option);
      if (m.type === 'gcc') resolveGcc(s, m.data, action.option);
      if (m.type === 'merge') resolveMerge(s, m.data, action.option);
      if (m.type === 'visit') resolveVisit(s, m.data, action.option);
      if (m.type === 'lovechild') resolveLoveChild(s, m.data, action.option);
      checkEnd(s);
      return s;
    }

    // ====== الدولة ======
    case 'WAR_DECLARE': {
      const frac = FORCE_OPTIONS.find((f) => f.key === action.frac)?.key || 0.5;
      if (!declareWar(s, action.id, frac)) return state;
      checkEnd(s);
      return s;
    }
    case 'WAR_ACTION': {
      if (!warAction(s, action.id, action.kind)) return state;
      checkEnd(s);
      return s;
    }
    case 'DIPLO': {
      if (!diploAction(s, action.id, action.kind, action.tier)) return state;
      checkEnd(s);
      return s;
    }
    case 'PALACE': {
      const a = action;
      const fn = { marry: () => marry(s, a.id), pamper: () => pamper(s, a.id), divorce: () => divorce(s, a.id), appoint: () => appoint(s, a.id, a.pos), club: () => joinClub(s, a.id), affair: () => affair(s, a.id), treat: () => treat(s), post: () => socialPost(s, a.id), night: () => chooseNight(s, a.id), wish: () => setWish(s, a.id), kidwed: () => kidMarry(s, a.id, a.skind, a.sid) }[a.kind];
      if (!fn || !fn()) return state;
      checkEnd(s);
      return s;
    }
    case 'VISIT':
      if (!visit(s, action.id)) return state;
      return s;
    case 'CHAT':
      if (!chat(s, action.ctype, action.id, action.key)) return state;
      return s;
    case 'CITY': {
      const a = action;
      const ok = { build: () => cityBuild(s, a.id), net: () => netAction(s, a.op, a.id), youth: () => youthInvest(s, a.id), promote: () => promoteProspect(s, a.id, a.to) }[a.kind]?.();
      if (!ok) return state;
      checkEnd(s);
      return s;
    }
    case 'GOV': {
      const a = action;
      const ok = { system: () => setSystem(s, a.id), law: () => toggleLaw(s, a.id), parl: () => parlAction(s, a.id), vassal: () => setVassal(s, a.cid, a.id) }[a.kind]?.();
      if (!ok) return state;
      checkEnd(s);
      return s;
    }
    case 'AUTO_NATIONAL':
      s.autoNational = !s.autoNational;
      if (s.autoNational) autoClubMatches(s);
      return s;
    case 'FUNDING':
      if (!FUNDING[action.level]) return state;
      s.club.funding = action.level;
      return s;
    case 'INJECT':
      if (!inject(s, action.amount)) return state;
      return s;
    case 'HOUTHI':
      if (!houthiAction(s, action.kind)) return state;
      return s;
    case 'GCC_AGENDA':
      if (!setAgenda(s, action.key)) return state;
      return s;
    case 'BUILD':
      if (!startBuild(s, action.key)) return state;
      return s;
    case 'CONCERT':
      if (!holdConcert(s, action.key)) return state;
      checkEnd(s);
      return s;
    case 'HOST':
      if (!hostAction(s, action.kind)) return state;
      return s;
    case 'CONSCRIPT':
      if (!conscript(s, action.id)) return state;
      return s;
    case 'CONFISCATE':
      if (!confiscate(s, action.id)) return state;
      return s;
    case 'SUPPRESS': {
      const c = s.countries.find((x) => x.id === action.id);
      if (!c || !c.occupied) return state;
      spend(s, 60);
      c.unrest = Math.max(0, c.unrest - 25);
      adj(s, 'reputation', -1);
      return s;
    }
    case 'WITHDRAW': {
      const c = s.countries.find((x) => x.id === action.id);
      if (!c || !c.occupied) return state;
      c.occupied = false;
      c.annexed = false;
      c.captured = 0;
      c.unrest = 0;
      c.hostility = 80;
      adj(s, 'reputation', 7);
      adj(s, 'loyalty', -5);
      addNews(s, `🕊️ الكويت تنسحب من ${c.name} وتعيد السيادة لأهلها`, 'war');
      return s;
    }
    case 'STATE_ACTION': {
      const a = action.key;
      if (a === 'weapons') {
        spend(s, 120);
        adj(s, 'military', 20);
        addNews(s, 'صفقة أسلحة ضخمة تعزز الجيش الكويتي', 'war');
      } else if (a === 'recruit') {
        spend(s, 50);
        adj(s, 'military', 10);
        addNews(s, 'حملة تجنيد وطنية: آلاف المتطوعين ينضمون للجيش', 'war');
      } else if (a === 'bonus') {
        spend(s, 120);
        adj(s, 'loyalty', 10);
      } else if (a === 'pr' && cooldownOk(s, 'pr')) {
        spend(s, 80);
        adj(s, 'reputation', 6);
        s.cooldowns.pr = s.day + 30;
      } else if (a === 'aid' && cooldownOk(s, 'aid')) {
        spend(s, 200);
        adj(s, 'reputation', 12);
        adj(s, 'popularity', -1);
        s.cooldowns.aid = s.day + 60;
        addNews(s, 'الكويت ترسل مساعدات إنسانية سخية حول العالم', 'politics');
      } else if (a === 'solar' && n.solar < 5) {
        spend(s, 250 * (n.solar + 1));
        n.solar++;
        adj(s, 'electricity', 8);
        addNews(s, `☀️ افتتاح محطة طاقة شمسية جديدة (المستوى ${n.solar})`, 'econ');
      } else if (a === 'import') {
        spend(s, 140);
        adj(s, 'electricity', 14);
      } else if (a === 'tax' && cooldownOk(s, 'tax')) {
        n.treasury += 160;
        adj(s, 'popularity', -9);
        s.cooldowns.tax = s.day + 60;
        addNews(s, 'ضريبة طوارئ جديدة تثير غضب المواطنين', 'econ');
      } else if (a === 'festival' && cooldownOk(s, 'festival')) {
        spend(s, 110);
        adj(s, 'popularity', 8);
        s.cooldowns.festival = s.day + 30;
        addNews(s, 'مهرجانات وطنية وهدايا للمواطنين بأمر الرئيس', 'politics');
      } else return state;
      checkEnd(s);
      return s;
    }
    case 'ARMY_PAY':
      n.armyPay = clamp(action.level, 0, 3);
      return s;

    // ====== النادي ======
    case 'FACILITY': {
      const lvl = s.club.facilities[action.key];
      if (lvl >= 5) return state;
      spend(s, FACILITY_COST[lvl]);
      s.club.facilities[action.key] = lvl + 1;
      addNews(s, `🏗️ تطوير ${FACILITY_NAMES[action.key]} إلى المستوى ${lvl + 1}`, 'club');
      return s;
    }
    case 'BUY': {
      const idx = s.market.findIndex((p) => p.id === action.id);
      if (idx < 0 || s.squad.length >= 32) return state;
      const p = s.market[idx];
      const t = transferTerms(s, p);
      if (n.treasury < t.fee) return state;
      spend(s, t.fee);
      s.market.splice(idx, 1);
      s.squad.push({ ...p, wage: t.wage, bargain: false });
      s.club.prestige = Math.min(100, s.club.prestige + (p.rating >= 85 ? 2 : 0.5));
      addNews(s, `✍️ ${s.club.name} يتعاقد مع ${p.name} (${p.rating}) مقابل ${money(t.fee)}${t.crazy ? ' وراتب خيالي!' : ''}`, 'transfer');
      return s;
    }
    case 'SELL': {
      const idx = s.squad.findIndex((p) => p.id === action.id);
      if (idx < 0) return state;
      const p = s.squad[idx];
      const fee = Math.round(valueFor(p.rating, p.age) * 0.7 * 10) / 10;
      n.treasury += fee;
      s.squad.splice(idx, 1);
      addNews(s, `💰 بيع ${p.name} مقابل ${money(fee)}`, 'transfer');
      return s;
    }
    case 'NATURALIZE': {
      const p = s.squad.find((x) => x.id === action.id);
      if (!p || p.kuwaiti || p.eligible || (p.refusedUntil && s.day < p.refusedUntil)) return state;
      spend(s, 15);
      adj(s, 'reputation', -1);
      if (chance(naturalizeChance(s, p))) {
        p.eligible = true;
        addNews(s, `📜 مرسوم رئاسي بتجنيس ${p.name} ليلعب لمنتخب الكويت`, 'national');
      } else {
        s.modals.push(buildRefusalModal(s, p));
        addNews(s, `🚫 ${p.name} يرفض عرض الجنسية الكويتية علناً`, 'national');
      }
      return s;
    }
    case 'OPPOSITION': {
      if (!oppositionAction(s, action.id, action.kind)) return state;
      checkEnd(s);
      return s;
    }
    case 'SCOUT': {
      spend(s, 25);
      s.market = makeMarket(Math.min(4, Math.floor(s.club.prestige / 25)), true);
      addNews(s, '🔍 الكشافون يعودون بقائمة مواهب وصفقات بأسعار مغرية', 'transfer');
      return s;
    }
    case 'FORMATION':
      s[action.team].formation = action.value;
      return s;
    case 'TACTIC':
      s[action.team].tactic = action.value;
      return s;
    case 'PRES_SKILL': {
      const pr = s.president;
      if (pr.points <= 0 || pr.skills[action.key] >= 99) return state;
      pr.points--;
      pr.skills[action.key] = Math.min(99, pr.skills[action.key] + (pr.skills[action.key] < 75 ? 2 : 1));
      return s;
    }
    case 'PRES_TRAIN': {
      if (s.day < s.president.trainReady) return state;
      spend(s, 20);
      s.president.points += 2;
      s.president.trainReady = s.day + 30;
      return s;
    }
    case 'PRES_POS':
      s.president.pos = action.value;
      return s;
    default:
      return state;
  }
}

function checkEnd(s) {
  if (s.status !== 'playing') return;
  if (s.nation.loyalty <= 0) endGame(s, 'lost', 'army');
  else if (s.nation.popularity <= 0) endGame(s, 'lost', 'people');
  else if (s.opposition.power >= 100) endGame(s, 'lost', 'revolution');
  checkUefa(s);
}
