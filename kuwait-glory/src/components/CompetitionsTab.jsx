import { useState } from 'react';
import { Award, CalendarClock, History, ListOrdered, Trophy } from 'lucide-react';
import { computeTable, tieWinner } from '../game/competitions';
import { userUpcoming } from '../game/engine';
import { teamName } from '../game/helpers';
import { dateLabel } from '../game/util';
import { Badge, Panel } from './ui';

function Table({ state, group, comp }) {
  const rows = computeTable(group);
  const adv = comp.koRounds.length ? comp.advance : comp.id === 'league' ? 2 : comp.advance;
  return (
    <div className="overflow-hidden rounded-lg border border-slate-700/60">
      {comp.groups.length > 1 && <div className="bg-slate-800/80 px-2 py-1 text-xs font-black">{group.name}</div>}
      <table className="w-full text-xs">
        <thead className="bg-slate-900 text-slate-400">
          <tr>
            <th className="p-1 text-right">#</th>
            <th className="p-1 text-right">الفريق</th>
            <th className="p-1">لعب</th>
            <th className="p-1">ف</th>
            <th className="p-1">ت</th>
            <th className="p-1">خ</th>
            <th className="p-1">الفارق</th>
            <th className="p-1">نقاط</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const user = r.id === comp.userTeam;
            return (
              <tr key={r.id} className={`border-t border-slate-800 ${user ? 'bg-emerald-500/15 font-black text-emerald-200' : ''}`}>
                <td className="p-1">
                  <span className={`inline-block w-4 text-center ${i < adv ? 'text-emerald-400' : 'text-slate-500'}`}>{i + 1}</span>
                </td>
                <td className="p-1">{teamName(state, r.id)}</td>
                <td className="num p-1 text-center">{r.p}</td>
                <td className="num p-1 text-center">{r.w}</td>
                <td className="num p-1 text-center">{r.d}</td>
                <td className="num p-1 text-center">{r.l}</td>
                <td className="num p-1 text-center">{r.gf - r.ga}</td>
                <td className="num p-1 text-center font-black">{r.pts}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function KO({ state, comp }) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {comp.koRounds.map((r, i) => {
        const ties = comp.ko[i];
        return (
          <div key={r.name} className="min-w-[190px] flex-1">
            <div className="mb-1.5 text-center text-xs font-black text-amber-300">{r.name}</div>
            <div className="flex flex-col justify-around gap-2">
              {(ties || []).map((t, ti) => {
                const w = tieWinner(t);
                const row = (id, g) => (
                  <div className={`flex justify-between px-2 py-1 ${id === comp.userTeam ? 'text-emerald-300' : ''} ${t.res && w !== id ? 'opacity-50' : 'font-bold'}`}>
                    <span className="truncate">{teamName(state, id)}</span>
                    <span className="num">{g}</span>
                  </div>
                );
                return (
                  <div key={ti} className="overflow-hidden rounded-lg border border-slate-700/60 bg-slate-900/70 text-xs">
                    {row(t.h, t.res ? `${t.res.hg}${t.res.pens ? ` (${t.res.pens.h})` : ''}` : '-')}
                    <div className="h-px bg-slate-800" />
                    {row(t.a, t.res ? `${t.res.ag}${t.res.pens ? ` (${t.res.pens.a})` : ''}` : '-')}
                  </div>
                );
              })}
              {!ties && <div className="rounded-lg border border-dashed border-slate-700 p-3 text-center text-[11px] text-slate-500">لم يتحدد بعد</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CompCard({ state, comp }) {
  const [showAll, setShowAll] = useState(false);
  const userGroup = comp.groups.findIndex((g) => g.teams.includes(comp.userTeam));
  const groups = showAll ? comp.groups : comp.groups.filter((_, i) => i === (userGroup >= 0 ? userGroup : 0));
  const status =
    comp.stage === 'done' ? (
      <Badge color={comp.winner === comp.userTeam ? 'bg-amber-500 text-slate-950' : 'bg-slate-700'}>{comp.winner === comp.userTeam ? '🏆 بطل!' : `البطل: ${teamName(state, comp.winner)}`}</Badge>
    ) : comp.userOut ? (
      <Badge color="bg-red-700/50 text-red-100">خرج</Badge>
    ) : comp.stage === 'qual' ? (
      <Badge color="bg-sky-700/50">الملحق</Badge>
    ) : comp.stage === 'ko' ? (
      <Badge color="bg-amber-600/40 text-amber-100">{comp.koRounds[comp.koIndex].name}</Badge>
    ) : (
      <Badge color="bg-emerald-700/40">الجولة {comp.md}/{comp.groupDays.length}</Badge>
    );
  return (
    <Panel title={comp.name} icon={Trophy} accent={comp.kind === 'club' ? 'text-emerald-400' : 'text-sky-400'} right={status}>
      {comp.qualifier && (
        <div className="mb-3 rounded-lg bg-slate-800/60 p-2 text-xs">
          الملحق التأهيلي: <b>{teamName(state, comp.qualifier.h)}</b> ضد <b>{teamName(state, comp.qualifier.a)}</b> {comp.qualifier.res ? `· ${comp.qualifier.res.hg}-${comp.qualifier.res.ag}${comp.qualifier.res.pens ? ` (ترجيح ${comp.qualifier.res.pens.h}-${comp.qualifier.res.pens.a})` : ''}` : '· لم تُلعب'}
        </div>
      )}
      <div className={`grid gap-3 ${showAll ? 'md:grid-cols-2 2xl:grid-cols-4' : ''}`}>
        {groups.map((g) => (
          <Table key={g.name} state={state} group={g} comp={comp} />
        ))}
      </div>
      {comp.groups.length > 1 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 text-xs font-bold text-sky-400 hover:underline">
          {showAll ? 'إظهار مجموعتي فقط' : `عرض كل المجموعات (${comp.groups.length})`}
        </button>
      )}
      {comp.koRounds.length > 0 && (
        <div className="mt-4">
          <KO state={state} comp={comp} />
        </div>
      )}
    </Panel>
  );
}

export default function CompetitionsTab({ state }) {
  const up = userUpcoming(state, 10);
  const comps = Object.values(state.comps);
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        {comps.map((c) => (
          <CompCard key={c.id} state={state} comp={c} />
        ))}
      </div>
      <div className="space-y-4">
        <Panel title="المباريات القادمة" icon={CalendarClock}>
          {up.length === 0 && <p className="text-sm text-slate-400">لا مباريات مجدولة حالياً.</p>}
          <div className="space-y-1.5">
            {up.map((m, i) => (
              <div key={i} className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-2 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>{m.comp.short}</span>
                  <span>{dateLabel(m.day).text} · {m.day - state.day <= 0 ? 'اليوم' : `بعد ${m.day - state.day} يوم`}</span>
                </div>
                <div className="font-bold">
                  {teamName(state, m.h)} <span className="text-slate-500">ضد</span> {teamName(state, m.a)}
                </div>
                <div className="text-[10px] text-slate-500">{m.stage}</div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="آخر النتائج" icon={ListOrdered}>
          {state.recent.length === 0 && <p className="text-sm text-slate-400">لم تُلعب مباريات بعد.</p>}
          <div className="space-y-1">
            {state.recent.slice(0, 12).map((r, i) => (
              <div key={i} className="flex items-center justify-between rounded-md bg-slate-900/60 px-2 py-1.5 text-xs">
                <span className={`grid size-5 place-items-center rounded text-[10px] font-black ${r.outcome === 'W' ? 'bg-emerald-600' : r.outcome === 'L' ? 'bg-red-600' : 'bg-slate-600'}`}>{r.outcome === 'W' ? 'ف' : r.outcome === 'L' ? 'خ' : 'ت'}</span>
                <span className="flex-1 truncate px-2">
                  {r.kind === 'nation' ? '🇰🇼' : '🏟️'} ضد {r.opp}
                </span>
                <span className="num flex gap-0.5 font-black">
                  <span>{r.ug}</span>-<span>{r.og}</span>
                </span>
                <span className="ms-2 w-20 truncate text-[10px] text-slate-500">{r.comp}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="خزانة الألقاب" icon={Award} accent="text-amber-300">
          {state.trophies.length === 0 ? (
            <p className="text-sm text-slate-400">الخزانة فارغة... حتى الآن.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {state.trophies.map((t, i) => (
                <div key={i} className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-center">
                  <div className="text-2xl">🏆</div>
                  <div className="text-xs font-black text-amber-200">{t.name}</div>
                  <div className="text-[10px] text-slate-400">{t.year}</div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 text-[11px] text-slate-400">
            السجل: {state.stats.wins} فوز · {state.stats.draws} تعادل · {state.stats.losses} خسارة
          </div>
        </Panel>
        {state.history.length > 0 && (
          <Panel title="أرشيف المواسم" icon={History}>
            <div className="space-y-2 text-xs">
              {state.history.map((h) => (
                <div key={h.year}>
                  <div className="font-black text-slate-300">موسم {2029 + h.year}</div>
                  {h.comps.map((c, i) => (
                    <div key={i} className="flex justify-between text-slate-400">
                      <span>{c.name}</span>
                      <span>
                        {c.winner}
                        {c.userPos ? ` · مركزنا ${c.userPos}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
