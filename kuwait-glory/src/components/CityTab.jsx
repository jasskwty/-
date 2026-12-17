import { useState } from 'react';
import { Building, Moon, ScrollText, Sprout, Skull } from 'lucide-react';
import { money } from '../game/util';
import { AREAS, BUILDINGS, YOUTH, areaCost, buildingNow, lvl, netTotal, routeCost } from '../game/city';
import { ARC_LIST, EVENT_COUNT } from '../game/events2';
import { Badge, Bar, Btn, Panel } from './ui';

function Stat({ label, v, color, invert }) {
  const bad = invert ? v > 60 : v < 30;
  return (
    <div className="rounded-xl bg-slate-900/70 p-2.5">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`num text-lg font-black ${bad ? 'text-red-400' : 'text-slate-100'}`}>{Math.round(v)}%</div>
      <Bar value={v} color={color} h="h-1.5" />
    </div>
  );
}

export default function CityTab({ state, dispatch }) {
  const c = state.city;
  const n = state.nation;
  const [group, setGroup] = useState('الحياة الليلية');
  const [route, setRoute] = useState('');
  const go = (kind, extra) => dispatch({ type: 'CITY', kind, ...extra });
  if (!c) return null;
  const d = c.drugs;
  const groups = [...new Set(Object.values(BUILDINGS).map((b) => b.g))];
  const tot = netTotal(state);
  const fronts = lvl(state, 'casino') * 2 + lvl(state, 'mall') + lvl(state, 'nightclub') * 0.5 + lvl(state, 'port');
  const y = c.youth;
  const routeCands = state.countries.filter((x) => !(d.routes[x.id] >= 3)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel title="نبض المدينة" icon={Building} accent="text-cyan-300" right={<span className="text-[11px] text-slate-400">دخل المدينة الشهر الماضي <b className="num text-emerald-300">{money(c.lastIncome || 0)}</b></span>}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="مزاج الشباب" v={c.youthMood} color="bg-pink-500" />
            <Stat label="الجريمة" v={c.crime} color="bg-orange-500" invert />
            <Stat label="الإدمان" v={c.addiction} color="bg-purple-500" invert />
            <Stat label="حرارة الشبكات" v={d.heat} color="bg-red-500" invert />
          </div>
          <p className="mt-2 text-[11px] leading-5 text-slate-500">الإدمان فوق 30% والجريمة فوق 50% ينقصون رضا الشعب كل شهر. مزاج الشباب العالي يرفع الرضا، والواطي يقوي المعارضة.</p>
        </Panel>

        <Panel title="المنشآت الجديدة" icon={Building} accent="text-amber-300">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <Btn key={g} size="sm" variant={group === g ? 'blue' : 'ghost'} onClick={() => setGroup(g)}>
                {g}
              </Btn>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(BUILDINGS)
              .filter(([, B]) => B.g === group)
              .map(([k, B]) => {
                const l = lvl(state, k);
                const b = buildingNow(state, k);
                const cost = B.cost(l);
                return (
                  <div key={k} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-2.5">
                    <div className="flex items-center justify-between gap-2 text-sm font-extrabold">
                      <span>{B.name}</span>
                      <Badge color="bg-slate-800 text-slate-300">
                        {l}/{B.max}
                      </Badge>
                    </div>
                    <div className="mt-1 text-[11px] leading-4 text-slate-400">{B.desc}</div>
                    {b ? (
                      <div className="mt-1.5 text-[11px] text-amber-300">🏗️ قيد الإنشاء · باقي {b.done - state.day} يوم</div>
                    ) : (
                      <Btn size="sm" variant="gold" className="mt-1.5 w-full" disabled={l >= B.max || n.treasury < cost} onClick={() => go('build', { id: k })}>
                        {l >= B.max ? 'أعلى مستوى' : `${l ? 'توسعة' : 'بناء'} ${money(cost)} · ${B.days} يوم`}
                      </Btn>
                    )}
                  </div>
                );
              })}
          </div>
        </Panel>

        <Panel title="مشروع الجيل الكروي الجديد" icon={Sprout} accent="text-emerald-300" right={<span className="text-[11px] text-slate-400">تخرج {y.graduated} {y.golden && '· 🏅 جيل ذهبي'}</span>}>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(YOUTH).map(([k, Y]) => {
              const l = y.prog[k] || 0;
              const cost = Y.cost(l);
              return (
                <div key={k} className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-2.5">
                  <div className="flex justify-between text-sm font-extrabold">
                    <span>{Y.name}</span>
                    <span className="num text-xs text-emerald-300">
                      {l}/{Y.max}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{Y.desc}</div>
                  <Btn size="sm" className="mt-1.5 w-full" disabled={l >= Y.max || n.treasury < cost} onClick={() => go('youth', { id: k })}>
                    {l >= Y.max ? 'مكتمل' : `استثمار ${money(cost)}`}
                  </Btn>
                </div>
              );
            })}
          </div>
          <div className="mt-3 text-xs font-black text-slate-300">المواهب الصاعدة ({y.prospects.length}):</div>
          {!y.prospects.length && <p className="mt-1 text-xs text-slate-500">استثمر بأي برنامج وتبدأ المواهب تطلع كل شهر.</p>}
          <div className="mt-1 space-y-1.5">
            {y.prospects.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/60 px-2.5 py-1.5 text-xs">
                <span className="font-bold">
                  {p.wonder && '🌟 '}
                  {p.name} <span className="text-slate-400">· {p.pos} · {p.age} سنة</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="num">
                    {Math.round(p.rating)} <span className="text-slate-500">/ سقف</span> <b className={p.potential >= 85 ? 'text-amber-300' : 'text-emerald-300'}>{p.potential}</b>
                  </span>
                  <Btn size="sm" variant="ghost" disabled={p.rating < 45 || state.squad.length >= 32} onClick={() => go('promote', { id: p.id, to: 'club' })}>
                    للنادي
                  </Btn>
                  <Btn size="sm" variant="ghost" disabled={p.rating < 45} onClick={() => go('promote', { id: p.id, to: 'nat' })}>
                    للمنتخب
                  </Btn>
                </span>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">الموهبة تقدر تنترقى إذا وصل تقييمها 45. كل ما طورتها أكثر قبل الترقية، كان أحسن.</p>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title={`الشبكة السرية: ${d.name}`} icon={Skull} accent="text-red-400" right={<span className="text-[11px] text-slate-400">دخل الشهر الماضي <b className="num text-red-300">{money(c.stats.netIncome || 0)}</b></span>}>
          <p className="mb-2 text-[11px] leading-5 text-slate-400">شبكة توزيع ممنوعات خيالية تدر فلوس وايد، بس كل توسعة ترفع «الحرارة» والإدمان والجريمة. إذا الحرارة عالية تجيك مداهمات وفضايح. عيالك بمناصب الأمن العام والاستخبارات والداخلية يحمونها، ومراكز الشرطة تكشفها أسرع.</p>
          <div className="mb-2 flex items-center gap-2 text-xs">
            <span>الحرارة</span>
            <Bar value={d.heat} color={d.heat > 60 ? 'bg-red-500' : 'bg-orange-500'} h="h-2" className="flex-1" />
            <span className="num font-bold">{Math.round(d.heat)}%</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {AREAS.map((a) => {
              const l = d.areas[a.id] || 0;
              return (
                <button key={a.id} type="button" disabled={l >= 5 || n.treasury < areaCost(l)} onClick={() => go('net', { op: 'area', id: a.id })} className="rounded-lg border border-red-500/25 bg-red-950/20 p-2 text-right text-[11px] transition hover:border-red-400/60 disabled:opacity-40">
                  <div className="font-extrabold">
                    {a.name} <span className="num text-red-300">{'●'.repeat(l)}{'○'.repeat(5 - l)}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">{l >= 5 ? 'مسيطرين بالكامل' : `توسعة ${money(areaCost(l))}`}</div>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1.5">
            <select value={route} onChange={(e) => setRoute(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-2 py-1.5 text-xs">
              <option value="">🚤 خط تهريب لدولة…</option>
              {routeCands.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({money(routeCost(x))}){d.routes[x.id] ? ` · مستوى ${d.routes[x.id]}` : ''}
                </option>
              ))}
            </select>
            <Btn size="sm" variant="warn" disabled={!route} onClick={() => go('net', { op: 'route', id: route })}>
              افتح الخط
            </Btn>
          </div>
          {Object.keys(d.routes).length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
              {Object.entries(d.routes).map(([cid, l]) => (
                <span key={cid} className="rounded bg-slate-800 px-1.5 py-0.5">
                  🚤 {state.countries.find((x) => x.id === cid)?.name} ×{l}
                </span>
              ))}
            </div>
          )}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Btn size="sm" disabled={!d.heat || n.treasury < 20 + d.heat * 0.6} onClick={() => go('net', { op: 'bribe' })}>
              💼 رشوة الضباط ({money(20 + Math.round(d.heat * 0.6))})
            </Btn>
            <Btn size="sm" disabled={fronts < 1} title={fronts < 1 ? 'تحتاج كازينو أو مول أو مرقص أو ميناء' : undefined} onClick={() => go('net', { op: 'launder' })}>
              🧺 غسيل أموال {fronts < 1 ? '(تحتاج واجهات)' : ''}
            </Btn>
            <Btn size="sm" disabled={d.heat < 20} onClick={() => go('net', { op: 'scapegoat' })}>
              🎭 ضحِّ بموزع
            </Btn>
            <Btn size="sm" variant="ghost" disabled={!tot} onClick={() => go('net', { op: 'shutdown' })}>
              🧯 إغلاق الشبكة
            </Btn>
          </div>
        </Panel>

        <Panel title="القصص والأحداث" icon={ScrollText} accent="text-violet-300" right={<span className="text-[11px] text-slate-400">{EVENT_COUNT} حدث وقصة باللعبة</span>}>
          <div className="space-y-1.5">
            {Object.entries(ARC_LIST).map(([k, A]) => {
              const st = c.arcs[k];
              return (
                <div key={k} className="flex items-center justify-between rounded-lg bg-slate-900/60 px-2.5 py-1.5 text-xs">
                  <span className="font-bold">📖 {A.name}</span>
                  <span className="text-slate-400">{!st ? 'لم تبدأ بعد…' : st.done ? (st.won ? '✅ انتهت لصالحك' : '⚠️ انتهت') : `الفصل ${st.step + 1}/${A.steps.length}`}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 text-xs font-black text-slate-300">
            <Moon size={12} className="inline" /> سجل القرارات:
          </div>
          <div className="mt-1 max-h-64 space-y-1 overflow-y-auto">
            {!c.log.length && <p className="text-xs text-slate-500">ما صار شي بعد.</p>}
            {c.log.map((l, i) => (
              <div key={i} className="rounded bg-slate-900/50 px-2 py-1 text-[11px] text-slate-300">
                <span className="text-slate-500">يوم {l.day} · </span>
                {l.text}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
