// Collects every line Laith will say in the demo (questions, answers, small talk, gift thanks) -> texts.json
const {chromium}=require('playwright');const http=require('http');const fs=require('fs');const path=require('path');
const dir=__dirname;const srv=http.createServer((q,r)=>{const f=path.join(dir,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));
 fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end()}r.end(d)})}).listen(8799,async()=>{
 const b=await chromium.launch();const p=await b.newPage();await p.goto('http://localhost:8799/index.html?obs=1');await p.waitForTimeout(1500);
 const texts=await p.evaluate(()=>{const out=[];
  for(const q of QS){out.push(plainOf(spokenQuestion(q)));out.push(plainOf(answer(q).html))}
  FILLER.forEach(f=>out.push(plainOf(f)));GIFTS.forEach(g=>out.push(plainOf(`يا هلا والله! تسلم على الدعم… هذي <b>${g.move}</b> لعيونك!`)));
  return [...new Set(out)]});
 fs.writeFileSync(path.join(dir,'texts.json'),JSON.stringify(texts,null,1));console.log(texts.length,'lines');
 const pieces=await p.evaluate(()=>[...new Set([...Object.values(PH),...DATA.players.map(nm)])]);
 fs.writeFileSync(path.join(dir,'pieces_texts.json'),JSON.stringify(pieces,null,1));console.log(pieces.length,'pieces');await b.close();srv.close()});
