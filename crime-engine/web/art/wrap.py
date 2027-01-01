"""python wrap.py : puts what the page loads into a few JSON files. There are hundreds of small pictures, sounds and models,
a shared page may not load .glb files, and one file opens faster than fifty."""

import base64
import json
import re
from collections import defaultdict
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
SITE, FILES = WEB / "site", WEB / "files"


def wrap(target, files):
    files = sorted(files)
    if files and not (target.exists() and target.stat().st_mtime > max(p.stat().st_mtime for p in files)):
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps({p.stem: base64.b64encode(p.read_bytes()).decode() for p in files}, separators=(",", ":")), encoding="utf-8")


def models():
    for room in (SITE / "rooms").glob("*.glb"):
        wrap(room.with_name(room.stem + ".model.json"), [room])
        room.unlink()
    things = SITE / "things"
    tools = list(things.glob("tool_*.glb"))
    wrap(things / "tools.json", tools)
    for thing in things.glob("*.glb"):
        if thing not in tools:
            wrap(things / (thing.stem + ".json"), [thing])
        thing.unlink()


def main():
    models()
    wrap(SITE / "brain/parts.json", (FILES / "brain").glob("*.wasm"))
    wrap(SITE / "img/pictures.json", (FILES / "img").glob("*_*.webp"))
    sounds = list((FILES / "snd").glob("*.mp3"))
    short = [p for p in sounds if re.search(r"_\d$", p.stem)]
    wrap(SITE / "snd/short.json", short)
    for long in set(sounds) - set(short):
        wrap(SITE / f"snd/{long.stem}.json", [long])
    # Every surface has its own file, the small ones share.
    surfaces, boxes, shared = defaultdict(list), {}, defaultdict(list)
    for picture in (FILES / "tex").glob("*.webp"):
        surfaces[re.sub("_(Base|Normal|Mask|Glow)$", "", picture.stem)].append(picture)
    for name, pictures in surfaces.items():
        if sum(p.stat().st_size for p in pictures) < 70000:
            box = "people" if re.match("Brow|Lash|Eye|Tongue|Teeth", name) else "small"
            shared[box] += pictures
        else:
            box = name
            wrap(SITE / f"tex/{name}.json", pictures)
        boxes[name] = box
    for box, pictures in shared.items():
        wrap(SITE / f"tex/{box}.json", pictures)
    (SITE / "data/boxes.json").write_text(json.dumps(boxes, separators=(",", ":"), sort_keys=True), encoding="utf-8")


main()
