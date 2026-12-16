import { Factory, FerrisWheel, Hotel, Landmark, Mic, TreePine, Trophy } from 'lucide-react';
import { money } from '../game/util';
import { CONCERTS, HOSTING, PROJECTS, bidChance, building, concertMult, nextAcfYear, nextWcYear } from '../game/projects';
import { yearOf } from '../game/util';
import { Bar, Btn, Panel } from './ui';

const ICONS = { stadiums: Landmark, parks: TreePine, hotels: Hotel, fun: FerrisWheel, arms: Factory };

export default function ProjectsPanel({ state, dispatch }) {
  const pr = state.projects;
  const n = state.nation;
  const h = state.hosting;
  const y = yearOf(state.day);
  const cd = (k) => (state.cooldowns[k] && state.day < state.cooldowns[k] ? state.cooldowns[k] - state.day : 0);
  const mult = concertMult(state);
  const acfY = nextAcfYear(state);
  const wcY = nextWcYear(state);
  return (
    <div className="space-y-4">
      <Panel title="مشاريع الدولة (دخل دائم)" icon={Landmark} accent="text-emerald-400">
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(PROJECTS).map(([k, p]) => {
            const Icon = ICONS[k];
            const lvl = pr[k];
            const b = building(state, k);
            const cost = p.cost(lvl);
            return (
              <div key={k} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-extrabold">
                    <Icon size={17} className="text-emerald-400" /> {p.name}
                  </span>
                  <span className="num text-xs text-slate-400">
                    {lvl}/{p.max}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] leading-5 text-slate-400">{p.desc}</div>
                {b ? (
                  <div className="mt-2">
                    <div className="mb-0.5 flex justify-between text-[10px] text-amber-300">
                      <span>🏗️ قيد الإنشاء</span>
                      <span className="num">{b.done - state.day} يوم</span>
                    </div>
                    <Bar value={state.day - b.start} max={b.done - b.start} color="bg-amber-500" h="h-1.5" />
                  </div>
                ) : (
                  <Btn size="sm" variant="ghost" className="mt-2 w-full" disabled={lvl >= p.max || n.treasury < cost} onClick={() => dispatch({ type: 'BUILD', key: k })}>
                    {lvl >= p.max ? 'مكتمل' : `بناء ${money(cost)} · ${p.days} يوم`}
                  </Btn>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="حفلات غنائية" icon={Mic} accent="text-pink-400" right={<span className="text-[11px] text-slate-400">مضاعف الأرباح ×{mult.toFixed(2)}</span>}>
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(CONCERTS).map(([k, c]) => {
            const left = cd(`concert_${k}`);
            const locked = c.needs && pr.stadiums < c.needs;
            return (
              <div key={k} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3 text-xs">
                <div className="font-extrabold">{c.name}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  أرباح متوقعة <span className="num text-emerald-300">{money(Math.round(((c.min + c.max) / 2) * mult))}</span> · +{c.pop} رضا
                </div>
                <Btn size="sm" variant="warn" className="mt-2 w-full" disabled={!!left || locked || n.treasury < c.cost} onClick={() => dispatch({ type: 'CONCERT', key: k })}>
                  {locked ? 'يتطلب ملعباً دولياً' : left ? `متاح بعد ${left} يوم` : `تنظيم ${money(c.cost)}`}
                </Btn>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">الفنادق والمنتزهات والمدينة الترفيهية ترفع أرباح الحفلات، وانقطاع الكهرباء قد يفسدها.</p>
      </Panel>

      <Panel title="استضافة البطولات" icon={Trophy} accent="text-amber-300">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3 text-xs">
            <div className="font-extrabold">كأس الخليج</div>
            <div className="mt-0.5 text-[11px] leading-5 text-slate-400">إيرادات فورية · +7 رضا · +تأييد الوحدة · مرة كل سنة · يتطلب ملعباً</div>
            <Btn size="sm" variant="gold" className="mt-2 w-full" disabled={h.gulfYear === y || pr.stadiums < HOSTING.gulf.needs || n.treasury < HOSTING.gulf.cost} onClick={() => dispatch({ type: 'HOST', kind: 'gulf' })}>
              {h.gulfYear === y ? 'استضفناها هذه السنة' : `استضافة ${money(HOSTING.gulf.cost)}`}
            </Btn>
          </div>
          {[
            { kind: 'acf', target: acfY, tried: h.acfTried },
            { kind: 'wc', target: wcY, tried: h.wcTried },
          ].map(({ kind, target, tried }) => {
            const H = HOSTING[kind];
            const won = h[kind];
            const wait = tried && state.day < tried ? tried - state.day : 0;
            return (
              <div key={kind} className={`rounded-xl border p-3 text-xs ${won ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-slate-700/60 bg-slate-900/60'}`}>
                <div className="font-extrabold">
                  {H.name} {target ? 2029 + (won || target) : ''}
                </div>
                <div className="mt-0.5 text-[11px] leading-5 text-slate-400">تأهل تلقائي كمضيف · +4 قوة للمنتخب على أرضه · إيرادات ضخمة · يتطلب {H.needs} ملاعب</div>
                {won ? (
                  <div className="mt-2 rounded-lg bg-emerald-600/20 py-1 text-center font-black text-emerald-300">🏟️ الكويت هي المضيف!</div>
                ) : (
                  <Btn size="sm" variant="gold" className="mt-2 w-full" disabled={!target || !!wait || pr.stadiums < H.needs || n.treasury < H.cost} onClick={() => dispatch({ type: 'HOST', kind })}>
                    {!target ? 'لا توجد نسخة قادمة' : wait ? `ملف جديد بعد ${wait} يوم` : pr.stadiums < H.needs ? `ملاعب ${pr.stadiums}/${H.needs}` : `تقديم الملف ${money(H.cost)} · ${Math.round(bidChance(state, kind) * 100)}%`}
                  </Btn>
                )}
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
