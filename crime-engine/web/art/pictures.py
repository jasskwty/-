"""python pictures.py : textures, pictures and sounds of the Unity project in the formats and sizes a browser likes."""

import json
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "unity/Assets/CrimeEngine/Art"
SITE, FILES = ROOT / "web/site", ROOT / "web/files"
UNUSED = re.compile("FabricCrepe|Skin_|Weave_Detail")


def small(image, limit):
    scale = limit / max(image.size)
    return image if scale >= 1 else image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)


def texture(path):
    folder, name = path.parent.name, path.stem
    if name.endswith("_Height"):
        return None
    limit = 1024
    image = Image.open(path)
    target = FILES / "tex" / f"{name}.webp"
    if name.endswith("_Mask"):
        # Unity keeps metal, shade and gloss in red, green and alpha. The browser wants shade, roughness and metal.
        m = np.asarray(image.convert("RGBA"))
        image = Image.fromarray(np.stack([m[..., 1], 255 - m[..., 3], m[..., 0]], axis=2))
        limit = 1024 if folder == "People" else 512
        quality = 84
    elif name.endswith("_Normal"):
        quality = 88
    elif name.startswith("Rain"):
        limit, quality = 2048, 88
    else:
        quality = 84
        if folder == "Pictures" and max(image.size) >= 2048:
            limit = 1536
        if folder == "People" and name.startswith("Head"):
            limit, quality = 2048, 86
    small(image, limit).save(target, quality=quality, method=5)
    return name


def sprite(path):
    image = Image.open(path)
    limit = 256 if path.stem.startswith("ev_") else 320 if path.stem.startswith("pp_") else 1280
    small(image, limit).save(FILES / "img" / f"{path.stem}.webp", quality=84, method=5)


def sound(path):
    loop = path.parent.name != "Effects"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(path), "-b:a", "112k" if loop else "96k", str(FILES / "snd" / f"{path.stem}.mp3")], check=True)


def main():
    for folder in (FILES / "tex", FILES / "img", FILES / "snd", SITE / "data", SITE / "img"):
        folder.mkdir(parents=True, exist_ok=True)
    pictures = [p for p in (ART / "Textures").rglob("*") if p.suffix in (".png", ".jpg") and not UNUSED.match(p.name)]
    sprites = [p for p in (ROOT / "unity/Assets/CrimeEngine/UI/Sprites").iterdir() if p.suffix in (".png", ".jpg")]
    sounds = [p for p in (ART / "Audio").rglob("*") if p.suffix in (".wav", ".ogg")]
    with ThreadPoolExecutor(3) as pool:
        names = [n for n in pool.map(texture, pictures) if n]
        list(pool.map(sprite, sprites))
        list(pool.map(sound, sounds))
    table = json.loads((ART / "materials.json").read_text(encoding="utf-8"))["materials"]
    # A browser shows pure metal nearly black where it finds nothing bright to mirror.
    for material in table:
        if material.get("surface") == "SteelGalvanized":
            material["metal"] = 0.5
    for name in ("city_map", "board_wall"):
        shutil.copyfile(FILES / "img" / f"{name}.webp", SITE / "img" / f"{name}.webp")
    (SITE / "data" / "materials.json").write_text(json.dumps({"materials": table, "textures": sorted(names), "sounds": sorted(p.stem for p in sounds)}, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
