export function Panel({ title, icon: Icon, right, children, className = '', accent = 'text-emerald-400' }) {
  return (
    <section className={`panel relative ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-slate-700/50 px-4 py-2.5">
          <h3 className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-slate-100">
            {Icon && <Icon size={16} className={accent} />}
            {title}
          </h3>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Bar({ value, max = 100, color = 'bg-emerald-500', h = 'h-2', bg = 'bg-slate-800', className = '' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`w-full overflow-hidden rounded-full ${bg} ${h} ${className}`}>
      <div className={`${h} ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function levelColor(v) {
  if (v >= 60) return 'bg-emerald-500';
  if (v >= 35) return 'bg-amber-500';
  return 'bg-red-500';
}
export function levelText(v) {
  if (v >= 60) return 'text-emerald-400';
  if (v >= 35) return 'text-amber-400';
  return 'text-red-400';
}

const VARIANTS = {
  primary: 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/40',
  danger: 'bg-red-700 hover:bg-red-600 text-white border-red-400/40',
  warn: 'bg-amber-600 hover:bg-amber-500 text-slate-950 border-amber-300/40',
  ghost: 'bg-slate-800/80 hover:bg-slate-700 text-slate-100 border-slate-600/50',
  blue: 'bg-sky-700 hover:bg-sky-600 text-white border-sky-400/40',
  gold: 'bg-gradient-to-l from-amber-500 to-yellow-400 hover:brightness-110 text-slate-950 border-yellow-200/50',
};

export function Btn({ children, onClick, variant = 'ghost', disabled, className = '', title, size = 'md' }) {
  const sz = size === 'sm' ? 'px-2 py-1 text-xs' : size === 'lg' ? 'px-5 py-3 text-base' : 'px-3 py-1.5 text-sm';
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-bold transition active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40 ${sz} ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({ children, color = 'bg-slate-700 text-slate-200' }) {
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${color}`}>{children}</span>;
}

export function RatingPill({ r }) {
  const c = r >= 85 ? 'bg-fuchsia-600' : r >= 75 ? 'bg-emerald-600' : r >= 65 ? 'bg-sky-600' : r >= 55 ? 'bg-amber-600' : 'bg-slate-600';
  return <span className={`num inline-block min-w-[2.1rem] rounded-md px-1.5 py-0.5 text-center text-xs font-black text-white ${c}`}>{Math.round(r)}</span>;
}

export function Stat({ icon: Icon, label, value, sub, color = 'text-slate-100', iconColor = 'text-emerald-400' }) {
  return (
    <div className="flex items-center gap-3">
      {Icon && (
        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-800/80 ring-1 ring-slate-700">
          <Icon size={18} className={iconColor} />
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-slate-400">{label}</div>
        <div className={`num truncate text-base font-black ${color}`}>{value}</div>
        {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, text, onYes, onNo, yes = 'تأكيد', variant = 'danger' }) {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="panel pop w-full max-w-md p-5">
        <h3 className="mb-2 text-lg font-black">{title}</h3>
        <p className="mb-4 whitespace-pre-line text-sm leading-7 text-slate-300">{text}</p>
        <div className="flex justify-end gap-2">
          <Btn onClick={onNo}>إلغاء</Btn>
          <Btn variant={variant} onClick={onYes}>
            {yes}
          </Btn>
        </div>
      </div>
    </div>
  );
}

