// node render.js <outdir> <scale> <designs e.g. 1-20 or 3> [quotes.json]
// quotes.json: [{ "a": "...", "b": "..." }, ...]  (one image per design × quote)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const [outdir, scale = '3', range = '1-20', quotesFile] = process.argv.slice(2);
const [lo, hi] = range.includes('-') ? range.split('-').map(Number) : [+range, +range];
const quotes = quotesFile ? JSON.parse(fs.readFileSync(quotesFile, 'utf8')) : [null];
fs.mkdirSync(outdir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: +scale });
  const base = 'file://' + path.join(__dirname, 'page.html');
  for (let d = lo; d <= hi; d++) {
    for (let i = 0; i < quotes.length; i++) {
      const p = new URLSearchParams({ d });
      if (quotes[i]) { p.set('a', quotes[i].a); p.set('b', quotes[i].b || ''); }
      await page.goto(`${base}?${p}`);
      await page.waitForSelector('body[data-ready="1"]');
      await page.waitForTimeout(150);
      const name = quotes[i] ? `d${String(d).padStart(2, '0')}-q${String(i + 1).padStart(2, '0')}.png` : `design-${String(d).padStart(2, '0')}.png`;
      await page.screenshot({ path: path.join(outdir, name) });
    }
  }
  await browser.close();
})();
