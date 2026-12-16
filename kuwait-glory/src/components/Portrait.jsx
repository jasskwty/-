// صور شخصيات مرسومة (SVG) تتولد من اسم الشخص — رسوم كرتونية وليست صوراً حقيقية
function hash(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const SKIN = ['#f6d3b3', '#eec09a', '#dba67c', '#c68a5e', '#a86f48', '#f3c9a5'];
const HAIR = ['#1b1210', '#2d1b12', '#4a2c1a', '#6b3f22', '#8a5a2b', '#b07a3b', '#2a2a35'];
const HIJAB = ['#be185d', '#7c3aed', '#0f766e', '#1e3a8a', '#9f1239', '#d97706', '#0e7490', '#f1f5f9', '#111827'];
const BG = [
  ['#fb7185', '#a21caf'],
  ['#38bdf8', '#4338ca'],
  ['#34d399', '#0f766e'],
  ['#fbbf24', '#ea580c'],
  ['#c084fc', '#be185d'],
  ['#f472b6', '#7e22ce'],
  ['#2dd4bf', '#1d4ed8'],
];

/**
 * kind: 'woman' | 'man' | 'boy' | 'girl' | 'baby'
 * style للمرأة: شعر مكشوف أو حجاب أو شيلة — يتحدد من الاسم
 */
export default function Portrait({ seed = '', kind = 'woman', size = 44, ring = true, crown = false, selfie = false, className = '' }) {
  const h = hash(seed + kind);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >>> 3) % HAIR.length];
  const [b1, b2] = BG[(h >>> 6) % BG.length];
  const veil = HIJAB[(h >>> 9) % HIJAB.length];
  const female = kind === 'woman' || kind === 'girl';
  const style = female ? (h >>> 12) % 3 : 0; // 0 شعر طويل · 1 حجاب · 2 شيلة مع غرة
  const eye = ['#3b2414', '#1f2937', '#365314', '#1e3a8a'][(h >>> 14) % 4];
  const lip = female ? ['#e11d48', '#be123c', '#db2777', '#c2410c'][(h >>> 16) % 4] : '#9a4b3a';
  const smile = (h >>> 18) % 3;
  const beard = kind === 'man' && (h >>> 20) % 3 !== 0;
  const ghutra = kind === 'man' || (kind === 'boy' && (h >>> 21) % 2);
  const id = `p${h}`;
  const small = kind === 'baby';
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 rounded-full ${ring ? 'ring-2 ring-white/25' : ''} ${className}`} role="img" aria-label="صورة مرسومة">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={b1} />
          <stop offset="1" stopColor={b2} />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="100" height="100" fill={`url(#${id}bg)`} />
        {selfie && (
          <g opacity="0.35">
            <circle cx="18" cy="20" r="6" fill="#fff" />
            <circle cx="82" cy="28" r="4" fill="#fff" />
            <circle cx="75" cy="12" r="2.5" fill="#fff" />
          </g>
        )}
        {/* الشعر الخلفي الطويل */}
        {female && style === 0 && <path d="M22 50 Q20 18 50 16 Q80 18 78 50 L82 92 L18 92 Z" fill={hair} />}
        {/* الحجاب / الشيلة */}
        {female && style !== 0 && <path d="M18 100 L20 52 Q20 14 50 13 Q80 14 80 52 L82 100 Z" fill={veil} />}
        {/* الغترة */}
        {ghutra && (
          <>
            <path d="M16 100 L22 50 Q22 16 50 15 Q78 16 78 50 L84 100 Z" fill="#f8fafc" />
            <path d="M24 44 Q50 22 76 44" stroke="#e11d48" strokeWidth="0" fill="none" />
          </>
        )}
        {/* الجسم */}
        <path d={small ? 'M28 100 Q30 78 50 76 Q70 78 72 100 Z' : 'M14 100 Q18 74 50 72 Q82 74 86 100 Z'} fill={female ? (style === 0 ? b2 : veil) : kind === 'man' ? '#f1f5f9' : '#e2e8f0'} opacity={female && style !== 0 ? 0.95 : 1} />
        {/* الرقبة */}
        <rect x="43" y="60" width="14" height="14" rx="5" fill={skin} />
        {/* الوجه */}
        <ellipse cx="50" cy={small ? 50 : 46} rx={small ? 21 : 19} ry={small ? 21 : 23} fill={skin} />
        {/* الشعر الأمامي */}
        {female && style === 0 && <path d="M30 40 Q34 20 50 21 Q68 20 71 42 Q60 30 47 31 Q38 32 30 40 Z" fill={hair} />}
        {female && style === 2 && <path d="M34 34 Q44 26 60 30 Q52 32 44 38 Z" fill={hair} />}
        {kind === 'boy' && !ghutra && <path d="M31 38 Q34 22 50 22 Q66 22 69 38 Q58 30 50 31 Q41 30 31 38 Z" fill={hair} />}
        {kind === 'baby' && <path d="M44 31 Q50 25 56 31" stroke={hair} strokeWidth="3" fill="none" strokeLinecap="round" />}
        {/* العقال */}
        {ghutra && <path d="M27 31 Q50 18 73 31" stroke="#111827" strokeWidth="4" fill="none" strokeLinecap="round" />}
        {/* الحواجب */}
        <path d={`M37 ${small ? 44 : 38} Q42 ${small ? 42 : 35} 46 ${small ? 44 : 38}`} stroke={female ? hair : '#1f1410'} strokeWidth={female ? 1.6 : 2.4} fill="none" strokeLinecap="round" />
        <path d={`M54 ${small ? 44 : 38} Q58 ${small ? 42 : 35} 63 ${small ? 44 : 38}`} stroke={female ? hair : '#1f1410'} strokeWidth={female ? 1.6 : 2.4} fill="none" strokeLinecap="round" />
        {/* العيون */}
        <ellipse cx="41.5" cy={small ? 50 : 44} rx="3.4" ry={selfie && smile === 2 ? 1 : 3.2} fill="#fff" />
        <ellipse cx="58.5" cy={small ? 50 : 44} rx="3.4" ry={selfie && smile === 2 ? 1 : 3.2} fill="#fff" />
        <circle cx="41.8" cy={small ? 50.4 : 44.4} r="2" fill={eye} />
        <circle cx="58.8" cy={small ? 50.4 : 44.4} r="2" fill={eye} />
        {female && (
          <>
            <path d="M37.5 41.5 L36 40" stroke="#111" strokeWidth="1" />
            <path d="M62.5 41.5 L64 40" stroke="#111" strokeWidth="1" />
            <circle cx="36" cy="53" r="3.2" fill="#fb7185" opacity="0.35" />
            <circle cx="64" cy="53" r="3.2" fill="#fb7185" opacity="0.35" />
          </>
        )}
        {/* الأنف */}
        <path d={`M50 ${small ? 52 : 47} Q48 ${small ? 56 : 53} 50.5 ${small ? 56 : 54}`} stroke="#00000033" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        {/* اللحية */}
        {beard && <path d="M31 50 Q33 72 50 73 Q67 72 69 50 Q66 62 50 63 Q34 62 31 50 Z" fill="#1f1410" />}
        {kind === 'man' && <path d="M43 58 Q50 55 57 58" stroke="#1f1410" strokeWidth="2.6" fill="none" strokeLinecap="round" />}
        {/* الفم */}
        {smile === 0 && <path d={`M44 ${small ? 60 : 59} Q50 ${small ? 64 : 64} 56 ${small ? 60 : 59}`} stroke={lip} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
        {smile === 1 && <path d={`M43 ${small ? 59 : 58} Q50 ${small ? 66 : 66} 57 ${small ? 59 : 58} Z`} fill={lip} />}
        {smile === 2 && <ellipse cx="50" cy={small ? 61 : 60} rx="3.6" ry="2.6" fill={lip} />}
        {/* تاج */}
        {crown && <path d="M34 22 L38 10 L44 18 L50 6 L56 18 L62 10 L66 22 Z" fill="#facc15" stroke="#a16207" strokeWidth="1" />}
        {selfie && <text x="80" y="88" fontSize="16">💋</text>}
      </g>
    </svg>
  );
}

// بطاقة "صورة" ترسلها المعجبة في المحادثة
export function PhotoCard({ seed, caption }) {
  return (
    <div className="w-40 overflow-hidden rounded-xl border border-pink-400/40 bg-slate-900">
      <div className="grid place-items-center bg-gradient-to-b from-pink-500/30 to-purple-700/30 p-2">
        <Portrait seed={seed} kind="woman" size={120} ring={false} selfie className="rounded-lg" />
      </div>
      <div className="px-2 py-1 text-[10px] text-pink-200">📸 {caption || 'صورة'}</div>
    </div>
  );
}
