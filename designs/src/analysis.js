// صور تحليل «المدرّج»: النتيجة + التحليل + جملة الهجمة كاملة على رسم الملعب
// التشغيل: node designs/src/analysis.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { C, page, badge, team, pill, brandLockup, ball, playerSrc, HTML_DIR, ROOT } = require('./build');

const OUT = path.join(ROOT, 'analysis');
fs.mkdirSync(OUT, { recursive: true });

// ---------- رسم الملعب ----------
// الإحداثيات: x من 0 (يسار) إلى 100 (يمين)، y من 0 (خط مرمى الخصم فوق) إلى 100
// (خط النص في نص الملعب، أو خط مرمانا في الملعب الكامل full)
function pitch({ w, h, full = false, items = [], id = 'p' }) {
  const m = 14; // هامش
  const PW = w - 2 * m, PH = h - 2 * m;
  const X = (x) => m + (x / 100) * PW;
  const Y = (y) => m + (y / 100) * PH;
  const depth = (meters) => (meters / (full ? 105 : 52.5)) * 100; // نسبة من الطول
  const wid = (meters) => (meters / 68) * 100;
  const line = 'stroke="rgba(255,255,255,.55)" stroke-width="3" fill="none"';
  const boxW = wid(40.3), boxD = depth(16.5), sixW = wid(18.3), sixD = depth(5.5), spot = depth(11);
  const r = (wid(9.15) / 100) * PW;
  let marks = `
    <rect x="${m}" y="${m}" width="${PW}" height="${PH}" ${line}/>
    <rect x="${X(50 - boxW / 2)}" y="${Y(0)}" width="${(boxW / 100) * PW}" height="${(boxD / 100) * PH}" ${line}/>
    <rect x="${X(50 - sixW / 2)}" y="${Y(0)}" width="${(sixW / 100) * PW}" height="${(sixD / 100) * PH}" ${line}/>
    <circle cx="${X(50)}" cy="${Y(spot)}" r="4" fill="rgba(255,255,255,.6)"/>
    <path d="M ${X(50) - r * 0.8} ${Y(boxD)} A ${r} ${r} 0 0 0 ${X(50) + r * 0.8} ${Y(boxD)}" ${line}/>
    <rect x="${X(50 - wid(7.32) / 2)}" y="${m - 10}" width="${(wid(7.32) / 100) * PW}" height="10" fill="rgba(255,255,255,.8)"/>`;
  if (full) {
    marks += `<line x1="${m}" y1="${Y(50)}" x2="${m + PW}" y2="${Y(50)}" ${line}/>
      <circle cx="${X(50)}" cy="${Y(50)}" r="${r}" ${line}/>
      <rect x="${X(50 - boxW / 2)}" y="${Y(100 - boxD)}" width="${(boxW / 100) * PW}" height="${(boxD / 100) * PH}" ${line}/>`;
  } else {
    marks += `<path d="M ${X(50) - r} ${Y(100)} A ${r} ${r} 0 0 1 ${X(50) + r} ${Y(100)}" ${line}/>`;
  }
  const stripes = Array.from({ length: 8 }, (_, i) =>
    i % 2 ? `<rect x="${m}" y="${m + (PH / 8) * i}" width="${PW}" height="${PH / 8}" fill="rgba(255,255,255,.025)"/>` : '').join('');

  let arrows = '', dots = '';
  for (const it of items) {
    if (it.t === 'pass' || it.t === 'run' || it.t === 'shot') {
      const [x1, y1] = it.from, [x2, y2] = it.to;
      const style = it.t === 'pass' ? `stroke="#fff" stroke-width="5" marker-end="url(#${id}-aw)"`
        : it.t === 'run' ? `stroke="${C.gold}" stroke-width="5" stroke-dasharray="12 10" marker-end="url(#${id}-ag)"`
          : `stroke="${C.gold}" stroke-width="9" marker-end="url(#${id}-ag)"`;
      const bend = it.bend || 0;
      const mx = (X(x1) + X(x2)) / 2 + bend, my = (Y(y1) + Y(y2)) / 2;
      arrows += `<path d="M ${X(x1)} ${Y(y1)} Q ${mx} ${my} ${X(x2)} ${Y(y2)}" fill="none" ${style} stroke-linecap="round"/>`;
    } else if (it.t === 'p') {
      const att = it.side !== 'def';
      const [x, y] = it.at;
      dots += `<circle cx="${X(x)}" cy="${Y(y)}" r="${att ? 22 : 17}" fill="${att ? C.gold : '#3F78DC'}" stroke="#fff" stroke-width="3"/>`;
      if (it.n) dots += `<text x="${X(x)}" y="${Y(y) + 9}" text-anchor="middle" font-family="Cairo" font-weight="900" font-size="26" fill="${C.deep}">${it.n}</text>`;
      if (!att) dots += `<path d="M ${X(x) - 8} ${Y(y) - 8} L ${X(x) + 8} ${Y(y) + 8} M ${X(x) + 8} ${Y(y) - 8} L ${X(x) - 8} ${Y(y) + 8}" stroke="#fff" stroke-width="3"/>`;
      if (it.label) {
        const ly = Y(y) + (it.below === false ? -34 : 52);
        dots += `<text x="${X(x)}" y="${ly}" text-anchor="middle" direction="rtl" font-family="Cairo" font-weight="800" font-size="${it.fs || 26}"
          fill="#fff" stroke="${C.deep}" stroke-width="6" paint-order="stroke">${it.label}</text>`;
      }
    } else if (it.t === 'ball') {
      dots += `<g transform="translate(${X(it.at[0]) - 14},${Y(it.at[1]) - 14})">${ball(28)}</g>`;
    } else if (it.t === 'zone') {
      const [x, y, zw, zh] = it.rect;
      dots += `<rect x="${X(x)}" y="${Y(y)}" width="${(zw / 100) * PW}" height="${(zh / 100) * PH}" rx="14" fill="rgba(232,184,74,.14)" stroke="${C.gold}" stroke-width="2" stroke-dasharray="6 6"/>`;
    }
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">
    <defs>
      <marker id="${id}-aw" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#fff"/></marker>
      <marker id="${id}-ag" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${C.gold}"/></marker>
    </defs>
    <rect x="0" y="0" width="${w}" height="${h}" rx="26" fill="#0E2A2A"/>
    <rect x="${m}" y="${m}" width="${PW}" height="${PH}" fill="#11402F"/>
    ${stripes}${marks}${arrows}${dots}
  </svg>`;
}

const legend = `<div class="legend"><span><i class="lg-pass"></i>تمريرة</span><span><i class="lg-run"></i>انطلاقة / مراوغة</span><span><i class="lg-shot"></i>تسديدة</span><span class="lg-note">رسم توضيحي</span></div>`;

const CSS = `<style>
.canvas{padding:48px 56px}
.h1{font-size:58px;font-weight:900;line-height:1.2;margin-top:22px}
.h2{font-size:32px;font-weight:700;color:${C.muted}}
.score-row{display:flex;align-items:center;justify-content:center;gap:40px;margin-top:22px}
.sr-team{display:flex;flex-direction:column;align-items:center;gap:10px;width:250px}
.sr-team b{font-size:40px;font-weight:900}
.score{display:flex;gap:18px;font-size:150px;font-weight:900;line-height:1}
.score .dash{color:${C.gold}}
.scorers{display:flex;justify-content:space-between;gap:30px;margin-top:10px;font-size:26px;font-weight:700;line-height:1.55}
.scorers div{flex:1}.scorers div:last-child{text-align:left}
.scorers .num{color:${C.gold};font-weight:800}
.stats{display:flex;gap:18px;margin-top:22px}
.stat{flex:1;background:rgba(18,40,74,.75);border:2px solid ${C.line};border-radius:20px;padding:14px 10px;text-align:center}
.stat b{display:block;font-size:52px;font-weight:900;color:${C.gold};line-height:1.1;direction:ltr}
.stat span{font-size:24px;font-weight:700;color:${C.muted}}
.bul{margin-top:24px;display:flex;flex-direction:column;gap:14px}
.bul div{display:flex;gap:16px;align-items:flex-start;font-size:31px;font-weight:700;line-height:1.45}
.bul div::before{content:'';flex:none;width:14px;height:14px;border-radius:50%;background:${C.gold};margin-top:16px}
.bul em{font-style:normal;color:${C.gold};font-weight:900}
.mv-head{display:flex;align-items:center;gap:22px;margin-top:20px}
.mv-head img{width:150px;height:150px;object-fit:cover;object-position:top;border-radius:50%;background:radial-gradient(circle, rgba(232,184,74,.5), rgba(18,40,74,1) 70%);border:4px solid ${C.gold}}
.mv-min{font-size:30px;font-weight:900;background:${C.gold};color:${C.deep};padding:4px 22px;border-radius:999px;direction:ltr;display:inline-block}
.mv-title{font-size:50px;font-weight:900;line-height:1.15}
.mv-body{display:flex;gap:28px;margin-top:22px;align-items:stretch}
.steps{flex:1;display:flex;flex-direction:column;gap:16px;justify-content:center}
.step{display:flex;gap:16px;align-items:flex-start;background:rgba(18,40,74,.75);border:2px solid ${C.line};border-radius:20px;padding:16px 18px}
.step .n{flex:none;width:46px;height:46px;border-radius:50%;background:${C.gold};color:${C.deep};font-weight:900;font-size:28px;display:flex;align-items:center;justify-content:center}
.step b{display:block;font-size:28px;font-weight:900;line-height:1.3}
.step span{font-size:24px;font-weight:700;color:${C.muted};line-height:1.4}
.legend{display:flex;gap:26px;justify-content:center;align-items:center;margin-top:16px;font-size:24px;font-weight:700;color:${C.muted}}
.legend span{display:flex;align-items:center;gap:10px}
.legend i{display:inline-block;width:46px;height:0;border-top:5px solid #fff}
.legend .lg-run{border-top:5px dashed ${C.gold}}
.legend .lg-shot{border-top:9px solid ${C.gold}}
.lg-note{border:2px solid ${C.line};border-radius:999px;padding:2px 14px}
.tri{display:flex;gap:18px;margin-top:22px}
.tri-c{flex:1;display:flex;flex-direction:column;align-items:center;gap:10px}
.tri-c .mv-min{font-size:30px}
.tri-c p{font-size:24px;font-weight:700;line-height:1.45;text-align:center;color:#fff;min-height:105px}
.tri-c p em{font-style:normal;color:${C.gold};font-weight:900}
.vsrow{display:flex;align-items:center;justify-content:center;gap:50px;margin-top:20px}
.vsrow .x{font-size:90px;font-weight:900;color:${C.gold}}
.meta{text-align:center;font-size:34px;font-weight:800;margin-top:12px;line-height:1.5}
.cards2{display:flex;gap:18px;margin-top:22px}
.c2{flex:1;background:rgba(18,40,74,.75);border:2px solid ${C.line};border-radius:22px;padding:18px 20px}
.c2 h4{font-size:26px;color:${C.gold};font-weight:900;margin-bottom:6px}
.c2 p{font-size:26px;font-weight:700;line-height:1.5}
.pred{margin-top:22px;border:3px solid ${C.gold};border-radius:24px;padding:18px 24px;background:rgba(232,184,74,.1)}
.pred h4{font-size:30px;color:${C.gold};font-weight:900}
.pred p{font-size:30px;font-weight:800;line-height:1.5}
</style>`;

function frame(inner, tag, foot) {
  return page(`<div class="canvas"><div class="stripes"></div>
    <div class="top">${brandLockup()}${pill(tag)}</div>${inner}
    <div class="footer"><div class="handle">@mdrjafc</div><div class="foot-left">${foot}</div></div></div>${CSS}`);
}

function scoreRow(home, away, hs, as) {
  return `<div class="score-row">
    <div class="sr-team">${badge(home, 150)}<b>${team(home).ar}</b></div>
    <div class="score"><span>${hs}</span><span class="dash">-</span><span>${as}</span></div>
    <div class="sr-team">${badge(away, 150)}<b>${team(away).ar}</b></div></div>`;
}

// 1) بطاقة النتيجة + التحليل
function resultAnalysis({ comp, home, away, hs, as, homeGoals, awayGoals, stats, bullets, foot }) {
  const g = (l) => l.map(([n, m]) => `${n} <span class="num">${m}</span>`).join('<br>');
  return frame(`<div style="text-align:center;margin-top:18px">${pill(comp, 'ghost')}</div>
    ${scoreRow(home, away, hs, as)}
    <div class="scorers"><div>${g(homeGoals)}</div><div>${g(awayGoals)}</div></div>
    <div class="stats">${stats.map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
    <div class="bul">${bullets.map((b) => `<div><p>${b}</p></div>`).join('')}</div>`, 'تحليل المدرّج', foot);
}

// 2) جملة هدف واحد
function moveCard({ minute, title, sub, photo, steps, pitchOpts, foot }) {
  return frame(`<div class="mv-head">${photo ? `<img src="${playerSrc(photo)}">` : ''}
      <div><span class="mv-min">${minute}</span><div class="mv-title">${title}</div><div class="h2">${sub}</div></div></div>
    <div class="mv-body">
      ${pitch({ w: 560, h: 720, ...pitchOpts })}
      <div class="steps">${steps.map(([b, s], i) => `<div class="step"><div class="n">${i + 1}</div><div><b>${b}</b><span>${s}</span></div></div>`).join('')}</div>
    </div>${legend}`, 'كيف جا الهدف؟', foot);
}

// 3) ثلاث جمل في صورة وحدة
function triCard({ title, sub, photo, moves, foot }) {
  return frame(`<div class="mv-head">${photo ? `<img src="${playerSrc(photo)}">` : ''}
      <div><div class="mv-title">${title}</div><div class="h2">${sub}</div></div></div>
    <div class="tri">${moves.map((mv, i) => `<div class="tri-c"><span class="mv-min">${mv.minute}</span>
      ${pitch({ w: 310, h: 470, id: 'q' + i, items: mv.items })}<p>${mv.text}</p></div>`).join('')}</div>${legend}`, 'كيف جت الأهداف؟', foot);
}

// ---------- المحتوى ----------
const CARDS = {};

// تغريدة 1: القادسية
CARDS['a1-qadsiah-result'] = resultAnalysis({
  comp: 'دوري روشن • الجولة 16', home: 'hazem', away: 'alqadsiah', hs: 1, as: 6,
  homeGoals: [['دياكيتي', "30'"]],
  awayGoals: [['كينيونيس', "4' 38' 64'"], ['ريتيغي', "6'"], ['ناتشو', "73'"], ['عبدالله السالم', "76'"]],
  stats: [['64%', 'استحواذ'], ['16', 'تسديدة'], ['11', 'على المرمى'], ['6/11', 'فعالية']],
  bullets: [
    'ضربة مبكرة: <em>هدفين بأول 6 دقايق</em> حسمت شكل المباراة',
    'الحزم قلّص بالدقيقة 30، لكن كينيونيس رجّع الفارق قبل الشوط',
    'كينيونيس سجّل <em>بـ3 طرق مختلفة</em>: بعد تمريرة، ومن عرضية، وبتسديدة يسارية',
    'القادسية <em>ثاني بـ37 نقطة</em> بنفس رصيد الهلال والنصر، والسبت ضد الأهلي بالسوبر',
  ],
  foot: '#دوري_روشن',
});
CARDS['a2-qadsiah-moves'] = triCard({
  title: 'هاتريك كينيونيس', sub: 'جملة كل هدف', photo: 'Al Qadsiah FC/Julián Quiñones', foot: '#دوري_روشن',
  moves: [
    { minute: "4'", text: 'تمريرة رائعة من <em>محمد القحطاني</em>، وكينيونيس يفتتح التسجيل', items: [
      { t: 'p', at: [50, 72], n: 1, label: 'القحطاني', fs: 22 }, { t: 'pass', from: [50, 68], to: [58, 26] },
      { t: 'run', from: [68, 52], to: [60, 24], bend: 30 }, { t: 'p', at: [60, 22], n: 2, label: 'كينيونيس', fs: 22, below: false },
      { t: 'p', at: [52, 36], side: 'def' }, { t: 'shot', from: [60, 20], to: [52, 2] }] },
    { minute: "38'", text: '<em>ياسر الشهراني</em> ينطلق على الطرف ويرفع عرضية، وكينيونيس يحوّلها', items: [
      { t: 'run', from: [14, 62], to: [14, 26] }, { t: 'p', at: [14, 24], n: 1, label: 'الشهراني', fs: 22, below: false },
      { t: 'pass', from: [16, 22], to: [52, 12], bend: -30 }, { t: 'p', at: [54, 12], n: 2, label: 'كينيونيس', fs: 22 },
      { t: 'p', at: [45, 16], side: 'def' }, { t: 'shot', from: [54, 10], to: [50, 2] }] },
    { minute: "64'", text: 'تسديدة <em>يسارية</em> متقنة على الزاوية الأرضية اليمنى', items: [
      { t: 'run', from: [30, 46], to: [38, 30] }, { t: 'p', at: [38, 28], n: 1, label: 'كينيونيس', fs: 22 },
      { t: 'p', at: [50, 30], side: 'def' }, { t: 'shot', from: [40, 26], to: [58, 2] }] },
  ],
});

// تغريدة 2: الأهلي
CARDS['b1-ahli-result'] = resultAnalysis({
  comp: 'دوري روشن • الجولة 16', home: 'alahli', away: 'ettifaq', hs: 3, as: 1,
  homeGoals: [['ماتيوس غونسالفيس', "19'"], ['غالينو', "41'"], ['توني (جزاء)', "90+2'"]],
  awayGoals: [['هندري', "45+1'"]],
  stats: [['23', 'تسديدة'], ['11', 'على المرمى'], ['7', 'ركنيات'], ['34', 'نقطة']],
  bullets: [
    'الأهلي ضرب <em>بالمرتدة</em>: الهدف الأول جا من هجمة عكسية سريعة',
    'غالينو صنع الفارق <em>بالمهارة الفردية</em>: راوغ المدافع والحارس',
    'الاتفاق رجع بكرة مرتدة من ميندي، و<em>الفار ألغى</em> هدف التعادل بالدقيقة 88',
    'توني حسمها بجزاء بالوقت القاتل، والأهلي <em>رابع بـ34 نقطة</em>',
  ],
  foot: '#دوري_روشن',
});
CARDS['b2-ahli-goal1'] = moveCard({
  minute: "19'", title: 'المرتدة اللي فتحت المباراة', sub: 'ماتيوس غونسالفيس', photo: 'Al-Ahli Saudi FC/Matheus Gonçalves', foot: '#دوري_روشن',
  pitchOpts: { full: true, id: 'g1', items: [
    { t: 'zone', rect: [6, 60, 40, 22] }, { t: 'p', at: [22, 70], n: 1, label: 'استعادة الكرة' },
    { t: 'run', from: [22, 66], to: [20, 44] }, { t: 'p', at: [20, 42], n: 2, label: 'زكريا هوساوي', below: false },
    { t: 'pass', from: [22, 40], to: [56, 22], bend: -20 }, { t: 'p', at: [58, 20], n: 3, label: 'ماتيوس' },
    { t: 'p', at: [72, 26], side: 'def' }, { t: 'p', at: [42, 30], side: 'def' },
    { t: 'shot', from: [57, 18], to: [46, 1] }] },
  steps: [
    ['بداية الهجمة', 'الأهلي يستعيد الكرة ويطلع بمرتدة سريعة قبل ما يرجع الاتفاق'],
    ['التمريرة', 'زكريا هوساوي يتقدّم ويمرّر للعمق خلف خط الوسط'],
    ['الإنهاء', 'ماتيوس يسدّد يسارية أرضية قوية من رأس المنطقة'],
    ['الفكرة', 'الاتفاق متقدّم، والمساحة ورا دفاعه كانت مفتوحة'],
  ],
});
CARDS['b3-ahli-goal2'] = moveCard({
  minute: "41'", title: 'غالينو ضد الكل', sub: 'من أجمل أهداف الموسم', photo: 'Al-Ahli Saudi FC/Galeno', foot: '#دوري_روشن',
  pitchOpts: { id: 'g2', items: [
    { t: 'p', at: [82, 44], n: 1, label: 'غالينو' }, { t: 'run', from: [80, 40], to: [62, 22], bend: 20 },
    { t: 'p', at: [64, 26], side: 'def', label: 'هندري', fs: 22 }, { t: 'run', from: [60, 20], to: [52, 9], bend: -16 },
    { t: 'p', at: [50, 6], side: 'def', label: 'روداك', fs: 22, below: false }, { t: 'shot', from: [46, 9], to: [44, 1] },
    { t: 'p', at: [44, 12], n: 2 }] },
  steps: [
    ['بداية الجملة', 'غالينو ينطلق بالكرة باتجاه المنطقة ويقرر يحسمها بروحه'],
    ['المراوغة الأولى', 'يتخطّى المدافع جاك هندري داخل المنطقة'],
    ['المراوغة الثانية', 'يراوغ الحارس ماريك روداك'],
    ['الإنهاء', 'يودّعها الشبكة: الأهلي <span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap">2-0</span>'],
  ],
});

// تغريدة 3: الأهلي × القادسية
CARDS['c1-super-preview'] = frame(`<div style="text-align:center;margin-top:18px">${pill('نصف نهائي كأس السوبر السعودي', 'ghost')}</div>
  <div class="vsrow">${badge('alahli', 190)}<div class="x">×</div>${badge('alqadsiah', 190)}</div>
  <div class="meta">الأهلي × القادسية<br><span class="gold">السبت 19 ديسمبر • 7:00 م • استاد جابر الأحمد 🇰🇼</span></div>
  <div class="cards2">
    <div class="c2"><h4>آخر مواجهة (8 سبتمبر)</h4><p>القادسية <span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap">3-2</span> الأهلي<br>ريندرز ×2 وأبو الشامات / توني ×2</p></div>
    <div class="c2"><h4>الجاهزية</h4><p>القادسية: <span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap">6-1</span> على الحزم<br>الأهلي: <span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap">3-1</span> على الاتفاق</p></div>
  </div>
  <div class="bul">
    <div><p>القادسية <em>فعّال</em>: 6 أهداف من 11 تسديدة على المرمى</p></div>
    <div><p>الأهلي <em>يكثر التسديد</em> (23) ويضرب بالمرتدة وبمهارة غالينو</p></div>
    <div><p>المواجهة: <em>كينيونيس × توني</em>، وكل واحد جاي من أمسية تسجيل</p></div>
  </div>
  <div class="pred"><h4>🔮 توقّع المدرّج</h4><p>مباراة أهداف، والقادسية خطر بالبداية، والأهلي خطير بالمرتدات. تنحسم بالتفاصيل.</p></div>`,
  'قبل الصافرة', '#السوبر_السعودي');

(async () => {
  const browser = await chromium.launch();
  const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  for (const [name, html] of Object.entries(CARDS)) {
    const file = path.join(HTML_DIR, `${name}.html`);
    fs.writeFileSync(file, html);
    await pg.goto('file://' + file);
    await pg.evaluate(() => document.fonts.ready);
    const over = await pg.evaluate(() => document.querySelector('.canvas').scrollHeight > 1350);
    await pg.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log(over ? '⚠ overflow' : '✓', name);
  }
  await browser.close();
})();
