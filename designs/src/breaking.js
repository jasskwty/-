// بطاقة «عاجل»: node designs/src/breaking.js '<json>' <out.png>
const sc=x=>x.replace(/(\d+)\s*-\s*(\d+)/g,'<span style="white-space:nowrap">$1 - $2</span>');
// json: {title, sub, photo?: "Club/Player", tag?: "عاجل", foot?: "#هاشتاق"}
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const {C,frame,playerSrc,HTML_DIR}=require('./build');
const a=JSON.parse(process.argv[2]);const out=path.resolve(process.argv[3]);
const ph=a.photo?`<div class="g"></div><img src="${playerSrc(a.photo)}">`:'<div class="siren">🚨</div>';
const html=frame(`<style>.r{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:18px}
.r img{width:560px;height:560px;object-fit:contain;filter:drop-shadow(0 20px 30px rgba(0,0,0,.5))}
.g{position:absolute;top:40px;width:560px;height:560px;border-radius:50%;background:radial-gradient(circle,rgba(229,48,58,.45),transparent 68%)}
.siren{font-size:220px}.bar{background:${C.live};color:#fff;font-weight:900;font-size:64px;padding:6px 40px;border-radius:14px}
.t{font-size:60px;font-weight:900;line-height:1.3}.s{font-size:36px;color:${C.muted};font-weight:700;line-height:1.5}</style>
<div class="r">${ph}<div class="bar">‼️ عاجل</div><div class="t">${sc(a.title)}</div><div class="s">${sc(a.sub||'')}</div></div>`,{tag:a.tag||'عاجل',tagKind:'live',foot:a.foot||''});
(async()=>{const f=path.join(HTML_DIR,'breaking.html');fs.writeFileSync(f,html);const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});
await p.goto('file://'+f);await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:out});await b.close();console.log(out,fs.statSync(out).size);})();
