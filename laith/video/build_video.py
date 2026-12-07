"""Laith 30-second round video (vertical 1080x1920 MP4).
Steps: script -> Laith's voice per scene (ElevenLabs, cached) -> one timeline (word times, mouth level, sounds)
-> render.html draws each frame from that timeline -> Playwright screenshots every frame -> ffmpeg -> mp4.
Usage: python3 build_video.py            (writes out/gw15.mp4)
Markup in a scene's text:  @Haaland = a player (English name, face card pops in when Laith says it),
                           [77%|سبعة وسبعين بالمية] = show "77%" while saying the words after the bar."""
import json, os, re, subprocess, sys, hashlib, base64
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
LIVE = os.path.join(HERE, "..", "live")
sys.path.insert(0, LIVE)
import build_voice  # noqa: E402
from build_voice import tts, word_starts, VOICE  # noqa: E402
SPEED = 1.2   # videos are fast: ElevenLabs max speed
TEMPO = 1.17  # + a little faster in post (pitch kept) to fit ~30 s
build_voice.SETTINGS = {**build_voice.SETTINGS, "speed": SPEED}

GW = 15
SR = 44100
FPS = 30
SCENES = [
    {"key": "intro", "text": "الذكاء الاصطناعي حلل كل لاعبي الدوري… هذي نصايح الجولة [15|خمسطعش] [بـ30|بثلاثين] ثانية!"},
    {"key": "cap", "title": "🧢 الكابتن",
     "text": "الآمن: @Haaland ضد تشيلسي، وعنده [77%|سبعة وسبعين بالمية] من الناس. الذكي: @B.Fernandes=Bruno أعلى نقاط متوقعة [6.6|ستة فاصلة ستة]. المجنون: @Gibbs-White و بس [14%|أربعطعش بالمية] عندهم إياه!",
     "cards": [{"p": "Haaland", "tag": "🛡️ الآمن", "big": "77%", "sub": "ضد تشيلسي"},
               {"p": "B.Fernandes", "name": "Bruno", "tag": "🧠 الذكي", "big": "6.6", "sub": "أعلى نقاط متوقعة"},
               {"p": "Gibbs-White", "tag": "😈 المجنون", "big": "14%", "sub": "بس عندهم إياه"}]},
    {"key": "buy", "title": "🛒 اشتري",
     "text": "@Barnes [بـ6.4|بستة فاصلة أربعة] مليون، ومتوقع له [5.7|خمسة فاصلة سبعة] نقاط. و @Verbruggen أحسن حارس [بـ4.8|بأربعة فاصلة ثمانية] مليون.",
     "cards": [{"p": "Barnes", "tag": "⚡ هجوم", "big": "£6.4m", "sub": "متوقع 5.7 نقاط"},
               {"p": "Verbruggen", "tag": "🧤 أحسن حارس", "big": "£4.8m", "sub": "رخيص وقوي"}]},
    {"key": "diff", "title": "💎 مختلف",
     "text": "تبي تطير؟ @Rudoni [بـ5.1|بخمسة فاصلة واحد] مليون، و بس [4%|أربعة بالمية] عندهم إياه.",
     "cards": [{"p": "Rudoni", "tag": "💎 الديفرنشال", "big": "4%", "sub": "£5.1m · بس 4% عندهم إياه"}]},
    {"key": "sell", "title": "⚠️ بيع",
     "text": "الكل قاعد يبيع @N.Jackson=Jackson و @Rogers… وسعرهم بينزل!",
     "cards": [{"p": "N.Jackson", "name": "Jackson", "tag": "⚠️ بيع", "big": "📉", "sub": "سعره بينزل"},
               {"p": "Rogers", "tag": "⚠️ بيع", "big": "📉", "sub": "سعره بينزل"}]},
    {"key": "outro", "text": "منو الكابتن حقك؟ قول لي في التعليقات… وتابعني للجولة الجاية عشان نفتح لايف وناخذ أسئلتكم!"},
]


def parse(text, players):
    """-> spoken text, display tokens [{d, w (index of first spoken word), e (emphasis), pid}]"""
    spoken, toks, prefix = [], [], ""
    for m in re.finditer(r"\[[^\]]*\][^\s]*|\S+", text):
        s = m.group(0)
        if s.startswith("["):
            inner, punct = s[1:s.index("]")], s[s.index("]") + 1:]   # "[6.6|ستة فاصلة ستة]." keeps the dot
            disp, say = inner.split("|")
            toks.append({"d": prefix + disp + punct, "w": len(spoken), "e": True}); prefix = ""
            spoken += (say + punct).split()
        elif s.startswith("@"):
            mm = re.match(r"@([^=\s]+?)(?:=([^\s،…:!؟]+))?([،…:!؟.]*)$", s)
            en, name, punct = mm.group(1), mm.group(2), mm.group(3)
            p = players[en]
            name = name or p["say"]
            toks.append({"d": prefix + name + punct, "w": len(spoken), "e": True, "pid": p["id"]}); prefix = ""
            spoken += (name + punct).split()
        elif s == "و":                       # "و Verbruggen" is said as two words, shown as one
            prefix = "و\u202f"; spoken.append(s)
        else:
            toks.append({"d": prefix + s, "w": len(spoken), "e": False}); prefix = ""
            spoken.append(s)
    return " ".join(spoken), toks


def voice(text):
    cache = os.path.join(HERE, "cache"); os.makedirs(cache, exist_ok=True)
    h = hashlib.sha1((VOICE + str(SPEED) + text).encode()).hexdigest()[:14]
    mp3, meta = os.path.join(cache, h + ".mp3"), os.path.join(cache, h + ".json")
    if not os.path.exists(meta):
        d = tts(text)
        open(mp3, "wb").write(base64.b64decode(d["audio_base64"]))
        json.dump(word_starts(text, d["alignment"]), open(meta, "w"))
    raw = subprocess.run(["ffmpeg", "-v", "quiet", "-i", mp3, "-af", f"atempo={TEMPO}", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True).stdout
    x = np.frombuffer(raw, np.float32)
    loud = np.where(np.abs(x) > 0.015)[0]
    a, b = max(0, loud[0] - int(.03 * SR)), min(len(x), loud[-1] + int(.08 * SR))
    return x[a:b].copy(), [max(0, s / TEMPO - a * 1000 / SR) for s in json.load(open(meta))]


# ---- synthesized sound effects (same feel as the live page) ----
def env(n, k=6):
    return np.exp(-np.linspace(0, k, n))

def sfx(kind):
    rng = np.random.default_rng(len(kind))
    if kind == "tick":
        n = int(.08 * SR); t = np.arange(n) / SR
        f = 1500 * (700 / 1500) ** (t / .08)
        return .10 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n)
    if kind == "pop":
        n = int(.16 * SR); t = np.arange(n) / SR
        f = 300 * 3 ** (t / .16)
        return .22 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 5)
    n = int(.32 * SR); noise = rng.uniform(-1, 1, n)
    if kind == "boom":
        k = np.convolve(noise, np.ones(60) / 60, "same")
        return .9 * k * env(n, 4)
    # whoosh: noise swept by a moving average window that gets shorter
    out = np.zeros(n); w = np.linspace(40, 3, n).astype(int)
    c = np.cumsum(np.insert(noise, 0, 0))
    for i in range(n):
        j = max(0, i - w[i]); out[i] = (c[i + 1] - c[j]) / (i + 1 - j)
    return .12 * out * np.sin(np.linspace(0, np.pi, n))


def groups(toks):
    g, cur = [], []
    for i, t in enumerate(toks):
        cur.append(i)
        if len(cur) == 3 or re.search(r"[.…،,؟?!:]$", t["d"]):
            g.append(cur); cur = []
    if cur:
        g.append(cur)
    return g


def main():
    data = json.load(open(os.path.join(LIVE, "players.json")))
    players = {p["en"]: p for p in data["players"]}
    faces = json.load(open(os.path.join(LIVE, "faces.json")))["ids"]
    gap, lead = int(.22 * SR), int(.2 * SR)
    track = [np.zeros(lead, np.float32)]; pos = lead
    tl = {"fps": FPS, "gw": GW, "scenes": [], "players": {}}
    fx = []                                     # (time s, kind)
    for sc in SCENES:
        text, toks = parse(sc["text"], players)
        x, starts = voice(text)
        t0 = pos / SR
        for k, tk in enumerate(toks):
            tk["t"] = round(t0 * 1000 + starts[min(tk["w"], len(starts) - 1)])
            if tk["e"]:
                fx.append((tk["t"] / 1000, "pop" if tk.get("pid") else "tick"))
        for g in groups(toks):
            fx.append((toks[g[0]]["t"] / 1000 - .05, "whoosh"))
        fx.append((t0 - .25, "boom" if sc.get("title") else "whoosh"))
        cards = []
        for c in sc.get("cards", []):
            p = players[c["p"]]
            when = next((tk["t"] for tk in toks if tk.get("pid") == p["id"]), round(t0 * 1000))
            cards.append({**c, "pid": p["id"], "t": when, "name": c.get("name", p["say"]), "team": p["team"],
                          "face": f"../live/faces/{p['id']}.webp" if str(p["id"]) in faces else None})
        track += [x, np.zeros(gap, np.float32)]
        pos += len(x) + gap
        tl["scenes"].append({"key": sc["key"], "title": sc.get("title"), "t0": round(t0 * 1000), "t1": round(pos * 1000 / SR),
                             "toks": toks, "groups": groups(toks), "cards": cards, "said": text})
        print(f"{sc['key']:6} {t0:5.1f}s  {text}")
    audio = np.concatenate(track); dur = len(audio) / SR
    # mouth level per video frame
    hop = SR // FPS
    tl["mouth"] = [round(float(np.sqrt(np.mean(audio[i:i + hop] ** 2))) * 9, 3) for i in range(0, len(audio), hop)]
    tl["dur"] = round(dur * 1000)
    mix = audio.astype(np.float64).copy()
    for t, kind in fx:
        s = sfx(kind); i = int(max(0, t) * SR)
        if i < len(mix):
            mix[i:i + len(s)] += s[:len(mix) - i]
    mix = mix / max(1, np.abs(mix).max() / .95)
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    wav = os.path.join(HERE, "out", f"gw{GW}.f32")
    mix.astype(np.float32).tofile(wav)
    json.dump(tl, open(os.path.join(HERE, "timeline.json"), "w"), ensure_ascii=False)
    print(f"duration {dur:.1f}s")
    # Laith's SVG comes from the live page so both always match
    live = open(os.path.join(LIVE, "index.html"), encoding="utf-8").read()
    a = live.index('<svg id="laith"'); b = live.index("</svg>", a) + 6
    tpl = open(os.path.join(HERE, "render_tpl.html"), encoding="utf-8").read()
    m0 = live.index("/* ===== Build mane + net ===== */"); m1 = live.index("})();", m0) + 5   # the mane is drawn by code
    page = tpl.replace("<!--LAITH-->", live[a:b] + '<svg style="display:none"><g id="netlines"></g></svg>')
    open(os.path.join(HERE, "render.html"), "w", encoding="utf-8").write(page.replace("/*MANE*/", live[m0:m1]))
    if "--novideo" not in sys.argv:
        subprocess.run(["node", os.path.join(HERE, "capture.js"), str(GW)], check=True)


if __name__ == "__main__":
    main()
