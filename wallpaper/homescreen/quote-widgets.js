// Photo-widget images for every quote: medium + large, concrete style.
// node quote-widgets.js <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = process.argv[2] || path.join(__dirname, 'out', 'quote-widgets');
const quotes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'quotes', 'quotes.json'), 'utf8'));

// Photo-widget sizes in points (rendered ×3). The Photos widget crops to fill,
// so these work on every iPhone size.
const SIZES = { medium: [364, 170, 46, 16, 20], large: [364, 382, 66, 20, 26] }; // w, h, head, label, minHead
// three colourways, rotating, so an album of them doesn't feel repetitive
const THEMES = [
  { bg: '#8D8B87', head: '#0D0D0D', lbBg: '#111', lbFg: '#F4F4F4', noise: true },
  { bg: '#F6D32D', head: '#111', lbBg: '#111', lbFg: '#F6D32D', noise: true },
  { bg: '#141414', head: '#F6D32D', lbBg: '#F6D32D', lbFg: '#111', noise: false },
];
const NZ = `<svg class="nz" width="100%" height="100%"><filter id="a"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><filter id="b"><feTurbulence type="fractalNoise" baseFrequency="2.2" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#a)" style="mix-blend-mode:multiply;opacity:.55"/><rect width="100%" height="100%" filter="url(#b)" style="mix-blend-mode:overlay;opacity:.25"/></svg>`;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

let items = '';
for (const [size, [w, h, hs, ls, minH]] of Object.entries(SIZES))
  quotes.forEach((q, i) => {
    const t = THEMES[i % 3];
    items += `<div class="item" data-name="${size}/${String(i + 1).padStart(2, '0')}" data-min="${minH}"
      style="width:${w}px;height:${h}px;background:${t.bg}">${t.noise ? NZ : ''}
      <div class="box" style="inset:${size === 'large' ? 26 : 18}px ${size === 'large' ? 24 : 22}px">
        <div class="h" style="font-size:${hs}px;color:${t.head}">${esc(q.a)}</div>
        ${q.b ? `<div class="lb" style="font-size:${ls}px"><span style="background:${t.lbBg};color:${t.lbFg}">${esc(q.b)}</span></div>` : ''}
      </div></div>`;
  });

const html = `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="../fonts/fonts.css"><style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #333; padding: 10px; display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
.item { position: relative; overflow: hidden; flex: none; }
.nz { position: absolute; inset: 0; }
.box { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 8px; }
.h { font-family: Blaka; line-height: 1.25; text-wrap: balance; width: 100%; text-shadow: 1px 1px 0 rgba(255,255,255,.18); }
.lb { font-family: Cairo; font-weight: 700; line-height: 1.85; text-wrap: balance; width: 100%; }
.lb span { padding: 2px 9px 4px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
</style></head><body>${items}</body></html>`;

(async () => {
  const file = path.join(__dirname, '_qw.html');
  fs.writeFileSync(file, html);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 3 });
  await p.goto('file://' + file);
  await p.evaluate(() => document.fonts.ready);
  // fit: shrink the headline first, then the label, until the box holds everything
  await p.evaluate(() => document.querySelectorAll('.item').forEach(it => {
    const box = it.querySelector('.box'), h = it.querySelector('.h'), lb = it.querySelector('.lb');
    const over = () => box.scrollHeight > box.clientHeight + 1 || h.scrollWidth > h.clientWidth + 1;
    let fh = parseFloat(h.style.fontSize), min = +it.dataset.min;
    while (over() && fh > min) { fh -= 1; h.style.fontSize = fh + 'px'; }
    let fl = lb ? parseFloat(lb.style.fontSize) : 0;
    while (lb && over() && fl > 11) { fl -= .5; lb.style.fontSize = fl + 'px'; }
    while (over() && fh > 14) { fh -= 1; h.style.fontSize = fh + 'px'; }
    if (over()) it.dataset.overflow = '1';
  }));
  const bad = await p.$$eval('.item[data-overflow]', els => els.map(e => e.dataset.name));
  for (const el of await p.$$('.item')) {
    const f = path.join(out, (await el.getAttribute('data-name')) + '.png');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    await el.screenshot({ path: f });
  }
  await b.close();
  fs.unlinkSync(file);
  console.log('done; overflow:', bad.length ? bad.join(', ') : 'none');
})();
