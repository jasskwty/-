// يحوّل promo.html لفيديو MP4 عمودي 1080×1920
// الاستخدام: node render.cjs [out.mp4] [--page teaser.html] [--preview]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
(async () => {
  const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(__dirname, 'helm-algad-promo.mp4');
  const preview = process.argv.includes('--preview');
  const pi = process.argv.indexOf('--page');
  const pageFile = pi > -1 ? process.argv[pi + 1] : 'promo.html';
  const FPS = 30;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto('file://' + path.join(__dirname, pageFile));
  await page.evaluate(() => window.ready);
  const dur = await page.evaluate(() => window.DURATION);
  if (preview) {
    const times = await page.evaluate(() => window.PREVIEW_TIMES || [1.8, 4.8, 7.5, 9.2, 12.6, 15.6, 19.5, 23.5]);
    for (const t of times) {
      await page.evaluate((t) => window.render(t), t);
      await page.screenshot({ path: path.join(path.dirname(out), `preview-${t}.jpg`), type: 'jpeg', quality: 80 });
    }
    await browser.close();
    return;
  }
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(dur * FPS);
  for (let f = 0; f < total; f++) {
    await page.evaluate((t) => window.render(t), f / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % 150 === 0) console.log(`frame ${f}/${total}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  await browser.close();
  console.log('done:', out);
})();
