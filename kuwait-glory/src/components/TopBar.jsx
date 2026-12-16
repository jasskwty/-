import { CalendarDays, CalendarRange, Crown, FastForward, FolderOpen, Pause, Play, RotateCcw, Save, SkipForward } from 'lucide-react';
import { dateLabel, DAYS_TOTAL } from '../game/util';
import { userUpcoming } from '../game/engine';
import { teamName } from '../game/helpers';
import { useState } from 'react';
import { Btn, ConfirmDialog } from './ui';

export default function TopBar({ state, dispatch, onSave, onLoad, onQuit }) {
  const [ask, setAsk] = useState(false);
  const d = dateLabel(state.day);
  const next = userUpcoming(state, 1)[0];
  const blocked = state.pending.length > 0 || state.modals.length > 0 || state.status !== 'playing';
  const daysLeft = DAYS_TOTAL - state.day;
  const speedBtn = (sp, Icon, label) => (
    <button
      type="button"
      onClick={() => dispatch({ type: 'SPEED', speed: sp })}
      className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-black transition ${state.speed === sp ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'}`}
      title={label}
    >
      <Icon size={15} />
      {label}
    </button>
  );
  return (
    <>
    <header className="relative z-40 md:sticky md:top-0 border-b border-slate-700/60 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-3 py-2.5 md:px-5">
        <div className="flex items-center gap-2.5">
          <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 ring-2 ring-emerald-300/30">
            <Crown size={22} className="text-amber-300" />
          </div>
          <div>
            <h1 className="text-lg font-black leading-tight">
              مجد الكويت <span className="text-emerald-400">· الرئيس اللاعب</span>
            </h1>
            <p className="text-[11px] text-slate-400">
              الرئيس {state.president.name} · {state.club.name}
            </p>
          </div>
        </div>

        <div className="mx-auto flex items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-900/80 px-3 py-1.5">
          <CalendarDays size={18} className="text-sky-400" />
          <div className="text-center">
            <div className="num text-sm font-black">{d.text}</div>
            <div className="text-[10px] text-slate-400">
              السنة {d.year} · اليوم {state.day} · {daysLeft > 0 ? <>النفط ينفد بعد <span className={daysLeft < 200 ? 'font-bold text-red-400' : ''}>{daysLeft}</span> يوم</> : <span className="font-bold text-amber-400">عصر ما بعد النفط · ♾️ بلا نهاية</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-700/60 bg-slate-900 p-0.5">
            {speedBtn(0, Pause, 'إيقاف')}
            {speedBtn(1, Play, '1x')}
            {speedBtn(5, FastForward, '5x')}
          </div>
          <Btn variant="primary" size="sm" disabled={blocked} onClick={() => dispatch({ type: 'ADVANCE', mode: 'match' })} title="تقديم الوقت حتى المباراة القادمة">
            <SkipForward size={15} />
            المباراة القادمة
          </Btn>
          <Btn size="sm" disabled={blocked} onClick={() => dispatch({ type: 'ADVANCE', mode: 'week' })}>
            <CalendarRange size={15} />
            أسبوع
          </Btn>
          <Btn size="sm" disabled={blocked} onClick={() => dispatch({ type: 'ADVANCE', mode: 'month' })}>
            <CalendarDays size={15} />
            شهر
          </Btn>
          <span className="mx-1 h-6 w-px bg-slate-700" />
          <Btn size="sm" onClick={onSave} title="حفظ">
            <Save size={15} />
          </Btn>
          <Btn size="sm" onClick={onLoad} title="تحميل">
            <FolderOpen size={15} />
          </Btn>
          <Btn
            size="sm"
            variant="danger"
            title="القائمة الرئيسية"
            onClick={() => setAsk(true)}
          >
            <RotateCcw size={15} />
          </Btn>
        </div>
      </div>
      {next && (
        <div className="border-t border-slate-800 bg-slate-900/60 px-3 py-1 text-center text-[11px] text-slate-300">
          ⚽ المباراة القادمة: <b className="text-emerald-300">{teamName(state, next.h)}</b> ضد <b className="text-emerald-300">{teamName(state, next.a)}</b> · {next.comp.short} · {next.stage} ·{' '}
          <span className="text-amber-300">{next.day - state.day <= 0 ? 'اليوم' : `بعد ${next.day - state.day} يوم`}</span>
        </div>
      )}
    </header>
      {ask && <ConfirmDialog title="العودة للقائمة الرئيسية؟" text="يتم الاحتفاظ بآخر حفظ تلقائي، ويمكنك متابعته من القائمة." yes="خروج" onNo={() => setAsk(false)} onYes={() => { setAsk(false); onQuit(); }} />}
    </>
  );
}
