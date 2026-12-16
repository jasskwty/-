import { useEffect, useRef, useState } from 'react';
import { Eye, FastForward, Play, ScrollText, Timer, Zap } from 'lucide-react';
import { matchSetup } from '../game/engine';
import { createLiveMatch, finishInstant, liveXG, matchResultFrom, stepMinute, winnerOf } from '../game/match';
import { TACTICS, POS_AR } from '../game/data';
import { Btn, RatingPill } from './ui';

const W = 105;
const H = 68;
const DEPTH = { GK: 4, DF: 22, MF: 44, FW: 64 };
const OPP_SLOTS = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW'];

function lineup(slots) {
  const groups = {};
  slots.forEach((s, i) => (groups[s] = groups[s] || []).push(i));
  const pos = [];
  Object.entries(groups).forEach(([slot, idx]) => idx.forEach((_, k) => pos.push({ slot, lat: ((k + 1) / (idx.length + 1)) * 100 })));
  return pos;
}

function Pitch({ m }) {
  const p = m.progress;
  const homeSlots = m.userSide === 'h' ? m.userXI.map((x) => x.slot) : OPP_SLOTS;
  const awaySlots = m.userSide === 'a' ? m.userXI.map((x) => x.slot) : OPP_SLOTS;
  const shift = (p - 50) * 0.32;
  const homeDots = lineup(homeSlots).map((d) => {
    const depth = Math.min(95, DEPTH[d.slot] + (d.slot === 'GK' ? shift * 0.1 : shift));
    return { x: W * (1 - depth / 100), y: (H * d.lat) / 100 };
  });
  const awayDots = lineup(awaySlots).map((d) => {
    const depth = Math.min(95, DEPTH[d.slot] - (d.slot === 'GK' ? shift * 0.1 : shift));
    return { x: (W * depth) / 100, y: (H * d.lat) / 100 };
  });
  const bx = W * (1 - p / 100);
  const by = (H * m.lateral) / 100;
  const homeColor = m.userSide === 'h' ? '#10b981' : '#ef4444';
  const awayColor = m.userSide === 'a' ? '#10b981' : '#ef4444';
  const attacker = m.poss === 'h' ? 'h' : 'a';
  return (
    <svg viewBox={`-3 -3 ${W + 6} ${H + 6}`} className="w-full rounded-xl bg-emerald-900 ring-1 ring-emerald-700/60">
      {Array.from({ length: 10 }).map((_, i) => (
        <rect key={i} x={i * 10.5} y="0" width="5.25" height={H} fill="#fff" opacity="0.035" />
      ))}
      <g fill="none" stroke="#d1fae5" strokeOpacity=".55" strokeWidth=".35">
        <rect x="0" y="0" width={W} height={H} />
        <line x1={W / 2} y1="0" x2={W / 2} y2={H} />
        <circle cx={W / 2} cy={H / 2} r="9.15" />
        <rect x="0" y={H / 2 - 20} width="16.5" height="40" />
        <rect x={W - 16.5} y={H / 2 - 20} width="16.5" height="40" />
        <rect x="0" y={H / 2 - 9} width="5.5" height="18" />
        <rect x={W - 5.5} y={H / 2 - 9} width="5.5" height="18" />
        <rect x="-2" y={H / 2 - 3.6} width="2" height="7.2" strokeOpacity=".9" />
        <rect x={W} y={H / 2 - 3.6} width="2" height="7.2" strokeOpacity=".9" />
      </g>
      {/* سهم الهجوم */}
      <g opacity=".5">
        {attacker === 'h' ? <polygon points={`${bx - 8},${by} ${bx - 3},${by - 2.5} ${bx - 3},${by + 2.5}`} fill={homeColor} /> : <polygon points={`${bx + 8},${by} ${bx + 3},${by - 2.5} ${bx + 3},${by + 2.5}`} fill={awayColor} />}
      </g>
      {homeDots.map((d, i) => (
        <circle key={`h${i}`} className="dot" cx={d.x} cy={d.y} r="1.6" fill={homeColor} stroke="#fff" strokeWidth=".3" />
      ))}
      {awayDots.map((d, i) => (
        <circle key={`a${i}`} className="dot" cx={d.x} cy={d.y} r="1.6" fill={awayColor} stroke="#fff" strokeWidth=".3" />
      ))}
      <circle className="ball" cx={bx} cy={by} r="1.25" fill="#fff" stroke="#111" strokeWidth=".3" />
    </svg>
  );
}

const EV_STYLE = {
  goal: 'border-amber-400/60 bg-amber-500/15 text-amber-100 font-black',
  save: 'border-sky-500/30 bg-sky-500/5 text-sky-100',
  chance: 'border-orange-500/30 bg-orange-500/5 text-orange-100',
  yellow: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-100',
  red: 'border-red-500/50 bg-red-500/15 text-red-100 font-bold',
  power: 'border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-100 font-bold',
  info: 'border-slate-600/50 bg-slate-800/60 text-slate-200',
  quiet: 'border-transparent text-slate-400',
};

export default function MatchModal({ state, dispatch }) {
  const [cfg] = useState(() => matchSetup(state, state.pending[0]));
  const [m, setM] = useState(() => (cfg ? createLiveMatch(cfg) : null));
  const [mode, setMode] = useState(null); // null | live | highlights | instant
  const [fast, setFast] = useState(false);
  const [flash, setFlash] = useState(null);
  const feedRef = useRef(null);

  const running = mode && mode !== 'instant' && m && !m.done;
  useEffect(() => {
    if (!running) return undefined;
    const ms = mode === 'highlights' ? (fast ? 160 : 420) : fast ? 70 : 210;
    const t = setInterval(() => {
      setM((prev) => {
        let cur = stepMinute(prev);
        if (mode === 'highlights') {
          let guard = 0;
          while (!cur.done && !cur.flash && guard++ < 7) {
            const last = cur.events[cur.events.length - 1];
            if (last && last.minute === cur.minute && ['goal', 'save', 'red', 'chance'].includes(last.type)) break;
            cur = stepMinute(cur);
          }
        }
        return cur;
      });
    }, ms);
    return () => clearInterval(t);
  }, [running, mode, fast]);

  const flashTimer = useRef(null);
  useEffect(() => {
    if (!m?.flash) return;
    setFlash(m.flash);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1300);
  }, [m?.flash]);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = 0;
  }, [m?.events.length]);

  if (!cfg || !m) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/80">
        <Btn onClick={() => dispatch({ type: 'MATCH_DONE', result: { hg: 0, ag: 0, pens: null } })}>متابعة</Btn>
      </div>
    );
  }

  const userName = cfg.userSide === 'h' ? cfg.homeName : cfg.awayName;
  const userStr = cfg.userSide === 'h' ? cfg.homeStr : cfg.awayStr;
  const oppStr = cfg.userSide === 'h' ? cfg.awayStr : cfg.homeStr;
  const totalPoss = m.possCount.h + m.possCount.a || 1;
  const possH = Math.round((m.possCount.h / totalPoss) * 100);
  const decreeOn = m.minute <= m.decreeUntil && m.decreeUsed;

  const start = (md) => {
    setMode(md);
    if (md === 'instant') setM((prev) => finishInstant(prev));
  };
  const setTactic = (t) => setM((prev) => ({ ...prev, tactic: t, events: [...prev.events, { minute: prev.minute, type: 'info', text: `📋 تغيير تكتيكي: ${userName} يتحول إلى اللعب ${TACTICS[t].label === 'متوازن' ? 'المتوازن' : TACTICS[t].label === 'هجومي' ? 'الهجومي' : 'الدفاعي'}` }] }));
  const decree = () =>
    setM((prev) =>
      prev.decreeUsed
        ? prev
        : { ...prev, decreeUsed: true, decreeUntil: prev.minute + 20, events: [...prev.events, { minute: prev.minute, type: 'power', text: `📜 مرسوم رئاسي عاجل! الرئيس يرفع يده... اللاعبون يركضون كأن حياتهم تعتمد على ذلك! (+7 قوة لمدة 20 دقيقة)` }] }
    );
  const intimidate = () =>
    setM((prev) =>
      prev.intimidationUsed
        ? prev
        : { ...prev, intimidation: true, intimidationUsed: true, events: [...prev.events, { minute: prev.minute, type: 'power', text: `👁️ الرئيس يحدق في الحكم طويلاً ويهمس له بشيء... الحكم يبتلع صافرته.` }] }
    );
  const finish = () => {
    dispatch({ type: 'MATCH_DONE', result: { ...matchResultFrom(m), xiIds: cfg.userXI.map((p) => p.id) } });
  };
  const userWon = m.done && winnerOf(m) === cfg.userSide;
  const draw = m.done && winnerOf(m) === 'd';
  const xg = liveXG(m);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-2 backdrop-blur-sm md:p-6">
      <div className="panel pop relative mx-auto max-w-6xl overflow-hidden">
        <div className={`flex items-center justify-between px-4 py-2 text-xs font-bold ${cfg.isClub ? 'bg-emerald-900/50' : 'bg-sky-900/50'}`}>
          <span>
            {cfg.compName} · {cfg.stage}
          </span>
          {cfg.isFinal && <span className="animate-pulse text-amber-300">🏆 مباراة نهائية</span>}
          <span>{cfg.knockout ? 'خروج المغلوب' : 'دور المجموعات / الدوري'}</span>
        </div>

        {/* لوحة النتيجة */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-4">
          <div className="text-center">
            <div className={`text-lg font-black md:text-2xl ${cfg.userSide === 'h' ? 'text-emerald-300' : 'text-red-300'}`}>{cfg.homeName}</div>
            <div className="text-[11px] text-slate-400">القوة {cfg.homeStr}</div>
          </div>
          <div className="text-center">
            <div className="num flex items-center gap-3 rounded-xl bg-slate-950 px-5 py-2 text-4xl font-black ring-1 ring-slate-700 md:text-5xl">
              <span>{m.hg}</span>
              <span className="text-slate-600">-</span>
              <span>{m.ag}</span>
            </div>
            {m.pens && (
              <div className="num mt-1 flex justify-center gap-1 text-xs font-bold text-amber-300">
                ترجيح <span>{m.pens.h}</span>-<span>{m.pens.a}</span>
              </div>
            )}
            <div className="mt-1 flex items-center justify-center gap-1 text-xs text-slate-300">
              <Timer size={13} /> <span className="num font-black">{m.minute}'</span>
            </div>
          </div>
          <div className="text-center">
            <div className={`text-lg font-black md:text-2xl ${cfg.userSide === 'a' ? 'text-emerald-300' : 'text-red-300'}`}>{cfg.awayName}</div>
            <div className="text-[11px] text-slate-400">القوة {cfg.awayStr}</div>
          </div>
        </div>

        {!mode ? (
          <div className="grid gap-4 px-4 pb-5 md:grid-cols-2">
            <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
              <div className="mb-2 text-sm font-black">تشكيلة {userName}</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                {cfg.userXI.map((p) => (
                  <div key={p.id} className="flex items-center gap-1.5 text-xs">
                    <RatingPill r={p.eff} />
                    <span className={`truncate ${p.isPresident ? 'font-black text-amber-300' : ''}`}>{p.name}</span>
                    <span className="text-[10px] text-slate-500">{POS_AR[p.slot]}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
                <div className="mb-2 text-sm font-black">ميزان القوى</div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="num w-10 font-black text-emerald-300">{userStr}</span>
                  <div className="flex h-3 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div className="bg-emerald-500" style={{ width: `${(userStr / (userStr + oppStr)) * 100}%` }} />
                    <div className="flex-1 bg-red-500" />
                  </div>
                  <span className="num w-10 text-left font-black text-red-300">{oppStr}</span>
                </div>
                <div className="mt-3 text-xs text-slate-400">الخطة التكتيكية:</div>
                <div className="mt-1 grid grid-cols-3 gap-1.5">
                  {Object.entries(TACTICS).map(([k, t]) => (
                    <Btn key={k} size="sm" variant={m.tactic === k ? 'blue' : 'ghost'} onClick={() => setM((prev) => ({ ...prev, tactic: k }))}>
                      {t.label}
                    </Btn>
                  ))}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Btn variant="primary" size="lg" onClick={() => start('live')}>
                  <Play size={18} /> مباشر
                  <span className="text-[10px] font-normal opacity-80">~20ث</span>
                </Btn>
                <Btn variant="blue" size="lg" onClick={() => start('highlights')}>
                  <Eye size={18} /> لقطات
                  <span className="text-[10px] font-normal opacity-80">~10ث</span>
                </Btn>
                <Btn variant="warn" size="lg" onClick={() => start('instant')}>
                  <Zap size={18} /> فوري
                </Btn>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 px-4 pb-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-3">
              <div className="relative">
                <Pitch m={m} />
                {flash && !m.done && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <div className={`pop rounded-2xl px-6 py-3 text-center text-3xl font-black shadow-2xl ${flash.side === cfg.userSide ? 'bg-emerald-500 text-slate-950' : 'bg-red-600 text-white'}`}>
                      {flash.isPresident ? '👑 هدف رئاسي!' : 'هدف!'}
                      <div className="text-sm">{flash.name}</div>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                  <span>الاستحواذ {possH}%</span>
                  <span>
                    التسديدات {m.shots.h} - {m.shots.a}
                  </span>
                  <span>{100 - possH}%</span>
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full">
                  <div className={cfg.userSide === 'h' ? 'bg-emerald-500' : 'bg-red-500'} style={{ width: `${possH}%` }} />
                  <div className={`flex-1 ${cfg.userSide === 'a' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                </div>
                <div className="mt-1 text-center text-[10px] text-slate-500">
                  الخطورة المتوقعة: {xg.xh.toFixed(2)} - {xg.xa.toFixed(2)} {decreeOn && <span className="font-bold text-fuchsia-300">· المرسوم الرئاسي فعّال حتى الدقيقة {m.decreeUntil}</span>}
                </div>
              </div>
              {!m.done && (
                <div className="flex flex-wrap items-center gap-2">
                  {Object.entries(TACTICS).map(([k, t]) => (
                    <Btn key={k} size="sm" variant={m.tactic === k ? 'blue' : 'ghost'} onClick={() => m.tactic !== k && setTactic(k)}>
                      {t.label}
                    </Btn>
                  ))}
                  <span className="mx-1 h-6 w-px bg-slate-700" />
                  <Btn size="sm" variant="gold" disabled={m.decreeUsed} onClick={decree} title="+7 قوة لمدة 20 دقيقة">
                    <ScrollText size={14} /> مرسوم رئاسي
                  </Btn>
                  <Btn size="sm" variant="danger" disabled={m.intimidationUsed} onClick={intimidate} title="لا بطاقات ضد فريقك · -2 سمعة">
                    <Eye size={14} /> ترهيب الحكم
                  </Btn>
                  <span className="mx-1 h-6 w-px bg-slate-700" />
                  <Btn size="sm" variant={fast ? 'warn' : 'ghost'} onClick={() => setFast(!fast)}>
                    <FastForward size={14} /> {fast ? '3x' : '1x'}
                  </Btn>
                  <Btn size="sm" onClick={() => setM((prev) => finishInstant(prev))}>
                    إنهاء فوري
                  </Btn>
                </div>
              )}
              {m.done && (
                <div className={`pop rounded-xl border p-4 text-center ${userWon ? 'border-emerald-400/60 bg-emerald-500/15' : draw ? 'border-slate-500 bg-slate-800/60' : 'border-red-500/60 bg-red-500/10'}`}>
                  <div className="text-2xl font-black">{userWon ? (cfg.isFinal ? '🏆 أبطال!!!' : '🎉 فوز!') : draw ? 'تعادل' : '💔 خسارة'}</div>
                  <div className="mt-1 text-xs text-slate-300">
                    {m.presGoals > 0 ? `👑 الرئيس سجل ${m.presGoals} هدف! ` : ''}
                    {m.scorers.filter((s) => s.side === cfg.userSide).length > 0 && `الهدافون: ${m.scorers.filter((s) => s.side === cfg.userSide).map((s) => `${s.name} ${s.minute}'`).join('، ')}`}
                  </div>
                  <Btn variant="primary" size="lg" className="mt-3" onClick={finish}>
                    متابعة
                  </Btn>
                </div>
              )}
            </div>
            <div className="flex max-h-[520px] flex-col rounded-xl border border-slate-700/60 bg-slate-950/70">
              <div className="border-b border-slate-800 px-3 py-2 text-xs font-black text-slate-300">📻 التعليق المباشر</div>
              <div ref={feedRef} className="flex-1 space-y-1.5 overflow-y-auto p-2">
                {[...m.events].reverse().map((e, i) => (
                  <div key={`${e.minute}-${m.events.length - i}`} className={`fadein rounded-lg border px-2 py-1.5 text-xs leading-5 ${EV_STYLE[e.type] || EV_STYLE.info}`}>
                    <span className="num me-1.5 inline-block min-w-[1.8rem] rounded bg-slate-900 px-1 text-center text-[10px] font-black text-slate-300">{e.minute}'</span>
                    {e.text}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
