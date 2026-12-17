import { useEffect, useReducer, useRef, useState } from 'react';
import { BookOpen, Building, Crown, Building2, Castle, Earth, Flag, Landmark, Trophy } from 'lucide-react';
import { reducer } from './game/reducer';
import { readSave, writeSave, SAVE_KEYS } from './game/storage';
import { SAVE_VERSION } from './game/engine';
import TopBar from './components/TopBar';
import StatusStrip from './components/StatusStrip';
import NewsTicker from './components/NewsTicker';
import Objectives from './components/Objectives';
import StateTab from './components/StateTab';
import WorldTab from './components/WorldTab';
import PalaceTab from './components/PalaceTab';
import ClubTab from './components/ClubTab';
import NationalTab from './components/NationalTab';
import CompetitionsTab from './components/CompetitionsTab';
import GuideTab from './components/GuideTab';
import CityTab from './components/CityTab';
import GovTab from './components/GovTab';
import MatchModal from './components/MatchModal';
import DecisionModal from './components/DecisionModal';
import EndScreen from './components/EndScreen';
import StartScreen from './components/StartScreen';

const { AUTO_KEY, SLOT_KEY } = SAVE_KEYS;

const TABS = [
  { id: 'state', label: 'غرفة العمليات', icon: Landmark },
  { id: 'world', label: 'الحرب والعالم', icon: Earth },
  { id: 'palace', label: 'القصر والعائلة', icon: Castle },
  { id: 'club', label: 'النادي (المالك)', icon: Building2 },
  { id: 'national', label: 'المنتخب الوطني', icon: Flag },
  { id: 'comps', label: 'البطولات والمباريات', icon: Trophy },
  { id: 'city', label: 'المدينة والظل', icon: Building },
  { id: 'gov', label: 'الحكم والدستور', icon: Crown },
  { id: 'guide', label: 'دليل اللعبة', icon: BookOpen },
];

export default function App() {
  const [state, dispatch] = useReducer(reducer, null);
  const [tab, setTab] = useState('state');
  const [toast, setToast] = useState(null);

  // الاحتفاظ بالجلسة عند تحديث الصفحة المستضافة
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const hot = window.claude?.hot;
    if (!hot) return;
    hot.snapshot?.(() => (stateRef.current ? { game: { ...stateRef.current, speed: 0, autosave: false } } : {}));
    hot.ready?.((d) => {
      if (d?.game?.version >= 3) dispatch({ type: 'LOAD', payload: d.game });
    });
  }, []);

  // ساعة المحاكاة
  const busy = !state || state.status !== 'playing' || state.pending.length > 0 || state.modals.length > 0;
  useEffect(() => {
    if (!state || busy || state.speed === 0) return undefined;
    const ms = state.speed === 5 ? 110 : 550;
    const t = setInterval(() => dispatch({ type: 'TICK' }), ms);
    return () => clearInterval(t);
  }, [busy, state?.speed, !!state]);

  // حفظ تلقائي شهري وعند نهاية اللعبة
  useEffect(() => {
    if (!state) return;
    if (state.autosave || state.status !== 'playing') {
      writeSave(AUTO_KEY, state);
    }
  }, [state]);

  const notify = (text) => {
    setToast(text);
    setTimeout(() => setToast(null), 2200);
  };

  const save = () => {
    const ok = writeSave(SLOT_KEY, state) && writeSave(AUTO_KEY, state);
    notify(ok ? '✅ تم حفظ التقدم' : '❌ تعذر الحفظ');
  };
  const load = () => {
    const s = readSave(SLOT_KEY) || readSave(AUTO_KEY);
    if (s) {
      dispatch({ type: 'LOAD', payload: s });
      notify('📂 تم تحميل آخر حفظ');
    } else notify('لا يوجد حفظ سابق');
  };

  if (!state) return <StartScreen onStart={(p) => dispatch({ type: 'NEW_GAME', payload: p })} onLoad={(s) => dispatch({ type: 'LOAD', payload: s })} />;

  const modal = state.modals[0];
  const showMatch = !modal && state.pending.length > 0 && state.status === 'playing';

  return (
    <div dir="rtl" className="ops-bg min-h-full pb-10 text-slate-100">
      <TopBar state={state} dispatch={dispatch} onSave={save} onLoad={load} onQuit={() => dispatch({ type: 'LOAD', payload: null })} />
      <NewsTicker news={state.news} />
      <main className="mx-auto max-w-[1500px] space-y-4 px-3 pt-4 md:px-5">
        <StatusStrip state={state} />
        <Objectives state={state} />
        <nav className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition ${tab === t.id ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_-6px_rgba(16,185,129,.6)]' : 'border-slate-700/60 bg-slate-900/60 text-slate-300 hover:bg-slate-800'}`}
            >
              <t.icon size={17} />
              {t.label}
            </button>
          ))}
        </nav>
        <div className="fadein" key={tab}>
          {tab === 'state' && <StateTab state={state} dispatch={dispatch} />}
          {tab === 'world' && <WorldTab state={state} dispatch={dispatch} />}
          {tab === 'palace' && <PalaceTab state={state} dispatch={dispatch} />}
          {tab === 'club' && <ClubTab state={state} dispatch={dispatch} />}
          {tab === 'national' && <NationalTab state={state} dispatch={dispatch} />}
          {tab === 'comps' && <CompetitionsTab state={state} />}
          {tab === 'city' && <CityTab state={state} dispatch={dispatch} />}
          {tab === 'gov' && <GovTab state={state} dispatch={dispatch} />}
          {tab === 'guide' && <GuideTab />}
        </div>
      </main>

      {modal && state.status === 'playing' && <DecisionModal modal={modal} state={state} dispatch={dispatch} />}
      {showMatch && <MatchModal key={`${state.day}-${state.pending.length}-${state.pending[0].compId}`} state={state} dispatch={dispatch} />}
      {state.status !== 'playing' && <EndScreen state={state} onNew={() => dispatch({ type: 'LOAD', payload: null })} />}
      {toast && <div className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-xl border border-slate-600 bg-slate-900 px-5 py-3 font-bold shadow-2xl fadein">{toast}</div>}
    </div>
  );
}
