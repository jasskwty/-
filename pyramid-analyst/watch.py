"""Watch part of a public YouTube match through the Gemini API and print an Arabic tactical reading.

  python3 watch.py VIDEO_ID_OR_URL START END [--fps 1] [--close] [--ask "سؤال"] [--model NAME]
  START and END are times in the video: 95, 1:35 or 1:02:10.

The API key is added to the request by the cloud environment (network secret x-goog-api-key),
so none is stored here. Elsewhere, set GEMINI_API_KEY.
"""
import argparse, json, os, re, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/"
ASK = """أنت محلل كرة قدم تشاهد جزءًا من مباراة في الدوري الكويتي. اكتب بالعربية ما يظهر فعلًا فقط:
- على الشاشة: الفريقان والنتيجة ودقيقة المباراة، ولون كل فريق.
- الأهداف والفرص الخطرة: وقتها في الفيديو (س:د:ث) ودقيقة المباراة، ومن أين بدأت وكيف وصلت، ومن ترك مكانه.
- شكل كل فريق بالكرة وبدونها، وارتفاع الدفاع، وعدد من يضغط وعدد من يبني.
- ما الذي يتكرر أكثر من مرة، مع أوقاته.
لا تخمن اسم لاعب إلا إذا كُتب أو قاله المعلق. إذا كان الجزء استوديو أو استراحة أو إعادة فقل ذلك. ما لا يتضح قل إنه غير واضح."""

def seconds(t):
    n = 0
    for part in str(t).split(":"):
        n = n * 60 + float(part)
    return int(n)

def call(path, body=None, tries=4):
    head = {"Content-Type": "application/json", "x-goog-api-key": os.environ.get("GEMINI_API_KEY", "placeholder")}
    for n in range(tries):
        req = urllib.request.Request(API + path, json.dumps(body).encode() if body else None, head)
        try:
            return json.load(urllib.request.urlopen(req, timeout=280))
        except urllib.error.HTTPError as e:
            text = e.read().decode(errors="replace")
            if e.code not in (429, 500, 503) or n == tries - 1:
                sys.exit(f"HTTP {e.code}: {text[:700]}")
            wait = re.search(r'"retryDelay": "(\d+)', text)
            time.sleep(min(60, int(wait[1]) + 1 if wait else 15 * (n + 1)))

def watch(video, start, end, fps=1.0, close=False, ask=ASK, model="gemini-3.8-flash"):
    vid = re.search(r"(?:v=|live/|youtu\.be/|shorts/|^)([\w-]{11})(?:$|[?&])", video)[1]
    part = {"file_data": {"file_uri": f"https://www.youtube.com/watch?v={vid}"},
            "video_metadata": {"start_offset": f"{start}s", "end_offset": f"{end}s", "fps": fps}}
    r = call(f"models/{model}:generateContent", {
        "contents": [{"role": "user", "parts": [part, {"text": ask}]}],
        "generationConfig": {"mediaResolution": "MEDIA_RESOLUTION_" + ("HIGH" if close else "LOW")}})
    c = (r.get("candidates") or [{}])[0]
    text = "".join(p.get("text", "") for p in c.get("content", {}).get("parts", []) if not p.get("thought"))
    return text or json.dumps(r, ensure_ascii=False)[:700], r.get("usageMetadata", {})

if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("video"); a.add_argument("start", type=seconds); a.add_argument("end", type=seconds)
    a.add_argument("--fps", type=float, default=1); a.add_argument("--close", action="store_true")
    a.add_argument("--ask", default=ASK); a.add_argument("--model", default="gemini-3.8-flash")
    o = a.parse_args()
    text, used = watch(o.video, o.start, o.end, o.fps, o.close, o.ask, o.model)
    print(text); print(used.get("promptTokenCount"), "tokens in", file=sys.stderr)
