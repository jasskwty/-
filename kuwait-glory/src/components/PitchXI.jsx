// عرض التشكيلة على ملعب مصغر
export default function PitchXI({ xi }) {
  const rows = { GK: [], DF: [], MF: [], FW: [] };
  xi.forEach((p) => rows[p.slot]?.push(p));
  const yPos = { FW: 14, MF: 40, DF: 66, GK: 88 };
  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-emerald-900/60 bg-gradient-to-b from-emerald-800 to-emerald-900">
      <svg viewBox="0 0 75 100" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        {Array.from({ length: 8 }).map((_, i) => (
          <rect key={i} x="0" y={i * 12.5} width="75" height="6.25" fill="#ffffff" opacity="0.03" />
        ))}
        <rect x="3" y="3" width="69" height="94" fill="none" stroke="#d1fae5" strokeOpacity=".4" strokeWidth=".5" />
        <line x1="3" y1="50" x2="72" y2="50" stroke="#d1fae5" strokeOpacity=".4" strokeWidth=".5" />
        <circle cx="37.5" cy="50" r="8" fill="none" stroke="#d1fae5" strokeOpacity=".4" strokeWidth=".5" />
        <rect x="20" y="3" width="35" height="13" fill="none" stroke="#d1fae5" strokeOpacity=".4" strokeWidth=".5" />
        <rect x="20" y="84" width="35" height="13" fill="none" stroke="#d1fae5" strokeOpacity=".4" strokeWidth=".5" />
      </svg>
      {Object.entries(rows).map(([slot, ps]) =>
        ps.map((p, i) => {
          const x = ((i + 1) / (ps.length + 1)) * 100;
          return (
            <div key={p.id} className="absolute flex w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: `${x}%`, top: `${yPos[slot]}%` }}>
              <div className={`grid size-8 place-items-center rounded-full text-[11px] font-black shadow-lg ring-2 ${p.isPresident ? 'bg-amber-400 text-slate-950 ring-amber-200' : p.eff < p.rating ? 'bg-red-600 text-white ring-red-300' : 'bg-slate-950 text-white ring-emerald-300/60'}`}>
                {p.isPresident ? '👑' : Math.round(p.eff)}
              </div>
              <div className="mt-0.5 max-w-full truncate rounded bg-black/50 px-1 text-[9px] font-bold text-white">{p.name.split(' ').slice(-1)[0]}</div>
            </div>
          );
        })
      )}
    </div>
  );
}
