// مدير الحالة: كل أفعال اللاعب تمر من هنا
import { chance, clamp, money } from './util';
import { addNews, adj, spend } from './helpers';
import { advanceDay, applyUserResult, checkUefa, createGame, endGame, migrate, transferTerms } from './engine';
import { buildRefusalModal, naturalizeChance, oppositionAction, resolveCoalition, resolveRefusal } from './opposition';
import { EVENTS, resolveUefa } from './events';
import { confiscatedPlayers, makeMarket, valueFor } from './data';

export const FACILITY_COST = [0, 45, 100, 190, 320, 520];
export const FACILITY_NAMES = { training: 'مركز التدريب', stadium: 'الملعب', academy: 'أكاديمية الناشئين', medical: 'المركز الطبي' };

export function invasionOdds(s, c) {
  const mil = s.nation.military;
  const occ = s.countries.filter((x) => x.occupied).length;
  return clamp(0.5 + ((mil - c.defense) / (mil + c.defense)) * 1.3 - occ * 0.06, 0.05, 0.9);
}
export const warCost = (c) => Math.round(c.defense * 3.5);
export const MIN_WAR_LOYALTY = 35;

function blocked(s) {
  return s.status !== 'playing' || s.pending.length > 0 || s.modals.length > 0;
}

function runDays(s, maxDays, stopOnMatch = true) {
  for (let i = 0; i < maxDays; i++) {
    advanceDay(s);
    if (s.status !== 'playing') break;
    if (s.modals.length) break;
    if (stopOnMatch && s.pending.length) break;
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
      checkEnd(s);
      return s;
    }

    // ====== الدولة ======
    case 'INVADE': {
      const c = s.countries.find((x) => x.id === action.id);
      if (!c || c.occupied || n.loyalty < MIN_WAR_LOYALTY) return state;
      const cost = warCost(c);
      spend(s, cost);
      s.stats.invasions++;
      const p = invasionOdds(s, c);
      if (chance(p)) {
        c.occupied = true;
        c.unrest = 20;
        adj(s, 'military', -c.defense * 0.2);
        n.treasury += c.loot;
        adj(s, 'kuwaitOil', c.oil);
        adj(s, 'electricity', c.power);
        adj(s, 'loyalty', 6);
        adj(s, 'popularity', 3);
        adj(s, 'reputation', -12);
        s.countries.forEach((o) => {
          if (o.occupied) return;
          o.hostility = Math.min(100, o.hostility + 12);
          o.defense += 6;
        });
        s.opposition.power = Math.min(100, s.opposition.power + 4);
        addNews(s, `🎖️ عاجل: القوات الكويتية تسيطر على ${c.name}! غنائم ${money(c.loot)} و+${c.oil}% نفط`, 'war');
        s.lastAction = { ok: true, text: `تم احتلال ${c.name} بنجاح` };
      } else {
        adj(s, 'military', -c.defense * 0.35);
        adj(s, 'loyalty', -12);
        adj(s, 'popularity', -8);
        adj(s, 'reputation', -6);
        c.hostility = 100;
        addNews(s, `💥 فشل الهجوم الكويتي على ${c.name}! خسائر فادحة في المعدات`, 'war');
        s.lastAction = { ok: false, text: `فشل غزو ${c.name}` };
      }
      checkEnd(s);
      return s;
    }
    case 'CONSCRIPT': {
      const c = s.countries.find((x) => x.id === action.id);
      if (!c || !c.occupied || c.conscripted) return state;
      c.conscripted = true;
      c.unrest = Math.min(100, c.unrest + 20);
      adj(s, 'military', c.manpower * 0.5);
      n.manpower += c.manpower;
      adj(s, 'reputation', -8);
      adj(s, 'popularity', -1);
      addNews(s, `🪖 فرض التجنيد الإجباري في ${c.name}: انضمام ${c.manpower} ألف مجند للجيش الكويتي`, 'war');
      return s;
    }
    case 'CONFISCATE': {
      const c = s.countries.find((x) => x.id === action.id);
      if (!c || !c.occupied || c.confiscated) return state;
      c.confiscated = true;
      c.unrest = Math.min(100, c.unrest + 10);
      const ps = confiscatedPlayers(c).map((p) => ({ ...p, eligible: true, wage: Math.round(p.wage * 0.5 * 100) / 100 }));
      s.squad.push(...ps);
      adj(s, 'reputation', -6);
      const nt = Object.values(s.teams).find((t) => t.country === c.id);
      if (nt) {
        nt.penalty = (nt.penalty || 0) + 7;
        nt.rating = Math.max(35, nt.rating - 7);
      }
      addNews(s, `⚽ ضم ${ps.length} من نجوم ${c.name} إلى ${s.club.name} والمنتخب: ${ps.map((p) => p.name).join('، ')}`, 'transfer');
      return s;
    }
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
        spend(s, 200);
        adj(s, 'military', 18);
        addNews(s, 'صفقة أسلحة ضخمة تعزز الجيش الكويتي', 'war');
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
      spend(s, 25);
      adj(s, 'reputation', -2);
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
