"""python -m crime_art.textures.build [names...] : writes the repeating surfaces and the single pictures."""

import sys
import time
from concurrent.futures import ProcessPoolExecutor

from .. import paths
from . import pictures
from .surfaces import REGISTRY
from .write import write_surface


def build(name):
    start = time.time()
    if name in REGISTRY:
        make, tile, _ = REGISTRY[name]
        write_surface(paths.folder("Textures", "Surfaces"), name, make(), tile)
    else:
        pictures.build(name)
    return name, time.time() - start


def main():
    names = sys.argv[1:] or list(REGISTRY) + list(pictures.PICTURES)
    with ProcessPoolExecutor(3) as pool:
        for name, seconds in pool.map(build, names):
            print(f"{name:18} {seconds:5.1f} s")


if __name__ == "__main__":
    main()
