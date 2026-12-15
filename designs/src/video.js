// فيديوهات تحليل «المدرّج»: مشاهد متحركة + ترجمة نصية + تعليق صوتي
// التشغيل: node designs/src/video.js <اسم_الفيديو> <ملف_الصوت.mp3> <ملف_الإخراج.mp4>
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { C, page, badge, team, pill, brandLockup, ball, playerSrc, HTML_DIR } = require('./build');

const FPS = 30;
const W = 1080, H = 1350;

// ---------- مكوّنات المشاهد ----------
// كل عنصر متحرك عليه class="a" و data-d = تأخير الظهور (ثواني من بداية المشهد)
const a = (d, html, extra = '') => `<div class="a" data-d="${d}" ${extra}>${html}</div>`;

function scoreRow(home, away, hs, as, d = 0.1, size = 170) {
  return a(d, `<div class="score-row">
    <div class="sr-team">${badge(home, 200)}<b>${team(home).ar}</b></div>
    <div class="score" style="font-size:${size}px"><span>${hs}</span><span class="dash">-</span><span>${as}</span></div>
    <div class="sr-team">${badge(away, 200)}<b>${team(away).ar}</b></div>
  </div>`);
}

function hero(photo, name, line, chips = [], d = 0.1) {
  return `${a(d, `<div class="hero"><div class="glow"></div><img src="${playerSrc(photo)}"></div>`)}
    ${a(d + 0.35, `<div class="hero-name">${name}</div>`)}
    ${a(d + 0.55, `<div class="hero-line">${line}</div>`)}
    ${chips.length ? a(d + 0.8, `<div class="chips">${chips.map((c) => `<span>${c}</span>`).join('')}</div>`) : ''}`;
}

// صفوف أرقام: [العنوان، رقم الفريق المميّز، رقم الخصم، لاحقة]
function statRows(main, other, rows, d = 0.2) {
  const head = a(d, `<div class="st-head"><div>${badge(main, 110)}</div><div class="st-title">أرقام المباراة</div><div>${badge(other, 110)}</div></div>`);
  const body = rows.map(([label, x, y, suf = ''], i) => {
    const tot = x + y || 1;
    return a(d + 0.4 + i * 0.45, `<div class="st-row">
      <div class="st-top"><span class="st-n gold"><span class="cnt" data-v="${x}" data-d="${d + 0.4 + i * 0.45}">0</span>${suf}</span>
        <span class="st-l">${label}</span>
        <span class="st-n"><span class="cnt" data-v="${y}" data-d="${d + 0.4 + i * 0.45}">0</span>${suf}</span></div>
      <div class="st-track"><div class="bar bar-main" data-w="${(x / tot) * 100}" data-d="${d + 0.4 + i * 0.45}"></div>
        <div class="bar bar-other" data-w="${(y / tot) * 100}" data-d="${d + 0.4 + i * 0.45}"></div></div>
    </div>`);
  }).join('');
  return head + `<div class="st-list">${body}</div>`;
}

function bigNumber(num, label, sub, d = 0.1) {
  return `${a(d, `<div class="big">${num}</div>`)}${a(d + 0.4, `<div class="big-label">${label}</div>`)}${sub ? a(d + 0.7, `<div class="big-sub">${sub}</div>`) : ''}`;
}

// [المركز، النادي، النقاط، مميّز؟]
function miniTable(title, rows, note, d = 0.1) {
  return `${a(d, `<div class="mt-title">${title}</div>`)}
    <div class="mt">${rows.map(([pos, k, pts, hl], i) => a(d + 0.3 + i * 0.25, `<div class="mt-row ${hl ? 'hl' : ''}">
      <span class="mt-pos">${pos}</span>${badge(k, 70)}<span class="mt-name">${team(k).ar}</span><span class="mt-pts">${pts}</span></div>`)).join('')}</div>
    ${note ? a(d + 0.3 + rows.length * 0.25, `<div class="big-sub">${note}</div>`) : ''}`;
}

function nextMatch(home, away, lines, tag = 'نصف نهائي كأس السوبر السعودي', d = 0.1) {
  return `${a(d, pill(tag))}
    ${a(d + 0.3, `<div class="score-row">
      <div class="sr-team">${badge(home, 230)}<b>${team(home).ar}</b></div>
      <div class="vs">×</div>
      <div class="sr-team">${badge(away, 230)}<b>${team(away).ar}</b></div></div>`)}
    ${lines.map((l, i) => a(d + 0.7 + i * 0.25, `<div class="nm-line">${l}</div>`)).join('')}`;
}

// خط زمني من اليمين (0') لليسار (90')
function timeline(goals, d = 0.1) {
  const marks = goals.map(([min, name, up, label, dd], i) => {
    const x = Math.min(min, 93) / 93 * 100;
    return `<div class="a tl-mark ${up ? 'up' : 'down'}" data-d="${dd ?? d + 0.5 + i * 0.4}" style="right:${x}%">
      <div class="tl-dot">${ball(34)}</div><div class="tl-txt"><b class="num">${label || min + "'"}</b><span>${name}</span></div></div>`;
  }).join('');
  return a(d, `<div class="tl"><div class="tl-line"></div>
    <div class="tl-end" style="right:-14px">0'</div><div class="tl-end" style="right:48%">45'</div><div class="tl-end" style="left:-14px">90'</div>
    ${marks}</div>`);
}

function duel(p1, n1, s1, p2, n2, s2, d = 0.1) {
  const card = (p, n, s, dd) => a(dd, `<div class="duel-card"><div class="hero small"><div class="glow"></div><img src="${playerSrc(p)}"></div>
    <div class="hero-name" style="font-size:50px">${n}</div><div class="hero-line" style="font-size:30px">${s}</div></div>`);
  return `<div class="duel">${card(p1, n1, s1, d)}${a(d + 0.3, '<div class="vs">ضد</div>')}${card(p2, n2, s2, d + 0.5)}</div>`;
}

const CSS = `<style>
.stage{position:absolute;inset:0;overflow:hidden}
html{overflow:hidden}
.chrome-top{position:absolute;top:56px;left:60px;right:60px;display:flex;justify-content:space-between;align-items:center;z-index:5}
.chrome-foot{position:absolute;bottom:40px;left:60px;right:60px;display:flex;justify-content:space-between;align-items:center;z-index:5;
  border-top:2px solid ${C.line};padding-top:20px;font-size:28px;color:${C.muted};font-weight:700}
.prog{position:absolute;bottom:0;right:0;height:10px;background:${C.gold};z-index:6}
.scene{position:absolute;left:60px;right:60px;top:170px;bottom:330px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;text-align:center}
.cap{position:absolute;left:60px;right:60px;bottom:128px;min-height:170px;display:flex;align-items:center;justify-content:center;z-index:5}
.cap div{background:rgba(5,14,30,.82);border:2px solid ${C.line};border-radius:22px;padding:16px 28px;font-size:34px;font-weight:700;line-height:1.5;text-align:center;font-family:'Tajawal'}
.score-row{display:flex;align-items:center;justify-content:center;gap:46px}
.sr-team{display:flex;flex-direction:column;align-items:center;gap:16px;width:280px}
.sr-team b{font-size:46px;font-weight:900}
.score{display:flex;gap:22px;font-weight:900;line-height:1}
.score .dash{color:${C.gold}}
.vs{font-size:90px;font-weight:900;color:${C.gold}}
.hero{position:relative;width:600px;height:600px;display:flex;align-items:flex-end;justify-content:center}
.hero.small{width:360px;height:360px}
.hero img{position:relative;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 20px 30px rgba(0,0,0,.5))}
.glow{position:absolute;inset:8%;border-radius:50%;background:radial-gradient(circle, rgba(232,184,74,.45), rgba(232,184,74,0) 68%)}
.hero-name{font-size:68px;font-weight:900;line-height:1.1}
.hero-line{font-size:38px;font-weight:800;color:${C.gold}}
.chips{display:flex;gap:18px;justify-content:center}
.chips span{background:${C.gold};color:${C.deep};font-weight:900;font-size:40px;padding:6px 26px;border-radius:999px;direction:ltr}
.st-head{display:flex;align-items:center;justify-content:space-between;width:900px}
.st-title{font-size:48px;font-weight:900}
.st-list{display:flex;flex-direction:column;gap:30px;width:900px}
.st-top{display:flex;justify-content:space-between;align-items:baseline}
.st-l{font-size:36px;font-weight:800;color:${C.muted}}
.st-n{font-size:64px;font-weight:900;min-width:150px}
.st-n:first-child{text-align:right}.st-n:last-child{text-align:left}
.st-track{display:flex;height:22px;gap:8px;margin-top:6px}
.bar{height:100%;border-radius:11px;width:0}
.bar-main{background:${C.gold}}
.bar-other{background:#3F78DC;margin-right:auto}
.big{font-size:260px;font-weight:900;line-height:1;color:${C.gold};direction:ltr}
.big-label{font-size:56px;font-weight:900;line-height:1.3}
.big-sub{font-size:36px;font-weight:700;color:${C.muted};line-height:1.4}
.mt-title{font-size:54px;font-weight:900}
.mt{display:flex;flex-direction:column;gap:16px;width:860px}
.mt-row{display:flex;align-items:center;gap:26px;background:rgba(18,40,74,.75);border:2px solid ${C.line};border-radius:20px;padding:12px 30px}
.mt-row.hl{border-color:${C.gold};background:rgba(232,184,74,.16)}
.mt-pos{font-size:44px;font-weight:900;color:${C.gold};width:50px}
.mt-name{font-size:44px;font-weight:800;flex:1;text-align:right}
.mt-pts{font-size:52px;font-weight:900}
.nm-line{font-size:42px;font-weight:800}
.nm-line.gold{color:${C.gold}}
.tl{position:relative;width:840px;height:430px;margin:0 60px}
.tl-line{position:absolute;top:50%;left:0;right:0;height:8px;margin-top:-4px;background:${C.line};border-radius:4px}
.tl-end{position:absolute;top:50%;margin-top:18px;font-size:28px;color:${C.muted};font-weight:800;direction:ltr}
.tl-mark{position:absolute;top:50%;width:0;display:flex;flex-direction:column;align-items:center}
.tl-dot{position:absolute;top:-17px;left:-17px}
.tl-txt{position:absolute;left:-120px;width:240px;display:flex;flex-direction:column;align-items:center}
.tl-mark.up .tl-txt{bottom:36px}.tl-mark.down .tl-txt{top:36px}
.tl-txt b{font-size:44px;font-weight:900;color:${C.gold};direction:ltr}
.tl-txt span{font-size:30px;font-weight:800;line-height:1.2}
.tl-mark.down .tl-txt b{color:#7FA8F0}
.duel{display:flex;align-items:center;justify-content:center;gap:10px}
.duel-card{display:flex;flex-direction:column;align-items:center;gap:6px;width:420px}
.form{display:flex;gap:40px;justify-content:center}
.form-card{width:420px;background:rgba(18,40,74,.75);border:2px solid ${C.line};border-radius:26px;padding:28px;display:flex;flex-direction:column;align-items:center;gap:14px}
.form-card b{font-size:44px;font-weight:900}
.form-card .res{font-size:72px;font-weight:900;color:${C.gold};direction:ltr}
.form-card span{font-size:30px;color:${C.muted};font-weight:700}
</style>`;

// ---------- محرّك الحركة (داخل المتصفح) ----------
const ENGINE = `<script>
const ease = (p) => 1 - Math.pow(1 - Math.min(Math.max(p, 0), 1), 3);
window.render = (t) => {
  const D = window.TOTAL;
  document.querySelector('.prog').style.width = (t / D * 100) + '%';
  document.querySelectorAll('.scene').forEach((s) => {
    const t0 = +s.dataset.t0, t1 = +s.dataset.t1, lt = t - t0;
    const vis = t >= t0 - 0.01 && t < t1;
    const out = ease((t - (t1 - 0.35)) / 0.35);
    s.style.display = vis ? 'flex' : 'none';
    s.style.opacity = vis ? (1 - out) : 0;
    if (!vis) return;
    s.querySelectorAll('.a').forEach((el) => {
      const p = ease((lt - (+el.dataset.d)) / 0.55);
      el.style.opacity = p;
      el.style.transform = 'translateY(' + ((1 - p) * 50) + 'px) scale(' + (0.94 + 0.06 * p) + ')';
    });
    s.querySelectorAll('.bar').forEach((el) => { el.style.width = (ease((lt - (+el.dataset.d)) / 1.0) * el.dataset.w) + '%'; });
    s.querySelectorAll('.cnt').forEach((el) => { el.textContent = Math.round(ease((lt - (+el.dataset.d)) / 1.0) * el.dataset.v); });
  });
  document.querySelectorAll('.cap > div').forEach((c) => {
    const vis = t >= +c.dataset.t0 && t < +c.dataset.t1;
    c.style.display = vis ? 'block' : 'none';
  });
  document.querySelector('.stripes').style.backgroundPosition = (t * 12) + 'px 0';
};
</script>`;

// ---------- الفيديوهات ----------
// كل مشهد: [نص التعليق (مقطع من النص الصوتي بالضبط)، محتوى المشهد]
const VIDEOS = {
  'v1-qadsiah': {
    tag: 'تحليل المدرّج',
    foot: '#دوري_روشن',
    scenes: [
      ['القادسية اكتسح الحزم بستة أهداف مقابل هدف، في الرّس.',
        a(0, pill('دوري روشن • الجولة 16', 'ghost')) + scoreRow('hazem', 'alqadsiah', 1, 6)],
      ['خوليان كينيونيس سجّل هاتريك، وأول هدف جا من الدقيقة الرابعة.',
        hero('Al Qadsiah FC/Julián Quiñones', 'خوليان كينيونيس', 'هاتريك ⚽⚽⚽', ["4'", "38'", "64'"])],
      ['القادسية استحوذ أربعة وستين بالمية، وسدّد ستعش تسديدة، إحدعش منها على المرمى.',
        statRows('alqadsiah', 'hazem', [['الاستحواذ', 64, 36, '%'], ['التسديدات', 16, 5], ['على المرمى', 11, 2]])],
      ['يعني ستة أهداف من إحدعش تسديدة على المرمى. فعالية مخيفة!',
        bigNumber('6/11', 'أهداف من تسديدات على المرمى', 'القادسية سجّل من أكثر من نص تسديداته على المرمى')],
      ['القادسية صار ثاني بسبعة وثلاثين نقطة، بنفس رصيد الهلال والنصر.',
        miniTable('قمة دوري روشن', [[1, 'alhilal', 37], [2, 'alqadsiah', 37, true], [3, 'alnassr', 37]], 'مؤقتًا • الفارق بفارق الأهداف')],
      ['والسبت، الأهلي بانتظاره في نص نهائي السوبر، باستاد جابر.',
        nextMatch('alahli', 'alqadsiah', ['السبت 19 ديسمبر • 7:00 مساءً', '<span class="gold">استاد جابر الأحمد الدولي 🇰🇼</span>'])],
    ],
  },
  'v2-ahli': {
    tag: 'تحليل المدرّج',
    foot: '#دوري_روشن',
    scenes: [
      ['الأهلي فاز على الاتفاق ثلاثة واحد في جدة.',
        a(0, pill('دوري روشن • الجولة 16', 'ghost')) + scoreRow('alahli', 'ettifaq', 3, 1)],
      ['ماتيوس غونسالفيس افتتح التسجيل بالدقيقة تسعتعش.',
        hero('Al-Ahli Saudi FC/Matheus Gonçalves', 'ماتيوس غونسالفيس', 'افتتح التسجيل', ["19'"])],
      ['وغالينو سجّل هدف فردي، راوغ الحارس والمدافع، من أجمل أهداف الموسم.',
        hero('Al-Ahli Saudi FC/Galeno', 'غالينو', 'راوغ الحارس والمدافع 🔥', ["41'"])],
      ['هندري قلّص قبل نهاية الشوط، وإيفان توني حسمها بضربة جزاء في الوقت بدل الضايع.',
        timeline([[19, 'غونسالفيس', true, "19'", 0.2], [41, 'غالينو', true, "41'", 0.4], [45, 'هندري', false, "45+1'", 0.6], [92, 'توني (جزاء)', true, "90+'", 2.4]])],
      ['الأهلي سدّد ثلاث وعشرين تسديدة، مقابل خمس بس للاتفاق.',
        statRows('alahli', 'ettifaq', [['التسديدات', 23, 5], ['على المرمى', 11, 2], ['الركنيات', 7, 1]])],
      ['صعد رابع بأربعة وثلاثين نقطة، وعينه على السوبر.',
        bigNumber('34', 'نقطة • المركز الرابع', 'والسبت: نصف نهائي السوبر ضد القادسية في الكويت')],
    ],
  },
  'v3-preview': {
    tag: 'قبل الصافرة',
    foot: '#السوبر_السعودي',
    scenes: [
      ['نص نهائي السوبر السعودي: الأهلي ضد القادسية، السبت الساعة سبعة، باستاد جابر الأحمد.',
        nextMatch('alahli', 'alqadsiah', ['السبت 19 ديسمبر • 7:00 مساءً', '<span class="gold">استاد جابر الأحمد الدولي 🇰🇼</span>'])],
      ['القادسية داخل بعد سداسية، والأهلي بعد ثلاثية.',
        a(0.1, '<div class="mt-title">آخر مباراة</div>') + a(0.3, `<div class="form">
          <div class="form-card">${badge('alqadsiah', 120)}<b>القادسية</b><div class="res">6-1</div><span>ضد الحزم</span></div>
          <div class="form-card">${badge('alahli', 120)}<b>الأهلي</b><div class="res">3-1</div><span>ضد الاتفاق</span></div></div>`)],
      ['آخر مواجهة بينهم هالموسم، فاز القادسية ثلاثة اثنين، وإيفان توني سجّل الهدفين.',
        a(0, pill('آخر مواجهة • 8 سبتمبر 2026', 'ghost')) + scoreRow('alqadsiah', 'alahli', 3, 2, 0.2, 150) +
        a(0.9, '<div class="nm-line">ريندرز ×2 • أبو الشامات &nbsp;|&nbsp; <span class="gold">توني ×2</span></div>')],
      ['المفتاح: فعالية القادسية قدام كثرة تسديدات الأهلي.',
        a(0.1, '<div class="mt-title">مفتاح المباراة</div>') + a(0.3, `<div class="form">
          <div class="form-card">${badge('alqadsiah', 110)}<div class="res">6/11</div><span>أهداف من تسديدات على المرمى</span></div>
          <div class="form-card">${badge('alahli', 110)}<div class="res">23</div><span>تسديدة ضد الاتفاق</span></div></div>`)],
      ['والمواجهة الأهم: كينيونيس ضد توني.',
        duel('Al Qadsiah FC/Julián Quiñones', 'كينيونيس', 'هاتريك ضد الحزم', 'Al-Ahli Saudi FC/Ivan Toney', 'توني', 'سجّل الثنين بالدور الأول')],
      ['توقّعنا: مباراة أهداف، تنحسم بالتفاصيل. وانتوا؟ منو يتأهل للنهائي؟',
        a(0.1, pill('توقّع المدرّج')) + a(0.4, '<div class="big-label">مباراة أهداف<br>تنحسم بالتفاصيل</div>') +
        a(1.4, '<div class="nm-line gold">منو يتأهل للنهائي؟ رد بفريقك 👇</div>') +
        a(1.6, `<div class="score-row" style="gap:120px">${badge('alahli', 150)}${badge('alqadsiah', 150)}</div>`)],
    ],
  },
};

// توقيت المشاهد بنسبة موقع النص في التعليق الصوتي
function timings(scenes, narration, dur) {
  const total = narration.length;
  const lead = 0.15, speech = dur - 0.3;
  let pos = 0;
  const starts = scenes.map(([txt]) => {
    const i = narration.indexOf(txt, pos);
    if (i < 0) throw new Error('المقطع مو موجود بالنص: ' + txt);
    pos = i + txt.length;
    return lead + (i / total) * speech;
  });
  return starts.map((s, k) => [k === 0 ? 0 : Math.max(0, s - 0.25), k + 1 < starts.length ? starts[k + 1] - 0.25 : dur + 1.5]);
}

async function make(name, audio, out, narration) {
  const v = VIDEOS[name];
  const dur = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio]).toString());
  const total = dur + 1.5;
  const tm = timings(v.scenes, narration, dur);
  const scenes = v.scenes.map(([, html], i) => `<div class="scene" data-t0="${tm[i][0]}" data-t1="${tm[i][1]}">${html}</div>`).join('');
  const caps = v.scenes.map(([txt], i) => `<div data-t0="${tm[i][0]}" data-t1="${Math.min(tm[i][1], dur + 0.3)}">${txt}</div>`).join('');
  const html = page(`<div class="stage"><div class="stripes"></div>
    <div class="chrome-top">${brandLockup()}${pill(v.tag)}</div>
    ${scenes}
    <div class="cap">${caps}</div>
    <div class="chrome-foot"><div class="handle">@mdrjafc</div><div>${v.foot}</div></div>
    <div class="prog"></div></div>${CSS}<script>window.TOTAL=${total}</script>${ENGINE}`);
  const file = path.join(HTML_DIR, `${name}.html`);
  fs.writeFileSync(file, html);

  const browser = await chromium.launch();
  const pg = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await pg.goto('file://' + file);
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForLoadState('networkidle');

  if (process.env.PREVIEW) {
    for (let i = 0; i < tm.length; i++) {
      await pg.evaluate((t) => window.render(t), tm[i][0] + 2.6);
      await pg.screenshot({ path: `${process.env.PREVIEW}/${name}-s${i + 1}.png` });
    }
    await browser.close(); return;
  }
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', audio,
    '-filter_complex', '[1:a]adelay=150|150,apad[a]', '-map', '0:v', '-map', '[a]', '-shortest',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const frames = Math.ceil(total * FPS);
  for (let f = 0; f < frames; f++) {
    await pg.evaluate((t) => window.render(t), f / FPS);
    const buf = await pg.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((r, j) => ff.on('close', (c) => (c ? j(new Error('ffmpeg ' + c)) : r())));
  // صورة غلاف من منتصف المشهد الأول
  await pg.evaluate((t) => window.render(t), Math.min(2.2, tm[0][1] - 0.4));
  await pg.screenshot({ path: out.replace(/\.mp4$/, '-cover.png') });
  await browser.close();
  console.log('✓', name, total.toFixed(1) + 's', frames, 'frames');
}

module.exports = { VIDEOS };
if (require.main === module) {
  const [name, audio, out, narrFile] = process.argv.slice(2);
  const narration = JSON.parse(fs.readFileSync(narrFile, 'utf8'))[name];
  make(name, audio, out, narration).catch((e) => { console.error(e); process.exit(1); });
}
