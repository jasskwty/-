"""Download every player's official FPL photo (permission granted to the founder by FPL) -> faces/<id>.webp (small, transparent).
Players without a photo are skipped; the page falls back to the team shirt."""
import io, json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
DIR = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(DIR, "faces")
URLS = ["https://resources.premierleague.com/premierleague25/photos/players/500x500/{}.png",   # current season, large
        "https://resources.premierleague.com/premierleague25/photos/players/110x140/{}.png",
        "https://resources.premierleague.com/premierleague/photos/players/250x250/p{}.png"]     # older photos

def get(p):
    path = os.path.join(OUT, f"{p['id']}.webp")
    if os.path.exists(path):
        return p["id"], True
    for url in URLS:
        try:
            raw = urllib.request.urlopen(urllib.request.Request(url.format(p["code"]), headers={"User-Agent": "laith-live"}), timeout=30).read()
            im = Image.open(io.BytesIO(raw)).convert("RGBA")
            if not im.getbbox():
                continue
            im.thumbnail((300, 300), Image.LANCZOS)          # keep shape, max 300 px
            canvas = Image.new("RGBA", (300, 300), (0, 0, 0, 0))   # square, face at the bottom-center
            canvas.paste(im, ((300 - im.width) // 2, 300 - im.height), im)
            canvas.save(path, "WEBP", quality=80, method=6)
            return p["id"], True
        except Exception:
            continue
    return p["id"], False

def main():
    os.makedirs(OUT, exist_ok=True)
    players = json.load(open(os.path.join(DIR, "players.json")))["players"]
    with ThreadPoolExecutor(8) as ex:
        res = dict(ex.map(get, players))
    have = sorted(i for i, ok in res.items() if ok)
    # one atlas image for the page (one download instead of hundreds): 200 px cells
    C, cols = 200, 26
    rows = (len(have) + cols - 1) // cols
    atlas = Image.new("RGBA", (C * cols, C * rows), (0, 0, 0, 0))
    for k, i in enumerate(have):
        im = Image.open(os.path.join(OUT, f"{i}.webp")).resize((C, C), Image.LANCZOS)
        atlas.paste(im, ((k % cols) * C, (k // cols) * C), im)
    atlas.save(os.path.join(DIR, "faces_atlas.webp"), "WEBP", quality=78, method=6)
    json.dump({"url": "faces_atlas.webp", "cols": cols, "rows": rows, "ids": {str(i): k for k, i in enumerate(have)}},
              open(os.path.join(DIR, "faces.json"), "w"))
    print(f"atlas {os.path.getsize(os.path.join(DIR, 'faces_atlas.webp'))/1e6:.1f} MB")
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"{len(have)}/{len(players)} faces, {size/1e6:.1f} MB")

if __name__ == "__main__":
    main()
