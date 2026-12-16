import { Check, ChevronsLeft, Lock, Target } from 'lucide-react';

function Step({ done, locked, label, sub }) {
  return (
    <div className={`flex min-w-[130px] items-center gap-2 rounded-lg border px-2.5 py-1.5 ${done ? 'border-emerald-500/60 bg-emerald-500/10' : locked ? 'border-slate-700/60 bg-slate-900/50 opacity-60' : 'border-amber-500/50 bg-amber-500/10'}`}>
      <div className={`grid size-6 shrink-0 place-items-center rounded-full ${done ? 'bg-emerald-500 text-slate-950' : locked ? 'bg-slate-700 text-slate-400' : 'bg-amber-500 text-slate-950'}`}>
        {done ? <Check size={14} strokeWidth={3} /> : locked ? <Lock size={12} /> : <Target size={13} />}
      </div>
      <div className="leading-tight">
        <div className="text-xs font-extrabold">{label}</div>
        {sub && <div className="text-[10px] text-slate-400">{sub}</div>}
      </div>
    </div>
  );
}

const Arrow = () => <ChevronsLeft size={16} className="shrink-0 text-slate-600" />;

export default function Objectives({ state }) {
  const f = state.flags;
  const leagueTitles = state.trophies.filter((t) => t.name === 'الدوري الكويتي').length;
  return (
    <div className="panel flex flex-col gap-2 px-3 py-2.5 lg:flex-row lg:items-center">
      <div className="flex shrink-0 items-center gap-2 text-sm font-black text-amber-300">
        <Target size={18} /> مسار المجد
      </div>
      <div className="flex flex-1 flex-wrap items-center gap-1.5">
        <Step done={leagueTitles > 0 || f.aclWon || f.uefaUnlocked} label="الدوري الكويتي" sub="المركزان 1-2 لآسيا" />
        <Arrow />
        <Step done={f.aclWon} label="دوري أبطال آسيا" sub="شرط اليويفا ①" />
        <span className="text-xs font-black text-slate-500">+</span>
        <Step done={f.acQualified} label="تأهل كأس آسيا" sub="شرط اليويفا ②" />
        <Arrow />
        <Step done={f.uefaUnlocked} locked={!(f.aclWon && f.acQualified)} label="صفقة اليويفا" sub="دبلوماسية ومال" />
        <Arrow />
        <Step done={f.uclWon} locked={!f.uefaUnlocked} label="🏆 أبطال أوروبا" sub="الهدف الأول" />
        <span className="mx-2 hidden h-8 w-px bg-slate-700 lg:block" />
        <Step done={f.wcfNext || f.wcWon || !!state.comps.wcf} label="تصفيات المونديال" sub="السنتان 2 و4" />
        <Arrow />
        <Step done={f.wcWon} locked={!(f.wcfNext || state.comps.wcf)} label="🏆 كأس العالم" sub="الهدف الثاني" />
      </div>
    </div>
  );
}
