import { useState } from 'react';
import { Briefcase, Eye, Lock, Skull, Megaphone } from 'lucide-react';
import { money } from '../game/util';
import { activeLeaders, bribeCost, exposureChance } from '../game/opposition';
import { Badge, Bar, Btn, ConfirmDialog, Panel } from './ui';

const STATUS = { bought: ['اشتُري ولاؤه', 'bg-amber-700/40 text-amber-100'], jailed: ['في السجن', 'bg-sky-800/50 text-sky-100'], dead: ['توفي في "حادث"', 'bg-slate-700 text-slate-300'] };

export default function OppositionPanel({ state, dispatch }) {
  const [ask, setAsk] = useState(null);
  const o = state.opposition;
  const active = activeLeaders(state);
  const gone = o.leaders.filter((l) => l.status !== 'active').slice(-4);
  const risk = Math.round(exposureChance(state) * 100);
  const act = (l, kind) => dispatch({ type: 'OPPOSITION', id: l.id, kind });
  return (
    <Panel title="المعارضة الداخلية" icon={Megaphone} accent="text-orange-400" right={<span className={`num text-sm font-black ${o.power >= 70 ? 'text-red-400' : o.power >= 45 ? 'text-amber-400' : 'text-emerald-400'}`}>{Math.round(o.power)}%</span>}>
      <div className="mb-3 space-y-2 text-xs">
        <div>
          <div className="mb-1 flex justify-between text-slate-400">
            <span>قوة المعارضة (100% = ثورة تطيح بك)</span>
          </div>
          <Bar value={o.power} color={o.power >= 70 ? 'bg-red-500' : o.power >= 45 ? 'bg-amber-500' : 'bg-emerald-500'} />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-slate-400">
            <span>الخوف في الشارع (يكبح المعارضة ويدفع اللاعبين لقبول التجنيس)</span>
            <span className="num">{Math.round(state.fear)}%</span>
          </div>
          <Bar value={state.fear} color="bg-violet-500" h="h-1.5" />
        </div>
        <p className="leading-5 text-slate-400">تنمو المعارضة مع تراجع رضا الشعب والحروب والتجنيد والعجز المالي، وتسحب من الرضا كل شهر. القادة العسكريون منهم يضعفون ولاء الجيش.</p>
      </div>
      <div className="space-y-2">
        {active.length === 0 && <p className="text-sm text-slate-400">لا يوجد قادة معارضون نشطون حالياً.</p>}
        {active.map((l) => (
          <div key={l.id} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-black">
                  {l.name} {l.army && <Badge color="bg-sky-800/50 text-sky-100">نفوذ في الجيش</Badge>}
                </div>
                <div className="text-[11px] text-slate-400">{l.title}</div>
              </div>
              <span className="num text-xs font-black text-orange-300">نفوذ {l.influence}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Btn size="sm" variant="warn" disabled={state.nation.treasury < bribeCost(l)} onClick={() => act(l, 'bribe')}>
                <Briefcase size={13} /> شراء ولائه ({money(bribeCost(l))})
              </Btn>
              <Btn size="sm" variant="blue" disabled={state.nation.loyalty < 40} title={state.nation.loyalty < 40 ? 'الجيش لا يطيعك بما يكفي (ولاء أقل من 40%)' : '-6 سمعة · -4 رضا'} onClick={() => act(l, 'arrest')}>
                <Lock size={13} /> اعتقال
              </Btn>
              <Btn
                size="sm"
                variant="danger"
                onClick={() =>
                  setAsk({
                    title: `اغتيال ${l.name}؟`,
                    text: `ستنخفض قوة المعارضة ${Math.round(l.influence * 0.8)} نقطة ويرتفع الخوف 15، مقابل -8 سمعة.\n\nخطر انكشاف العملية: ${risk}%\nإن انكشفت: -15 سمعة، -10 رضا، +18 معارضة، وعقوبات من دولتين.\nكل اغتيال يرفع خطر الانكشاف في المرات القادمة.`,
                    yes: 'نفّذ',
                    onYes: () => act(l, 'kill'),
                  })
                }
              >
                <Skull size={13} /> اغتيال
              </Btn>
            </div>
          </div>
        ))}
        {gone.map((l) => (
          <div key={l.id} className="flex items-center justify-between rounded-lg bg-slate-900/40 px-3 py-1.5 text-xs text-slate-400">
            <span>{l.name}</span>
            <Badge color={STATUS[l.status][1]}>{STATUS[l.status][0]}</Badge>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
        <Eye size={12} /> عمليات الاغتيال السابقة: {o.assassinations} · خطر الانكشاف الحالي {risk}%
      </p>
      {ask && (
        <ConfirmDialog
          {...ask}
          onNo={() => setAsk(null)}
          onYes={() => {
            ask.onYes();
            setAsk(null);
          }}
        />
      )}
    </Panel>
  );
}
