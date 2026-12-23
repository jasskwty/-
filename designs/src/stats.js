// بطاقة إحصائيات مباراة: node designs/src/stats.js '<json>' <out.png>
// json: {title, home:{key,score}, away:{key,score}, rows:[[label, homeVal, awayVal, suffix?]], note?, tag?, foot?}
// home = الفريق اللي يطلع يمين (RTL).
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const { C, frame, team, HTML_DIR } = require('./build');
const a = JSON.parse(process.argv[2]); const out = path.resolve(process.argv[3]);
const H = team(a.home.key), A = team(a.away.key);
const num = v => `<span dir="ltr" style="unicode-bidi:isolate">${v}</span>`;
const rows = a.rows.map(([label, h, w, suf = '']) => {
  const t = (+h) + (+w) || 1, hp = (+h) / t * 100;
  const hw = +h > +w, aw = +w > +h;
  return `<div class="row"><div class="v ${hw ? 'win' : ''}">${num(h + suf)}</div>
  <div class="mid"><div class="lb">${label}</div><div class="bar"><div class="bh" style="width:${hp}%;background:${H.bg}"></div><div class="ba" style="width:${100 - hp}%;background:${A.bg}"></div></div></div>
  <div class="v ${aw ? 'win' : ''}">${num(w + suf)}</div></div>`;
}).join('');
const html = frame(`<style>
.st{flex:1;display:flex;flex-direction:column;gap:22px;justify-content:center}
.hd{text-align:center;font-size:46px;font-weight:900;color:${C.gold}}
.sb{display:flex;align-items:center;justify-content:center;gap:36px;margin:6px 0 14px}
.tm{display:flex;flex-direction:column;align-items:center;gap:10px;width:260px}
.crest{width:120px;height:120px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:900;border:4px solid rgba(255,255,255,.15)}
.tn{font-size:42px;font-weight:900}
.sc{font-size:120px;font-weight:900;letter-spacing:4px}
.row{display:flex;align-items:center;gap:22px;background:rgba(255,255,255,.04);border-radius:18px;padding:14px 26px}
.v{width:130px;text-align:center;font-size:48px;font-weight:900;color:${C.muted}}.v.win{color:#fff}
.mid{flex:1;display:flex;flex-direction:column;gap:10px}.lb{text-align:center;font-size:32px;font-weight:800}
.bar{display:flex;height:16px;border-radius:8px;overflow:hidden;background:#0003}
.note{text-align:center;font-size:28px;color:${C.muted};font-weight:700}
</style><div class="st"><div class="hd">${a.title}</div>
<div class="sb"><div class="tm"><div class="crest" style="background:${H.bg};color:${H.fg}">${H.code}</div><div class="tn">${H.ar}</div></div>
<div class="sc" dir="ltr">${a.away.score} - ${a.home.score}</div>
<div class="tm"><div class="crest" style="background:${A.bg};color:${A.fg}">${A.code}</div><div class="tn">${A.ar}</div></div></div>
${rows}${a.note ? `<div class="note">${a.note}</div>` : ''}</div>`, { tag: a.tag || 'أرقام', tagKind: 'live', foot: a.foot || '' });
(async () => {
  const f = path.join(HTML_DIR, 'stats.html'); fs.writeFileSync(f, html);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.goto('file://' + f); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: out }); await b.close();
  console.log(out, fs.statSync(out).size);
})();
