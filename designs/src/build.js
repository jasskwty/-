// يولّد قوالب "ديوانية الكورة" كصور PNG
// التشغيل: node designs/src/build.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = ROOT;
const HTML_DIR = path.join(__dirname, 'html');
fs.mkdirSync(HTML_DIR, { recursive: true });

// ---------- الهوية ----------
const BRAND = { name: 'ديوانية الكورة', handle: '@Q8_Diwaniya' };
const C = {
  navy: '#0A1A33', deep: '#050E1E', panel: '#12284A', line: '#1E3A66',
  gold: '#E8B84A', goldDeep: '#B8862A', white: '#FFFFFF', muted: '#8FA3C0', live: '#E5303A',
};

// ألوان الأندية (مؤقتة، تُستبدل بالشعارات الرسمية)
const TEAMS = {
  kuwait:  { ar: 'الكويت',   code: 'KUW', bg: '#C8102E', fg: '#fff' },
  qadsia:  { ar: 'القادسية', code: 'QAD', bg: '#F2C200', fg: '#0A1A33' },
  kazma:   { ar: 'كاظمة',    code: 'KAZ', bg: '#F57C00', fg: '#fff' },
  nasr:    { ar: 'النصر',    code: 'NAS', bg: '#5B6B82', fg: '#fff' },
  arabi:   { ar: 'العربي',   code: 'ARB', bg: '#138A36', fg: '#fff' },
  salmiya: { ar: 'السالمية', code: 'SAL', bg: '#3FA9F5', fg: '#fff' },
  sahel:   { ar: 'الساحل',   code: 'SAH', bg: '#0FA3A3', fg: '#fff' },
  // الدوري السعودي
  alnassr: { ar: 'النصر',    code: 'NSR', bg: '#FCD116', fg: '#0A1A33' },
  alhilal: { ar: 'الهلال',   code: 'HIL', bg: '#1C4FA1', fg: '#fff' },
  ittihad: { ar: 'الاتحاد',  code: 'ITT', bg: '#F2C200', fg: '#000' },
  alahli:  { ar: 'الأهلي',   code: 'AHL', bg: '#00843D', fg: '#fff' },
  abha: { ar: 'أبها', code: 'ABH', bg: '#2E7D32', fg: '#fff' },
  faisaly: { ar: 'الفيصلي', code: 'FAI', bg: '#7B1FA2', fg: '#fff' },
  fateh: { ar: 'الفتح', code: 'FAT', bg: '#2E7D32', fg: '#fff' },
  alqadsiah: { ar: 'القادسية', code: 'QDS', bg: '#C62828', fg: '#fff' },
  alshabab_sa: { ar: 'الشباب', code: 'SHB', bg: '#424242', fg: '#fff' },
  taawoun: { ar: 'التعاون', code: 'TAW', bg: '#F9A825', fg: '#000' },
  ettifaq: { ar: 'الاتفاق', code: 'ETF', bg: '#2E7D32', fg: '#fff' },
  fayha: { ar: 'الفيحاء', code: 'FAY', bg: '#EF6C00', fg: '#fff' },
  hazem: { ar: 'الحزم', code: 'HAZ', bg: '#C62828', fg: '#fff' },
  khaleej: { ar: 'الخليج', code: 'KHL', bg: '#2E7D32', fg: '#fff' },
  kholood: { ar: 'الخلود', code: 'KHO', bg: '#C62828', fg: '#fff' },
  riyadh: { ar: 'الرياض', code: 'RYD', bg: '#C62828', fg: '#fff' },
  diriyah: { ar: 'الدرعية', code: 'DIR', bg: '#6D4C41', fg: '#fff' },
  neom: { ar: 'نيوم', code: 'NEO', bg: '#1565C0', fg: '#fff' },
  // باقي أندية الكويت
  jahra: { ar: 'الجهراء', code: 'JAH', bg: '#C62828', fg: '#fff' },
  fahaheel: { ar: 'الفحيحيل', code: 'FAH', bg: '#1565C0', fg: '#fff' },
  shabab: { ar: 'الشباب', code: 'SHB', bg: '#424242', fg: '#fff' },
  tadamon: { ar: 'التضامن', code: 'TAD', bg: '#1565C0', fg: '#fff' },
  sulaibikhat: { ar: 'الصليبيخات', code: 'SUL', bg: '#2E7D32', fg: '#fff' },
  jazeera: { ar: 'الجزيرة', code: 'JAZ', bg: '#1565C0', fg: '#fff' },
  shamiya: { ar: 'الشامية', code: 'SHM', bg: '#2E7D32', fg: '#fff' },
  yarmouk: { ar: 'اليرموك', code: 'YAR', bg: '#2E7D32', fg: '#fff' },
  burgan: { ar: 'برقان', code: 'BUR', bg: '#424242', fg: '#fff' },
  khaitan: { ar: 'خيطان', code: 'KHA', bg: '#C62828', fg: '#fff' },
  shorta: { ar: 'اتحاد الشرطة', code: 'SHR', bg: '#1565C0', fg: '#fff' },
  tbd1: { ar: 'فائز السبت', code: '?', bg: '#12284A', fg: '#E8B84A' },
  tbd2: { ar: 'فائز الأحد', code: '?', bg: '#12284A', fg: '#E8B84A' },
};

// ---------- عناصر مشتركة ----------
function pentagon(cx, cy, r, rot = -90) {
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const a = ((rot + i * 72) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function ball(size) {
  // كرة بسيطة: خماسي في الوسط + خماسيات على الأطراف
  let outer = '';
  for (let i = 0; i < 5; i++) {
    const a = ((-90 + i * 72) * Math.PI) / 180;
    const cx = 50 + 44 * Math.cos(a), cy = 50 + 44 * Math.sin(a);
    outer += `<polygon points="${pentagon(cx, cy, 13, -90 + i * 72 + 180)}" fill="${C.navy}"/>`;
    const lx = 50 + 15 * Math.cos(a), ly = 50 + 15 * Math.sin(a);
    const ex = 50 + 33 * Math.cos(a), ey = 50 + 33 * Math.sin(a);
    outer += `<line x1="${lx}" y1="${ly}" x2="${ex}" y2="${ey}" stroke="${C.navy}" stroke-width="3"/>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs><clipPath id="bc${size}"><circle cx="50" cy="50" r="48"/></clipPath></defs>
    <circle cx="50" cy="50" r="48" fill="#fff"/>
    <g clip-path="url(#bc${size})">${outer}<polygon points="${pentagon(50, 50, 16)}" fill="${C.navy}"/></g>
    <circle cx="50" cy="50" r="48" fill="none" stroke="${C.navy}" stroke-width="2"/>
  </svg>`;
}

function logoMark(size) {
  return `<div class="mark" style="width:${size}px;height:${size}px">
    <div class="mark-ring"></div>
    <div class="mark-ball">${ball(Math.round(size * 0.56))}</div>
  </div>`;
}

function brandLockup() {
  return `<div class="brand">${logoMark(76)}<div class="brand-name">${BRAND.name}</div></div>`;
}

function pill(text, kind = 'gold') {
  return `<div class="pill pill-${kind}">${kind === 'live' ? '<span class="dot"></span>' : ''}${text}</div>`;
}

// إذا فيه شعار رسمي في designs/logos يُستخدم، وإلا درع بلون النادي
const LOGO_DIR = path.join(ROOT, 'logos');
function logoFile(t) {
  for (const ext of ['svg', 'png', 'webp', 'jpg']) {
    if (fs.existsSync(path.join(LOGO_DIR, `${t}.${ext}`))) return `../../logos/${t}.${ext}`;
  }
  return null;
}

function badge(t, size = 120) {
  const team = TEAMS[t];
  const logo = logoFile(t);
  if (logo) {
    return `<div class="badge" style="width:${size}px;height:${size * 1.15}px">
      <img src="${logo}" style="width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45))">
    </div>`;
  }
  return `<div class="badge" style="width:${size}px;height:${size * 1.15}px">
    <svg viewBox="0 0 100 115" width="${size}" height="${size * 1.15}">
      <path d="M50 3 L95 18 V58 C95 85 75 104 50 112 C25 104 5 85 5 58 V18 Z" fill="${team.bg}" stroke="#fff" stroke-width="4"/>
      <path d="M50 3 L95 18 V58 C95 85 75 104 50 112 Z" fill="#000" opacity="0.12"/>
    </svg>
    <span style="color:${team.fg};font-size:${size * 0.24}px">${team.code}</span>
  </div>`;
}

function footer(left = '') {
  return `<div class="footer"><div class="handle">${BRAND.handle}</div><div class="foot-left">${left}</div></div>`;
}

function page(body, { w = 1080, h = 1350, bg = true } = {}) {
  const f = (fam, file, weight, range) =>
    `@font-face{font-family:'${fam}';font-weight:${weight};src:url('../../fonts/${file}') format('woff2');unicode-range:${range};}`;
  const AR = 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';
  const LA = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  let fonts = '';
  for (const wt of [400, 700, 800, 900]) fonts += f('Cairo', `cairo-arabic-${wt}-normal.woff2`, wt, AR) + f('Cairo', `cairo-latin-${wt}-normal.woff2`, wt, LA);
  for (const wt of [500, 700, 800]) fonts += f('Tajawal', `tajawal-arabic-${wt}-normal.woff2`, wt, AR) + f('Tajawal', `tajawal-latin-${wt}-normal.woff2`, wt, LA);

  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>
${fonts}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${w}px;height:${h}px}
body{font-family:'Cairo',sans-serif;color:${C.white};overflow:hidden;
  ${bg ? `background:
    radial-gradient(900px 700px at 85% -10%, rgba(232,184,74,.16), transparent 60%),
    radial-gradient(800px 800px at 0% 110%, rgba(63,120,220,.22), transparent 60%),
    linear-gradient(160deg, ${C.navy} 0%, ${C.deep} 100%);` : 'background:transparent;'}}
.canvas{position:relative;width:${w}px;height:${h}px;padding:56px 60px;display:flex;flex-direction:column}
.stripes{position:absolute;inset:0;pointer-events:none;opacity:.05;
  background:repeating-linear-gradient(135deg,#fff 0 2px,transparent 2px 28px)}
.top{display:flex;justify-content:space-between;align-items:center;position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:18px}
.brand-name{font-weight:900;font-size:40px;letter-spacing:0}
.mark{position:relative;border-radius:50%;background:radial-gradient(circle at 35% 30%, #1B3A6B, ${C.deep});display:flex;align-items:center;justify-content:center}
.mark-ring{position:absolute;inset:0;border-radius:50%;border:6px solid ${C.gold};box-shadow:inset 0 0 0 3px ${C.deep}, 0 0 0 2px rgba(232,184,74,.3)}
.mark-ball{display:flex}
.pill{display:inline-flex;align-items:center;gap:12px;font-weight:800;font-size:30px;padding:10px 28px;border-radius:999px}
.pill-gold{background:${C.gold};color:${C.deep}}
.pill-live{background:${C.live};color:#fff}
.pill-ghost{border:2px solid ${C.gold};color:${C.gold}}
.dot{width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 0 0 6px rgba(255,255,255,.3)}
.badge{position:relative;display:flex;align-items:center;justify-content:center}
.badge svg{position:absolute;inset:0;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))}
.badge span{position:relative;font-family:'Cairo';font-weight:900;margin-top:-6%}
.footer{margin-top:auto;display:flex;justify-content:space-between;align-items:center;position:relative;z-index:2;
  border-top:2px solid ${C.line};padding-top:26px;font-size:28px;color:${C.muted};font-weight:700}
.handle{direction:ltr;color:${C.gold};font-weight:800}
.title{font-weight:900;font-size:64px;line-height:1.25}
.sub{color:${C.muted};font-weight:700;font-size:32px}
.gold{color:${C.gold}}
.num{font-family:'Cairo';font-feature-settings:'tnum'}
</style></head><body>${body}</body></html>`;
}

function frame(inner, { tag = '', tagKind = 'gold', foot = '' } = {}) {
  return page(`<div class="canvas"><div class="stripes"></div>
    <div class="top">${brandLockup()}${tag ? pill(tag, tagKind) : ''}</div>
    ${inner}
    ${footer(foot)}
  </div>`);
}

// ---------- القوالب ----------
const T = {};

// 1) بطاقة النتيجة
T['01-result'] = frame(`
  <style>
    .comp{margin-top:70px;text-align:center}
    .score-row{margin-top:60px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:20px}
    .team{display:flex;flex-direction:column;align-items:center;gap:22px}
    .team-name{font-weight:900;font-size:46px}
    .score{display:flex;align-items:center;gap:26px;font-weight:900;font-size:190px;line-height:1;direction:rtl}
    .score .dash{color:${C.gold};font-size:110px}
    .ft{margin:22px auto 0;width:max-content}
    .scorers{margin-top:56px;display:grid;grid-template-columns:1fr 1fr;gap:40px;padding:34px 40px;background:rgba(18,40,74,.75);border:2px solid ${C.line};border-radius:28px}
    .scorers div{font-size:32px;font-weight:700;line-height:1.75}
    .scorers svg{vertical-align:-4px;margin-left:8px}
    .scorers div:last-child{text-align:left}
    .mom{margin-top:34px;display:flex;align-items:center;justify-content:space-between;padding:26px 40px;border-radius:24px;
      background:linear-gradient(90deg, rgba(232,184,74,.22), rgba(232,184,74,.05));border:2px solid ${C.gold}}
    .mom .l{font-size:30px;color:${C.gold};font-weight:800}
    .mom .n{font-size:40px;font-weight:900}
  </style>
  <div class="comp"><div class="sub">دوري زين الكويتي • الجولة 12</div></div>
  <div class="score-row">
    <div class="team">${badge('kuwait', 190)}<div class="team-name">الكويت</div></div>
    <div><div class="score num"><span>2</span><span class="dash">–</span><span>1</span></div>
      <div class="ft">${pill('النهاية', 'ghost')}</div></div>
    <div class="team">${badge('kazma', 190)}<div class="team-name">كاظمة</div></div>
  </div>
  <div class="scorers">
    <div>${ball(30)} اسم اللاعب <span class="gold num">23'</span><br>${ball(30)} اسم اللاعب <span class="gold num">67'</span></div>
    <div>${ball(30)} اسم اللاعب <span class="gold num">88'</span></div>
  </div>
  <div class="mom"><div class="l">رجل المباراة</div><div class="n">اسم اللاعب</div></div>
`, { tag: 'صباح الكورة', foot: 'استاد جابر الأحمد' });

// 2) قوووول
T['02-goal'] = page(`<div class="canvas" style="overflow:hidden;background:
    radial-gradient(700px 600px at 50% 42%, rgba(232,184,74,.35), transparent 70%)">
  <div class="stripes"></div>
  <style>
    .burst{position:absolute;left:50%;top:44%;width:1500px;height:1500px;transform:translate(-50%,-50%);opacity:.10;
      background:repeating-conic-gradient(${C.gold} 0 6deg, transparent 6deg 18deg);border-radius:50%;
      -webkit-mask:radial-gradient(circle, #000 20%, transparent 62%)}
    .goal-word{margin-top:70px;text-align:center;font-weight:900;font-size:180px;line-height:1.15;color:${C.gold};
      text-shadow:0 8px 0 ${C.goldDeep}, 0 20px 60px rgba(0,0,0,.5);position:relative}
    .scorer{margin-top:30px;display:flex;flex-direction:column;align-items:center;gap:20px;position:relative}
    .scorer .nm{font-weight:900;font-size:76px}
    .minute{display:flex;align-items:center;justify-content:center;width:150px;height:150px;border-radius:50%;
      border:6px solid ${C.gold};font-weight:900;font-size:60px;direction:ltr;background:${C.deep}}
    .bar{margin-top:56px;position:relative;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;
      background:#fff;color:${C.deep};border-radius:26px;overflow:hidden;height:130px}
    .bar .t{display:flex;align-items:center;gap:20px;padding:0 30px;font-weight:900;font-size:44px}
    .bar .t:last-child{justify-content:flex-end}
    .bar .s{background:${C.deep};color:#fff;height:100%;display:flex;align-items:center;padding:0 40px;
      font-weight:900;font-size:72px;direction:rtl;gap:18px}
  </style>
  <div class="burst"></div>
  <div class="top">${brandLockup()}${pill('مباشر', 'live')}</div>
  <div class="goal-word">قووووول</div>
  <div class="scorer"><div class="minute num">34'</div><div class="nm">اسم اللاعب</div></div>
  <div class="bar">
    <div class="t">${badge('kuwait', 80)}الكويت</div>
    <div class="s num"><span>1</span><span style="color:${C.gold}">–</span><span>0</span></div>
    <div class="t">كاظمة${badge('kazma', 80)}</div>
  </div>
  ${footer('دوري زين الكويتي')}
</div>`);

// 3) التشكيلة (4-3-3)
const lineup = [
  // [x%, y%, رقم]  y من الأعلى (الهجوم) للأسفل (الحارس)
  [50, 91, 1],
  [84, 72, 2], [62, 75, 4], [38, 75, 5], [16, 72, 3],
  [74, 50, 8], [50, 55, 6], [26, 50, 10],
  [80, 24, 7], [50, 18, 9], [20, 24, 11],
];
T['03-lineup'] = frame(`
  <style>
    .lu-head{margin-top:44px;display:flex;justify-content:space-between;align-items:center}
    .lu-head .tn{display:flex;align-items:center;gap:22px}
    .lu-head .tn b{font-size:52px;font-weight:900}
    .formation{font-weight:900;font-size:56px;color:${C.gold};direction:ltr}
    .pitch{position:relative;margin-top:30px;flex:1;margin-bottom:28px;border-radius:30px;overflow:hidden;
      background:repeating-linear-gradient(180deg,#14532d 0 80px,#166534 80px 160px);border:4px solid rgba(255,255,255,.75)}
    .pitch .ln{position:absolute;border:4px solid rgba(255,255,255,.55)}
    .player{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:8px;width:200px}
    .shirt{width:84px;height:84px;border-radius:50%;background:${C.gold};color:${C.deep};display:flex;align-items:center;justify-content:center;
      font-weight:900;font-size:38px;border:4px solid #fff;box-shadow:0 8px 18px rgba(0,0,0,.4)}
    .player.gk .shirt{background:#fff}
    .pname{background:rgba(5,14,30,.88);padding:2px 18px;border-radius:10px;font-weight:800;font-size:26px;white-space:nowrap}
  </style>
  <div class="lu-head">
    <div class="tn">${badge('qadsia', 90)}<div><b>القادسية</b><div class="sub" style="font-size:28px">المدرب: اسم المدرب</div></div></div>
    <div class="formation num">4-3-3</div>
  </div>
  <div class="pitch">
    <div class="ln" style="left:-4px;right:-4px;top:50%;height:0;border-width:4px 0 0"></div>
    <div class="ln" style="left:50%;top:50%;width:200px;height:200px;border-radius:50%;transform:translate(-50%,-50%)"></div>
    <div class="ln" style="left:22%;right:22%;top:-4px;height:15%"></div>
    <div class="ln" style="left:22%;right:22%;bottom:-4px;height:15%"></div>
    <div class="ln" style="left:37%;right:37%;bottom:-4px;height:6%"></div>
    <div class="ln" style="left:37%;right:37%;top:-4px;height:6%"></div>
    ${lineup.map(([x, y, n]) => `<div class="player ${n === 1 ? 'gk' : ''}" style="left:${x}%;top:${y}%"><div class="shirt num">${n}</div><div class="pname">اسم اللاعب</div></div>`).join('')}
  </div>
`, { tag: 'التشكيلة المتوقعة', foot: 'قبل الصافرة' });

// 4) الترتيب (بيانات حقيقية بعد الجولة 11)
const table = [
  ['kuwait', 10, '+29', 28], ['qadsia', 10, '+10', 22], ['kazma', 10, '+8', 20],
  ['nasr', 11, '-2', 19], ['arabi', 10, '+10', 18], ['salmiya', 10, '0', 15],
];
T['04-standings'] = frame(`
  <style>
    .st-title{margin-top:56px}
    .tbl{margin-top:44px;display:flex;flex-direction:column;gap:14px}
    .row{display:grid;grid-template-columns:80px 1fr 110px 130px 140px;align-items:center;height:118px;padding:0 30px;
      border-radius:22px;background:rgba(18,40,74,.8);border:2px solid ${C.line};font-size:40px;font-weight:800}
    .row.head{height:60px;background:none;border:none;font-size:28px;color:${C.muted}}
    .row.lead{background:linear-gradient(90deg, rgba(232,184,74,.30), rgba(232,184,74,.08));border-color:${C.gold}}
    .row .rk{font-weight:900;font-size:44px;color:${C.muted}}
    .row.lead .rk{color:${C.gold}}
    .row .tm{display:flex;align-items:center;gap:22px;font-weight:900}
    .row .c{text-align:center;direction:ltr}
    .row .pts{text-align:center;font-weight:900;font-size:50px}
    .row.lead .pts{color:${C.gold}}
  </style>
  <div class="st-title"><div class="title">ترتيب دوري زين</div><div class="sub">بعد نهاية الجولة 11</div></div>
  <div class="tbl">
    <div class="row head"><div>#</div><div>الفريق</div><div class="c">لعب</div><div class="c">الفارق</div><div class="pts" style="font-size:28px">النقاط</div></div>
    ${table.map(([t, p, d, pts], i) => `<div class="row ${i === 0 ? 'lead' : ''}"><div class="rk num">${i + 1}</div>
      <div class="tm">${badge(t, 72)}${TEAMS[t].ar}</div><div class="c num">${p}</div><div class="c num">${d}</div><div class="pts num">${pts}</div></div>`).join('')}
  </div>
`, { tag: 'الترتيب', foot: 'أعلى 6 فرق' });

// 5) جدول مباريات (دالة قابلة لإعادة الاستخدام)
function fixturesCard({ title, sub, days, tag = 'قبل الصافرة', foot = 'بتوقيت الكويت' }) {
  return frame(`
  <style>
    .fx-title{margin-top:40px}
    .day{margin-top:28px}
    .day-h{display:inline-flex;gap:16px;align-items:center;font-weight:800;font-size:32px;color:${C.gold};border-bottom:4px solid ${C.gold};padding-bottom:6px;margin-bottom:20px}
    .day-h small{font-size:26px;color:${C.muted};font-weight:700}
    .match{display:grid;grid-template-columns:1fr 220px 1fr;align-items:center;height:156px;padding:0 34px;margin-bottom:14px;
      border-radius:26px;background:rgba(18,40,74,.8);border:2px solid ${C.line}}
    .match .t{display:flex;align-items:center;gap:22px;font-weight:900;font-size:42px}
    .match .t.away{justify-content:flex-end}
    .time{text-align:center}
    .time b{display:block;font-weight:900;font-size:58px;direction:ltr;line-height:1}
    .time b.word{font-size:40px;direction:rtl}
    .time span{font-size:26px;color:${C.muted};font-weight:700}
  </style>
  <div class="fx-title"><div class="title">${title}</div><div class="sub">${sub}</div></div>
  ${days.map(([d, ms, note]) => `<div class="day"><div class="day-h">${d}${note ? `<small>• ${note}</small>` : ''}</div>
    ${ms.map(([a, b, t, sp = 'مساءً']) => `<div class="match"><div class="t">${badge(a, 92)}${TEAMS[a].ar}</div>
      <div class="time"><b class="num ${/[0-9]/.test(t) ? '' : 'word'}">${t}</b><span>${sp}</span></div>
      <div class="t away">${TEAMS[b].ar}${badge(b, 92)}</div></div>`).join('')}</div>`).join('')}
`, { tag, foot });
}

T['05-fixtures'] = fixturesCard({
  title: 'مباريات الأسبوع', sub: 'المؤجلات • دوري زين الكويتي',
  days: [
    ['الخميس 17 ديسمبر', [['arabi', 'salmiya', '6:45']]],
    ['الجمعة 18 ديسمبر', [['qadsia', 'sahel', '5:25'], ['kuwait', 'kazma', '7:40']]],
  ],
});

T['09-super-fixtures'] = fixturesCard({
  title: 'السوبر السعودي في الكويت', sub: 'استاد جابر الأحمد الدولي',
  days: [
    ['السبت 19 ديسمبر', [['alahli', 'alqadsiah', '7:00']], 'نصف النهائي'],
    ['الأحد 20 ديسمبر', [['alnassr', 'kholood', '7:00']], 'نصف النهائي'],
    ['الأربعاء 23 ديسمبر', [['tbd1', 'tbd2', 'النهائي', 'الموعد يُعلن']]],
  ],
  tag: 'السوبر', foot: 'بتوقيت الكويت',
});

// 6) رقم اليوم
T['06-stat'] = frame(`
  <style>
    .big{margin-top:60px;text-align:center;font-weight:900;font-size:420px;line-height:1;color:${C.gold};
      text-shadow:0 14px 0 ${C.goldDeep}, 0 30px 80px rgba(0,0,0,.5)}
    .unit{text-align:center;font-weight:900;font-size:64px;margin-top:-10px}
    .desc{text-align:center;font-size:38px;font-weight:700;color:${C.muted};margin-top:16px;line-height:1.6}
    .bars{margin-top:56px;display:flex;flex-direction:column;gap:22px}
    .b{display:grid;grid-template-columns:220px 1fr 90px;align-items:center;gap:22px;font-weight:900;font-size:36px}
    .b .lbl{display:flex;align-items:center;gap:16px}
    .track{height:44px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden}
    .fill{height:100%;border-radius:999px}
    .b .v{direction:ltr;text-align:left;font-size:44px}
  </style>
  <div class="big num">6</div>
  <div class="unit">نقاط</div>
  <div class="desc">فارق الصدارة بين نادي الكويت والقادسية<br>بعد 11 جولة من دوري زين</div>
  <div class="bars">
    <div class="b"><div class="lbl">${badge('kuwait', 64)}الكويت</div><div class="track"><div class="fill" style="width:${(28 / 30) * 100}%;background:${C.gold}"></div></div><div class="v num">28</div></div>
    <div class="b"><div class="lbl">${badge('qadsia', 64)}القادسية</div><div class="track"><div class="fill" style="width:${(22 / 30) * 100}%;background:${C.muted}"></div></div><div class="v num">22</div></div>
  </div>
`, { tag: 'رقم اليوم', foot: 'دوري زين الكويتي' });

// 7) الديوانية: مقارنة + تصويت
const cmp = [['النقاط', 28, 20], ['فارق الأهداف', 29, 8], ['المباريات', 10, 10]];
T['07-poll'] = frame(`
  <style>
    .vs{margin-top:60px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center}
    .vs .side{display:flex;flex-direction:column;align-items:center;gap:18px;font-weight:900;font-size:50px}
    .vs .x{font-weight:900;font-size:90px;color:${C.gold}}
    .q{margin-top:50px;text-align:center;font-weight:900;font-size:56px;line-height:1.3}
    .cmp{margin-top:46px;display:flex;flex-direction:column;gap:30px;padding:40px;border-radius:30px;background:rgba(18,40,74,.8);border:2px solid ${C.line}}
    .cr{display:grid;grid-template-columns:90px 1fr 90px;align-items:center;gap:20px}
    .cr .v{font-weight:900;font-size:46px;text-align:center;direction:ltr}
    .cr .mid{display:flex;flex-direction:column;gap:10px}
    .cr .lab{text-align:center;font-weight:800;font-size:28px;color:${C.muted}}
    .split{display:flex;height:22px;border-radius:999px;overflow:hidden;gap:6px}
  </style>
  <div class="vs">
    <div class="side">${badge('kuwait', 170)}الكويت</div>
    <div class="x">VS</div>
    <div class="side">${badge('kazma', 170)}كاظمة</div>
  </div>
  <div class="q">مين ياخذ الثلاث نقاط يوم الجمعة؟</div>
  <div class="cmp">
    ${cmp.map(([l, a, b]) => `<div class="cr"><div class="v num">${a}</div><div class="mid"><div class="lab">${l}</div>
      <div class="split"><div style="flex:${a};background:${TEAMS.kuwait.bg}"></div><div style="flex:${b};background:${TEAMS.kazma.bg}"></div></div></div>
      <div class="v num">${b}</div></div>`).join('')}
  </div>
`, { tag: 'الديوانية', foot: 'صوّت بالتغريدة' });

// 10) الديوانية: مين بطل السوبر؟
T['10-super-poll'] = frame(`
  <style>
    .sp-q{margin-top:50px;text-align:center}
    .sp-q .title{font-size:72px}
    .grid4{margin-top:44px;display:grid;grid-template-columns:1fr 1fr;gap:24px}
    .cell{display:flex;flex-direction:column;align-items:center;gap:14px;padding:28px 20px;border-radius:30px;
      background:rgba(18,40,74,.8);border:2px solid ${C.line}}
    .cell b{font-weight:900;font-size:46px}
    .cell span{font-size:26px;color:${C.muted};font-weight:700}
  </style>
  <div class="sp-q"><div class="title">مين بطل السوبر؟</div><div class="sub">كأس السوبر السعودي • استاد جابر الأحمد</div></div>
  <div class="grid4">
    ${[['alahli','السبت 19 ديسمبر'],['alqadsiah','السبت 19 ديسمبر'],['alnassr','الأحد 20 ديسمبر'],['kholood','الأحد 20 ديسمبر']]
      .map(([t, d]) => `<div class="cell">${badge(t, 128)}<b>${TEAMS[t].ar}</b><span>${d}</span></div>`).join('')}
  </div>
`, { tag: 'الديوانية', foot: 'صوّت بالتغريدة' });

// 8) بطاقة خبر (مكان للصورة)
T['08-news'] = page(`<div class="canvas" style="padding:0">
  <style>
    .photo{position:absolute;inset:0;background:
      radial-gradient(500px 500px at 50% 35%, rgba(255,255,255,.10), transparent 70%),
      linear-gradient(180deg,#2a3f63 0%, #16294a 100%)}
    .ph-hint{position:absolute;top:34%;left:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:20px;
      color:rgba(255,255,255,.45);font-weight:800;font-size:36px;border:4px dashed rgba(255,255,255,.3);border-radius:30px;padding:70px 90px}
    .shade{position:absolute;inset:0;background:linear-gradient(180deg, rgba(5,14,30,.65) 0%, transparent 22%, transparent 45%, rgba(5,14,30,.95) 70%, ${C.deep} 100%)}
    .news-top{position:absolute;top:56px;left:60px;right:60px}
    .news-body{position:absolute;left:60px;right:60px;bottom:140px}
    .headline{font-weight:900;font-size:76px;line-height:1.3}
    .headline .gold{display:block}
    .facts{margin-top:28px;display:flex;gap:18px;flex-wrap:wrap}
    .fact{padding:12px 28px;border-radius:16px;background:rgba(232,184,74,.15);border:2px solid ${C.gold};font-weight:800;font-size:32px}
    .news-foot{position:absolute;left:60px;right:60px;bottom:56px}
  </style>
  <div class="photo"><div class="ph-hint">
    <svg width="120" height="100" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1" y="3" width="22" height="16" rx="2"/><circle cx="12" cy="11" r="4.5"/><path d="M8 3l1.5-2h5L16 3"/></svg>
    ضع صورة الخبر هنا</div></div>
  <div class="shade"></div>
  <div class="stripes" style="opacity:.03"></div>
  <div class="news-top top">${brandLockup()}${pill('النشرة')}</div>
  <div class="news-body">
    <div class="headline">استاد جابر جاهز<span class="gold">لاستضافة السوبر السعودي</span></div>
    <div class="facts"><div class="fact"><span class="num">60</span> ألف متفرج</div><div class="fact"><span class="num">4</span> ملاعب جاهزة</div></div>
  </div>
  <div class="news-foot">${footer('المصدر: اسم المصدر')}</div>
</div>`);

// ---------- الهوية: صورة الحساب + الغلاف + علامة الفيديو ----------
const EXTRA = {};
EXTRA['avatar'] = { w: 1000, h: 1000, html: page(`<div style="width:1000px;height:1000px;display:flex;align-items:center;justify-content:center">
  <style>.mark-ring{border-width:46px !important}</style>${logoMark(1000)}</div>`, { w: 1000, h: 1000, bg: false }) };

EXTRA['banner'] = { w: 1500, h: 500, html: page(`<div class="canvas" style="width:1500px;height:500px;padding:50px 110px 0;justify-content:flex-start">
  <div class="stripes"></div>
  <style>
    .bn{position:relative;display:flex;align-items:center;justify-content:space-between}
    .bn h1{font-weight:900;font-size:96px;line-height:1.1}
    .bn p{margin-top:16px;font-size:36px;font-weight:700;color:${C.muted}}
    .tags{margin-top:26px;display:flex;gap:14px}
    .tags span{padding:6px 24px;border-radius:999px;border:2px solid ${C.gold};color:${C.gold};font-weight:800;font-size:28px}
  </style>
  <div class="bn">
    <div><h1>${BRAND.name}</h1><p>كل شي عن الكورة الكويتية والخليجية والآسيوية</p>
      <div class="tags"><span>الكويت</span><span>الخليج</span><span>آسيا</span><span>مباشر</span></div></div>
    <div style="margin-left:240px">${logoMark(300)}</div>
  </div></div>`, { w: 1500, h: 500 }) };

EXTRA['watermark'] = { w: 700, h: 160, html: page(`<div style="width:700px;height:160px;display:flex;align-items:center;gap:22px;padding:0 20px">
  ${logoMark(130)}<div style="font-weight:900;font-size:58px;text-shadow:0 3px 12px rgba(0,0,0,.6)">${BRAND.name}</div></div>`, { w: 700, h: 160, bg: false }) };

// ---------- التصدير ----------
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const jobs = [
    ...Object.entries(T).map(([k, html]) => [k, html, 1080, 1350, false]),
    ...Object.entries(EXTRA).map(([k, v]) => [k, v.html, v.w, v.h, true]),
  ];
  for (const [name, html, w, h, transparent] of jobs) {
    const file = path.join(HTML_DIR, `${name}.html`);
    fs.writeFileSync(file, html);
    await pg.setViewportSize({ width: w, height: h });
    await pg.goto('file://' + file);
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: path.join(OUT, `${name}.png`), omitBackground: transparent });
    console.log('✓', name);
  }
  await browser.close();
})();
