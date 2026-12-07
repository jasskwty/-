"""Record every player name (English, as Laith says it) + the fixed phrases (PH in index.html) in Laith's voice,
then pack them into ONE file: pieces.mp3 + pieces.json {url, items: {text: {s: start ms, d: length ms, w: [word start ms]}}}.
The page joins pieces to say any question/answer. Run after build_data.py and extract_texts.js (which writes pieces_texts.json).
Cached per text in .pieces/ (gitignored): only new names/phrases cost credits."""
import base64, hashlib, json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from build_voice import tts, word_starts, VOICE

DIR = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(DIR, ".pieces")
SR = 44100

def fetch(text):
    h = hashlib.sha1((VOICE + text).encode()).hexdigest()[:14]
    mp3, meta = os.path.join(CACHE, h + ".mp3"), os.path.join(CACHE, h + ".json")
    if os.path.exists(mp3) and os.path.exists(meta):
        return text, mp3, json.load(open(meta)), False
    for attempt in range(5):
        try:
            d = tts(text)
            break
        except Exception as e:
            if attempt == 4:
                raise
            time.sleep(3 * (attempt + 1))
    open(mp3, "wb").write(base64.b64decode(d["audio_base64"]))
    starts = word_starts(text, d["alignment"])
    json.dump(starts, open(meta, "w"))
    return text, mp3, starts, True

def pcm(path):
    raw = subprocess.run(["ffmpeg", "-v", "quiet", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.float32)

def trim(x, starts):
    """cut the silence ElevenLabs puts around a clip; keep 25 ms margins; shift word starts to match"""
    loud = np.where(np.abs(x) > 0.015)[0]
    if not len(loud):
        return x, starts
    m = int(0.025 * SR)
    a, b = max(0, loud[0] - m), min(len(x), loud[-1] + m)
    cut = a * 1000 / SR
    return x[a:b], [max(0, round(s - cut)) for s in starts]

def main():
    texts = json.load(open(os.path.join(DIR, "pieces_texts.json"), encoding="utf-8"))
    os.makedirs(CACHE, exist_ok=True)
    with ThreadPoolExecutor(3) as ex:  # Starter plan allows 3 requests at a time
        res = list(ex.map(fetch, texts))
    new = sum(r[3] for r in res)
    gap = np.zeros(int(0.35 * SR), np.float32)
    chunks, items, pos = [gap], {}, len(gap)
    for text, mp3, starts, _ in res:
        x, st = trim(pcm(mp3), starts)
        items[text] = {"s": round(pos * 1000 / SR), "d": round(len(x) * 1000 / SR), "w": st}
        chunks += [x, gap]
        pos += len(x) + len(gap)
    audio = np.concatenate(chunks)
    subprocess.run(["ffmpeg", "-v", "quiet", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-codec:a", "libmp3lame", "-b:a", "96k", os.path.join(DIR, "pieces.mp3")], input=audio.tobytes(), check=True)
    json.dump({"url": "pieces.mp3", "voice": VOICE, "items": items},
              open(os.path.join(DIR, "pieces.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print(f"{len(items)} pieces ({new} new, {sum(len(t) for t, *_ in res if _[-1])} new chars), "
          f"{len(audio)/SR/60:.1f} min, {os.path.getsize(os.path.join(DIR, 'pieces.mp3'))/1e6:.1f} MB")

if __name__ == "__main__":
    main()
