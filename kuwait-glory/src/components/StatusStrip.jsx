import { Droplet, Fuel, Globe, HeartHandshake, Landmark, Megaphone, Shield, Swords, Users, Zap } from 'lucide-react';
import { money } from '../game/util';
import { computeBudget } from '../game/engine';
import { Bar, levelColor, levelText } from './ui';

function Kpi({ icon: Icon, label, value, pct, color, warn, sub, invert }) {
  const good = invert ? 100 - pct : pct;
  return (
    <div className={`panel relative px-3 py-2.5 ${warn ? 'ring-1 ring-red-500/60 pulse-red' : ''}`}>
      <div className="mb-1 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
          <Icon size={14} className={color || 'text-slate-300'} />
          {label}
        </span>
        <span className={`num text-sm font-black ${pct !== undefined ? levelText(good) : 'text-slate-100'}`}>{value}</span>
      </div>
      {pct !== undefined ? <Bar value={pct} color={levelColor(good)} h="h-1.5" /> : <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}

export default function StatusStrip({ state }) {
  const n = state.nation;
  const b = computeBudget(state);
  const w = state.worldOil;
  return (
    <div className="space-y-3">
      <div className="panel scan relative overflow-hidden px-4 py-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black">
            <Globe size={18} className="text-red-400" />
            العد التنازلي لنضوب نفط العالم
            <span className="rounded bg-red-500/20 px-2 py-0.5 text-[11px] text-red-300">سعر البرميل ×{b.priceMult.toFixed(2)}</span>
          </div>
          <div className="num text-2xl font-black text-red-400">{w.toFixed(1)}%</div>
        </div>
        <div className="relative h-4 overflow-hidden rounded-full bg-slate-800 ring-1 ring-slate-700">
          <div className="h-full rounded-full bg-gradient-to-l from-amber-400 via-orange-500 to-red-600 transition-all duration-500" style={{ width: `${w}%` }} />
          {[20, 40, 60, 80].map((y) => (
            <span key={y} className="absolute top-0 h-full w-px bg-slate-950/70" style={{ right: `${y}%` }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-slate-500">
          <span>بداية 2030 · 100%</span>
          <span>نهاية 2034 · انهيار عالمي شامل</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-10">
        <Kpi icon={Landmark} label="الخزينة" value={money(n.treasury)} color="text-amber-300" warn={n.treasury < 0} sub={`صافي شهري ${b.net >= 0 ? '+' : ''}${money(b.net)}`} />
        <Kpi icon={Fuel} label="نفط الكويت" value={`${Math.round(n.kuwaitOil)}%`} pct={n.kuwaitOil} color="text-amber-400" warn={n.kuwaitOil < 15} />
        <Kpi icon={Zap} label="الكهرباء" value={`${Math.round(n.electricity)}%`} pct={n.electricity} color="text-yellow-300" warn={n.electricity < 25} />
        <Kpi icon={HeartHandshake} label="رضا الشعب" value={`${Math.round(n.popularity)}%`} pct={n.popularity} color="text-pink-400" warn={n.popularity < 20} />
        <Kpi icon={Shield} label="ولاء الجيش" value={`${Math.round(n.loyalty)}%`} pct={n.loyalty} color="text-sky-400" warn={n.loyalty < 20} />
        <Kpi icon={Globe} label="السمعة العالمية" value={`${Math.round(n.reputation)}%`} pct={n.reputation} color="text-teal-300" />
        <Kpi icon={Swords} label="القوة العسكرية" value={Math.round(n.military)} color="text-red-400" sub="تحدد فرص الغزو" />
        <Kpi icon={Megaphone} label="قوة المعارضة" value={`${Math.round(state.opposition.power)}%`} pct={state.opposition.power} invert color="text-orange-400" warn={state.opposition.power >= 75} />
        <Kpi icon={Users} label="القوة البشرية" value={`${n.manpower} ألف`} color="text-violet-300" sub="جنود ومجندون" />
        <Kpi icon={Droplet} label="دخل النفط الشهري" value={money(b.oil)} color="text-orange-300" sub={b.sanctionPct > 0 ? `عقوبات -${Math.round(b.sanctionPct * 100)}%` : 'بلا عقوبات'} />
      </div>
    </div>
  );
}
