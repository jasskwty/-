// Renders every frame of render.html (served from laith/) and pipes them with the audio into ffmpeg -> out/gw<N>.mp4
// usage: node capture.js 15 [--preview]   (--preview writes a few PNG frames instead of the video)
const {chromium}=require('playwright');const http=require('http');const fs=require('fs');const path=require('path');const {spawn}=require('child_process');
const GW=process.argv[2]||'15',PREVIEW=process.argv.includes('--preview');
const root=path.join(__dirname,'..'),out=path.join(__dirname,'out');
const types={'.html':'text/html','.json':'application/json','.webp':'image/webp','.ttf':'font/ttf','.js':'text/javascript'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));
 fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end()}r.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');r.end(d)})});
srv.listen(0,async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
 p.on('pageerror',e=>console.error('page error:',e.message));
 await p.goto(`http://localhost:${srv.address().port}/video/render.html`);
 const dur=await p.evaluate(()=>load());const fps=30,n=Math.ceil(dur/1000*fps);
 if(PREVIEW){const at=process.argv.filter(a=>/^\d+(\.\d+)?s$/.test(a)).map(a=>parseFloat(a));
  for(const s of at){await p.evaluate(t=>render(t),s*1000);await p.screenshot({path:path.join(out,`frame_${s}s.png`)})}
  await b.close();srv.close();return}
 const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-i','-','-f','f32le','-ar','44100','-ac','1','-i',path.join(out,`gw${GW}.f32`),
  '-c:v','libx264','-pix_fmt','yuv420p','-preset','medium','-crf','20','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',path.join(out,`gw${GW}.mp4`)],{stdio:['pipe','inherit','inherit']});
 for(let i=0;i<n;i++){await p.evaluate(t=>render(t),i*1000/fps);const img=await p.screenshot({type:'jpeg',quality:92});
  if(!ff.stdin.write(img))await new Promise(r=>ff.stdin.once('drain',r));if(i%150===0)console.log(`frame ${i}/${n}`)}
 ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();srv.close();console.log('done',path.join(out,`gw${GW}.mp4`))});
