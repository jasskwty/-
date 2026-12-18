const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const {C,frame,playerSrc,HTML_DIR,ROOT}=require('./build');
const html=frame(`<style>.r{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.r img{width:620px;height:620px;object-fit:contain;filter:drop-shadow(0 20px 30px rgba(0,0,0,.5))}
.r .g{position:absolute;top:60px;width:620px;height:620px;border-radius:50%;background:radial-gradient(circle,rgba(232,184,74,.45),transparent 68%)}
.big{font-size:200px;font-weight:900;color:${C.gold};line-height:1;margin-top:-30px}
.l{font-size:52px;font-weight:900}.s{font-size:34px;color:${C.muted};font-weight:700;margin-top:10px}</style>
<div class="r"><div class="g"></div><img src="${playerSrc('Al-Nassr FC/Cristiano Ronaldo')}"><div class="big">991</div>
<div class="l">باقي 9 أهداف على الألف</div><div class="s">ثنائية في فوز النصر 4-2 على الفيحاء • دوري روشن</div></div>`,{tag:'رقم اليوم',foot:'#دوري_روشن'});
(async()=>{const f=path.join(HTML_DIR,'ronaldo-991.html');fs.writeFileSync(f,html);const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});
await p.goto('file://'+f);await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:path.join(ROOT,'analysis','ronaldo-991.png')});await b.close();})();
