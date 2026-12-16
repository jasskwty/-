import { Radio } from 'lucide-react';

const TYPE_COLOR = { war: 'text-red-300', econ: 'text-amber-300', club: 'text-emerald-300', national: 'text-sky-300', transfer: 'text-fuchsia-300', politics: 'text-slate-200', info: 'text-slate-300' };

export default function NewsTicker({ news }) {
  const items = news.slice(0, 12);
  return (
    <div className="flex h-9 items-stretch overflow-hidden border-b border-red-900/60 bg-gradient-to-l from-red-950/80 via-slate-950 to-slate-950">
      <div className="z-10 flex shrink-0 items-center gap-1.5 bg-red-600 px-3 text-xs font-black text-white shadow-lg">
        <Radio size={14} className="animate-pulse" />
        عاجل
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="marquee-track absolute top-0 flex h-9 items-center gap-10 pe-10" key={items[0]?.id}>
          {items.map((n) => (
            <span key={n.id} className={`text-sm font-semibold ${TYPE_COLOR[n.type] || 'text-slate-200'}`}>
              <span className="mx-3 text-red-500">◆</span>
              {n.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
