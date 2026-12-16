import { useState } from 'react';
import { Baby, Crown, Gem, Heart, HeartPulse, Megaphone, Smartphone, Sparkles, Users } from 'lucide-react';
import { money } from '../game/util';
import { dowryOf, AFFAIRS, ADULT_AGE, MAX_WIVES, daysToPhd, stageOf, PLATFORMS, POSITIONS, POSTS, childAge, sponsorIncome, totalFollowers, allPositions, spouseOptions, canWed, KID_WEDDING_KWD, KWD, wifeMessage } from '../game/palace';
import Portrait from './Portrait';
import { Badge, Bar, Btn, ConfirmDialog, Panel } from './ui';
import ContactsPanel, { SecretariesPanel } from './ContactsPanel';

const PX = { 'size-7': 28, 'size-8': 32, 'size-9': 36, 'size-11': 44, 'size-14': 56 };
function Avatar({ name, size = 'size-9', kind = 'woman', crown = false }) {
  return <Portrait seed={name} kind={kind} size={PX[size] || 40} crown={crown} />;
}
const kidKind = (k, age) => (age < 4 ? 'baby' : age < 18 ? (k.boy ? 'boy' : 'girl') : k.boy ? 'man' : 'woman');

const fmtM = (v) => (v >= 10 ? `${v.toFixed(1)}M` : `${v.toFixed(2)}M`);

export default function PalaceTab({ state, dispatch }) {
  const [confirm, setConfirm] = useState(null);
  const [chatSel, setChatSel] = useState(undefined);
  const [allKids, setAllKids] = useState(false);
  const f = state.family;
  const so = state.social;
  const n = state.nation;
  const go = (kind, extra = {}) => dispatch({ type: 'PALACE', kind, ...extra });
  const cd = (k) => (state.cooldowns[k] && state.day < state.cooldowns[k] ? state.cooldowns[k] - state.day : 0);
  const [kidFilter, setKidFilter] = useState('own');
  const isOwn = (k) => !k.step && !k.grand;
  const kids = [...f.children]
    .filter((k) => (kidFilter === 'own' ? isOwn(k) : kidFilter === 'boys' ? isOwn(k) && k.boy : kidFilter === 'girls' ? isOwn(k) && !k.boy : true))
    .sort((a, b) => b.skill - a.skill || a.born - b.born);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel title={`الزوجات (${f.wives.length}/${MAX_WIVES})`} icon={Heart} accent="text-pink-400">
          {f.wives.length === 0 && <p className="text-sm text-slate-400">الرئيس أعزب حالياً. اختر من المرشحات بالأسفل.</p>}
          {f.wives.length > 0 && (
            <div className="mb-3 rounded-xl border border-violet-500/30 bg-violet-950/20 p-2.5">
              <div className="mb-1.5 text-xs font-black text-violet-200">🌙 لقاء اليوم مع الزوجات: منو تكون أم ولدك الجاي؟</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {f.wives.map((w) => {
                  const on = f.night === w.id;
                  return (
                    <button key={w.id} type="button" onClick={() => go('night', { id: w.id })} className={`flex items-center gap-2 rounded-lg border p-1.5 text-right transition ${on ? 'border-violet-400 bg-violet-600/25' : 'border-slate-700 bg-slate-900/60 hover:border-violet-400/60'}`}>
                      <Avatar name={w.name} size="size-8" />
                      <div className="min-w-0 text-[10px]">
                        <div className="truncate text-xs font-extrabold">{w.name}</div>
                        <div className="truncate text-slate-400">«{wifeMessage(state, w)}»</div>
                        <div className={on ? 'font-bold text-violet-200' : 'text-slate-500'}>{on ? `✨ الليلة عندها · ليالي الشهر ${w.monthNights || 0}` : 'اختارها الليلة'}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-300">تبي المولود الجاي:</span>
                {[['boy', '👦 ولد'], ['girl', '👧 بنت'], ['any', '👶 اللي يجيبه الله']].map(([k, l]) => (
                  <Btn key={k} size="sm" variant={(f.wish || 'any') === k ? 'blue' : 'ghost'} onClick={() => go('wish', { id: k })}>
                    {l}
                  </Btn>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-slate-500">كل ليلة عند زوجة ترفع فرصة إنجابها هذا الشهر وتسعدها، والباقيات يغارن شوي.</p>
            </div>
          )}
          <div className="space-y-2">
            {f.wives.map((w, i) => (
              <div key={w.id} className="flex items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-900/60 p-2.5">
                <Avatar name={w.name} size="size-14" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold">
                    {w.name} <Badge color="bg-pink-600/20 text-pink-200">{w.bgName}</Badge>
                    {w.divorcee && <Badge color="bg-slate-700 text-slate-200">مطلقة سابقاً</Badge>}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                    <span>السعادة</span>
                    <Bar value={w.happiness} color={w.happiness > 50 ? 'bg-pink-500' : w.happiness > 25 ? 'bg-amber-500' : 'bg-red-500'} h="h-1.5" className="flex-1" />
                    <span className="num">{Math.round(w.happiness)}%</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <Btn size="sm" disabled={n.treasury < 0.002} onClick={() => go('pamper', { id: w.id })}>
                    <Gem size={13} /> هدية 500 د.ك
                  </Btn>
                  <Btn size="sm" onClick={() => setConfirm({ title: `طلاق ${w.name}؟`, text: `-3 رضا، نفقة 5,000 د.ك.${w.cid ? '\nعلاقتنا مع بلدها ستتضرر.' : ''}`, yes: 'طلاق', onYes: () => go('divorce', { id: w.id }) })}>
                    طلاق
                  </Btn>
                </div>
              </div>
            ))}
          </div>
          {f.wives.length < MAX_WIVES && (
            <>
              <div className="mt-3 mb-1.5 text-xs font-black text-slate-300">مرشحات للزواج (تتجدد كل شهرين):</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {f.candidates.map((c, i) => (
                  <div key={c.id} className="rounded-xl border border-pink-500/30 bg-pink-950/20 p-2.5">
                    <div className="flex items-center gap-2">
                      <Avatar name={c.name} size="size-14" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-extrabold">{c.name}</div>
                        <div className="text-[10px] text-pink-200">{c.bgName}</div>
                        {c.divorcee && <div className="text-[10px] text-amber-200">مطلقة · معها {c.kids.length} {c.kids.length > 1 ? 'عيال' : 'ولد/بنت'}</div>}
                      </div>
                    </div>
                    <div className="mt-1 text-[10px] leading-4 text-slate-400">{c.desc}</div>
                    {c.kids?.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {c.kids.map((sk) => (
                          <span key={sk.name} className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">
                            {sk.boy ? '👦' : '👧'} {sk.name} ({sk.age})
                          </span>
                        ))}
                      </div>
                    )}
                    <Btn size="sm" variant="warn" className="mt-1.5 w-full" disabled={n.treasury < dowryOf(c)} onClick={() => go('marry', { id: c.id })}>
                      💍 زواج · مهر {(c.kwd ?? 5000).toLocaleString('en')} د.ك
                    </Btn>
                  </div>
                ))}
              </div>
              {f.wives.length > 0 && <p className="mt-1.5 text-[10px] text-slate-500">كل زوجة جديدة تقلل سعادة الزوجات الحاليات.</p>}
            </>
          )}
        </Panel>

        <Panel title={`الأبناء (${f.children.filter(isOwn).length})`} icon={Baby} accent="text-sky-400" right={<span className="text-[10px] text-slate-400">من الولادة للدكتوراه في 3 أشهر</span>}>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {[['own', `عيالي (${f.children.filter(isOwn).length})`], ['boys', `أولادي الذكور (${f.children.filter((k) => isOwn(k) && k.boy).length})`], ['girls', `بناتي (${f.children.filter((k) => isOwn(k) && !k.boy).length})`], ['all', `الكل مع الربايب والأحفاد (${f.children.length})`]].map(([k, l]) => (
              <Btn key={k} size="sm" variant={kidFilter === k ? 'blue' : 'ghost'} onClick={() => setKidFilter(k)}>
                {l}
              </Btn>
            ))}
          </div>
          {!kids.length && <p className="text-sm text-slate-400">لا أبناء بعد. الزوجات ينجبن مع مرور الأشهر.</p>}
          <div className="space-y-2">
            {(allKids ? kids : kids.slice(0, 10)).map((k) => {
              const age = childAge(state, k);
              const adult = age >= ADULT_AGE;
              return (
                <div key={k.id} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold">
                      <Avatar name={k.name} kind={kidKind(k, age)} size="size-9" />
                      {k.name}
                      {k.step && <Badge color="bg-amber-700/30 text-amber-200">ربيب{k.boy ? '' : 'ة'}</Badge>}
                      {k.grand && <Badge color="bg-emerald-700/30 text-emerald-200">حفيد</Badge>}
                      {k.spouse && <Badge color="bg-pink-700/30 text-pink-200">💍 {k.spouse}</Badge>}
                      <Badge color="bg-slate-800 text-slate-300">
                        <span className="num">{Math.floor(age)}</span> سنة
                      </Badge>
                      <Badge color="bg-sky-600/20 text-sky-200">{k.traitName}</Badge>
                      {k.secret && <Badge color="bg-red-700/30 text-red-200">سري</Badge>}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      الكفاءة <b className="num text-slate-200">{k.skill}</b> · الأم: {k.mother}
                    </span>
                  </div>
                  {!adult ? (
                    <div className="mt-1.5">
                      <Bar value={age} max={ADULT_AGE} color="bg-sky-500" h="h-1.5" />
                      <div className="mt-0.5 text-[10px] text-slate-500">
                        🎓 {stageOf(age)} · الدكتوراه والمناصب بعد {daysToPhd(state, k)} يوم
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <select value={k.position || ''} onChange={(e) => go('appoint', { id: k.id, pos: e.target.value || null })} className="max-w-full rounded-md border border-amber-500/40 bg-slate-800 px-1.5 py-1 text-[11px] font-bold text-amber-100">
                        <option value="">👑 بدون منصب — عيّنه</option>
                        <optgroup label="الوزارات والمناصب">
                          {Object.entries(POSITIONS).map(([p, P]) => {
                            const holder = state.family.children.find((x) => x.position === p && x.id !== k.id);
                            return (
                              <option key={p} value={p}>
                                {P.name} · {P.desc}
                                {holder ? ` (حالياً: ${holder.name})` : ''}
                              </option>
                            );
                          })}
                        </optgroup>
                        {Object.entries(allPositions(state)).some(([, P]) => P.gov) && (
                          <optgroup label="حكّام الدول التابعة">
                            {Object.entries(allPositions(state))
                              .filter(([, P]) => P.gov)
                              .map(([p, P]) => {
                                const holder = state.family.children.find((x) => x.position === p && x.id !== k.id);
                                return (
                                  <option key={p} value={p}>
                                    {P.name}
                                    {holder ? ` (حالياً: ${holder.name})` : ''}
                                  </option>
                                );
                              })}
                          </optgroup>
                        )}
                      </select>
                      {canWed(state, k) && (
                        <select value="" onChange={(e) => { const [sk, sid] = e.target.value.split('|'); if (sk) go('kidwed', { id: k.id, skind: sk, sid }); }} className="max-w-full rounded-md border border-pink-500/40 bg-slate-800 px-1.5 py-1 text-[11px] font-bold text-pink-100" disabled={n.treasury < KID_WEDDING_KWD * KWD}>
                          <option value="">💍 زوّج{k.boy ? 'ه' : 'ها'} ({KID_WEDDING_KWD.toLocaleString('en')} د.ك)</option>
                          {spouseOptions(state, k).map((o) => (
                            <option key={o.kind + o.id} value={`${o.kind}|${o.id}`}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      )}
                      {k.boy && k.trait === 'athlete' && !k.player && age >= 17 && (
                        <Btn size="sm" variant="blue" onClick={() => go('club', { id: k.id })}>
                          ⚽ ضمه للنادي
                        </Btn>
                      )}
                      {k.player && <Badge color="bg-emerald-600/30 text-emerald-200">لاعب في النادي</Badge>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {kids.length > 10 && (
            <Btn size="sm" className="mt-2 w-full" onClick={() => setAllKids(!allKids)}>
              {allKids ? 'عرض أقل' : `كل الأبناء والأحفاد (${kids.length})`}
            </Btn>
          )}
          <details className="mt-2 text-[10px] text-slate-500">
            <summary className="cursor-pointer font-bold text-slate-400">كل المناصب ({Object.keys(allPositions(state)).length}) وتأثيرها</summary>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {Object.values(allPositions(state)).map((P) => (
                <div key={P.name}>
                  <b className="text-slate-400">{P.name}:</b> {P.desc}
                </div>
              ))}
            </div>
          </details>
        </Panel>

        <Panel title="حياة الرئيس الخاصة" icon={Sparkles} accent="text-red-400">
          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(AFFAIRS).map(([k, A]) => {
              const left = cd(`affair_${k}`);
              return (
                <Btn
                  key={k}
                  variant="danger"
                  size="sm"
                  disabled={!!left || n.treasury < A.cost}
                  onClick={() => setConfirm({ title: `🤫 ${A.name}؟`, text: `${money(A.cost)} · +3 معنويات للرئيس.\nخطر الفضيحة ${Math.round(A.scandal * 100)}% · خطر مرض منقول (الإيدز) ${Math.round(A.ill * 100)}% · احتمال طفل ${Math.round(A.kid * 100)}%`, yes: 'نعم، بسرية تامة', onYes: () => go('affair', { id: k }) })}
                >
                  <Heart size={14} /> {left ? `${A.name} (${left} يوم)` : `${A.name} ${money(A.cost)}`}
                </Btn>
              );
            })}
            <span className="text-[11px] text-slate-400">عدد العلاقات: {f.affairs}</span>
          </div>
          {f.illness && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-2 text-xs text-red-200">
              <span>
                <HeartPulse size={14} className="inline" /> الرئيس مصاب ({f.illness.name}): -{money(10)}/شهر، اللياقة تنخفض، وخطر التسريب.
              </span>
              <Btn size="sm" variant="blue" disabled={n.treasury < 60} onClick={() => go('treat')}>
                علاج مكثف {money(60)} (35%)
              </Btn>
            </div>
          )}
          <p className="mt-2 text-[10px] text-slate-500">الزوجة الطبيبة تقلل خطر المرض، ورئيس الاستخبارات من أبنائك يقلل خطر التسريب.</p>
        </Panel>
        <SecretariesPanel state={state} dispatch={dispatch} />
      </div>

      <div className="space-y-4">
        <div id="chat-panel">
          <ContactsPanel state={state} dispatch={dispatch} sel={chatSel} onSel={setChatSel} />
        </div>
        <Panel title="حسابات الرئيس على التواصل" icon={Smartphone} accent="text-violet-400" right={<span className="text-[11px] text-slate-400">رعايات +{money(sponsorIncome(state))}/شهر</span>}>
          <div className="grid grid-cols-3 gap-2 text-center">
            {Object.entries(PLATFORMS).map(([k, p]) => (
              <div key={k} className="rounded-xl bg-slate-800/70 p-2">
                <div className="text-xs font-black text-violet-200">@{p.name}</div>
                <div className="num text-lg font-black">{fmtM(so.followers[k])}</div>
                <div className="text-[10px] text-slate-500">{p.desc}</div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between rounded-lg bg-slate-800/60 px-3 py-1.5 text-xs">
            <span>إجمالي المتابعين</span>
            <b className="num text-violet-300">{fmtM(totalFollowers(state))}</b>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {Object.entries(POSTS).map(([k, P]) => {
              const left = cd(`post_${k}`);
              const off = !!left || (k === 'family' && !f.wives.length);
              return (
                <button key={k} type="button" disabled={off} onClick={() => go('post', { id: k })} className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-2 text-right text-[11px] transition hover:border-violet-400/60 disabled:opacity-40">
                  <div className="font-extrabold">
                    <Megaphone size={12} className="inline text-violet-300" /> {P.name}
                  </div>
                  <div className="text-[10px] leading-4 text-slate-400">{left ? `بعد ${left} يوم` : P.desc}</div>
                </button>
              );
            })}
          </div>
          <div className="mt-3 space-y-1.5">
            {so.feed.slice(0, 7).map((p) => (
              <div key={p.id} className="flex items-start gap-2 rounded-lg bg-slate-900/60 p-2">
                <Avatar name={p.who} size="size-7" />
                <div className="min-w-0 text-[11px]">
                  <div className="text-slate-400">
                    <b className="text-slate-200">@{p.who}</b> · {PLATFORMS[p.platform]?.name}
                  </div>
                  <div>{p.text}</div>
                </div>
              </div>
            ))}
            {!so.feed.length && <p className="text-xs text-slate-500">انشر أول منشور ليبدأ التفاعل.</p>}
          </div>
        </Panel>

        <Panel title="نادي المعجبات والمعجبين" icon={Users} accent="text-pink-400" right={<Badge color="bg-pink-600/20 text-pink-200"><span className="num">{so.fanClub}</span> ألف عضو</Badge>}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {so.fans.map((fan) => (
              <div key={fan.id} className="flex flex-col items-center gap-1 rounded-xl bg-slate-900/60 p-2 text-center">
                <Avatar name={fan.name} size="size-14" />
                <div className="w-full truncate text-[10px] font-bold">@{fan.name}</div>
                <div className="text-[10px] text-amber-300">{'★'.repeat(fan.level)}</div>
                <Btn
                  size="sm"
                  variant={fan.unread ? 'warn' : 'ghost'}
                  className="w-full !px-1"
                  onClick={() => {
                    setChatSel(`fan:${fan.id}`);
                    document.getElementById('chat-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  💬 {fan.unread ? 'رسالة!' : 'كلّمها'}
                </Btn>
              </div>
            ))}
          </div>
          {!so.fans.length && <p className="text-xs text-slate-500">المعجبات يظهرن مع الانتصارات والمسابقات ولقاءات المعجبين.</p>}
          <p className="mt-2 text-[10px] text-slate-500">
            <Crown size={11} className="inline" /> المتابعون يكبرون مع الانتصارات والبطولات والرضا الشعبي، ويجلبون دخل رعايات شهري.
          </p>
        </Panel>
      </div>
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
