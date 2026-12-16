import { Flag, ScrollText, Shield, Users } from 'lucide-react';
import { money } from '../game/util';
import { FORMATIONS, POS_AR, TACTICS } from '../game/data';
import { isEligible, nationalPlayers, nationalSquad, nationalStrength } from '../game/match';
import { teamName } from '../game/helpers';
import { naturalizeChance } from '../game/opposition';
import { Badge, Bar, Btn, Panel, RatingPill } from './ui';
import PitchXI from './PitchXI';

const SRC = (p) => {
  if (p.isPresident) return ['الرئيس', 'bg-amber-600/40 text-amber-100'];
  if (p.origin === 'conscript') return ['مُصادَر', 'bg-red-700/40 text-red-200'];
  if (p.origin === 'naturalized' || (!p.kuwaiti && p.eligible)) return ['مجنّس', 'bg-sky-700/40 text-sky-200'];
  if (p.origin === 'domestic') return ['الدوري المحلي', 'bg-slate-700 text-slate-200'];
  return ['النادي', 'bg-emerald-700/40 text-emerald-200'];
};

export default function NationalTab({ state, dispatch }) {
  const { xi, bench } = nationalSquad(state);
  const str = nationalStrength(state);
  const pool = nationalPlayers(state);
  const foreign = state.squad.filter((p) => !isEligible(p)).sort((a, b) => b.rating - a.rating);
  const natComps = Object.values(state.comps).filter((c) => c.kind === 'nation');
  const counts = {
    club: pool.filter((p) => !p.isPresident && state.squad.includes(p)).length,
    domestic: state.natPool.length,
    nat: pool.filter((p) => !p.kuwaiti && p.eligible).length,
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <div className="space-y-4">
        <Panel title="منتخب الكويت الوطني" icon={Flag} right={<span className="text-xs">القوة: <b className="text-emerald-400">{str}</b></span>}>
          <button
            onClick={() => dispatch({ type: 'AUTO_NATIONAL' })}
            className={`mb-3 w-full rounded-lg border px-3 py-2 text-sm font-bold ${state.autoNational ? 'border-slate-600 bg-slate-800 text-slate-300' : 'border-emerald-500 bg-emerald-900/40 text-emerald-300'}`}
          >
            {state.autoNational ? '🎟️ حضور مباريات المنتخب: مطفّى (تُلعب تلقائياً) — اضغط للتشغيل' : '🎟️ حضور مباريات المنتخب: شغّال — اضغط للإطفاء'}
          </button>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <select value={state.national.formation} onChange={(e) => dispatch({ type: 'FORMATION', team: 'national', value: e.target.value })} className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm font-bold">
              {Object.keys(FORMATIONS).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select value={state.national.tactic} onChange={(e) => dispatch({ type: 'TACTIC', team: 'national', value: e.target.value })} className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm font-bold">
              {Object.entries(TACTICS).map(([k, t]) => (
                <option key={k} value={k}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <PitchXI xi={xi} />
          <div className="mt-3 rounded-lg bg-slate-800/60 p-2 text-xs">
            معنويات المنتخب
            <Bar value={state.national.morale} color="bg-pink-500" className="mt-1" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-lg bg-slate-800/60 p-2">
              من النادي<div className="num text-base font-black text-emerald-300">{counts.club}</div>
            </div>
            <div className="rounded-lg bg-slate-800/60 p-2">
              الدوري المحلي<div className="num text-base font-black">{counts.domestic}</div>
            </div>
            <div className="rounded-lg bg-slate-800/60 p-2">
              مجنّسون/مُصادرون<div className="num text-base font-black text-sky-300">{counts.nat}</div>
            </div>
          </div>
        </Panel>
        <Panel title="بطولات المنتخب هذا العام" icon={Shield}>
          {natComps.length === 0 && <p className="text-sm text-slate-400">لا توجد بطولات رسمية للمنتخب هذا العام.</p>}
          <div className="space-y-2">
            {natComps.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-2.5 text-sm">
                <div className="font-black">{c.name}</div>
                <div className="text-[11px] text-slate-400">
                  {c.stage === 'done' ? `انتهت · البطل: ${teamName(state, c.winner)}` : c.userOut ? 'خرج المنتخب' : c.stage === 'ko' ? c.koRounds[c.koIndex].name : `دور المجموعات · الجولة ${c.md}/${c.groupDays.length}`}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-400">التقويم: تصفيات كأس آسيا (س1، س3) · نهائيات كأس آسيا (س2، س4) · تصفيات المونديال (س2، س4) · كأس العالم (س3، س5)</p>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title={`القائمة المستدعاة (${xi.length + bench.length} لاعباً)`} icon={Users}>
          <div className="grid gap-x-6 md:grid-cols-2">
            {[...xi.map((p) => ({ ...p, starter: true })), ...bench].map((p) => {
              const [l, c] = SRC(p);
              return (
                <div key={p.id} className="flex items-center justify-between border-b border-slate-800 py-1.5 text-sm">
                  <div className="flex items-center gap-2">
                    <RatingPill r={p.rating} />
                    <div>
                      <div className={`font-bold ${p.isPresident ? 'text-amber-300' : ''}`}>
                        {p.starter && '⭐ '}
                        {p.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {POS_AR[p.pos]} · {p.age} سنة
                      </div>
                    </div>
                  </div>
                  <Badge color={c}>{l}</Badge>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel title="مراسيم التجنيس" icon={ScrollText} accent="text-sky-400">
          <p className="mb-3 text-[11px] leading-5 text-slate-400">
            يمكن للرئيس إصدار مرسوم بتجنيس أي لاعب أجنبي في النادي ليصبح مؤهلاً لتمثيل منتخب الكويت. اللاعبون المصادَرون من الدول المحتلة مؤهلون تلقائياً. التكلفة {money(25)} و-2 سمعة لكل مرسوم. النجوم الكبار قد يرفضون، والرفض يفتح خيارات أقسى.
          </p>
          {foreign.length === 0 ? (
            <p className="text-sm text-slate-400">لا يوجد لاعبون أجانب غير مجنسين في النادي.</p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {foreign.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-700/60 bg-slate-900/60 p-2">
                  <div className="flex items-center gap-2">
                    <RatingPill r={p.rating} />
                    <div>
                      <div className="text-sm font-bold">{p.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {POS_AR[p.pos]} · {p.nation}
                      </div>
                    </div>
                  </div>
                  <Btn size="sm" variant="blue" disabled={state.nation.treasury < 25 || p.refusedUntil > state.day} onClick={() => dispatch({ type: 'NATURALIZE', id: p.id })}>
                    <Flag size={12} /> {p.refusedUntil > state.day ? `رفض · ${p.refusedUntil - state.day} يوم` : `تجنيس · قبول ${Math.round(naturalizeChance(state, p) * 100)}%`}
                  </Btn>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
