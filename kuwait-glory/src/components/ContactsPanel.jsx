import { useState } from 'react';
import { MessageCircle, Plane, UserRound } from 'lucide-react';
import { money } from '../game/util';
import { charm, chatOptions, visitCost } from '../game/contacts';
import { Bar, Btn, Panel } from './ui';
import Portrait, { PhotoCard } from './Portrait';
import { flagOf } from '../game/data';

function contactsOf(state) {
  const f = state.family;
  const list = [];
  f.wives.forEach((w) => list.push({ group: 'الزوجات', type: 'wife', id: w.id, name: w.name, seed: w.name, kind: 'woman' }));
  f.children.forEach((k) => list.push({ group: 'الأبناء', type: 'kid', id: k.id, name: k.name, seed: k.name, kind: k.boy ? 'man' : 'woman' }));
  const secs = Object.values(state.secretaries || {})
    .map((x) => ({ ...x, c: state.countries.find((c) => c.id === x.cid) }))
    .filter((x) => x.c)
    .sort((a, b) => b.affection - a.affection);
  secs.forEach((x) => list.push({ group: 'السكرتيرات', type: 'secretary', id: x.cid, name: `${flagOf(x.cid)} ${x.name} (${x.c.name}) ❤️${Math.round(x.affection)}%`, seed: x.name, kind: 'woman' }));
  state.social.fans.forEach((fan) => list.push({ group: 'المعجبات', type: 'fan', id: fan.id, name: `@${fan.name}${fan.unread ? ' 🔴 رسالة جديدة' : ''}`, seed: fan.name, kind: 'woman' }));
  state.countries.filter((c) => !c.occupied).forEach((c) => list.push({ group: 'حكام الدول', type: 'ruler', id: c.id, name: `${flagOf(c.id)} ${c.ruler} · ${c.name}`, seed: c.ruler, kind: 'man' }));
  return list;
}

export function SecretariesPanel({ state, dispatch }) {
  const [all, setAll] = useState(false);
  const secs = Object.values(state.secretaries || {})
    .map((x) => ({ ...x, c: state.countries.find((c) => c.id === x.cid) }))
    .filter((x) => x.c)
    .sort((a, b) => b.affection - a.affection);
  const shown = all ? secs : secs.slice(0, 6);
  return (
    <Panel title="سكرتيرات الزيارات الرسمية" icon={UserRound} accent="text-rose-400" right={<span className="text-[11px] text-slate-400">وسامة الرئيس <b className="num text-rose-300">{charm(state)}</b>/100 😎</span>}>
      <div className="grid gap-2 sm:grid-cols-2">
        {shown.map((x) => {
          const left = state.cooldowns[`visit_${x.cid}`] && state.day < state.cooldowns[`visit_${x.cid}`] ? state.cooldowns[`visit_${x.cid}`] - state.day : 0;
          const atWar = state.wars.some((w) => w.cid === x.cid);
          return (
            <div key={x.cid} className="rounded-xl border border-rose-500/25 bg-rose-950/15 p-2.5">
              <div className="flex items-center justify-between gap-2 text-sm font-extrabold">
                <Portrait seed={x.name} kind="woman" size={36} />
                <span className="min-w-0 flex-1 truncate">{flagOf(x.cid)} 
                  {x.name} <span className="text-[11px] font-bold text-slate-400">· {x.c.name}</span>
                </span>
                <span className="text-[10px] text-rose-200">{x.affection >= 80 ? 'مغرمة 😍' : x.affection >= 60 ? 'معجبة 😊' : 'تبتسم 🙂'}</span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                <span>الإعجاب</span>
                <Bar value={x.affection} color="bg-rose-500" h="h-1.5" className="flex-1" />
                <span className="num">{Math.round(x.affection)}%</span>
              </div>
              <div className="mt-1 text-[10px] text-slate-500">
                زيارات {x.visits} · سهرات {x.nights}
                {x.affection >= 80 && ' · تساعدك من الداخل (+10% اندماج)'}
              </div>
              {state.family.wives.some((w) => w.secCid === x.cid) ? (
                <div className="mt-1.5 rounded-md bg-pink-600/20 px-2 py-1 text-center text-[11px] font-bold text-pink-200">💍 زوجتك</div>
              ) : (
                <Btn size="sm" variant="warn" className="mt-1.5 w-full" disabled={x.affection < 50} title={x.affection < 50 ? 'تحتاج إعجاب 50%+' : undefined} onClick={() => dispatch({ type: 'CHAT', ctype: 'secretary', id: x.cid, key: 'propose' })}>
                  💍 تزوجها (4,000 د.ك){x.affection < 50 ? ' · إعجاب 50%+' : ''}
                </Btn>
              )}
              <Btn size="sm" variant="ghost" className="mt-1.5 w-full" disabled={!!left || atWar || state.nation.treasury < visitCost} onClick={() => dispatch({ type: 'VISIT', id: x.cid })}>
                <Plane size={13} /> {atWar ? 'حرب: الزيارة مستحيلة' : left ? `زيارة بعد ${left} يوم` : `زيارة رسمية ${money(visitCost)}`}
              </Btn>
            </div>
          );
        })}
      </div>
      <Btn size="sm" className="mt-2 w-full" onClick={() => setAll(!all)}>
        {all ? 'عرض أقل' : `كل السكرتيرات (${secs.length} دولة)`}
      </Btn>
    </Panel>
  );
}

export default function ContactsPanel({ state, dispatch, sel: selProp, onSel }) {
  const list = contactsOf(state);
  const [selLocal, setLocal] = useState(list[0] ? `${list[0].type}:${list[0].id}` : '');
  const sel = selProp ?? selLocal;
  const setSel = onSel ?? setLocal;
  const cur = list.find((x) => `${x.type}:${x.id}` === sel) || list[0];
  const groups = [...new Set(list.map((x) => x.group))];
  const log = cur ? state.chats?.[cur.id] || [] : [];
  const opts = cur ? chatOptions(cur.type) : {};
  return (
    <Panel title="محادثات الرئيس (كلّم الكل)" icon={MessageCircle} accent="text-emerald-400">
      <select value={cur ? `${cur.type}:${cur.id}` : ''} onChange={(e) => setSel(e.target.value)} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm font-bold text-slate-100">
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {list
              .filter((x) => x.group === g)
              .map((x) => (
                <option key={`${x.type}:${x.id}`} value={`${x.type}:${x.id}`}>
                  {x.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {cur && (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-slate-900/70 p-2">
          <Portrait seed={cur.seed} kind={cur.kind} size={44} />
          <div className="min-w-0 truncate text-sm font-extrabold">{cur.name}</div>
        </div>
      )}
      <div className="mt-2 h-64 space-y-1.5 overflow-y-auto rounded-xl bg-slate-950/60 p-2">
        {!log.length && <p className="pt-16 text-center text-xs text-slate-500">ابدأ المحادثة مع {cur?.name}</p>}
        {log.map((m, i) => (
          <div key={i} className={`flex ${m.from === 'me' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-xs leading-5 ${m.from === 'me' ? 'rounded-br-sm bg-emerald-700 text-white' : 'rounded-bl-sm bg-slate-700 text-slate-100'}`}>
              {m.photo && (
                <div className="mb-1">
                  <PhotoCard seed={m.photo} caption={`@${m.photo}`} />
                </div>
              )}
              {m.text}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {Object.entries(opts).map(([k, o]) => {
          const ck = `chat_${cur.id}_${k}`;
          const left = state.cooldowns[ck] && state.day < state.cooldowns[ck] ? state.cooldowns[ck] - state.day : 0;
          return (
            <button key={k} type="button" disabled={!!left} onClick={() => dispatch({ type: 'CHAT', ctype: cur.type, id: cur.id, key: k })} className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-2 text-right text-[11px] transition hover:border-emerald-400/60 disabled:opacity-40">
              <div className="font-extrabold">{o.label}</div>
              <div className="text-[10px] text-slate-400">{left ? `بعد ${left} يوم` : o.eff}</div>
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
