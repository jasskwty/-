import { Crown, Gavel, Landmark, Map, ScrollText } from 'lucide-react';
import { money } from '../game/util';
import { LAWS, SYSTEMS, VASSAL, changeCost, govOf, vassalCount } from '../game/gov';
import { Badge, Bar, Btn, Panel } from './ui';

export default function GovTab({ state, dispatch }) {
  const g = state.gov;
  if (!g) return null;
  const S = govOf(state);
  const go = (kind, extra) => dispatch({ type: 'GOV', kind, ...extra });
  const cool = Math.max(0, 180 - (state.day - g.changed));
  const occ = state.countries.filter((c) => c.occupied);
  const t = state.nation.treasury;

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel title="نظام الحكم" icon={Crown} accent="text-amber-300" right={<Badge>{S.state}</Badge>}>
          <p className="mb-2 text-xs text-slate-400">
            لقبك: <b className="text-amber-200">{S.title}</b> · {cool > 0 ? `تقدر تغير النظام بعد ${cool} يوم` : 'تقدر تغير النظام الحين'}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(SYSTEMS).map(([k, X]) => {
              const cur = g.system === k;
              const locked = X.need && vassalCount(state) < X.need;
              return (
                <div key={k} className={`rounded-xl p-2.5 ${cur ? 'bg-amber-900/40 ring-1 ring-amber-400' : 'bg-slate-900/70'}`}>
                  <div className="font-bold text-slate-100">{X.name} <span className="text-[11px] text-slate-400">({X.title})</span></div>
                  <div className="text-[11px] leading-5 text-slate-400">{X.desc}{X.elections ? ' · 🗳️ انتخابات' : ''}{X.parl ? ' · 🏛️ برلمان' : ''}</div>
                  {!cur && (
                    <Btn size="sm" className="mt-1.5" disabled={cool > 0 || locked || t < changeCost(k)} onClick={() => go('system', { id: k })}>
                      {locked ? `تحتاج ${X.need} دول` : `حوّل (${money(changeCost(k))})`}
                    </Btn>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="البرلمان والانتخابات" icon={Gavel} accent="text-cyan-300">
          {S.parl ? (
            <>
              <div className="text-xs text-slate-400">النواب الموالين لك: <b className="num text-slate-100">{Math.round(g.parl)}%</b> (يحددون فرصة تمرير القوانين)</div>
              <Bar value={g.parl} color="bg-cyan-500" h="h-2" />
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Btn size="sm" disabled={t < 40} onClick={() => go('parl', { id: 'buy' })}>شراء نواب ({money(40)}) +8%</Btn>
                <Btn size="sm" variant="ghost" onClick={() => go('parl', { id: 'dissolve' })}>حل البرلمان (-5 سمعة)</Btn>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-400">ما في برلمان بنظامك: القوانين تصدر بمرسوم مباشر وتنجح دايماً.</p>
          )}
          <div className="mt-3 text-xs text-slate-400">
            {S.elections ? (
              <>🗳️ الانتخابات الجاية بعد <b className="num text-slate-100">{Math.max(0, g.nextElection - state.day)}</b> يوم · تقدر تفوز نزيه أو تسوي حملة أو <b className="text-red-300">تزوّر</b>.</>
            ) : (
              <>نظامك ما فيه انتخابات رئاسية.</>
            )}
            <div className="mt-1">انتخابات صارت: {g.elections} · مزوّرة: {g.rigged} · انكشف التزوير: {g.exposedRig}</div>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title="القوانين والدستور" icon={ScrollText} accent="text-emerald-300">
          <p className="mb-2 text-[11px] text-slate-500">{S.parl ? 'كل قانون يروح للتصويت بالبرلمان (5M).' : 'مراسيم فورية.'} التأثير شهري.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(LAWS).map(([k, L]) => {
              const on = !!g.laws[k];
              return (
                <div key={k} className={`rounded-xl p-2.5 ${on ? 'bg-emerald-900/40 ring-1 ring-emerald-500' : 'bg-slate-900/70'}`}>
                  <div className="font-bold text-slate-100">{L.name}</div>
                  <div className="text-[11px] text-slate-400">{L.desc}</div>
                  <Btn size="sm" className="mt-1.5" variant={on ? 'ghost' : 'blue'} onClick={() => go('law', { id: k })}>
                    {on ? 'إلغاء' : 'تطبيق'}
                  </Btn>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="حكم الدول التابعة" icon={Map} accent="text-rose-300">
          {occ.length === 0 ? (
            <p className="text-xs text-slate-400">ما عندك دول محتلة أو منضمة. احتل دولة من «الحرب والعالم» وتقرر هنا شكل حكمها.</p>
          ) : (
            <div className="space-y-2">
              {occ.map((c) => (
                <div key={c.id} className="rounded-xl bg-slate-900/70 p-2.5">
                  <div className="flex items-center justify-between text-sm">
                    <b className="text-slate-100">{c.name}</b>
                    <span className="text-[11px] text-slate-400">اضطراب <span className="num">{Math.round(c.unrest)}%</span></span>
                  </div>
                  <select
                    className="mt-1.5 w-full rounded-lg bg-slate-800 p-1.5 text-xs text-slate-100"
                    value={g.vassals[c.id] || ''}
                    onChange={(e) => e.target.value && go('vassal', { cid: c.id, id: e.target.value })}
                  >
                    <option value="">— اختر شكل الحكم —</option>
                    {Object.entries(VASSAL).map(([k, V]) => (
                      <option key={k} value={k}>{V.name} · {V.desc}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="ملاحظة" icon={Landmark} accent="text-slate-300">
          <p className="text-[11px] leading-5 text-slate-400">الإمبراطورية تفتح بعد 10 دول. الحكم العسكري يقوي الجيش بس يكرهك العالم. التزوير يتراكم: كل ما زورت أكثر، زاد خطر الفضيحة.</p>
        </Panel>
      </div>
    </div>
  );
}
