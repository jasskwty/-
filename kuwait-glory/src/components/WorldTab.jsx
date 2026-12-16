import { useState } from 'react';
import { Ban, Skull, Crosshair, Earth, Flame, Gift, Handshake, Landmark, Plane, Radio, Rocket, Shield, Swords, Truck, Users, Vote } from 'lucide-react';
import { money } from '../game/util';
import { BATTLE_EVERY, FORCE_OPTIONS, KUWAIT_POS, MIN_WAR_LOYALTY, battleOdds, canReach, declareCost, dist, enemyField, previewOdds, warOf } from '../game/war';
import { secOf, visitCost } from '../game/contacts';
import { GCC_AGENDAS, MERGE_OFFERS, coupChance, coupCost, UNION_NAME, allianceCost, annexChance, annexCost, integrateCost, cdLeft, fundCost, gccActive, gccAvg, giftCost, groupName, inciteCost } from '../game/diplomacy';
import { Badge, Bar, Btn, ConfirmDialog, Panel } from './ui';
import { flagOf } from '../game/data';
import Portrait from './Portrait';
import { gccHelp } from '../game/war';

// مضلعات تقريبية للقارات (خط طول، خط عرض)
const LAND = [
  [[-165, 65], [-140, 70], [-95, 72], [-75, 62], [-55, 50], [-65, 45], [-80, 30], [-81, 25], [-97, 26], [-97, 19], [-88, 15], [-80, 8], [-85, 10], [-105, 20], [-117, 32], [-124, 40], [-124, 48], [-135, 58], [-165, 60]],
  [[-45, 60], [-20, 70], [-30, 83], [-60, 82], [-70, 76], [-55, 65]],
  [[-80, 8], [-60, 11], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-68, -55], [-75, -50], [-72, -30], [-70, -18], [-81, -5], [-78, 2]],
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 58], [5, 62], [15, 70], [30, 71], [40, 67], [45, 60], [40, 48], [30, 45], [28, 41], [22, 37], [18, 40], [12, 44], [13, 38], [8, 44], [3, 43], [-5, 36]],
  [[-5, 50], [1, 51], [2, 53], [-3, 58], [-6, 57], [-5, 54]],
  [[-17, 15], [-17, 21], [-10, 30], [-6, 36], [10, 37], [11, 33], [20, 31], [32, 31], [34, 28], [43, 12], [51, 12], [40, -2], [40, -15], [35, -25], [20, -35], [17, -30], [12, -18], [13, -5], [9, 4], [-8, 4], [-15, 10]],
  [[34, 28], [36, 33], [48, 30], [50, 26], [56, 26], [59, 22], [52, 16], [43, 12]],
  [[26, 40], [36, 36], [36, 33], [48, 30], [56, 26], [62, 25], [67, 24], [72, 21], [77, 8], [80, 15], [88, 22], [92, 21], [98, 16], [100, 13], [103, 1], [105, 10], [109, 12], [107, 21], [115, 22], [121, 30], [122, 40], [128, 38], [130, 43], [135, 45], [140, 52], [160, 60], [180, 66], [180, 72], [140, 73], [110, 77], [80, 73], [60, 70], [45, 68], [40, 67], [45, 60], [40, 48], [30, 45], [28, 41]],
  [[130, 31], [136, 34], [141, 38], [142, 45], [140, 41], [134, 35]],
  [[95, 5], [106, -6], [115, -8], [120, -9], [125, -8], [120, -3], [118, 2], [109, 1], [104, -2]],
  [[114, -22], [122, -18], [131, -12], [137, -12], [142, -11], [146, -19], [153, -28], [150, -37], [140, -38], [132, -32], [115, -34]],
  [[44, -25], [49, -14], [50, -16], [47, -25]],
];
const BIG = ['usa', 'canada', 'mexico', 'brazil', 'argentina', 'russia', 'china', 'india', 'australia', 'southafrica', 'indonesia', 'japan', 'nigeria', 'egypt', 'kazakhstan'];
const LABEL_UP = ['bahrain', 'lebanon', 'syria'];
const px = (lon) => lon + 180;
const py = (lat) => 90 - lat;
const VIEWS = {
  world: { box: [0, 12, 360, 150], aspect: 'aspect-[12/5]', k: 3.6, label: 'العالم' },
  me: { box: [203, 46, 50, 36], aspect: 'aspect-[25/18]', k: 0.5, label: 'الشرق الأوسط' },
};

export function statusOf(s, c) {
  if (c.occupied) return c.annexed ? { key: 'annexed', color: '#22c55e', label: 'جزء من الدولة' } : { key: 'occupied', color: '#10b981', label: 'محتلة' };
  if (warOf(s, c.id)) return { key: 'war', color: '#f97316', label: 'حرب' };
  if (c.captured) return { key: 'partial', color: '#84cc16', label: `${c.captured}/${c.provinces.length} أقاليم` };
  if (c.allied) return { key: 'ally', color: '#38bdf8', label: 'حليف' };
  if (canReach(s, c)) return { key: 'reach', color: '#fbbf24', label: 'في المتناول' };
  return { key: 'far', color: '#475569', label: 'بعيدة' };
}

function WorldMap({ state, sel, onSelect, view }) {
  const V = VIEWS[view];
  const k = V.k;
  const [x0, y0, w, h] = V.box;
  const inView = (c) => px(c.lon) >= x0 - 2 && px(c.lon) <= x0 + w + 2 && py(c.lat) >= y0 - 2 && py(c.lat) <= y0 + h + 2;
  return (
    <svg viewBox={V.box.join(' ')} className="h-full w-full">
      <rect x={x0} y={y0} width={w} height={h} fill="#06101d" />
      {LAND.map((poly, i) => (
        <polygon key={i} points={poly.map(([lo, la]) => `${px(lo)},${py(la)}`).join(' ')} fill="#0f2235" stroke="#1d4060" strokeWidth={0.15 * k} />
      ))}
      {state.wars.map((wr) => {
        const c = state.countries.find((x) => x.id === wr.cid);
        return <line key={`w${c.id}`} x1={px(KUWAIT_POS.lon)} y1={py(KUWAIT_POS.lat)} x2={px(c.lon)} y2={py(c.lat)} stroke="#f97316" strokeWidth={0.35 * k} strokeDasharray={`${k} ${k * 0.6}`} opacity={0.85} />;
      })}
      <circle cx={px(KUWAIT_POS.lon)} cy={py(KUWAIT_POS.lat)} r={2.6 * k} fill="#10b981" opacity="0.18" />
      <circle cx={px(KUWAIT_POS.lon)} cy={py(KUWAIT_POS.lat)} r={1.2 * k} fill="#10b981" stroke="#d1fae5" strokeWidth={0.25 * k} />
      {view === 'me' && <text x={px(KUWAIT_POS.lon)} y={py(KUWAIT_POS.lat) - 1.8 * k} textAnchor="middle" fontSize={2.4 * k} fontWeight="900" fill="#a7f3d0">
        {state.nationName === 'الكويت' ? 'الكويت' : '★ الاتحاد'}
      </text>}
      {state.countries.map((c) => {
        const st = statusOf(state, c);
        const isSel = sel === c.id;
        const near = dist(c, KUWAIT_POS) < 22;
        const showLabel = view === 'me' ? inView(c) : (BIG.includes(c.id) && !near) || isSel || st.key === 'war';
        const up = view === 'me' && LABEL_UP.includes(c.id);
        return (
          <g key={c.id} className="cursor-pointer" onClick={() => onSelect(c.id)}>
            {st.key === 'war' && <circle cx={px(c.lon)} cy={py(c.lat)} r={2 * k} fill="#f97316" opacity="0.25" className="pulse-red" />}
            <circle cx={px(c.lon)} cy={py(c.lat)} r={(isSel ? 1.25 : 0.9) * k} fill={st.color} fillOpacity={st.key === 'far' ? 0.5 : 0.9} stroke={isSel ? '#fff' : '#020617'} strokeWidth={(isSel ? 0.35 : 0.15) * k} />
            {c.funded && <circle cx={px(c.lon)} cy={py(c.lat)} r={1.5 * k} fill="none" stroke="#a855f7" strokeWidth={0.2 * k} strokeDasharray={`${0.4 * k} ${0.3 * k}`} />}
            {showLabel && (
              <text x={px(c.lon)} y={py(c.lat) + (up ? -1.8 : 3) * k} textAnchor="middle" fontSize={(view === 'me' ? 2.3 : 2) * k} fontWeight="800" fill={isSel ? '#fde68a' : '#cbd5e1'}>
                {c.name}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function ProvinceChips({ c, war }) {
  return (
    <div className="flex flex-wrap gap-1">
      {c.provinces.map((p, i) => {
        const done = i < c.captured || c.occupied;
        const cur = war && i === c.captured;
        return (
          <span key={p} className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${done ? 'bg-emerald-600/30 text-emerald-200' : cur ? 'bg-orange-600/30 text-orange-200 ring-1 ring-orange-400/60' : 'bg-slate-800 text-slate-400'}`}>
            {done ? '🇰🇼 ' : cur ? '⚔️ ' : ''}
            {p}
            {i === c.provinces.length - 1 ? ' ★' : ''}
          </span>
        );
      })}
    </div>
  );
}

export function FrontCard({ state, war, dispatch, ask }) {
  const c = state.countries.find((x) => x.id === war.cid);
  const odds = battleOdds(state, war);
  const next = Math.max(0, war.nextDay - state.day);
  const airCd = Math.max(0, (war.airReady || 0) - state.day);
  return (
    <div className="rounded-xl border border-orange-500/40 bg-orange-950/20 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-black">
          <Swords size={16} className="text-orange-400" /> جبهة {c.name}
          <Badge color="bg-slate-800 text-slate-300">اليوم {state.day - war.startDay} · {war.battles} معركة</Badge>
        </div>
        <span className={`num text-xs font-black ${odds > 0.6 ? 'text-emerald-400' : odds > 0.42 ? 'text-amber-400' : 'text-red-400'}`}>فرصة المعركة القادمة {Math.round(odds * 100)}%</span>
      </div>
      <ProvinceChips c={c} war={war} />
      <div className="mt-2">
        <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
          <span>التقدم نحو {c.provinces[c.captured]}</span>
          <span className="num">{Math.round(war.progress)}%</span>
        </div>
        <Bar value={war.progress} color="bg-orange-500" h="h-2" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
        <div>
          <div className="flex justify-between text-slate-400">
            <span>🇰🇼 قواتنا</span>
            <b className="num text-emerald-300">{Math.round(war.force)}</b>
          </div>
          <Bar value={war.force} max={Math.max(war.force0, war.force)} color="bg-emerald-500" h="h-1.5" />
        </div>
        <div>
          <div className="flex justify-between text-slate-400">
            <span>🛡️ جيش العدو</span>
            <b className="num text-red-300">{Math.round(war.enemy)}</b>
          </div>
          <Bar value={war.enemy} max={war.enemy0 * 1.2} color="bg-red-500" h="h-1.5" />
        </div>
      </div>
      <div className="mt-2 space-y-0.5 text-[11px]">
        {war.log.slice(0, 3).map((l, i) => (
          <div key={i} className={l.win ? 'text-emerald-300/90' : 'text-red-300/90'}>
            {l.win ? '✔' : '✖'} {l.txt}
          </div>
        ))}
        {!war.log.length && <div className="text-slate-500">القوات تتقدم نحو خط المواجهة...</div>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="me-auto text-[10px] text-slate-400">المعركة القادمة بعد {next || 'أقل من'} {next ? 'يوم' : 'يوم'} · معركة كل {BATTLE_EVERY} أيام</span>
        <Btn size="sm" variant="blue" disabled={state.nation.military < 15} onClick={() => dispatch({ type: 'WAR_ACTION', id: c.id, kind: 'reinforce' })}>
          <Truck size={14} /> تعزيزات
        </Btn>
        <Btn size="sm" variant="warn" disabled={airCd > 0 || state.nation.treasury < 40} onClick={() => dispatch({ type: 'WAR_ACTION', id: c.id, kind: 'air' })}>
          <Plane size={14} /> {airCd ? `غارة (${airCd} يوم)` : `غارة جوية ${money(40)}`}
        </Btn>
        <Btn size="sm" onClick={() => ask({ title: `🕊️ هدنة مع ${c.name}؟`, text: `ستعود القوات (${Math.round(war.force)}) إلى الوطن${c.captured ? ` ونحتفظ بـ${c.provinces.slice(0, c.captured).join('، ')}` : ''}.\n+3 سمعة.`, yes: 'توقيع الهدنة', variant: 'blue', onYes: () => dispatch({ type: 'WAR_ACTION', id: c.id, kind: 'ceasefire' }) })}>
          هدنة
        </Btn>
      </div>
    </div>
  );
}

function Stat({ label, v, cls = 'text-slate-100' }) {
  return (
    <div className="rounded bg-slate-800/70 px-1 py-1 text-center text-[10px] text-slate-400">
      {label}
      <div className={`num text-xs font-black ${cls}`}>{v}</div>
    </div>
  );
}

function CountryDetail({ state, c, dispatch, ask }) {
  const n = state.nation;
  const war = warOf(state, c.id);
  const st = statusOf(state, c);
  const reach = canReach(state, c);
  const cost = declareCost(c);
  const go = (kind) => dispatch({ type: 'DIPLO', id: c.id, kind });
  const giftCd = cdLeft(state, c, 'gift');
  const incCd = cdLeft(state, c, 'incite');
  const annCd = cdLeft(state, c, 'annex');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-3xl leading-none">{flagOf(c.id)}</span>
        <span className="text-xl font-black">{c.name}</span>
        {!c.occupied && (
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            <Portrait seed={c.ruler} kind="man" size={30} crown={c.puppet} /> {c.ruler}
          </span>
        )}
        <Badge color="bg-slate-800 text-slate-200">
          <span style={{ color: st.color }}>●</span> {st.label}
        </Badge>
        {!c.occupied && <Badge color={c.hostility > 65 ? 'bg-red-600/30 text-red-300' : c.hostility < 30 ? 'bg-sky-600/30 text-sky-200' : 'bg-amber-600/20 text-amber-300'}>العلاقة {Math.round(100 - c.hostility)}%</Badge>}
        {c.sanctionedByUs && <Badge color="bg-red-700/40 text-red-200">⛔ عقوباتنا</Badge>}
        {c.funded && <Badge color="bg-purple-700/40 text-purple-200">📡 نموّل «{groupName(c)}»</Badge>}
        {c.puppet && <Badge color="bg-amber-600/30 text-amber-200">👔 حاكم موالٍ</Badge>}
        {c.marriage && <Badge color="bg-pink-600/30 text-pink-200">💍 مصاهرة</Badge>}
        {c.conscripted && <Badge color="bg-violet-600/30 text-violet-200">مُجنَّدة</Badge>}
        {c.confiscated && <Badge color="bg-fuchsia-600/30 text-fuchsia-200">لاعبون مُصادرون</Badge>}
      </div>
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
        <Stat label="🛡️ دفاع" v={c.defense} />
        <Stat label="⚔️ جيش ميداني" v={enemyField(state, c)} cls="text-red-300" />
        <Stat label="🛢️ نفط" v={`+${c.oil}%`} cls="text-amber-300" />
        <Stat label="⚡ كهرباء" v={`+${c.power}%`} cls="text-yellow-300" />
        <Stat label="💰 ثروة" v={`${c.loot}M`} cls="text-emerald-300" />
        <Stat label="⚽ مواهب" v={c.talent} cls="text-sky-300" />
      </div>
      <ProvinceChips c={c} war={war} />
      {(c.insurgency > 0 || c.funded) && !c.occupied && (
        <div>
          <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
            <span>تمرد «{groupName(c)}» (يضعف الجيش ويجلب طلبات المساعدة)</span>
            <span className="num">{Math.round(c.insurgency)}%</span>
          </div>
          <Bar value={c.insurgency} color="bg-purple-500" h="h-1.5" />
        </div>
      )}
      {c.occupied && (
        <>
          <div>
            <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
              <span>الاضطراب الشعبي</span>
              <span className="num">{Math.round(c.unrest)}%</span>
            </div>
            <Bar value={c.unrest} color={c.unrest > 60 ? 'bg-red-500' : c.unrest > 35 ? 'bg-amber-500' : 'bg-emerald-500'} h="h-1.5" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Btn variant="warn" size="sm" disabled={c.conscripted} onClick={() => ask({ title: `🪖 تجنيد إجباري في ${c.name}`, text: `ضم ${c.manpower} ألف شاب للجيش (+${Math.round(c.manpower * 0.5)} قوة).\n-6 سمعة، +20 اضطراب.`, yes: 'فرض التجنيد', variant: 'warn', onYes: () => dispatch({ type: 'CONSCRIPT', id: c.id }) })}>
              <Users size={14} /> تجنيد إجباري
            </Btn>
            <Btn variant="blue" size="sm" disabled={c.confiscated} onClick={() => ask({ title: `⚽ مصادرة نجوم ${c.name}`, text: `ضم ${c.talent >= 70 ? 4 : 3} من أفضل لاعبي ${c.name} (~${c.talent}) للنادي، مؤهلون للمنتخب فوراً.\n-5 سمعة.`, yes: 'صادِر اللاعبين', variant: 'blue', onYes: () => dispatch({ type: 'CONFISCATE', id: c.id }) })}>
              <Crosshair size={14} /> مصادرة اللاعبين
            </Btn>
            <Btn size="sm" disabled={n.treasury < 60} onClick={() => dispatch({ type: 'SUPPRESS', id: c.id })}>
              <Flame size={14} /> تهدئة ({money(60)})
            </Btn>
            {!c.annexed && (
              <Btn size="sm" variant="gold" disabled={c.unrest > 45 || n.treasury < integrateCost(c)} title={c.unrest > 45 ? 'خفّض الاضطراب تحت 45% أولاً' : undefined} onClick={() => ask({ title: `🇰🇼 دمج ${c.name} رسمياً؟`, text: `التكلفة ${money(integrateCost(c))}.\nتصبح جزءاً من الدولة: اضطراب -20 ويزيد ببطء شديد، لا تثير المعارضة ولا تحالفات التحرير. +2 سمعة، +2 رضا.`, yes: 'ادمجها', variant: 'blue', onYes: () => dispatch({ type: 'DIPLO', id: c.id, kind: 'integrate' }) })}>
                <Vote size={14} /> دمج رسمي {c.unrest > 45 ? '(اضطراب ≤45%)' : money(integrateCost(c))}
              </Btn>
            )}
            <Btn size="sm" onClick={() => ask({ title: `الانسحاب من ${c.name}؟`, text: 'نخسر البلد بالكامل. +7 سمعة، -5 ولاء.', yes: 'انسحاب', variant: 'blue', onYes: () => dispatch({ type: 'WITHDRAW', id: c.id }) })}>
              انسحاب
            </Btn>
          </div>
        </>
      )}
      {war && <FrontCard state={state} war={war} dispatch={dispatch} ask={ask} />}
      {!c.occupied && !war && (
        <>
          <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-2.5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs font-black text-red-200">
              <span>
                <Swords size={14} className="inline" /> إعلان حرب · {money(cost)} + {money(0.25)}/جندي شهرياً
              </span>
              {!reach && <span className="text-slate-400">بعيدة: احتل أو تحالف مع دولة قريبة منها أولاً</span>}
              {reach && n.loyalty < MIN_WAR_LOYALTY && <span className="text-red-300">الجيش يرفض: الولاء أقل من {MIN_WAR_LOYALTY}%</span>}
              {c.allied && <span className="text-sky-300">حليف: افسخ التحالف أولاً</span>}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {FORCE_OPTIONS.map((f) => {
                const force = Math.round(n.military * f.key);
                const p = previewOdds(state, c, f.key);
                return (
                  <Btn
                    key={f.key}
                    size="sm"
                    variant="danger"
                    disabled={!reach || c.allied || n.loyalty < MIN_WAR_LOYALTY || n.treasury < cost || force < 10}
                    onClick={() =>
                      ask({
                        title: `⚔️ ${f.label} على ${c.name}؟`,
                        text: `${force} ألف جندي (${Math.round(f.key * 100)}% من الجيش) · التكلفة ${money(cost)}\nجيش العدو الميداني: ${enemyField(state, c)} · فرصة أول معركة ${Math.round(p * 100)}%\n\nالحرب تدور معركة كل ${BATTLE_EVERY} أيام، إقليماً بعد إقليم: ${c.provinces.join(' ← ')}.\nكل إقليم يسقط يجلب جزءاً من الغنائم والنفط. -4 سمعة.`,
                        yes: 'أطلقوا الحملة',
                        onYes: () => dispatch({ type: 'WAR_DECLARE', id: c.id, frac: f.key }),
                      })
                    }
                    className="flex-col !gap-0"
                  >
                    <span>{f.label}</span>
                    <span className="num text-[10px] opacity-80">
                      {force} · {Math.round(p * 100)}%
                    </span>
                  </Btn>
                );
              })}
            </div>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <Btn
              size="sm"
              variant="danger"
              className="sm:col-span-2"
              disabled={c.puppet || cdLeft(state, c, 'coup') > 0 || n.treasury < coupCost(c)}
              onClick={() =>
                ask({
                  title: `🕯️ اغتيال حاكم ${c.name}؟`,
                  text: `الهدف: ${c.ruler}\nالتكلفة ${money(coupCost(c))} · فرصة النجاح ${Math.round(coupChance(state, c) * 100)}%\n\nالنجاح: نضع حاكماً موالياً يحبنا (حليف، علاقة 100%، +35% لفرصة الاندماج، وقد يطلب الاندماج بنفسه).\nالفشل: عداء كامل، و50% فضيحة دولية.`,
                  yes: 'نفّذوا العملية',
                  onYes: () => go('coup'),
                })
              }
            >
              <Skull size={14} /> {c.puppet ? `${c.ruler} موالٍ لنا` : cdLeft(state, c, 'coup') ? `اغتيال (${cdLeft(state, c, 'coup')} يوم)` : `اغتيال الحاكم ${c.ruler} · ${money(coupCost(c))} · ${Math.round(coupChance(state, c) * 100)}%`}
            </Btn>
            <Btn size="sm" variant="ghost" disabled={!!(state.cooldowns[`visit_${c.id}`] > state.day) || n.treasury < visitCost} onClick={() => dispatch({ type: 'VISIT', id: c.id })}>
              <Plane size={14} /> زيارة رسمية ({secOf(state, c.id)?.name} ❤️{Math.round(secOf(state, c.id)?.affection || 0)}%)
            </Btn>
            <Btn size="sm" disabled={giftCd > 0 || n.treasury < giftCost(c)} onClick={() => go('gift')}>
              <Gift size={14} /> {giftCd ? `هدايا (${giftCd} يوم)` : `هدايا واستثمارات ${money(giftCost(c))}`}
            </Btn>
            {c.allied ? (
              <Btn size="sm" onClick={() => ask({ title: `فسخ التحالف مع ${c.name}؟`, text: '+30 عداء، -3 سمعة.', yes: 'فسخ', onYes: () => go('unally') })}>
                <Handshake size={14} /> فسخ التحالف
              </Btn>
            ) : (
              <Btn size="sm" variant="blue" disabled={c.hostility > 35 || n.treasury < allianceCost(c)} title={c.hostility > 35 ? 'يتطلب علاقة 65% فأكثر' : undefined} onClick={() => go('alliance')}>
                <Handshake size={14} /> تحالف {money(allianceCost(c))} {c.hostility > 35 ? '(علاقة ≥65%)' : ''}
              </Btn>
            )}
            <Btn size="sm" variant={c.sanctionedByUs ? 'warn' : 'ghost'} disabled={c.allied} onClick={() => go('sanction')}>
              <Ban size={14} /> {c.sanctionedByUs ? 'رفع العقوبات' : 'فرض عقوبات (تضعف جيشهم)'}
            </Btn>
            <Btn size="sm" variant={c.funded ? 'warn' : 'ghost'} disabled={c.allied} onClick={() => (c.funded ? go('fund') : ask({ title: `📡 تمويل «${groupName(c)}» في ${c.name}؟`, text: `${money(fundCost(c))} شهرياً. التمرد يكبر وينهك جيشهم، وقد تطلب حكومتهم مساعدتنا وتدفع لنا... فنسحب جماعتنا ونقبض الثمن 🎭\nإذا وصل التمرد 100% تسقط الحكومة ونقرر مصيرها.\nخطر الانكشاف شهرياً.`, yes: 'ابدأ التمويل', variant: 'warn', onYes: () => go('fund') }))}>
              <Radio size={14} /> {c.funded ? 'إيقاف تمويل الجماعة' : `تمويل جماعة ${money(fundCost(c))}/شهر`}
            </Btn>
            <Btn size="sm" disabled={c.allied || incCd > 0 || n.treasury < inciteCost(c)} onClick={() => go('incite')}>
              <Flame size={14} /> {incCd ? `انتفاضة (${incCd} يوم)` : `إشعال انتفاضة ${money(inciteCost(c))}`}
            </Btn>
          </div>
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs font-black text-amber-200">
              <span>
                <Vote size={14} className="inline" /> دمج {c.name} مع الكويت
              </span>
              {annCd > 0 && <span className="text-slate-300">محاولة جديدة بعد {annCd} يوم</span>}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {Object.entries(MERGE_OFFERS).map(([t, o]) => {
                const cost = annexCost(c, t);
                const p = annexChance(state, c, t);
                return (
                  <Btn
                    key={t}
                    size="sm"
                    variant={t === 'pressure' ? 'danger' : 'gold'}
                    className="flex-col !gap-0"
                    disabled={annCd > 0 || n.treasury < cost}
                    onClick={() =>
                      ask({
                        title: `${o.icon} ${o.label}: ${c.name}`,
                        text: `التكلفة ${money(cost)} · فرصة القبول ${Math.round(p * 100)}%\n\n${t === 'pressure' ? 'تهديد عسكري: تعتمد على قوة جيشك مقابل دفاعهم. النجاح: -6 سمعة واضطراب 30%. الفشل: عداء +25.' : t === 'generous' ? 'استثمارات ضخمة وامتيازات لشعبهم. إذا رفضوا يرجع لك نصف المبلغ.' : 'استفتاء شعبي. العلاقة الجيدة والتحالف والسمعة ترفع الفرصة.'}\n\nعند النجاح: البلد كله يصبح جزءاً من الدولة: نفطه وكهرباؤه وثروته، بلا حرب.`,
                        yes: 'قدّم العرض',
                        variant: t === 'pressure' ? 'danger' : 'blue',
                        onYes: () => dispatch({ type: 'DIPLO', id: c.id, kind: 'annex', tier: t }),
                      })
                    }
                  >
                    <span>
                      {o.icon} {o.label}
                    </span>
                    <span className="num text-[10px] opacity-80">
                      {money(cost)} · {Math.round(p * 100)}%
                    </span>
                  </Btn>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-slate-400">ارفع الفرصة بالهدايا والتحالف والسمعة، أو أضعفهم بالعقوبات والانتفاضات قبل الضغط.</p>
          </div>
        </>
      )}
    </div>
  );
}

const FILTERS = [
  { id: 'reach', label: 'في المتناول' },
  { id: 'mine', label: 'لنا وحلفاؤنا' },
  { id: 'all', label: 'كل الدول' },
];

function GccPanel({ state, dispatch }) {
  const g = state.gcc;
  if (!g) return null;
  if (g.unified)
    return (
      <Panel title={UNION_NAME} icon={Landmark} accent="text-amber-300">
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm leading-7">🌟 الخليج أصبح دولة واحدة تحت قيادتك بعد {g.meetings} اجتماعاً. نفط وجيوش ومواهب الخليج كلها لك.</div>
        <div className="mt-2 rounded-lg border border-sky-500/40 bg-sky-950/30 p-2 text-xs">🛡️ اتفاقية الحماية الخليجية الدائمة: جيش الاتحاد كاملاً يدافع عنك ضد أي غزو.</div>
      </Panel>
    );
  const act = gccActive(state);
  const avg = gccAvg(state);
  const nextIn = 7 - (state.day % 7);
  return (
    <Panel title="مجلس التعاون: مشروع الوحدة الخليجية" icon={Landmark} accent="text-amber-300" right={<span className="text-[11px] text-slate-400">الاجتماع القادم بعد {nextIn} يوم</span>}>
      <div className="mb-2 rounded-lg border border-sky-500/40 bg-sky-950/30 p-2 text-xs leading-5">
        🛡️ <b>اتفاقية الحماية الخليجية الدائمة: مفعّلة</b> — إذا هددتنا أي دولة بالغزو تتحرك جيوش الخليج معنا (+<span className="num">{gccHelp(state) + 60}</span> قوة دفاع).
      </div>
      <div className="space-y-1.5">
        {g.members.map((m) => {
          const c = state.countries.find((x) => x.id === m);
          const v = g.support[m];
          const out = !act.includes(m);
          return (
            <div key={m} className="grid grid-cols-[70px_1fr_40px] items-center gap-2 text-xs">
              <span className="font-bold">{flagOf(c.id)} {c.name}</span>
              {out ? <span className="text-[10px] text-emerald-300">{c.annexed ? 'انضمت' : 'تحت سيطرتنا'}</span> : <Bar value={v} color={v >= 60 ? 'bg-emerald-500' : v >= 45 ? 'bg-amber-500' : 'bg-red-500'} h="h-2" />}
              <span className="num text-left font-black">{out ? '✓' : `${Math.round(v)}%`}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between rounded-lg bg-slate-800/60 px-3 py-1.5 text-xs">
        <span>متوسط التأييد</span>
        <b className={`num ${avg >= 70 ? 'text-emerald-300' : 'text-amber-300'}`}>{Math.round(avg)}% / 70%</b>
      </div>
      <div className="mt-3 text-xs font-black text-slate-300">جدول أعمال الاجتماع الأسبوعي:</div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {Object.entries(GCC_AGENDAS).map(([k, a]) => (
          <button key={k} type="button" onClick={() => dispatch({ type: 'GCC_AGENDA', key: k })} className={`rounded-lg border p-2 text-right text-[11px] transition ${g.agenda === k ? 'border-amber-400/70 bg-amber-500/15' : 'border-slate-700/60 bg-slate-900/60 hover:bg-slate-800'}`}>
            <div className="font-extrabold">{a.label}</div>
            <div className="text-[10px] leading-4 text-slate-400">{a.desc}</div>
            {a.cost > 0 && <div className="text-[10px] text-amber-300">{money(a.cost)}/أسبوع</div>}
          </button>
        ))}
      </div>
      {g.last && <p className="mt-2 text-[11px] text-slate-400">آخر اجتماع (#{g.meetings}): {g.last.text}</p>}
      <p className="mt-1 text-[11px] leading-5 text-slate-500">الحروب على الخليج تنسف التأييد، والسمعة العالية والهدايا ترفعه. عند نجاح التصويت يندمج الخليج كله في دولة واحدة.</p>
    </Panel>
  );
}

function HouthiPanel({ state, dispatch }) {
  const h = state.houthis;
  if (!h) return null;
  const labels = { hostile: 'معادون', funded: 'نموّلهم سراً', truce: 'هدنة', destroyed: 'انتهوا', allied: 'حلفاء' };
  return (
    <Panel title="جماعة الحوثي" icon={Rocket} accent="text-lime-300" right={<Badge color="bg-slate-800 text-slate-200">{labels[h.status]}</Badge>}>
      {h.status === 'destroyed' ? (
        <p className="text-sm text-slate-400">لم يعد للجماعة وجود بعد السيطرة على اليمن.</p>
      ) : (
        <>
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>قوة الجماعة (تحمي صنعاء وتعز وتهاجم الناقلات)</span>
            <span className="num">{Math.round(h.strength)}</span>
          </div>
          <Bar value={h.strength} color="bg-lime-500" h="h-2" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Btn size="sm" variant="danger" disabled={state.nation.treasury < 50} onClick={() => dispatch({ type: 'HOUTHI', kind: 'strike' })}>
              <Plane size={14} /> ضربات جوية {money(50)}
            </Btn>
            <Btn size="sm" disabled={h.status === 'truce' || state.nation.treasury < 70} onClick={() => dispatch({ type: 'HOUTHI', kind: 'truce' })}>
              هدنة {money(70)}
            </Btn>
            <Btn size="sm" variant={h.status === 'funded' ? 'warn' : 'ghost'} onClick={() => dispatch({ type: 'HOUTHI', kind: 'fund' })}>
              <Radio size={14} /> {h.status === 'funded' ? 'إيقاف الدعم' : `تمويلهم ضد خصومنا ${money(15)}/شهر`}
            </Btn>
          </div>
        </>
      )}
    </Panel>
  );
}

export default function WorldTab({ state, dispatch }) {
  const [sel, setSel] = useState(state.wars[0]?.cid || 'iraq');
  const [view, setView] = useState('me');
  const [filter, setFilter] = useState('reach');
  const [confirm, setConfirm] = useState(null);
  const n = state.nation;
  const c = state.countries.find((x) => x.id === sel) || state.countries[0];
  const list = state.countries
    .filter((x) => (filter === 'all' ? true : filter === 'mine' ? x.occupied || x.allied || x.captured || warOf(state, x.id) : canReach(state, x) && !x.occupied))
    .sort((a, b) => a.defense - b.defense);
  const owned = state.countries.filter((x) => x.occupied).length;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Panel
          title="خريطة العمليات العالمية"
          icon={Earth}
          accent="text-orange-400"
          right={
            <div className="flex gap-1">
              {Object.entries(VIEWS).map(([k, v]) => (
                <Btn key={k} size="sm" variant={view === k ? 'blue' : 'ghost'} onClick={() => setView(k)}>
                  {v.label}
                </Btn>
              ))}
            </div>
          }
        >
          <div className={`${VIEWS[view].aspect} overflow-hidden rounded-xl border border-slate-700/60`}>
            <WorldMap state={state} sel={sel} onSelect={setSel} view={view} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400">
            {[
              ['#10b981', 'محتلة/منضمة'],
              ['#f97316', 'حرب'],
              ['#84cc16', 'أقاليم محتلة'],
              ['#38bdf8', 'حليف'],
              ['#fbbf24', 'في المتناول'],
              ['#475569', 'بعيدة'],
            ].map(([col, l]) => (
              <span key={l}>
                <span style={{ color: col }}>●</span> {l}
              </span>
            ))}
            <span className="text-purple-300">◌ جماعة نموّلها</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-lg bg-slate-800/60 p-1.5">
              🌍 تحت سيطرتنا <b className="num block text-base text-emerald-300">{owned}/{state.countries.length}</b>
            </div>
            <div className="rounded-lg bg-slate-800/60 p-1.5">
              ⚔️ جبهات مفتوحة <b className="num block text-base text-orange-300">{state.wars.length}</b>
            </div>
            <div className="rounded-lg bg-slate-800/60 p-1.5">
              🪖 الجيش في الوطن <b className="num block text-base text-red-300">{Math.round(n.military)}</b>
            </div>
          </div>
        </Panel>
        <Panel title="ملف الدولة المختارة" icon={Shield} accent="text-amber-300">
          <CountryDetail state={state} c={c} dispatch={dispatch} ask={setConfirm} />
        </Panel>
      </div>

      {state.wars.length > 0 && (
        <Panel title="الجبهات المشتعلة" icon={Swords} accent="text-orange-400">
          <div className="grid gap-3 lg:grid-cols-2">
            {state.wars.map((w) => (
              <FrontCard key={w.cid} state={state} war={w} dispatch={dispatch} ask={setConfirm} />
            ))}
          </div>
        </Panel>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Panel
          title="دول العالم"
          icon={Earth}
          accent="text-sky-400"
          right={
            <div className="flex gap-1">
              {FILTERS.map((f) => (
                <Btn key={f.id} size="sm" variant={filter === f.id ? 'blue' : 'ghost'} onClick={() => setFilter(f.id)}>
                  {f.label}
                </Btn>
              ))}
            </div>
          }
        >
          <div className="grid max-h-[480px] gap-1.5 overflow-y-auto pe-1 sm:grid-cols-2">
            {list.map((x) => {
              const st = statusOf(state, x);
              const p = !x.occupied && canReach(state, x) && !warOf(state, x.id) ? previewOdds(state, x, 0.5) : null;
              return (
                <button key={x.id} type="button" onClick={() => setSel(x.id)} className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-right text-xs transition ${sel === x.id ? 'border-amber-400/70 bg-slate-800/80' : 'border-slate-700/60 bg-slate-900/60 hover:bg-slate-800/60'}`}>
                  <span className="flex min-w-0 items-center gap-1.5 font-extrabold">
                    <span style={{ color: st.color }}>●</span>
                    <span>{flagOf(x.id)}</span>
                    <span className="truncate">{x.name}</span>
                    {x.funded && <span title="نموّل جماعة">📡</span>}
                    {x.sanctionedByUs && <span title="عقوبات">⛔</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-[10px] text-slate-400">
                    <span>
                      🛡️ <span className="num">{x.defense}</span>
                    </span>
                    <span>
                      ⚽ <span className="num">{x.talent}</span>
                    </span>
                    {p !== null ? <b className={`num w-9 rounded bg-slate-800 px-1 text-center ${p > 0.6 ? 'text-emerald-400' : p > 0.42 ? 'text-amber-400' : 'text-red-400'}`}>{Math.round(p * 100)}%</b> : <b className="text-slate-300">{st.label}</b>}
                  </span>
                </button>
              );
            })}
            {!list.length && <p className="text-xs text-slate-500">لا توجد دول في هذه القائمة.</p>}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-slate-500">النسبة = فرصة أول معركة بحملة واسعة (50% من الجيش). الدول البعيدة تصبح في المتناول عند احتلال أو التحالف مع دولة قريبة منها (أو عبر خطوط إنزال بحرية).</p>
        </Panel>
        <div className="space-y-4">
          <GccPanel state={state} dispatch={dispatch} />
          <HouthiPanel state={state} dispatch={dispatch} />
        </div>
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
