"""Gives every new file of the Unity project its .meta file.

Unity does the same when it is open. Run this after an export when nobody is going to open the editor before the next
commit: the identity of a file is made from its path, so it is the same on every machine.

    python tools/unity_meta.py
"""

import hashlib
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / "unity" / "Assets"
FOLDER = "folderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n"


def main():
    made = 0
    for path in sorted(ASSETS.rglob("*")):
        hidden = any(part.startswith(".") or part.endswith("~") for part in path.relative_to(ASSETS).parts)
        meta = path.with_name(path.name + ".meta")
        if hidden or path.suffix == ".meta" or meta.exists():
            continue
        name = "Assets/" + path.relative_to(ASSETS).as_posix()
        text = f"fileFormatVersion: 2\nguid: {hashlib.md5(name.encode('utf-8')).hexdigest()}\n"
        meta.write_text(text + (FOLDER if path.is_dir() else ""), encoding="utf-8", newline="\n")
        made += 1
    print(f"{made} new .meta files")


if __name__ == "__main__":
    main()
