import { RotateCcw } from 'lucide-react';
import { money, dateLabel } from '../game/util';
import { Btn } from './ui';

const REASONS = {
  glory: ['🏆🌍 المجد الأبدي!', 'حققت المستحيل: دوري أبطال أوروبا وكأس العالم! تدفقت الاستثمارات والسياح على الكويت، وأصبحت الكرة نفط الكويت الجديد. التاريخ سيكتب اسمك بماء الذهب.'],
  time: ['🛢️ نضب نفط العالم', 'انتهت السنوات الخمس ونضبت آخر قطرة نفط على الكوكب قبل أن تكتمل الأحلام الكروية. انطفأت الأنوار في الكويت وانهار الاقتصاد العالمي.'],
  army: ['🪖 انقلاب عسكري', 'وصل ولاء الجيش إلى الصفر. استيقظت على دبابات تحيط بالقصر، وأُعلن البيان رقم واحد عبر التلفزيون الرسمي.'],
  people: ['✊ ثورة شعبية', 'نفد صبر الشعب تماماً. اجتاحت الحشود الشوارع وأجبرتك على التنحي ومغادرة البلاد.'],
  revolution: ['🔥 ثورة المعارضة', 'بلغت المعارضة ذروتها. انضم الضباط والعمال والطلاب إلى الحشود، وسقط القصر الرئاسي في ليلة واحدة. لم يعد الخوف يكفي.'],
  bankrupt: ['💸 إفلاس الدولة', 'غرقت الخزينة في الديون ولم يعد أحد يقرض الكويت. انهارت مؤسسات الدولة وأُعلن الإفلاس رسمياً.'],
};

export default function EndScreen({ state, onNew }) {
  const [title, text] = REASONS[state.endReason] || REASONS.time;
  const won = state.status === 'won';
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/90 p-4 backdrop-blur">
      <div className={`panel pop w-full max-w-xl p-6 text-center ${won ? 'ring-2 ring-amber-400/70' : 'ring-2 ring-red-600/60'}`}>
        <div className="text-6xl">{won ? '👑' : '☠️'}</div>
        <h2 className={`mt-3 text-3xl font-black ${won ? 'text-amber-300' : 'text-red-400'}`}>{title}</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">{text}</p>
        <div className="mt-5 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-lg bg-slate-800/70 p-2">التاريخ<div className="font-black">{dateLabel(state.day).text}</div></div>
          <div className="rounded-lg bg-slate-800/70 p-2">الألقاب<div className="font-black">{state.trophies.length}</div></div>
          <div className="rounded-lg bg-slate-800/70 p-2">أهداف الرئيس<div className="font-black">{state.president.goals}</div></div>
          <div className="rounded-lg bg-slate-800/70 p-2">الخزينة<div className="font-black">{money(state.nation.treasury)}</div></div>
        </div>
        {state.trophies.length > 0 && <div className="mt-3 text-xs text-amber-200">{state.trophies.map((t) => `${t.name} ${t.year}`).join(' · ')}</div>}
        <Btn variant={won ? 'gold' : 'primary'} size="lg" className="mt-6" onClick={onNew}>
          <RotateCcw size={18} /> العودة للقائمة الرئيسية
        </Btn>
      </div>
    </div>
  );
}
