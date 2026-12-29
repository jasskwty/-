"""The free human library the people are made from.

Everything comes from the MakeHuman community and is dedicated to the public domain (CC0): the base mesh, its shape
targets, rig weights, skin photographs, hair and some clothes. The files are large and unchanged, so they are fetched
instead of being kept in this project:

    python -m crime_art.people.library
"""

import io
import os
import pathlib
import urllib.request
import zipfile

from .. import paths

FOLDER = pathlib.Path(os.environ.get("CRIME_ART_LIBRARY", paths.ROOT / "blender" / "library"))

RELEASE = "https://github.com/Makehuman-2/MH2_Asset_Repository_CCO/releases/download/CC0/"
SOURCES = {
    "https://github.com/makehumancommunity/mpfb2/archive/refs/heads/master.zip": ("mpfb", "/src/mpfb/data/", ("3dobjs/", "targets/", "rigs/standard/")),
    RELEASE + "hm08-mh_system_CC0.zip": ("system", "assets/", ("skins/", "hair/", "eyebrows/", "eyelashes/", "clothes/")),
    RELEASE + "hm08-Mindfronts_body_pk_CC0.zip": ("mind", "assets/", ("teeth/", "eyebrows/", "eyelashes/")),
    RELEASE + "hm08-realistic_eyes_CC0.zip": ("eyes", "assets/", ("eyes/",)),
    RELEASE + "legacy-community_hair_pack1_CC0.zip": ("hair", "", ("",)),
}
ENDINGS = (".obj", ".mhclo", ".mhmat", ".png", ".jpg", ".json", ".gz")


def fetch():
    """Downloads what is missing. About 650 MB pass through, 400 MB stay."""
    for address, (name, marker, wanted) in SOURCES.items():
        target = FOLDER / name
        if target.exists():
            print("already there:", name)
            continue
        print("fetching", address, flush=True)
        with urllib.request.urlopen(address) as answer:
            archive = zipfile.ZipFile(io.BytesIO(answer.read()))
        for entry in archive.infolist():
            _, found, inner = entry.filename.partition(marker) if marker else ("", True, entry.filename)
            place = (target / inner).resolve()
            if entry.is_dir() or not found or not inner.startswith(wanted) or not inner.endswith(ENDINGS) or target.resolve() not in place.parents:
                continue
            place.parent.mkdir(parents=True, exist_ok=True)
            place.write_bytes(archive.read(entry))


def path(*parts):
    result = FOLDER.joinpath(*parts)
    if not result.exists():
        raise FileNotFoundError(f"{result} is missing. Run: python -m crime_art.people.library")
    return result


if __name__ == "__main__":
    fetch()
