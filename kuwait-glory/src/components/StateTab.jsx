import { useState } from 'react';
import { Bomb, HandCoins, Megaphone, Medal, PartyPopper, Plane, Receipt, Shield, Siren, Sun, UserPlus, Zap } from 'lucide-react';
import { money } from '../game/util';
import { computeBudget } from '../game/engine';
import OppositionPanel from './OppositionPanel';
import ProjectsPanel from './ProjectsPanel';
import { Btn, ConfirmDialog, Panel } from './ui';

function BudgetRow({ label, v, neg }) {
  return (
    <div className="flex justify-between text-xs">
      <span className="text-slate-400">{label}</span>
      <span className={`num font-bold ${neg ? 'text-red-300' : 'text-emerald-300'}`}>
        {neg ? '-' : '+'}
        {money(v)}
      </span>
    </div>
  );
}

function ActionCard({ icon: Icon, title, desc, cost, onClick, disabled, color = 'text-emerald-400', note }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group flex items-start gap-3 rounded-xl border border-slate-700/60 bg-slate-900/60 p-3 text-right transition hover:border-emerald-500/50 hover:bg-slate-800/80 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-800 ring-1 ring-slate-700 group-hover:ring-emerald-500/40">
        <Icon size={18} className={color} />
      </div>
      <div className="min-w-0">
        <div className="text-sm font-extrabold">{title}</div>
        <div className="text-[11px] leading-5 text-slate-400">{desc}</div>
        <div className="mt-0.5 text-[11px] font-bold text-amber-300">{cost}</div>
        {note && <div className="text-[10px] text-red-300">{note}</div>}
      </div>
    </button>
  );
}

export default function StateTab({ state, dispatch }) {
  const [confirm, setConfirm] = useState(null);
  const n = state.nation;
  const b = computeBudget(state);
  const cd = (k) => (state.cooldowns[k] && state.day < state.cooldowns[k] ? `متاح بعد ${state.cooldowns[k] - state.day} يوم` : null);
  const act = (key) => dispatch({ type: 'STATE_ACTION', key });
  const ask = (cfg) => setConfirm(cfg);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.35fr]">
      <div className="space-y-4">
        <Panel title="الميزانية الشهرية للدولة" icon={Receipt} accent="text-amber-300" right={<span className={`num text-sm font-black ${b.net >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{b.net >= 0 ? '+' : ''}{money(b.net)} / شهر</span>}>
          <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            <BudgetRow label="صادرات النفط" v={b.oil} />
            <BudgetRow label="الجهاز الحكومي" v={b.state} neg />
            <BudgetRow label="جزية الأراضي المحتلة" v={b.tribute} />
            <BudgetRow label="الجيش والرواتب" v={b.army} neg />
            <BudgetRow label="الرياضة والرعاة" v={b.sport} />
            <BudgetRow label="رواتب لاعبي النادي" v={b.wages} neg />
            <BudgetRow label="السياحة (تتأثر بالسمعة)" v={b.tourism} />
            <BudgetRow label="صيانة المرافق" v={b.facilities} neg />
            <BudgetRow label="المشاريع والسياحة الجديدة" v={b.projects} />
            <BudgetRow label="جبهات الحرب" v={b.wars} neg />
            <BudgetRow label="تجارة الحلفاء" v={b.allies} />
            <BudgetRow label="رعايات حسابات الرئيس" v={b.social} />
            <BudgetRow label="تمويل الجماعات (سري)" v={b.funding} neg />
          </div>
          <p className="mt-3 rounded-lg bg-slate-800/60 p-2 text-[11px] leading-5 text-slate-400">
            💡 سعر النفط يرتفع كلما نضب نفط العالم، لكن احتياطي الكويت يتناقص 2.3% شهرياً. الاحتلال يضيف احتياطيات وغنائم، والمشاريع والحفلات والاستضافات تجلب دخلاً ثابتاً.
          </p>
        </Panel>

        <Panel title="قرارات رئاسية" icon={Siren} accent="text-red-400">
          <div className="grid gap-2 sm:grid-cols-2">
            <ActionCard icon={Bomb} color="text-red-400" title="صفقة أسلحة" desc="+20 قوة عسكرية" cost={money(120)} onClick={() => act('weapons')} />
            <ActionCard icon={UserPlus} color="text-red-300" title="حملة تجنيد وطنية" desc="+10 قوة عسكرية" cost={money(50)} onClick={() => act('recruit')} />
            <ActionCard icon={Medal} color="text-sky-400" title="مكافآت للجيش" desc="+10 ولاء الجيش" cost={money(120)} onClick={() => act('bonus')} />
            <ActionCard icon={Megaphone} color="text-teal-300" title="حملة علاقات عامة" desc="+6 سمعة عالمية" cost={money(80)} disabled={!!cd('pr')} note={cd('pr')} onClick={() => act('pr')} />
            <ActionCard icon={Plane} color="text-teal-300" title="مساعدات إنسانية" desc="+12 سمعة · -1 رضا" cost={money(200)} disabled={!!cd('aid')} note={cd('aid')} onClick={() => act('aid')} />
            <ActionCard icon={Sun} color="text-yellow-300" title={`محطة شمسية (${n.solar}/5)`} desc="+8 كهرباء وإبطاء تناقصها للأبد" cost={money(250 * (n.solar + 1))} disabled={n.solar >= 5} onClick={() => act('solar')} />
            <ActionCard icon={Zap} color="text-yellow-300" title="استيراد كهرباء" desc="+14 كهرباء فوراً" cost={money(140)} onClick={() => act('import')} />
            <ActionCard icon={PartyPopper} color="text-pink-400" title="مهرجانات وهدايا" desc="+8 رضا الشعب" cost={money(110)} disabled={!!cd('festival')} note={cd('festival')} onClick={() => act('festival')} />
            <ActionCard icon={HandCoins} color="text-amber-300" title="ضريبة طوارئ" desc="-9 رضا الشعب" cost={`+${money(160)}`} disabled={!!cd('tax')} note={cd('tax')} onClick={() => act('tax')} />
          </div>
          <div className="mt-4 rounded-xl border border-slate-700/60 bg-slate-900/50 p-3">
            <div className="mb-2 flex items-center justify-between text-sm font-extrabold">
              <span className="flex items-center gap-2">
                <Shield size={16} className="text-sky-400" />
                سياسة رواتب الجيش
              </span>
              <span className="text-[11px] text-slate-400">تكلفة {money(n.armyPay * 22)}/شهر · ولاء {n.armyPay * 0.55 - 0.8 >= 0 ? '+' : ''}{(n.armyPay * 0.55 - 0.8).toFixed(1)}/شهر</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {['تقشف', 'عادي', 'سخي', 'ملكي'].map((l, i) => (
                <Btn key={l} size="sm" variant={n.armyPay === i ? 'blue' : 'ghost'} onClick={() => dispatch({ type: 'ARMY_PAY', level: i })}>
                  {l}
                </Btn>
              ))}
            </div>
          </div>
          {state.sanctions.length > 0 && (
            <div className="mt-3 space-y-1">
              {state.sanctions.map((x, i) => (
                <div key={i} className="flex justify-between rounded-lg bg-red-950/40 px-3 py-1.5 text-xs text-red-200">
                  <span>⛔ عقوبات {x.name}</span>
                  <span>
                    -{Math.round(x.pct * 100)}% نفط · {x.months} أشهر
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
        <OppositionPanel state={state} dispatch={dispatch} />
      </div>

      <ProjectsPanel state={state} dispatch={dispatch} />
      {confirm && (
        <ConfirmDialog
          {...confirm}
          onNo={() => setConfirm(null)}
          onYes={() => {
            confirm.onYes();
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}
