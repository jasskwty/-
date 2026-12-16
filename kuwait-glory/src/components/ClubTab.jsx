import { useState } from 'react';
import { Activity, Building2, Crown, Dumbbell, Flag, GraduationCap, HeartPulse, Plus, Search, ShoppingCart, Sparkles, Star, Trash2, Users } from 'lucide-react';
import { money } from '../game/util';
import { FORMATIONS, POS_AR, TACTICS, valueFor } from '../game/data';
import { clubStrength, clubXI, isEligible, presidentRating } from '../game/match';
import { transferTerms } from '../game/engine';
import { naturalizeChance } from '../game/opposition';
import { FACILITY_COST, FACILITY_NAMES } from '../game/reducer';
import { Badge, Bar, Btn, ConfirmDialog, Panel, RatingPill } from './ui';
import PitchXI from './PitchXI';
import { FUNDING } from '../game/director';

const SKILLS = [
  { key: 'shooting', label: 'التسديد', icon: '🎯' },
  { key: 'passing', label: 'التمرير', icon: '🎯' },
  { key: 'stamina', label: 'اللياقة', icon: '🫀' },
  { key: 'leadership', label: 'القيادة', icon: '📣' },
  { key: 'prestige', label: 'الهيبة', icon: '👑' },
];
const FAC_ICONS = { training: Dumbbell, stadium: Building2, academy: GraduationCap, medical: HeartPulse };
const FAC_DESC = {
  training: 'تطور أسرع للاعبين + قوة الفريق',
  stadium: 'دخل أعلى من الجماهير والرعاة',
  academy: 'مواهب كويتية أفضل كل 3 أشهر',
  medical: 'إصابات أقل وتعافٍ أسرع',
};
const ORIGIN = {
  star: ['نجم مستقطب', 'bg-fuchsia-700/40 text-fuchsia-200'],
  conscript: ['مُصادَر', 'bg-red-700/40 text-red-200'],
  academy: ['أكاديمية', 'bg-emerald-700/40 text-emerald-200'],
  naturalized: ['مجنّس', 'bg-sky-700/40 text-sky-200'],
  domestic: ['محلي', 'bg-slate-700 text-slate-200'],
  local: ['أصلي', 'bg-slate-700 text-slate-300'],
};

export default function ClubTab({ state, dispatch }) {
  const [sort, setSort] = useState('rating');
  const [sell, setSell] = useState(null);
  const pr = state.president;
  const prRating = presidentRating(pr);
  const xi = clubXI(state);
  const xiIds = new Set(xi.map((p) => p.id));
  const strength = clubStrength(state);
  const need = 120 + pr.level * 60;
  const squad = [...state.squad].sort((a, b) => (sort === 'rating' ? b.rating - a.rating : sort === 'pos' ? 'GDMF'.indexOf(a.pos[0]) - 'GDMF'.indexOf(b.pos[0]) || b.rating - a.rating : b.wage - a.wage));
  const wages = state.squad.reduce((a, p) => a + p.wage, 0);
  const owner = state.ownerMode;

  return (
    <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <div className="space-y-4">
        {owner && <OwnerPanel state={state} dispatch={dispatch} />}
        {!owner && (
        <Panel title="الرئيس داخل الملعب" icon={Crown} accent="text-amber-300">
          <div className="mb-3 flex items-center gap-3">
            <div className="grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-700 text-3xl ring-2 ring-amber-200/40">👑</div>
            <div className="flex-1">
              <div className="text-lg font-black">الرئيس {pr.name}</div>
              <div className="text-xs text-slate-400">
                المستوى {pr.level} · {pr.apps} مباراة · {pr.goals} هدف
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Bar value={pr.xp} max={need} color="bg-amber-400" h="h-1.5" />
                <span className="num text-[10px] text-slate-400">
                  {pr.xp}/{need}
                </span>
              </div>
            </div>
            <div className="text-center">
              <div className="text-[10px] text-slate-400">التقييم</div>
              <RatingPill r={prRating} />
            </div>
          </div>
          <div className="space-y-2">
            {SKILLS.map((sk) => (
              <div key={sk.key} className="flex items-center gap-2">
                <span className="w-16 text-xs font-bold text-slate-300">{sk.label}</span>
                <Bar value={pr.skills[sk.key]} color="bg-gradient-to-l from-amber-300 to-amber-600" />
                <span className="num w-7 text-xs font-black">{pr.skills[sk.key]}</span>
                <button type="button" disabled={pr.points <= 0 || pr.skills[sk.key] >= 99} onClick={() => dispatch({ type: 'PRES_SKILL', key: sk.key })} className="grid size-6 place-items-center rounded-md bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-30">
                  <Plus size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-800/60 p-2 text-xs">
            <span>
              نقاط المهارة: <b className="text-amber-300">{pr.points}</b>
            </span>
            <Btn size="sm" variant="warn" disabled={state.day < pr.trainReady} onClick={() => dispatch({ type: 'PRES_TRAIN' })}>
              <Dumbbell size={13} /> مدرب شخصي ({money(20)}) {state.day < pr.trainReady ? `· ${pr.trainReady - state.day} يوم` : '+2'}
            </Btn>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs">
            <span className="text-slate-400">مركز الرئيس:</span>
            {['FW', 'MF'].map((p) => (
              <Btn key={p} size="sm" variant={pr.pos === p ? 'blue' : 'ghost'} onClick={() => dispatch({ type: 'PRES_POS', value: p })}>
                {POS_AR[p]}
              </Btn>
            ))}
          </div>
          <div className="mt-3 space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] leading-5 text-amber-100/90">
            <div>
              <b>📜 مرسوم رئاسي:</b> مرة كل مباراة، يرفع قوة الفريق +7 لمدة 20 دقيقة.
            </div>
            <div>
              <b>👁️ ترهيب الحكم:</b> يمنع البطاقات ضد فريقك بقية المباراة (-2 سمعة، خطر فضيحة).
            </div>
            <div>
              <b>📣 القيادة والهيبة:</b> ترفع قوة الفريق وتخفض رواتب النجوم المطلوبة.
            </div>
          </div>
        </Panel>
        )}

        <Panel title="التشكيلة الأساسية" icon={Users} right={<span className="text-xs">القوة: <b className="text-emerald-400">{strength}</b></span>}>
          {owner ? (
            <p className="mb-3 rounded-lg bg-slate-800/60 p-2 text-[11px] text-slate-400">🧑‍🏫 المدرب يختار التشكيلة والخطة ويلعب المباريات تلقائياً.</p>
          ) : (
          <div className="mb-3 grid grid-cols-2 gap-2">
            <select value={state.club.formation} onChange={(e) => dispatch({ type: 'FORMATION', team: 'club', value: e.target.value })} className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm font-bold">
              {Object.keys(FORMATIONS).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select value={state.club.tactic} onChange={(e) => dispatch({ type: 'TACTIC', team: 'club', value: e.target.value })} className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm font-bold">
              {Object.entries(TACTICS).map(([k, t]) => (
                <option key={k} value={k}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          )}
          <PitchXI xi={xi} />
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-slate-800/60 p-2">
              المعنويات
              <Bar value={state.club.morale} color="bg-pink-500" className="mt-1" />
            </div>
            <div className="rounded-lg bg-slate-800/60 p-2">
              هيبة النادي
              <Bar value={state.club.prestige} color="bg-amber-400" className="mt-1" />
            </div>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        {!owner && (
        <Panel title={`مرافق ${state.club.name}`} icon={Building2}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(state.club.facilities).map(([k, lvl]) => {
              const Icon = FAC_ICONS[k];
              return (
                <div key={k} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
                  <div className="mb-1 flex items-center gap-2 text-sm font-black">
                    <Icon size={16} className="text-emerald-400" />
                    {FACILITY_NAMES[k]}
                  </div>
                  <div className="mb-1 flex gap-1">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded ${i <= lvl ? 'bg-emerald-500' : 'bg-slate-700'}`} />
                    ))}
                  </div>
                  <div className="mb-2 text-[11px] text-slate-400">{FAC_DESC[k]}</div>
                  <Btn size="sm" variant="primary" className="w-full" disabled={lvl >= 5} onClick={() => dispatch({ type: 'FACILITY', key: k })}>
                    {lvl >= 5 ? 'المستوى الأقصى' : `تطوير ${money(FACILITY_COST[lvl])}`}
                  </Btn>
                </div>
              );
            })}
          </div>
        </Panel>
        )}

        <Panel
          title={`قائمة الفريق (${state.squad.length + (owner ? 0 : 1)}/33)`}
          icon={Activity}
          right={
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-slate-400">الرواتب: {money(wages)}/شهر</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5">
                <option value="rating">حسب التقييم</option>
                <option value="pos">حسب المركز</option>
                <option value="wage">حسب الراتب</option>
              </select>
            </div>
          }
        >
          <div className="max-h-[440px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-900 text-[11px] text-slate-400">
                <tr className="text-right">
                  <th className="p-1.5">اللاعب</th>
                  <th className="p-1.5">المركز</th>
                  <th className="p-1.5">التقييم</th>
                  <th className="p-1.5">العمر</th>
                  <th className="p-1.5">الأصل</th>
                  <th className="p-1.5">الراتب</th>
                  <th className="p-1.5">أهداف</th>
                  <th className="p-1.5"></th>
                </tr>
              </thead>
              <tbody>
                {!owner && (
                <tr className="border-t border-slate-800 bg-amber-500/10">
                  <td className="p-1.5 font-black text-amber-300">👑 الرئيس {pr.name}</td>
                  <td className="p-1.5">{POS_AR[pr.pos]}</td>
                  <td className="p-1.5">
                    <RatingPill r={prRating} />
                  </td>
                  <td className="p-1.5">41</td>
                  <td className="p-1.5">
                    <Badge color="bg-amber-600/40 text-amber-100">رئيس الدولة</Badge>
                  </td>
                  <td className="p-1.5 text-xs">—</td>
                  <td className="num p-1.5">{pr.goals}</td>
                  <td></td>
                </tr>
                )}
                {squad.map((p) => {
                  const [ol, oc] = ORIGIN[p.origin] || ORIGIN.local;
                  return (
                    <tr key={p.id} className={`border-t border-slate-800 hover:bg-slate-800/40 ${p.injured ? 'opacity-60' : ''}`}>
                      <td className="p-1.5 font-bold">
                        <span className="flex items-center gap-1">
                          {xiIds.has(p.id) && <Star size={12} className="fill-emerald-400 text-emerald-400" />}
                          {p.name}
                          {p.injured > 0 && <Badge color="bg-red-700/50 text-red-100">🩹 {p.injured}ي</Badge>}
                        </span>
                        <span className="text-[10px] text-slate-500">{p.nation}</span>
                      </td>
                      <td className="p-1.5 text-xs">{POS_AR[p.pos]}</td>
                      <td className="p-1.5">
                        <RatingPill r={p.rating} />
                        {p.potential > p.rating + 2 && <span className="ms-1 text-[10px] text-emerald-400">↑{p.potential}</span>}
                      </td>
                      <td className="num p-1.5 text-xs">{p.age}</td>
                      <td className="p-1.5">
                        <div className="flex flex-wrap gap-1">
                          <Badge color={oc}>{ol}</Badge>
                          {isEligible(p) && <Badge color="bg-emerald-800/50 text-emerald-200">🇰🇼</Badge>}
                        </div>
                      </td>
                      <td className="num p-1.5 text-xs">{money(p.wage)}</td>
                      <td className="num p-1.5 text-xs">{p.goals}</td>
                      <td className="p-1.5">
                        <div className="flex justify-end gap-1">
                          {!isEligible(p) && (
                            <Btn size="sm" variant="blue" disabled={p.refusedUntil > state.day} title={p.refusedUntil > state.day ? `رفض سابقاً · بعد ${p.refusedUntil - state.day} يوم` : `مرسوم تجنيس (25M، -2 سمعة) · احتمال القبول ${Math.round(naturalizeChance(state, p) * 100)}%`} onClick={() => dispatch({ type: 'NATURALIZE', id: p.id })}>
                              <Flag size={12} /> تجنيس {Math.round(naturalizeChance(state, p) * 100)}%
                            </Btn>
                          )}
                          {!owner && <Btn
                            size="sm"
                            variant="danger"
                            title={`بيع مقابل ${money(valueFor(p.rating, p.age) * 0.7)}`}
                            onClick={() => setSell(p)}
                          >
                            <Trash2 size={12} />
                          </Btn>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        {!owner && (
        <Panel
          title="سوق الانتقالات"
          icon={ShoppingCart}
          accent="text-fuchsia-400"
          right={
            <Btn size="sm" variant="blue" onClick={() => dispatch({ type: 'SCOUT' })}>
              <Search size={13} /> إرسال الكشافين ({money(25)})
            </Btn>
          }
        >
          <p className="mb-3 text-[11px] text-slate-400">
            النجوم يطلبون رواتب أعلى للقدوم إلى منطقة نزاعات. السمعة المنخفضة ترفع الأسعار، وهيبة النادي والرئيس تخفض الرواتب المطلوبة. يتجدد السوق كل شهرين.
          </p>
          <div className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
            {[...state.market]
              .sort((a, b) => b.rating - a.rating)
              .map((p) => {
                const t = transferTerms(state, p);
                const can = state.nation.treasury >= t.fee && state.squad.length < 32;
                return (
                  <div key={p.id} className={`rounded-xl border p-3 ${p.bargain ? 'border-emerald-500/60 bg-emerald-950/20' : 'border-slate-700/60 bg-slate-900/60'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-black">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {POS_AR[p.pos]} · {p.age} سنة · {p.nation}
                        </div>
                      </div>
                      <RatingPill r={p.rating} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.bargain && <Badge color="bg-emerald-700/50 text-emerald-100">
                        <Sparkles size={11} /> صفقة رابحة
                      </Badge>}
                      {t.crazy && <Badge color="bg-red-700/50 text-red-100">💸 راتب خيالي ×{t.demand.toFixed(1)}</Badge>}
                      {p.kuwaiti && <Badge color="bg-emerald-800/50 text-emerald-200">🇰🇼 كويتي</Badge>}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <div>
                        <div>
                          الرسوم: <b className="text-amber-300">{money(t.fee)}</b>
                        </div>
                        <div>
                          الراتب: <b className={t.crazy ? 'text-red-300' : 'text-slate-200'}>{money(t.wage)}</b>/شهر
                        </div>
                      </div>
                      <Btn size="sm" variant="primary" disabled={!can} onClick={() => dispatch({ type: 'BUY', id: p.id })}>
                        تعاقد
                      </Btn>
                    </div>
                  </div>
                );
              })}
          </div>
        </Panel>
        )}
      </div>
      {sell && (
        <ConfirmDialog
          title={`بيع ${sell.name}؟`}
          text={`سيُباع اللاعب مقابل ${money(valueFor(sell.rating, sell.age) * 0.7)} ويغادر الفريق نهائياً.`}
          yes="بيع"
          onNo={() => setSell(null)}
          onYes={() => {
            dispatch({ type: 'SELL', id: sell.id });
            setSell(null);
          }}
        />
      )}
    </div>
  );
}

function OwnerPanel({ state, dispatch }) {
  const c = state.club;
  const lvl = c.funding ?? 1;
  return (
    <Panel title="مالك النادي: التمويل فقط" icon={Crown} accent="text-amber-300">
      <p className="mb-2 text-[11px] leading-5 text-slate-400">إنت المالك والممول. المدرب يلعب المباريات، والمدير الرياضي يصرف الميزانية على الصفقات والمرافق ويبيع الفائض.</p>
      <div className="mb-2 flex items-center justify-between rounded-xl bg-amber-500/10 px-3 py-2">
        <span className="text-xs">ميزانية النادي</span>
        <b className="num text-lg text-amber-300">{money(c.budget || 0)}</b>
      </div>
      <div className="text-xs font-black text-slate-300">التمويل الشهري من خزينة الدولة:</div>
      <div className="mt-1.5 grid grid-cols-5 gap-1">
        {FUNDING.map((f, i) => (
          <Btn key={f.label} size="sm" variant={lvl === i ? 'gold' : 'ghost'} className="flex-col !gap-0 !px-1" onClick={() => dispatch({ type: 'FUNDING', level: i })}>
            <span>{f.label}</span>
            <span className="num text-[10px] opacity-80">{f.amount}M</span>
          </Btn>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {[50, 200].map((a) => (
          <Btn key={a} size="sm" variant="blue" disabled={state.nation.treasury < a} onClick={() => dispatch({ type: 'INJECT', amount: a })}>
            💰 ضخ {money(a)} الحين
          </Btn>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1 text-center text-[10px] text-slate-400">
        {Object.entries(c.facilities).map(([k, v]) => (
          <div key={k} className="rounded bg-slate-800/70 py-1">
            {FACILITY_NAMES[k].split(' ')[0]}
            <div className="num text-xs font-black text-slate-100">{v}/5</div>
          </div>
        ))}
      </div>
      <div className="mt-3 text-xs font-black text-slate-300">تقارير المدير الرياضي:</div>
      <div className="mt-1 space-y-1 text-[11px]">
        {(c.log || []).slice(0, 6).map((l, i) => (
          <div key={i} className="rounded bg-slate-900/60 px-2 py-1 text-slate-300">
            {l.text}
          </div>
        ))}
        {!(c.log || []).length && <div className="text-slate-500">التقرير الأول بعد نهاية الشهر.</div>}
      </div>
    </Panel>
  );
}
