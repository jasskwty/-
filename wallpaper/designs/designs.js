// 20 wallpaper designs. Fixed text: the verse (V1/V2) and the maxim (M1/M2).
// The center quote changes: q.a (main line) and q.b (optional second line).
const V1 = 'إمّا توردها مواريد الأبطال';
const V2 = 'ولا استرح وخلّ المراجل لأهلها';
const M1 = 'المنسحب لا يفوز أبداً';
const M2 = 'والفائز لا ينسحب أبداً';

// deterministic random, so stars/embers look the same on every render
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const B = q => (q.b ? q.b : '');
const NOISE = (op, blend = 'overlay', freq = .85) => `<svg style="inset:0;opacity:${op};mix-blend-mode:${blend};pointer-events:none" width="430" height="932"><filter id="nz"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#nz)"/></svg>`;
function stars(n, seed, h = 932, maxR = 1.2, color = '#fff') {
  const r = rng(seed); let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${(r() * 430).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * maxR + .2).toFixed(2)}" fill="${color}" opacity="${(r() * .7 + .2).toFixed(2)}"/>`;
  return `<svg style="inset:0" width="430" height="932">${s}</svg>`;
}

const DESIGNS = [

/* 01 — Noir: black, gold hairlines, classical type */
{ name: 'Noir', css: `
  #wall { background: radial-gradient(ellipse 70% 45% at 50% 0%, #1d1912, #060606 70%); color: #F1ECE2; }
  .v { top: 268px; left: 40px; right: 40px; font-family: Amiri; font-weight: 700; font-size: 22px; line-height: 1.7; }
  .v .r { text-align: right } .v .l { text-align: left; color: #D6B26A }
  .rule { left: 50%; width: 1px; background: linear-gradient(transparent, #D6B26A, transparent); transform: translateX(-50%); }
  .c { top: 440px; left: 30px; right: 30px; text-align: center; }
  .c .a { font-family: Ruqaa; font-weight: 700; font-size: 62px; line-height: 1.3; color: #fff; }
  .c .b { margin-top: 10px; font-family: Plex; font-weight: 300; font-size: 19px; color: #D6B26A; letter-spacing: .3px; }
  .m { top: 740px; left: 0; right: 0; text-align: center; font-family: Plex; font-size: 17px; line-height: 1.9; }
  .m .x { color: rgba(241,236,226,.45); font-weight: 300 } .m .y { font-weight: 500 }`,
  html: q => `${NOISE(.18)}
  <div class="v"><div class="r">${V1}</div><div class="l">${V2}</div></div>
  <div class="rule" style="top:372px;height:52px"></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="rule" style="top:650px;height:70px"></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 02 — Mesh: off-white with a blurred colour orb, heavy kufi */
{ name: 'Mesh', css: `
  #wall { background: #F2F0EB; color: #0E0E0E; }
  .orb { border-radius: 50%; filter: blur(46px); }
  .tag { left: 28px; right: 28px; font-family: Plex; font-weight: 500; font-size: 12px; letter-spacing: 2px; color: rgba(14,14,14,.45); display: flex; flex-direction: row-reverse; align-items: center; gap: 8px; direction: ltr; }
  .tag::after { content: ""; flex: 1; height: 1px; background: rgba(14,14,14,.18); }
  .v { top: 278px; left: 28px; right: 28px; font-family: Plex; font-weight: 500; font-size: 20px; line-height: 1.55; }
  .v .l { text-align: left }
  .c { top: 380px; left: 28px; right: 28px; }
  .c .a { font-family: NotoKufi; font-weight: 900; font-size: 92px; line-height: 1.15; white-space: normal; }
  .c .a span { color: #FF4F1A }
  .c .b { margin-top: 14px; font-family: Plex; font-weight: 700; font-size: 21px; }
  .m { top: 770px; left: 28px; right: 28px; font-family: Plex; font-size: 20px; line-height: 1.6; }
  .m .x { font-weight: 300; color: rgba(14,14,14,.42) } .m .y { font-weight: 700 }`,
  html: q => `
  <div class="orb" style="width:230px;height:230px;left:40px;top:340px;background:#FF9EC4;opacity:.85"></div>
  <div class="orb" style="width:300px;height:300px;left:120px;top:380px;background:#FF5A1F;opacity:.78"></div>
  <div class="orb" style="width:220px;height:220px;left:180px;top:520px;background:#FFC53D;opacity:.8"></div>
  ${NOISE(.16, 'multiply')}
  <div class="tag" style="top:254px">01</div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a">${q.a}<span>.</span></div><div class="b">${B(q)}</div></div>
  <div class="tag" style="top:748px">02</div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`,
  after: w => { const a = w.querySelector('.c .a'); let fs = 92; while (a.offsetHeight > 300 && fs > 30) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 03 — Brutal: white, black frames, red slab */
{ name: 'Brutal', css: `
  #wall { background: #F4F4F0; color: #111; font-family: Cairo; }
  .frame { inset: 14px; border: 3px solid #111; }
  .v { top: 252px; left: 30px; right: 30px; border: 3px solid #111; background: #fff; padding: 10px 14px; font-weight: 700; font-size: 19px; line-height: 1.6; }
  .v .l { text-align: left }
  .slab { top: 380px; left: 14px; right: 14px; height: 300px; background: #E3120B; }
  .c { top: 400px; left: 30px; right: 30px; height: 260px; display: flex; flex-direction: column; justify-content: center; color: #fff; }
  .c .a { font-family: NotoKufi; font-weight: 900; font-size: 76px; line-height: 1.2; white-space: normal; }
  .c .b { margin-top: 12px; font-weight: 700; font-size: 20px; background: #111; color: #fff; align-self: flex-start; padding: 2px 12px 4px; }
  .m { top: 708px; left: 30px; right: 30px; }
  .m div { font-weight: 900; font-size: 24px; line-height: 1.5; }
  .m .x { text-decoration: line-through; text-decoration-thickness: 3px; color: #999 }
  .tape { top: 365px; left: 40px; background: #111; color: #F4F4F0; font-weight: 700; font-size: 12px; padding: 4px 10px; transform: rotate(-4deg); letter-spacing: 1px; }`,
  html: q => `<div class="frame"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="slab"></div>
  <div class="tape">لا تتوقف</div>
  <div class="c"><div class="a">${q.a}</div>${q.b ? `<div class="b">${q.b}</div>` : ''}</div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`,
  after: w => { const a = w.querySelector('.c .a'); let fs = 76; while (a.parentElement.scrollHeight > 262 && fs > 26) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 04 — Neon: synth night, glowing type, perspective grid */
{ name: 'Neon', css: `
  #wall { background: linear-gradient(#05020C, #12052A 55%, #05020C); color: #fff; }
  .sun { left: 115px; top: 330px; width: 200px; height: 200px; border-radius: 50%; background: linear-gradient(#FF2E97, #FF8A00); opacity: .2; filter: blur(2px); }
  .floor { left: -200px; right: -200px; top: 640px; height: 400px; transform: perspective(300px) rotateX(62deg); transform-origin: top;
    background-image: linear-gradient(#FF2E97 1.5px, transparent 1.5px), linear-gradient(90deg, #FF2E97 1.5px, transparent 1.5px); background-size: 40px 40px; opacity: .55;
    -webkit-mask: linear-gradient(transparent, #000 40%); }
  .v { top: 262px; left: 34px; right: 34px; font-family: Readex; font-weight: 300; font-size: 19px; line-height: 1.7; color: #CFE9FF; }
  .v .l { text-align: left }
  .c { top: 420px; left: 24px; right: 24px; text-align: center; }
  .c .a { font-family: Cairo; font-weight: 900; font-size: 64px; line-height: 1.3; color: #FFE6F4;
    text-shadow: 0 0 6px #FF2E97, 0 0 18px #FF2E97, 0 0 42px #FF2E97, 0 0 80px #C2007A; }
  .c .b { margin-top: 8px; font-family: Cairo; font-weight: 700; font-size: 21px; color: #E0FCFF; text-shadow: 0 0 6px #00E5FF, 0 0 18px #00E5FF; }
  .m { top: 760px; left: 0; right: 0; text-align: center; font-family: Readex; font-size: 18px; line-height: 1.8; }
  .m .x { font-weight: 300; color: rgba(255,255,255,.5) } .m .y { font-weight: 700; color: #fff; text-shadow: 0 0 12px #00E5FF; }`,
  html: q => `${stars(70, 7, 520, .9)}<div class="sun"></div><div class="floor"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 05 — Swiss: paper, one red circle, strict grid */
{ name: 'Swiss', css: `
  #wall { background: #ECEAE4; color: #151515; font-family: Plex; }
  .circle { width: 340px; height: 340px; border-radius: 50%; background: #E2231A; left: -150px; top: 380px; }
  .line { left: 28px; right: 28px; height: 1px; background: #151515; }
  .n { font-weight: 500; font-size: 11px; letter-spacing: 2px; left: 28px; direction: ltr; }
  .v { top: 272px; right: 28px; width: 250px; font-weight: 500; font-size: 18px; line-height: 1.6; }
  .c { top: 420px; right: 28px; width: 300px; }
  .c .a { font-weight: 700; font-size: 54px; line-height: 1.15; white-space: normal; letter-spacing: -.5px; }
  .c .b { margin-top: 16px; font-weight: 300; font-size: 20px; line-height: 1.5; width: 230px; }
  .m { top: 762px; right: 28px; font-size: 18px; line-height: 1.6; }
  .m .x { font-weight: 300; opacity: .5 } .m .y { font-weight: 700 }`,
  html: q => `${NOISE(.12, 'multiply')}<div class="circle"></div>
  <div class="line" style="top:258px"></div><div class="n" style="top:240px">01</div>
  <div class="v"><div>${V1}</div><div>${V2}</div></div>
  <div class="c"><div class="a">${q.a}</div><div class="b">${B(q)}</div></div>
  <div class="line" style="top:748px"></div><div class="n" style="top:730px">02</div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`,
  after: w => { const a = w.querySelector('.c .a'); let fs = 54; while (a.offsetHeight > 200 && fs > 24) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 06 — Dunes: sunset desert */
{ name: 'Dunes', css: `
  #wall { background: linear-gradient(#2B1B4A 0%, #7A2E5C 30%, #E0604A 55%, #F7A64A 70%); color: #fff; font-family: Messiri; }
  .sun { left: 135px; top: 470px; width: 160px; height: 160px; border-radius: 50%; background: radial-gradient(#FFE9A8, #FFB347 70%); box-shadow: 0 0 80px 20px rgba(255,190,90,.5); }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 700; font-size: 22px; line-height: 1.7; text-shadow: 0 2px 12px rgba(0,0,0,.25); }
  .v .l { text-align: left; color: #FFD9A0 }
  .c { top: 352px; left: 24px; right: 24px; text-align: center; }
  .c .a { font-weight: 700; font-size: 58px; line-height: 1.3; text-shadow: 0 4px 24px rgba(60,10,40,.45); }
  .c .b { font-weight: 400; font-size: 21px; color: #FFE7C2; }
  .m { top: 772px; left: 0; right: 0; text-align: center; font-size: 19px; line-height: 1.8; }
  .m .x { opacity: .6 } .m .y { font-weight: 700 }`,
  html: q => `${stars(40, 3, 260, .8)}<div class="sun"></div>
  <svg style="left:0;top:560px" width="430" height="372" viewBox="0 0 430 372" preserveAspectRatio="none">
    <path d="M0 80 C 90 30, 170 60, 240 70 S 380 40, 430 60 V372 H0Z" fill="#C2513A"/>
    <path d="M0 140 C 80 100, 160 120, 230 150 S 360 110, 430 130 V372 H0Z" fill="#9A3A33"/>
    <path d="M0 200 C 120 160, 220 200, 300 190 S 400 180, 430 200 V372 H0Z" fill="#6B2530"/>
    <path d="M0 260 C 100 240, 200 250, 280 270 S 380 250, 430 255 V372 H0Z" fill="#3E1626"/>
  </svg>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 07 — Summit: night mountains */
{ name: 'Summit', css: `
  #wall { background: linear-gradient(#020617, #0B1B3A 55%, #1C3563); color: #fff; font-family: Changa; }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 300; font-size: 20px; line-height: 1.7; }
  .v .l { text-align: left; color: #9CC4FF }
  .c { top: 380px; left: 24px; right: 24px; text-align: center; }
  .c .a { font-weight: 800; font-size: 60px; line-height: 1.3; }
  .c .b { font-weight: 300; font-size: 20px; color: #BFD6FF; margin-top: 4px; }
  .m { top: 790px; left: 0; right: 0; text-align: center; font-size: 19px; line-height: 1.8; }
  .m .x { opacity: .55 } .m .y { font-weight: 700 }`,
  html: q => `${stars(160, 11, 600, 1.1)}
  <svg style="left:0;top:520px" width="430" height="412" viewBox="0 0 430 412" preserveAspectRatio="none">
    <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8F0FF" stop-opacity=".9"/><stop offset=".25" stop-color="#5A7BB5" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 210 L70 150 L120 180 L200 60 L250 120 L300 90 L360 160 L430 120 V412 H0Z" fill="#2A4A80"/>
    <path d="M200 60 L250 120 L235 112 L215 125 L200 100 L185 118 L170 108Z" fill="url(#sg)"/>
    <path d="M0 270 L90 200 L150 240 L230 170 L310 230 L370 200 L430 240 V412 H0Z" fill="#162C54"/>
    <path d="M0 330 L110 280 L190 310 L280 270 L430 320 V412 H0Z" fill="#0A1630"/>
  </svg>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 08 — Glass: frosted card over vivid blobs */
{ name: 'Glass', css: `
  #wall { background: #120B2E; color: #fff; font-family: Tajawal; }
  .blob { border-radius: 50%; filter: blur(40px); }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 300; font-size: 21px; line-height: 1.7; }
  .v .l { text-align: left }
  .card { top: 380px; left: 26px; right: 26px; height: 300px; border-radius: 34px; background: rgba(255,255,255,.12);
    border: 1px solid rgba(255,255,255,.35); backdrop-filter: blur(22px) saturate(1.4); box-shadow: 0 20px 60px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.4);
    display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; text-align: center; }
  .card .a { font-weight: 900; font-size: 58px; line-height: 1.25; }
  .card .b { font-weight: 300; font-size: 21px; margin-top: 10px; opacity: .9; }
  .m { top: 730px; left: 0; right: 0; text-align: center; font-size: 20px; line-height: 1.8; }
  .m .x { font-weight: 300; opacity: .6 } .m .y { font-weight: 900 }`,
  html: q => `
  <div class="blob" style="width:300px;height:300px;left:-60px;top:330px;background:#7C3AED"></div>
  <div class="blob" style="width:260px;height:260px;left:180px;top:420px;background:#EC4899"></div>
  <div class="blob" style="width:240px;height:240px;left:90px;top:580px;background:#06B6D4;opacity:.8"></div>
  <div class="blob" style="width:220px;height:220px;left:220px;top:180px;background:#4F46E5;opacity:.6"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="card"><div class="a fit" data-w="330">${q.a}</div>${q.b ? `<div class="b fit" data-w="330">${q.b}</div>` : ''}</div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 09 — Ink: rice paper, brush swash, red seal */
{ name: 'Ink', css: `
  #wall { background: #F3ECDD; color: #141210; }
  .v { top: 266px; left: 36px; right: 36px; font-family: Amiri; font-weight: 700; font-size: 23px; line-height: 1.7; }
  .v .l { text-align: left }
  .c { top: 420px; left: 20px; right: 20px; text-align: center; }
  .c .a { font-family: Ruqaa; font-weight: 700; font-size: 76px; line-height: 1.3; }
  .c .b { font-family: Naskh; font-weight: 700; font-size: 21px; color: #8E1B12; margin-top: 2px; }
  .seal { left: 34px; top: 690px; width: 54px; height: 54px; background: #B3261E; color: #F3ECDD; font-family: Ruqaa; font-weight: 700; font-size: 22px; display: flex; align-items: center; justify-content: center; border-radius: 6px; transform: rotate(-6deg); box-shadow: inset 0 0 0 3px #B3261E, inset 0 0 0 5px #F3ECDD; }
  .m { top: 770px; right: 36px; font-family: Naskh; font-size: 20px; line-height: 1.7; text-align: right; }
  .m .x { opacity: .5 } .m .y { font-weight: 700 }`,
  html: q => `${NOISE(.35, 'multiply', .6)}
  <svg style="left:0;top:410px" width="430" height="200" viewBox="0 0 430 200">
    <filter id="rough"><feTurbulence baseFrequency=".04" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="18"/></filter>
    <path d="M30 120 C 120 70, 300 60, 405 95 C 330 140, 150 150, 30 120Z" fill="#B3261E" opacity=".22" filter="url(#rough)"/>
  </svg>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="seal">بطل</div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 10 — Sprint: black, speed stripes, slanted type */
{ name: 'Sprint', css: `
  #wall { background: #0A0A0A; color: #fff; font-family: Lalezar; }
  .stripe { height: 10px; background: #FF5B14; transform: skewX(-30deg); }
  .v { top: 268px; left: 34px; right: 34px; font-family: Cairo; font-weight: 700; font-size: 19px; line-height: 1.7; color: #bbb; }
  .v .l { text-align: left }
  .c { top: 390px; left: 34px; right: 34px; transform: skewY(-6deg); }
  .c .a { font-size: 84px; line-height: 1.1; white-space: normal; }
  .c .b { font-size: 26px; color: #FF5B14; margin-top: 6px; }
  .m { top: 770px; left: 34px; right: 34px; font-family: Cairo; font-size: 20px; line-height: 1.7; }
  .m .x { color: #666; font-weight: 700 } .m .y { font-weight: 900; }`,
  html: q => `${NOISE(.15)}
  <div class="stripe" style="top:350px;left:240px;width:220px"></div>
  <div class="stripe" style="top:366px;left:290px;width:180px;opacity:.6"></div>
  <div class="stripe" style="top:382px;left:330px;width:140px;opacity:.3"></div>
  <div class="stripe" style="top:700px;left:-20px;width:200px"></div>
  <div class="stripe" style="top:716px;left:-20px;width:150px;opacity:.6"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a">${q.a}</div><div class="b">${B(q)}</div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`,
  after: w => { const a = w.querySelector('.c .a'); let fs = 84; while ((a.offsetHeight > 220 || a.scrollWidth > a.clientWidth) && fs > 30) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 11 — Cover: red magazine cover */
{ name: 'Cover', css: `
  #wall { background: #C8231B; color: #fff; font-family: Kufam; }
  .rule { left: 26px; right: 26px; height: 2px; background: #fff; }
  .v { top: 270px; left: 26px; right: 26px; font-family: Plex; font-weight: 500; font-size: 19px; line-height: 1.6; }
  .v .l { text-align: left }
  .c { top: 375px; left: 26px; right: 26px; }
  .c .a { font-weight: 900; font-size: 96px; line-height: 1.1; white-space: normal; }
  .c .b { font-family: Plex; font-weight: 700; font-size: 21px; margin-top: 16px; color: #FFD6D0; }
  .m { top: 770px; left: 26px; right: 26px; font-family: Plex; font-size: 19px; line-height: 1.6; display: flex; justify-content: space-between; align-items: flex-end; }
  .m .x { opacity: .65; font-weight: 300 } .m .y { font-weight: 700 }`,
  html: q => `${NOISE(.2, 'multiply')}
  <div class="rule" style="top:258px"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="rule" style="top:358px;height:6px"></div>
  <div class="c"><div class="a">${q.a}</div><div class="b">${B(q)}</div></div>
  <div class="rule" style="top:752px"></div>
  <div class="m"><div><div class="x">${M1}</div><div class="y">${M2}</div></div></div>`,
  after: w => { const a = w.querySelector('.c .a'); let fs = 96; while (a.offsetHeight > 300 && fs > 30) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 12 — Terminal: green phosphor */
{ name: 'Terminal', css: `
  #wall { background: radial-gradient(ellipse at 50% 50%, #04170C, #000 80%); color: #3DFF8B; font-family: Handjet; }
  .scan { inset: 0; background: repeating-linear-gradient(transparent 0 2px, rgba(0,0,0,.35) 2px 4px); pointer-events: none; }
  .v { top: 262px; left: 30px; right: 30px; font-weight: 400; font-size: 24px; line-height: 1.5; color: #1FA45A; }
  .c { top: 410px; left: 30px; right: 30px; text-shadow: 0 0 8px rgba(61,255,139,.7), 0 0 24px rgba(61,255,139,.35); }
  .c .p { font-family: 'DejaVu Sans Mono', monospace; font-size: 15px; color: #1FA45A; direction: ltr; text-align: left; margin-bottom: 6px; }
  .c .a { font-weight: 800; font-size: 74px; line-height: 1.15; white-space: normal; }
  .c .b { font-weight: 400; font-size: 30px; margin-top: 8px; }
  .cur { display: inline-block; width: 16px; height: 30px; background: #3DFF8B; vertical-align: middle; margin-right: 6px; box-shadow: 0 0 10px #3DFF8B; }
  .m { top: 760px; left: 30px; right: 30px; font-size: 26px; line-height: 1.4; }
  .m .x { color: #1FA45A } .m .y { font-weight: 800; color: #3DFF8B }`,
  html: q => `
  <div class="v"><div>// ${V1}</div><div>// ${V2}</div></div>
  <div class="c"><div class="p">$ run --never-quit</div><div class="a">${q.a}</div><div class="b">${B(q)}<span class="cur"></span></div></div>
  <div class="m"><div class="x">&gt; ${M1}</div><div class="y">&gt; ${M2}</div></div>
  <div class="scan"></div>`,
  after: w => { const a = w.querySelector('.c .a'); let fs = 74; while (a.offsetHeight > 200 && fs > 30) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 13 — Aurora: northern lights */
{ name: 'Aurora', css: `
  #wall { background: linear-gradient(#01030A, #04101F 60%, #061A26); color: #fff; font-family: Readex; }
  .band { border-radius: 50%; filter: blur(38px); mix-blend-mode: screen; }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 300; font-size: 20px; line-height: 1.7; }
  .v .l { text-align: left; color: #9FF5D4 }
  .c { top: 430px; left: 24px; right: 24px; text-align: center; }
  .c .a { font-weight: 700; font-size: 58px; line-height: 1.3; }
  .c .b { font-weight: 300; font-size: 20px; margin-top: 6px; color: #D7FFF1; }
  .m { top: 770px; left: 0; right: 0; text-align: center; font-size: 19px; line-height: 1.8; }
  .m .x { font-weight: 300; opacity: .55 } .m .y { font-weight: 700 }`,
  html: q => `${stars(120, 21, 932, 1)}
  <div class="band" style="width:520px;height:120px;left:-60px;top:330px;background:#10E3A0;transform:rotate(-18deg);opacity:.7"></div>
  <div class="band" style="width:480px;height:90px;left:-20px;top:420px;background:#22D3EE;transform:rotate(-12deg);opacity:.45"></div>
  <div class="band" style="width:460px;height:110px;left:10px;top:520px;background:#A855F7;transform:rotate(-20deg);opacity:.5"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 14 — Concrete: grey wall, gothic-kufi, yellow tape.
   Layout keeps clear of the lock-screen clock/widgets (top ~290px) and the
   flashlight/camera buttons (bottom ~820px). Long quotes wrap and shrink. */
{ name: 'Concrete', css: `
  #wall { background: #8D8B87; color: #111; }
  .tape { background: #F6D32D; color: #111; font-family: Cairo; font-weight: 700; padding: 6px 16px; box-shadow: 0 3px 8px rgba(0,0,0,.25); }
  .v { top: 292px; right: 22px; transform: rotate(2deg); font-size: 18px; line-height: 1.6; }
  .c { top: 392px; left: 34px; right: 34px; height: 300px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .c .a { font-family: Blaka; font-size: 82px; line-height: 1.3; color: #0D0D0D; text-shadow: 1px 1px 0 rgba(255,255,255,.25); width: 100%; text-wrap: balance; }
  .c .b { margin-top: 14px; font-family: Cairo; font-weight: 700; font-size: 20px; line-height: 1.95; width: 100%; text-wrap: balance; }
  .c .b span { background: #111; color: #F4F4F4; padding: 3px 12px 5px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .m { top: 716px; left: 22px; transform: rotate(-2deg); font-size: 19px; line-height: 1.6; }
  .m .x { opacity: .55; text-decoration: line-through; }`,
  html: q => `${NOISE(.6, 'multiply', .55)}${NOISE(.25, 'overlay', 2.2)}
  <div class="tape v"><div>${V1}</div><div>${V2}</div></div>
  <div class="c"><div class="a">${q.a}</div>${q.b ? `<div class="b"><span>${q.b}</span></div>` : ''}</div>
  <div class="tape m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`,
  after: w => {
    const box = w.querySelector('.c'), a = w.querySelector('.c .a'), b = w.querySelector('.c .b');
    // label: at most 3 lines, never below 15px
    if (b) { let fb = 20; while (b.offsetHeight > 3 * 20 * 1.95 + 4 && fb > 15) { fb -= .5; b.style.fontSize = fb + 'px'; } }
    // headline: shrink until the whole block fits the box and no word overflows
    let fa = 82;
    const tooBig = () => box.scrollHeight > box.clientHeight || a.scrollWidth > a.clientWidth;
    while (tooBig() && fa > 28) { fa -= 2; a.style.fontSize = fa + 'px'; }
  } },

/* 15 — Emerald: islamic geometry, gold */
{ name: 'Emerald', css: `
  #wall { background: radial-gradient(ellipse 80% 55% at 50% 55%, #0F5240, #062A20 75%); color: #F5EBD2; }
  .pat { inset: 0; opacity: .14; }
  .v { top: 262px; left: 36px; right: 36px; font-family: Amiri; font-weight: 700; font-size: 22px; line-height: 1.7; }
  .v .l { text-align: left; color: #E3C57A }
  .med { left: 50%; top: 545px; width: 330px; height: 330px; transform: translate(-50%,-50%); }
  .c { top: 420px; left: 70px; right: 70px; height: 250px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .c .a { font-family: Naskh; font-weight: 700; font-size: 50px; line-height: 1.3; color: #F7E4A8; }
  .c .b { font-family: Naskh; font-weight: 400; font-size: 18px; margin-top: 6px; }
  .m { top: 760px; left: 0; right: 0; text-align: center; font-family: Naskh; font-size: 19px; line-height: 1.8; }
  .m .x { opacity: .55 } .m .y { font-weight: 700; color: #E3C57A }`,
  html: q => {
    const star = (cx, cy, r) => { let p = ''; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? r * .72 : r; p += `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)} `; } return p; };
    return `<svg class="pat" width="430" height="932"><defs><pattern id="gp" width="60" height="60" patternUnits="userSpaceOnUse"><polygon points="${star(30, 30, 22)}" fill="none" stroke="#E3C57A" stroke-width="1"/><rect x="21" y="21" width="18" height="18" transform="rotate(45 30 30)" fill="none" stroke="#E3C57A" stroke-width=".8"/></pattern></defs><rect width="430" height="932" fill="url(#gp)"/></svg>
    <svg class="med" viewBox="-165 -165 330 330"><polygon points="${star(0, 0, 160)}" fill="rgba(6,42,32,.85)" stroke="#E3C57A" stroke-width="1.5"/><polygon points="${star(0, 0, 148)}" fill="none" stroke="#E3C57A" stroke-opacity=".45" stroke-width="1"/></svg>
    <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
    <div class="c"><div class="a fit" data-w="270">${q.a}</div>${q.b ? `<div class="b fit" data-w="260">${q.b}</div>` : ''}</div>
    <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`; } },

/* 16 — Split: diagonal black/yellow, inverted type */
{ name: 'Split', css: `
  #wall { background: linear-gradient(160deg, #0B0B0B 50%, #FFD400 50%); font-family: Cairo; }
  .full { inset: 0; display: flex; align-items: center; justify-content: center; text-align: center;
    background: linear-gradient(160deg, #FFD400 50%, #0B0B0B 50%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .full .in { width: 390px; margin-top: 20px; }
  .full .a { font-weight: 900; font-size: 84px; line-height: 1.15; white-space: normal; }
  .full .b { font-weight: 700; font-size: 22px; margin-top: 8px; }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 700; font-size: 20px; line-height: 1.6; color: #fff; }
  .v .l { text-align: left; color: #FFD400 }
  .m { top: 770px; left: 34px; right: 34px; font-size: 20px; line-height: 1.6; color: #0B0B0B; text-align: left; }
  .m .x { font-weight: 300; opacity: .6 } .m .y { font-weight: 900 }`,
  html: q => `
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="full"><div class="in"><div class="a">${q.a}</div><div class="b">${B(q)}</div></div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`,
  after: w => { const a = w.querySelector('.full .a'); let fs = 84; while (a.offsetHeight > 300 && fs > 30) { fs -= 2; a.style.fontSize = fs + 'px'; } } },

/* 17 — Chrome: metallic type on graphite */
{ name: 'Chrome', css: `
  #wall { background: radial-gradient(ellipse 90% 50% at 50% 50%, #2A2D33, #0B0C0E 75%); color: #DADDE2; font-family: Cairo; }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 300; font-size: 20px; line-height: 1.7; }
  .v .l { text-align: left }
  .c { top: 410px; left: 20px; right: 20px; text-align: center; }
  .c .a { font-weight: 900; font-size: 74px; line-height: 1.3;
    background: linear-gradient(180deg, #FFFFFF 0%, #C9CED6 38%, #5B6270 50%, #E8EBF0 62%, #8A919C 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 6px 14px rgba(0,0,0,.6)); }
  .c .b { font-weight: 300; font-size: 20px; letter-spacing: .5px; margin-top: 6px; color: #AEB4BE; }
  .glint { left: 0; right: 0; top: 470px; height: 1px; background: linear-gradient(90deg, transparent, rgba(255,255,255,.5), transparent); }
  .m { top: 770px; left: 0; right: 0; text-align: center; font-size: 19px; line-height: 1.8; }
  .m .x { font-weight: 300; opacity: .45 } .m .y { font-weight: 700; color: #fff }`,
  html: q => `${NOISE(.12)}
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="glint" style="top:395px"></div>
  <div class="c"><div class="a fit" data-w="360">${q.a}</div><div class="b fit" data-w="360">${B(q)}</div></div>
  <div class="glint" style="top:640px"></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 18 — Pastel: soft peach & lavender, rounded */
{ name: 'Pastel', css: `
  #wall { background: linear-gradient(165deg, #FFE3D3 0%, #F7D6F0 45%, #D9D7FF 100%); color: #2E1F4F; font-family: Marhey; }
  .bubble { border-radius: 50%; background: rgba(255,255,255,.45); }
  .v { top: 262px; left: 34px; right: 34px; font-weight: 400; font-size: 20px; line-height: 1.7; }
  .v .l { text-align: left; color: #7B4FC9 }
  .card { top: 400px; left: 28px; right: 28px; padding: 34px 22px; border-radius: 40px; background: rgba(255,255,255,.55); text-align: center; box-shadow: 0 20px 50px rgba(123,79,201,.18); }
  .card .a { font-weight: 700; font-size: 54px; line-height: 1.3; }
  .card .b { font-weight: 400; font-size: 19px; margin-top: 8px; color: #7B4FC9; }
  .m { top: 760px; left: 0; right: 0; text-align: center; font-size: 19px; line-height: 1.8; }
  .m .x { opacity: .55 } .m .y { font-weight: 700 }`,
  html: q => `
  <div class="bubble" style="width:180px;height:180px;left:-50px;top:620px"></div>
  <div class="bubble" style="width:120px;height:120px;left:320px;top:330px"></div>
  <div class="bubble" style="width:60px;height:60px;left:340px;top:690px"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="card"><div class="a fit" data-w="330">${q.a}</div>${q.b ? `<div class="b fit" data-w="330">${q.b}</div>` : ''}</div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },

/* 19 — Ember: black, rising sparks, fire type */
{ name: 'Ember', css: `
  #wall { background: radial-gradient(ellipse 120% 55% at 50% 110%, #7A1405, #1A0502 55%, #050100); color: #FFE9D6; font-family: Rakkas; }
  .v { top: 262px; left: 34px; right: 34px; font-size: 22px; line-height: 1.7; color: #F3C9A8; }
  .v .l { text-align: left }
  .c { top: 410px; left: 20px; right: 20px; text-align: center; }
  .c .a { font-size: 80px; line-height: 1.25;
    background: linear-gradient(180deg, #FFF3C4 10%, #FFB238 45%, #FF4E12 80%); -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 0 18px rgba(255,90,20,.55)); }
  .c .b { font-family: Cairo; font-weight: 700; font-size: 20px; color: #FFC48A; margin-top: 4px; }
  .m { top: 770px; left: 0; right: 0; text-align: center; font-family: Cairo; font-size: 19px; line-height: 1.8; }
  .m .x { font-weight: 300; opacity: .55 } .m .y { font-weight: 700; color: #FFB238 }`,
  html: q => { const r = rng(5); let e = ''; for (let i = 0; i < 90; i++) { const y = 300 + r() * 632, s = r() * 2 + .4; e += `<circle cx="${(r() * 430).toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(2)}" fill="${r() > .5 ? '#FFB238' : '#FF5A14'}" opacity="${(((y - 300) / 632) * .8 + .1).toFixed(2)}"/>`; }
    return `<svg style="inset:0" width="430" height="932"><filter id="eg"><feGaussianBlur stdDeviation="1.2"/></filter><g filter="url(#eg)">${e}</g>${e}</svg>${NOISE(.15)}
    <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
    <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
    <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>`; } },

/* 20 — Moon: big full moon, quiet night */
{ name: 'Moon', css: `
  #wall { background: linear-gradient(#000105, #050B1C 60%, #0A1530); color: #EEF1F7; }
  .moon { left: 75px; top: 330px; width: 280px; height: 280px; border-radius: 50%;
    background: radial-gradient(circle at 38% 35%, #FBFAF3, #D9D6CB 55%, #9E9B92 100%); box-shadow: 0 0 80px 10px rgba(220,225,255,.18); opacity: .95; }
  .crater { border-radius: 50%; background: rgba(120,118,110,.25); }
  .v { top: 262px; left: 36px; right: 36px; font-family: Amiri; font-weight: 700; font-size: 21px; line-height: 1.7; }
  .v .l { text-align: left; color: #AFC3EE }
  .c { top: 632px; left: 24px; right: 24px; text-align: center; }
  .c .a { font-family: Amiri; font-weight: 700; font-size: 50px; line-height: 1.35; }
  .c .b { font-family: Plex; font-weight: 300; font-size: 18px; color: #AFC3EE; }
  .m { top: 790px; left: 0; right: 0; text-align: center; font-family: Plex; font-size: 17px; line-height: 1.8; }
  .m .x { font-weight: 300; opacity: .5 } .m .y { font-weight: 500 }`,
  html: q => `${stars(180, 33, 932, 1)}
  <div class="moon"></div>
  <div class="crater" style="left:150px;top:390px;width:44px;height:44px"></div>
  <div class="crater" style="left:240px;top:470px;width:30px;height:30px"></div>
  <div class="crater" style="left:180px;top:510px;width:58px;height:58px;opacity:.7"></div>
  <div class="crater" style="left:270px;top:400px;width:18px;height:18px"></div>
  <div class="v"><div>${V1}</div><div class="l">${V2}</div></div>
  <div class="c"><div class="a fit">${q.a}</div><div class="b fit">${B(q)}</div></div>
  <div class="m"><div class="x">${M1}</div><div class="y">${M2}</div></div>` },
];
