// بنية البطولات: دوري، مجموعات، أدوار إقصائية
export function roundRobin(teams, double = false) {
  const t = [...teams];
  if (t.length % 2) t.push(null);
  const n = t.length;
  let arr = [...t];
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) pairs.push(r % 2 === 0 ? { h: a, a: b, res: null } : { h: b, a: a, res: null });
    }
    rounds.push(pairs);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  if (double) {
    const back = rounds.map((rd) => rd.map((f) => ({ h: f.a, a: f.h, res: null })));
    return [...rounds, ...back];
  }
  return rounds;
}

const GROUP_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'];

export function makeComp({ id, name, short, kind, year, groups, double = false, groupDays, advance = 2, koRounds = [], userTeam, prize = 0, qualifier = null }) {
  return {
    id,
    name,
    short: short || name,
    kind,
    year,
    userTeam,
    prize,
    groups: groups.map((teams, i) => ({ name: groups.length > 1 ? `المجموعة ${GROUP_LETTERS[i]}` : 'الترتيب', teams: [...teams], fixtures: roundRobin(teams, double) })),
    groupDays,
    md: 0,
    advance,
    koRounds, // [{name, day}]
    koIndex: 0,
    ko: [], // [[{h,a,res}]]
    stage: qualifier ? 'qual' : 'group',
    qualifier, // {day, h, a, res}
    winner: null,
    userOut: false,
    finalPos: null,
  };
}

export function computeTable(group) {
  const rows = {};
  group.teams.forEach((t) => (rows[t] = { id: t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
  group.fixtures.forEach((md) =>
    md.forEach((f) => {
      if (!f.res || !rows[f.h] || !rows[f.a]) return;
      const h = rows[f.h];
      const a = rows[f.a];
      h.p++;
      a.p++;
      h.gf += f.res.hg;
      h.ga += f.res.ag;
      a.gf += f.res.ag;
      a.ga += f.res.hg;
      if (f.res.hg > f.res.ag) {
        h.w++;
        a.l++;
        h.pts += 3;
      } else if (f.res.hg < f.res.ag) {
        a.w++;
        h.l++;
        a.pts += 3;
      } else {
        h.d++;
        a.d++;
        h.pts++;
        a.pts++;
      }
    })
  );
  return Object.values(rows).sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || (x.id < y.id ? -1 : 1));
}

export function groupStageComplete(comp) {
  return comp.md >= comp.groupDays.length && comp.groups.every((g) => g.fixtures.every((md) => md.every((f) => f.res)));
}

export function firstKOTies(comp) {
  const tables = comp.groups.map(computeTable);
  const ties = [];
  if (tables.length === 1) {
    const t = tables[0];
    const n = comp.advance;
    for (let i = 0; i < n / 2; i++) ties.push({ h: t[i].id, a: t[n - 1 - i].id, res: null });
    return ties;
  }
  for (let i = 0; i < tables.length; i += 2) {
    const A = tables[i];
    const B = tables[i + 1];
    ties.push({ h: A[0].id, a: B[1].id, res: null });
    ties.push({ h: B[0].id, a: A[1].id, res: null });
  }
  return ties;
}

export function tieWinner(tie) {
  const r = tie.res;
  if (!r) return null;
  if (r.hg > r.ag) return tie.h;
  if (r.ag > r.hg) return tie.a;
  if (r.pens) return r.pens.h > r.pens.a ? tie.h : tie.a;
  return tie.h;
}

export function nextKOTies(prevTies) {
  const winners = prevTies.map(tieWinner);
  const ties = [];
  for (let i = 0; i < winners.length; i += 2) ties.push({ h: winners[i], a: winners[i + 1], res: null });
  return ties;
}

export function teamInComp(comp, id) {
  return comp.groups.some((g) => g.teams.includes(id)) || (comp.qualifier && (comp.qualifier.h === id || comp.qualifier.a === id));
}

// كل المباريات القادمة لفريق معين في بطولة
export function upcomingFor(comp, teamId, yearStartDay) {
  const out = [];
  if (comp.stage === 'done' || comp.userOut) return out;
  if (comp.stage === 'qual' && comp.qualifier && !comp.qualifier.res) {
    out.push({ day: yearStartDay + comp.qualifier.day, comp, h: comp.qualifier.h, a: comp.qualifier.a, stage: 'الملحق التأهيلي' });
  }
  if (comp.stage === 'group' || comp.stage === 'qual') {
    comp.groups.forEach((g) => {
      if (!g.teams.includes(teamId)) return;
      g.fixtures.forEach((md, i) => {
        md.forEach((f) => {
          if (!f.res && (f.h === teamId || f.a === teamId)) out.push({ day: yearStartDay + comp.groupDays[i], comp, h: f.h, a: f.a, stage: comp.groups.length > 1 ? `دور المجموعات - الجولة ${i + 1}` : `الجولة ${i + 1}` });
        });
      });
    });
  }
  if (comp.stage === 'ko') {
    const ties = comp.ko[comp.koIndex] || [];
    ties.forEach((t) => {
      if (!t.res && (t.h === teamId || t.a === teamId)) out.push({ day: yearStartDay + comp.koRounds[comp.koIndex].day, comp, h: t.h, a: t.a, stage: comp.koRounds[comp.koIndex].name });
    });
  }
  return out;
}
