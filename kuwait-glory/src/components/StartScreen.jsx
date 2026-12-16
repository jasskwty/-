import { useState } from 'react';
import { Crown, FolderOpen, Play } from 'lucide-react';
import { readSave, SAVE_KEYS } from '../game/storage';
import { dateLabel } from '../game/util';
import { Btn } from './ui';

export default function StartScreen({ onStart, onLoad }) {
  const [pres, setPres] = useState('جاسم');
  const [club, setClub] = useState('نادي الدولة الرياضي');
  const auto = readSave(SAVE_KEYS.AUTO_KEY);
  const slot = readSave(SAVE_KEYS.SLOT_KEY);
  const saves = [
    auto && auto.status === 'playing' && { label: 'متابعة الحفظ التلقائي', s: auto },
    slot && slot.status === 'playing' && { label: 'تحميل الحفظ اليدوي', s: slot },
  ].filter(Boolean);
  return (
    <div dir="rtl" className="ops-bg grid min-h-full place-items-center p-4 text-slate-100">
      <div className="panel scan relative w-full max-w-2xl overflow-hidden">
        <div className="bg-gradient-to-l from-emerald-900 via-slate-900 to-red-950 px-6 py-8 text-center">
          <div className="mx-auto mb-3 grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-emerald-500 to-emerald-800 ring-4 ring-amber-300/30">
            <Crown size={42} className="text-amber-300" />
          </div>
          <h1 className="text-4xl font-black">مجد الكويت</h1>
          <p className="mt-1 text-lg font-bold text-emerald-300">الرئيس اللاعب · قبل أن ينضب نفط العالم</p>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-300">
            5 سنوات قبل نضوب نفط الكوكب، والحكم بلا نهاية. احكم الكويت، احتلّ وجنّد، وقُد ناديك ومنتخبك بنفسك من أرض الملعب حتى عرش أوروبا وكأس العالم.
          </p>
        </div>
        <div className="space-y-4 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">
              اسم الرئيس
              <input value={pres} onChange={(e) => setPres(e.target.value)} maxLength={20} className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 font-bold outline-none focus:border-emerald-500" />
            </label>
            <label className="text-sm font-bold">
              اسم النادي الحكومي
              <input value={club} onChange={(e) => setClub(e.target.value)} maxLength={28} className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 font-bold outline-none focus:border-emerald-500" />
            </label>
          </div>
          <Btn variant="gold" size="lg" className="w-full" onClick={() => onStart({ presidentName: pres.trim() || 'جاسم', clubName: club.trim() || 'نادي الدولة الرياضي' })}>
            <Play size={20} /> لعبة جديدة
          </Btn>
          {saves.map((x) => (
            <Btn key={x.label} size="lg" className="w-full" onClick={() => onLoad(x.s)}>
              <FolderOpen size={18} /> {x.label} · {dateLabel(x.s.day).text} · {x.s.club.name}
            </Btn>
          ))}
          <p className="text-center text-[11px] leading-5 text-slate-500">لعبة خيالية ساخرة للتسلية فقط. جميع الأحداث والشخصيات والأندية الأجنبية من وحي الخيال، وأي تشابه مع الواقع غير مقصود.</p>
        </div>
      </div>
    </div>
  );
}
