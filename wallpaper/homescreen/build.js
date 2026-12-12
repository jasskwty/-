// Home-screen kit in the "Concrete" style: app icons (3 colourways), photo
// widgets (small / medium / large) and a plain home-screen background.
// node build.js <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = process.argv[2] || path.join(__dirname, 'out');
const G = n => fs.readFileSync(path.join(__dirname, 'glyphs', n + '.svg'), 'utf8')
  .replace(/<!--.*?-->/s, '').replace(/class="[^"]*"/, '').replace('stroke-width="2"', 'stroke-width="2.1"');

const APPS = [
  ['whatsapp', 'واتساب', 'message-circle-more'], ['snapchat', 'سناب', 'scan-face'], ['instagram', 'انستقرام', 'heart'],
  ['tiktok', 'تيك توك', 'music-2'], ['youtube', 'يوتيوب', 'play'], ['x', 'إكس', 'hash'],
  ['camera', 'الكاميرا', 'camera'], ['photos', 'الصور', 'image'], ['messages', 'الرسائل', 'message-square'],
  ['phone', 'الهاتف', 'phone'], ['safari', 'سفاري', 'compass'], ['settings', 'الإعدادات', 'settings'],
  ['clock', 'الساعة', 'alarm-clock'], ['calendar', 'التقويم', 'calendar-days'], ['notes', 'الملاحظات', 'notebook-pen'],
  ['appstore', 'آب ستور', 'download'], ['music', 'الموسيقى', 'headphones'], ['maps', 'الخرائط', 'map-pin'],
];
const STYLES = { grey: ['#7A7874', '#111'], yellow: ['#F6D32D', '#111'], black: ['#141414', '#F4F4F4'] };

const NZ = `<svg class="nz" width="100%" height="100%"><filter id="a"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><filter id="b"><feTurbulence type="fractalNoise" baseFrequency="2.2" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#a)" style="mix-blend-mode:multiply;opacity:.6"/><rect width="100%" height="100%" filter="url(#b)" style="mix-blend-mode:overlay;opacity:.25"/></svg>`;
const tex = (bg, strength = 1) => `background:${bg}` + (strength ? '' : '');

let items = '';
// icons: 170 css px × 3 = 510 px
for (const [st, [bg, fg]] of Object.entries(STYLES))
  for (const [id, , g] of APPS)
    items += `<div class="item icon" data-name="icons-${st}/${id}" style="background:${bg};color:${fg}">${NZ}<div class="g">${G(g)}</div></div>`;

// widgets — iPhone Pro Max photo-widget sizes in points (×3 on export)
const W = { s: [170, 170], m: [364, 170], l: [364, 382] };
const widget = (name, size, bg, inner) => `<div class="item w" data-name="widgets/${name}" style="width:${W[size][0]}px;height:${W[size][1]}px;background:${bg}">${bg === '#141414' ? '' : NZ}<div class="box">${inner}</div></div>`;
const head = (t, cls = '') => `<div class="h ${cls}">${t}</div>`;
const label = t => `<div class="lb"><span>${t}</span></div>`;
const tape = (t, rot = -2) => `<div class="tape" style="transform:rotate(${rot}deg)">${t}</div>`;
items += widget('small-1', 's', '#8D8B87', head('استمر'));
items += widget('small-2', 's', '#F6D32D', `<div class="plain">كن أقوى<br>من أعذارك</div>`);
items += widget('small-3', 's', '#141414', head('النتائج', 'light') + label('لا الأعذار').replace('<span>', '<span class="inv">'));
items += widget('small-4', 's', '#8D8B87', head('العظمة') + label('تتطلب تضحية'));
items += widget('medium-1', 'm', '#8D8B87', head('لا يهم كم تمشي ببطء') + label('طالما أنك لا تتوقف'));
items += widget('medium-2', 'm', '#8D8B87', tape('إمّا أن تجد طريقاً', 2) + tape('أو تصنع طريقاً', -2));
items += widget('medium-3', 'm', '#141414', head('افعلها الآن', 'yel') + `<div class="sub">ففي بعض الأحيان يصبح «لاحقاً» «أبداً»</div>`);
items += widget('large-1', 'l', '#8D8B87', head('على قدرِ أهلِ العزمِ تأتي العزائمُ') + label('وتأتي على قدرِ الكرامِ المكارمُ'));
items += widget('large-2', 'l', '#8D8B87', tape('ومن يتهيّب صعودَ الجبالِ', 2) + head('يعش أبدَ الدهرِ بين الحُفر'));
// plain home-screen background, same wall without text
items += `<div class="item" data-name="home-screen-background" style="width:430px;height:932px;background:#8D8B87">${NZ}</div>`;

const html = `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="../fonts/fonts.css"><style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #333; padding: 10px; display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
.item { position: relative; overflow: hidden; flex: none; }
.nz { position: absolute; inset: 0; }
.icon { width: 170px; height: 170px; }
.icon .g { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.icon .g svg { width: 84px; height: 84px; filter: drop-shadow(1px 1px 0 rgba(255,255,255,.18)); }
.w .box { position: absolute; inset: 20px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 10px; }
.h { font-family: Blaka; font-size: 60px; line-height: 1.25; color: #0D0D0D; text-shadow: 1px 1px 0 rgba(255,255,255,.25); text-wrap: balance; width: 100%; }
.h.light { color: #F4F4F4; text-shadow: none; } .h.yel { color: #F6D32D; text-shadow: none; }
.lb { font-family: Cairo; font-weight: 700; font-size: 17px; line-height: 1.9; text-wrap: balance; }
.lb span { background: #111; color: #F4F4F4; padding: 2px 10px 4px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.lb span.inv { background: #F6D32D; color: #111; }
.plain { font-family: Cairo; font-weight: 900; font-size: 30px; line-height: 1.35; color: #111; }
.sub { font-family: Cairo; font-weight: 700; font-size: 15px; color: #F4F4F4; }
.tape { background: #F6D32D; color: #111; font-family: Cairo; font-weight: 700; font-size: 22px; padding: 6px 16px; box-shadow: 0 3px 8px rgba(0,0,0,.25); }
</style></head><body>${items}</body></html>`;

(async () => {
  const page_file = path.join(__dirname, '_kit.html');
  fs.writeFileSync(page_file, html);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 3 });
  await p.goto('file://' + page_file);
  await p.evaluate(() => document.fonts.ready);
  // shrink every widget headline/label until its box fits
  await p.evaluate(() => document.querySelectorAll('.w .box').forEach(box => {
    const h = box.querySelector('.h'); let fs = h ? 60 : 0;
    while (h && (box.scrollHeight > box.clientHeight || h.scrollWidth > h.clientWidth) && fs > 18) { fs -= 2; h.style.fontSize = fs + 'px'; }
  }));
  const els = await p.$$('.item');
  for (const el of els) {
    const name = await el.getAttribute('data-name');
    const file = path.join(out, name + (name.startsWith('home') ? '.jpg' : '.png'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await el.screenshot(name.startsWith('home') ? { path: file, type: 'jpeg', quality: 93 } : { path: file });
  }
  await b.close();
  fs.unlinkSync(page_file);
  console.log(els.length, 'files');
})();
