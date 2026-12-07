"""Cover image for the round video (TikTok 1080x1920; key content inside the 3:4 grid crop, y 240-1680).
Uses the captain picks from build_video.SCENES.  Usage: python3 build_cover.py  -> out/gw<N>_cover.png"""
import json, os, subprocess
from build_video import SCENES, GW, LIVE, HERE

TEAMC = {"ARS": "#EF0107", "AVL": "#95BFE5", "BHA": "#0057B8", "CHE": "#034694", "COV": "#6FB7E8", "LIV": "#C8102E", "MCI": "#6CABDD",
         "MUN": "#DA291C", "NEW": "#5a5a5a", "NFO": "#DD0000", "TOT": "#d8d8d8"}


def main():
    players = {p["en"]: p for p in json.load(open(os.path.join(LIVE, "players.json")))["players"]}
    cap = next(s for s in SCENES if s["key"] == "cap")["cards"]
    order = [cap[2], cap[0], cap[1]]            # left, centre (the safe pick), right
    faces = ""
    for i, c in enumerate(order):
        p = players[c["p"]]
        big = i == 1
        faces += f'''<div class="pl{' big' if big else ''}" style="--tc:{TEAMC.get(p['team'], '#7B3FA0')}">
          <div class="ring"><img src="../live/faces/{p['id']}.webp"></div>
          <div class="tag">{c['tag']}</div><div class="nm">{c.get('name', p['say'])}</div></div>'''
    live = open(os.path.join(LIVE, "index.html"), encoding="utf-8").read()
    a = live.index('<svg id="laith"'); b = live.index("</svg>", a) + 6
    m0 = live.index("/* ===== Build mane + net ===== */"); m1 = live.index("})();", m0) + 5
    html = f'''<!DOCTYPE html><html lang="ar"><head><meta charset="utf-8"><style>
@font-face{{font-family:Tj;src:url(../live/fonts/Tajawal-ExtraBold.ttf);font-weight:800}}
html,body{{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:Tj,'Noto Color Emoji',sans-serif}}
#stage{{position:absolute;inset:0;overflow:hidden}}.h,.tag,.badge,.brand{{direction:rtl}}
#bg{{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,#2BC27A,#0D6B3F 55%,#052E1B)}}
#rays{{position:absolute;inset:-400px;background:repeating-conic-gradient(from 0deg at 50% 52%,rgba(255,255,255,.07) 0 8deg,transparent 8deg 20deg)}}
.badge{{position:absolute;top:60px;right:50px;background:rgba(0,0,0,.45);color:#fff;font-weight:800;font-size:34px;padding:10px 22px;border-radius:14px}}
.brand{{position:absolute;top:52px;left:50px;color:#F4C430;font-weight:800;font-size:56px;text-shadow:0 4px 0 #063D24}}
.h{{position:absolute;left:0;right:0;text-align:center;font-weight:800}}
#h1{{top:270px;font-size:120px;color:#fff;text-shadow:0 8px 0 #063D24,0 0 40px rgba(0,0,0,.4)}}
#h1 b{{color:#F4C430}}
#h2{{top:420px}}#h2 span{{display:inline-block;background:#F4C430;color:#2b0a3d;font-size:76px;padding:6px 44px 14px;border-radius:60px;
  box-shadow:0 10px 0 #a9820f,0 20px 40px rgba(0,0,0,.35);transform:rotate(-2deg)}}
#row{{position:absolute;top:610px;left:0;right:0;display:flex;justify-content:center;align-items:flex-end;gap:10px;direction:ltr}}
.pl{{width:300px;text-align:center}}.pl.big{{width:400px}}
.ring{{width:270px;height:270px;margin:0 auto;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 50% 30%,#fff,#e9dcf3);
  border:10px solid var(--tc);box-shadow:0 18px 40px rgba(0,0,0,.45)}}
.big .ring{{width:370px;height:370px;border-color:#F4C430;border-width:14px}}
.ring img{{width:100%;height:100%;object-fit:cover;object-position:50% 0}}
.tag{{display:inline-block;margin-top:-26px;position:relative;background:#5B1F86;color:#fff;font-size:38px;font-weight:800;padding:4px 22px 8px;border-radius:30px;border:4px solid #fff}}
.big .tag{{font-size:46px;background:#F4C430;color:#2b0a3d}}
.nm{{color:#fff;font-size:48px;font-weight:800;margin-top:6px;text-shadow:0 4px 0 rgba(0,0,0,.4)}}.big .nm{{font-size:60px}}
#q{{top:1165px;font-size:104px;white-space:nowrap;color:#F4C430;text-shadow:0 8px 0 #2b0a3d,0 0 40px rgba(0,0,0,.45)}}
#fg{{position:absolute;inset:0;transform:translateY(-12px) scale(.75);transform-origin:50% 50%}}
#laith{{position:absolute;left:0;top:1140px;width:1080px;height:1540px;transform:scale(.5);transform-origin:50% 0}}
#eyes{{transform-box:fill-box;transform-origin:center}}#mouthOpen{{transform-box:fill-box;transform-origin:center top}}
</style></head><body><div id="stage"><div id="bg"></div><div id="rays"></div>
<div id="fg"><div class="brand">ليث الفانتازي</div>
<div class="h" id="h1">نصايح الجولة <b>{GW}</b></div>
<div class="h" id="h2"><span>بـ30 ثانية ⏱️</span></div>
<div id="row">{faces}</div>
<div class="h" id="q">منو الكابتن حقك؟ 🤔</div></div>
{live[a:b]}<svg style="display:none"><g id="netlines"></g></svg>
</div><script>{live[m0:m1]}
document.getElementById('mouthOpen').setAttribute('transform','scale(1,.7)')</script></body></html>'''
    page = os.path.join(HERE, "cover.html")
    open(page, "w", encoding="utf-8").write(html)
    out = os.path.join(HERE, "out", f"gw{GW}_cover.png")
    js = f'''const {{chromium}}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root={json.dumps(os.path.dirname(HERE))};const s=http.createServer((q,r)=>fs.readFile(path.join(root,decodeURIComponent(q.url)),(e,d)=>{{if(e){{r.statusCode=404;return r.end()}}r.end(d)}})).listen(0,async()=>{{
const b=await chromium.launch();const p=await b.newPage({{viewport:{{width:1080,height:1920}}}});await p.goto('http://localhost:'+s.address().port+'/video/cover.html');
await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);await p.screenshot({{path:{json.dumps(out)}}});await b.close();s.close()}})'''
    subprocess.run(["node", "-e", js], check=True)
    print(out)


if __name__ == "__main__":
    main()
