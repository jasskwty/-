"""Turn every line in texts.json into Laith's voice (ElevenLabs) + word timings -> clips/*.mp3 + clips.json.
Cached by text: only new lines cost credits. Key comes from the session's network secret (proxy) or ELEVENLABS_API_KEY."""
import base64, hashlib, json, os, re, subprocess, sys
DIR = os.path.dirname(os.path.abspath(__file__))
VOICE = os.environ.get("LAITH_VOICE", "lB6K69u17Gb2FSiT9pVV")  # Jassim (Kuwaiti, confident); backup: KylrHp6ZWnFm3rme6tlU Abu Saqr
MODEL = os.environ.get("LAITH_MODEL", "eleven_multilingual_v2")
KEY = os.environ.get("ELEVENLABS_API_KEY", "proxy-injected")
SETTINGS = {"stability": 0.4, "similarity_boost": 0.8, "style": 0.45, "use_speaker_boost": True}

def tts(text):
    body = json.dumps({"text": text, "model_id": MODEL, "voice_settings": SETTINGS}, ensure_ascii=False)
    out = subprocess.run(["curl", "-s", "-m", "120", "-X", "POST",
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128",
        "-H", f"xi-api-key: {KEY}", "-H", "Content-Type: application/json", "--data-binary", "@-"],
        input=body.encode(), capture_output=True).stdout
    d = json.loads(out)
    if "audio_base64" not in d:
        raise RuntimeError(json.dumps(d, ensure_ascii=False)[:300])
    return d

def word_starts(text, al):
    starts, t = [], al["character_start_times_seconds"]
    for m in re.finditer(r"\S+", text):
        starts.append(round(t[min(m.start(), len(t) - 1)] * 1000))
    return starts

def main():
    texts = json.load(open(os.path.join(DIR, "texts.json"), encoding="utf-8"))
    cpath = os.path.join(DIR, "clips.json")
    clips = json.load(open(cpath, encoding="utf-8")) if os.path.exists(cpath) else {}
    os.makedirs(os.path.join(DIR, "clips"), exist_ok=True)
    new = 0
    for text in texts:
        if text in clips and clips[text].get("voice") == VOICE:
            continue
        d = tts(text)
        name = hashlib.sha1((VOICE + text).encode()).hexdigest()[:12] + ".mp3"
        open(os.path.join(DIR, "clips", name), "wb").write(base64.b64decode(d["audio_base64"]))
        clips[text] = {"url": "clips/" + name, "starts": word_starts(text, d["alignment"]), "voice": VOICE}
        new += 1
        print("+", text[:60])
    json.dump(clips, open(cpath, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(f"{new} new clips, {len(clips)} total, {sum(len(t) for t in texts)} chars in texts")

if __name__ == "__main__":
    main()
