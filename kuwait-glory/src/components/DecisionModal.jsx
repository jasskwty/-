import { Droplet, Flag, Flame, Gavel, Globe, Medal, ShieldAlert, Star, Trophy, Tv, TriangleAlert, Zap, Ban, Crown } from 'lucide-react';
import { Btn } from './ui';

const ICONS = { sanction: Ban, shield: ShieldAlert, tv: Tv, zap: Zap, flame: Flame, star: Star, medal: Medal, droplet: Droplet, gavel: Gavel, globe: Globe, flag: Flag, alert: TriangleAlert, trophy: Trophy };

function Intro({ state, onClose }) {
  return (
    <div className="space-y-3 text-sm leading-7 text-slate-300">
      <p>
        سيادة الرئيس <b className="text-amber-300">{state.president.name}</b>، تقارير الطاقة الدولية مؤكدة: <b className="text-red-300">نفط الكوكب بأكمله سينضب خلال 5 سنوات</b>، ومعه الكهرباء والاقتصاد العالمي. الكويت ستنهار ما لم نجد مصدر مجد ودخل أبدي.
      </p>
      <p>الخطة السرية: أنت <b className="text-emerald-300">مالك وممول {state.club.name}</b> (المدرب والمدير الرياضي يديرونه)، ومدرب منتخب الكويت. المجد الكروي العالمي سيجلب الاستثمارات والسياحة للأبد.</p>
      <div className="grid gap-2 md:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
          <div className="mb-1 font-black text-emerald-300">🏆 شروط النصر (قبل نهاية 2034)</div>
          <ul className="list-inside list-disc text-xs leading-6">
            <li>الفوز بدوري أبطال أوروبا مع النادي</li>
            <li>الفوز بكأس العالم مع المنتخب</li>
          </ul>
        </div>
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3">
          <div className="mb-1 font-black text-red-300">☠️ الهزيمة</div>
          <ul className="list-inside list-disc text-xs leading-6">
            <li>نضوب النفط ونهاية السنوات الخمس</li>
            <li>انقلاب: ولاء الجيش أو رضا الشعب = 0%</li>
            <li>إفلاس الخزينة (أقل من -1.2 مليار)</li>
            <li>ثورة: قوة المعارضة تصل 100%</li>
          </ul>
        </div>
      </div>
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-6">
        <b className="text-amber-300">🔐 بوابة أوروبا:</b> اليويفا لن يقبلك إلا بعد <b>الفوز بدوري أبطال آسيا</b> (يتأهل له أول وثاني الدوري الكويتي) و<b>تأهل المنتخب لنهائيات كأس آسيا</b>. بعدها تُعرض عليك صفقة دبلوماسية.
      </div>
      <div className="rounded-xl border border-slate-600 bg-slate-800/60 p-3 text-xs leading-6">
        <b>نصائح غرفة العمليات:</b> اشترِ لاعبين بسرعة للفوز بالدوري في السنة الأولى · في تبويب <b>الحرب والعالم</b> تقدر تحتل كل دول العالم إقليماً بعد إقليم، تتحالف، تفرض عقوبات، تموّل جماعات، وتقود مشروع <b>الوحدة الخليجية</b> في الاجتماعات الأسبوعية · صادِر لاعبي الدول المحتلة وجنّس النجوم · ابنِ ملاعب ومنتزهات ونظّم حفلات واستضف البطولات (المضيف يتأهل تلقائياً!) · راقب رضا الشعب وولاء الجيش.
      </div>
      <div className="text-left">
        <Btn variant="gold" size="lg" onClick={onClose}>
          <Crown size={18} /> تولّي القيادة
        </Btn>
      </div>
    </div>
  );
}

export default function DecisionModal({ modal, state, dispatch }) {
  const Icon = ICONS[modal.icon] || TriangleAlert;
  const resolve = (i) => dispatch({ type: 'RESOLVE_MODAL', option: i });
  const isUefa = modal.type === 'uefa';
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm">
      <div className={`panel pop w-full ${modal.type === 'intro' ? 'max-w-3xl' : 'max-w-xl'} overflow-hidden ${isUefa ? 'ring-2 ring-sky-400/60' : ''}`}>
        <div className={`flex items-center gap-3 px-5 py-3 ${isUefa ? 'bg-gradient-to-l from-sky-900 to-indigo-900' : modal.type === 'intro' ? 'bg-gradient-to-l from-emerald-900 to-slate-900' : 'bg-gradient-to-l from-red-950 to-slate-900'}`}>
          <div className="grid size-10 place-items-center rounded-xl bg-black/30">{modal.type === 'intro' ? <Crown className="text-amber-300" /> : <Icon className={isUefa ? 'text-sky-300' : 'text-red-300'} />}</div>
          <div>
            <div className="text-[11px] font-bold text-slate-300">{modal.type === 'intro' ? 'سري للغاية' : isUefa ? 'حدث دبلوماسي خاص' : 'قرار مصيري'}</div>
            <h2 className="text-lg font-black">{modal.title}</h2>
          </div>
        </div>
        <div className="p-5">
          {modal.type === 'intro' ? (
            <Intro state={state} onClose={() => resolve(0)} />
          ) : (
            <>
              <p className="mb-4 text-sm leading-7 text-slate-300">{modal.text}</p>
              <div className="space-y-2">
                {modal.options.map((o, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={o.disabled}
                    onClick={() => resolve(i)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-600/60 bg-slate-800/70 px-4 py-3 text-right transition hover:border-amber-400/60 hover:bg-slate-700/80 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="font-extrabold">{o.label}</span>
                    <span className="text-xs text-slate-400">{o.hint}</span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-slate-500">الخزينة الحالية: {Math.round(state.nation.treasury).toLocaleString('ar')} مليون $ · السمعة {Math.round(state.nation.reputation)}%</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
