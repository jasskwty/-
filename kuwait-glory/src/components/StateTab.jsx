import { useState } from 'react';
import { Bomb, Crosshair, Factory, Flame, HandCoins, Map as MapIcon, Megaphone, Medal, PartyPopper, Plane, Receipt, Shield, Siren, Sun, Swords, Users, Zap } from 'lucide-react';
import { money } from '../game/util';
import { computeBudget } from '../game/engine';
import { invasionOdds, warCost } from '../game/reducer';
import { Badge, Bar, Btn, Panel } from './ui';

function ConfirmDialog({ title, text, onYes, onNo, yes = 'تأكيد', variant = 'danger' }) {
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

const KUWAIT = { x: 50, y: 40 };

function InvasionMap({ countries, selected, onSelect }) {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <defs>
        <radialGradient id="kw" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="100" height="100" fill="#06101d" />
      {Array.from({ length: 11 }).map((_, i) => (
        <g key={i}>
          <line x1={i * 10} y1="0" x2={i * 10} y2="100" stroke="#0f2a3d" strokeWidth="0.2" />
          <line x1="0" y1={i * 10} x2="100" y2={i * 10} stroke="#0f2a3d" strokeWidth="0.2" />
        </g>
      ))}
      <path d="M52 44 Q 62 50 70 58 T 86 74" stroke="#0b3b5c" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.7" />
      {countries.map((c) => (
        <line key={`l${c.id}`} x1={KUWAIT.x} y1={KUWAIT.y} x2={c.x} y2={c.y} stroke={c.occupied ? '#10b981' : '#ef4444'} strokeWidth={c.occupied ? 0.5 : 0.25} strokeDasharray={c.occupied ? '0' : '1 1'} opacity={0.6} />
      ))}
      <circle cx={KUWAIT.x} cy={KUWAIT.y} r="9" fill="url(#kw)" />
      <circle cx={KUWAIT.x} cy={KUWAIT.y} r="2.6" fill="#10b981" stroke="#d1fae5" strokeWidth="0.5" />
      <text x={KUWAIT.x} y={KUWAIT.y - 4} textAnchor="middle" fontSize="3.4" fontWeight="900" fill="#a7f3d0">
        الكويت
      </text>
      {countries.map((c) => {
        const sel = selected === c.id;
        const col = c.occupied ? '#10b981' : c.hostility > 65 ? '#ef4444' : '#f59e0b';
        return (
          <g key={c.id} className="cursor-pointer" onClick={() => onSelect(c.id)}>
            <circle cx={c.x} cy={c.y} r={sel ? 4.2 : 3.2} fill={col} fillOpacity={0.25} stroke={col} strokeWidth={sel ? 0.9 : 0.5} />
            <circle cx={c.x} cy={c.y} r={1.2} fill={col} />
            <text x={c.x} y={c.y + 6.5} textAnchor="middle" fontSize="3" fontWeight="800" fill="#e2e8f0">
              {c.name}
            </text>
            {c.occupied && (
              <text x={c.x} y={c.y - 4.5} textAnchor="middle" fontSize="3">
                🇰🇼
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function StateTab({ state, dispatch }) {
  const [confirm, setConfirm] = useState(null);
  const [sel, setSel] = useState('iraq');
  const n = state.nation;
  const b = computeBudget(state);
  const cd = (k) => (state.cooldowns[k] && state.day < state.cooldowns[k] ? `متاح بعد ${state.cooldowns[k] - state.day} يوم` : null);
  const act = (key) => dispatch({ type: 'STATE_ACTION', key });
  const ask = (cfg) => setConfirm(cfg);
  const sorted = [...state.countries].sort((a, b2) => (a.id === sel ? -1 : b2.id === sel ? 1 : 0));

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
          </div>
          <p className="mt-3 rounded-lg bg-slate-800/60 p-2 text-[11px] leading-5 text-slate-400">
            💡 سعر النفط يرتفع كلما نضب نفط العالم، لكن احتياطي الكويت يتناقص 2.3% شهرياً. الاحتلال يضيف احتياطيات وغنائم، والمجد الرياضي يجلب الرعاة والسياح.
          </p>
        </Panel>

        <Panel title="قرارات رئاسية" icon={Siren} accent="text-red-400">
          <div className="grid gap-2 sm:grid-cols-2">
            <ActionCard icon={Bomb} color="text-red-400" title="صفقة أسلحة" desc="+18 قوة عسكرية" cost={money(200)} onClick={() => act('weapons')} />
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
      </div>

      <Panel title="خريطة الغزو والتجنيد الإجباري" icon={MapIcon} accent="text-red-400" right={<span className="text-[11px] text-slate-400">القوة العسكرية: <b className="text-red-300">{Math.round(n.military)}</b></span>}>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
          <div className="aspect-square overflow-hidden rounded-xl border border-slate-700/60">
            <InvasionMap countries={state.countries} selected={sel} onSelect={setSel} />
          </div>
          <div className="max-h-[560px] space-y-2 overflow-y-auto pe-1">
            {sorted.map((c) => {
              const odds = invasionOdds(state, c);
              const cost = warCost(c);
              return (
                <div key={c.id} onClick={() => setSel(c.id)} className={`cursor-pointer rounded-xl border p-3 transition ${sel === c.id ? 'border-amber-400/70 bg-slate-800/80' : 'border-slate-700/60 bg-slate-900/60 hover:bg-slate-800/60'}`}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-black">
                      {c.name}
                      {c.occupied ? <Badge color="bg-emerald-600/30 text-emerald-300">محتلة 🇰🇼</Badge> : <Badge color={c.hostility > 65 ? 'bg-red-600/30 text-red-300' : 'bg-amber-600/20 text-amber-300'}>عداء {Math.round(c.hostility)}%</Badge>}
                      {c.conscripted && <Badge color="bg-violet-600/30 text-violet-200">مُجنَّدة</Badge>}
                      {c.confiscated && <Badge color="bg-fuchsia-600/30 text-fuchsia-200">لاعبون مُصادرون</Badge>}
                    </div>
                    {!c.occupied && <span className={`num text-xs font-black ${odds > 0.6 ? 'text-emerald-400' : odds > 0.4 ? 'text-amber-400' : 'text-red-400'}`}>فرصة النجاح {Math.round(odds * 100)}%</span>}
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-center text-[10px] text-slate-400">
                    <div className="rounded bg-slate-800/70 py-1">
                      🛡️ دفاع
                      <div className="num text-xs font-black text-slate-100">{c.defense}</div>
                    </div>
                    <div className="rounded bg-slate-800/70 py-1">
                      🛢️ نفط
                      <div className="num text-xs font-black text-amber-300">+{c.oil}%</div>
                    </div>
                    <div className="rounded bg-slate-800/70 py-1">
                      💰 غنائم
                      <div className="num text-xs font-black text-emerald-300">{c.loot}M</div>
                    </div>
                    <div className="rounded bg-slate-800/70 py-1">
                      ⚽ مواهب
                      <div className="num text-xs font-black text-sky-300">{c.talent}</div>
                    </div>
                  </div>
                  {c.occupied && (
                    <div className="mt-2">
                      <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                        <span>الاضطراب الشعبي</span>
                        <span className="num">{Math.round(c.unrest)}%</span>
                      </div>
                      <Bar value={c.unrest} color={c.unrest > 60 ? 'bg-red-500' : c.unrest > 35 ? 'bg-amber-500' : 'bg-emerald-500'} h="h-1.5" />
                    </div>
                  )}
                  {sel === c.id && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {!c.occupied ? (
                        <Btn
                          variant="danger"
                          size="sm"
                          disabled={n.treasury < cost}
                          onClick={(e) => {
                            e.stopPropagation();
                            ask({
                              title: `⚔️ إعلان الحرب على ${c.name}؟`,
                              text: `تكلفة الحملة: ${money(cost)}\nفرصة النجاح: ${Math.round(odds * 100)}%\n\nعند النجاح: +${money(c.loot)} غنائم، +${c.oil}% نفط، +${c.power}% كهرباء، +6 ولاء، -12 سمعة.\nعند الفشل: خسائر عسكرية فادحة، -12 ولاء، -8 رضا.`,
                              yes: 'أطلقوا الهجوم',
                              onYes: () => dispatch({ type: 'INVADE', id: c.id }),
                            });
                          }}
                        >
                          <Swords size={14} /> غزو ({money(cost)})
                        </Btn>
                      ) : (
                        <>
                          <Btn
                            variant="warn"
                            size="sm"
                            disabled={c.conscripted}
                            onClick={(e) => {
                              e.stopPropagation();
                              ask({ title: `🪖 تجنيد إجباري في ${c.name}`, text: `ضم ${c.manpower} ألف شاب للجيش الكويتي (+${Math.round(c.manpower * 0.5)} قوة عسكرية).\n-8 سمعة، +20 اضطراب.`, yes: 'فرض التجنيد', variant: 'warn', onYes: () => dispatch({ type: 'CONSCRIPT', id: c.id }) });
                            }}
                          >
                            <Users size={14} /> تجنيد إجباري
                          </Btn>
                          <Btn
                            variant="blue"
                            size="sm"
                            disabled={c.confiscated}
                            onClick={(e) => {
                              e.stopPropagation();
                              ask({ title: `⚽ مصادرة نجوم ${c.name}`, text: `ضم ${c.talent >= 70 ? 4 : 3} من أفضل لاعبي ${c.name} (تقييم ~${c.talent}) للنادي، ومؤهلون للمنتخب الكويتي فوراً.\nمنتخب ${c.name} يضعف. -6 سمعة.`, yes: 'صادِر اللاعبين', variant: 'blue', onYes: () => dispatch({ type: 'CONFISCATE', id: c.id }) });
                            }}
                          >
                            <Crosshair size={14} /> مصادرة اللاعبين
                          </Btn>
                          <Btn size="sm" onClick={(e) => (e.stopPropagation(), dispatch({ type: 'SUPPRESS', id: c.id }))}>
                            <Flame size={14} /> تهدئة ({money(60)})
                          </Btn>
                          <Btn size="sm" onClick={(e) => (e.stopPropagation(), dispatch({ type: 'WITHDRAW', id: c.id }))}>
                            انسحاب (+7 سمعة)
                          </Btn>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-red-950/30 p-2 text-[11px] leading-5 text-red-200/80">
          <Factory size={14} className="mt-0.5 shrink-0" />
          كل احتلال وتجنيد يخفض السمعة العالمية، ما يرفع أسعار النجوم وثمن صفقة اليويفا ويغذي العقوبات. الأراضي المحتلة تدفع جزية شهرية لكن اضطرابها يتصاعد.
        </p>
      </Panel>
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
