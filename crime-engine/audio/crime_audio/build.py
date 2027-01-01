"""
Writes all sounds into the Unity project.

    python -m crime_audio.build                     everything
    python -m crime_audio.build DoorOpen Pad        only these
"""

import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import soundfile

from . import effects, loops, music
from .synth import RATE

TARGET = Path(__file__).resolve().parents[2] / "unity" / "Assets" / "CrimeEngine" / "Art" / "Audio"


def write(path, sound):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not np.all(np.isfinite(sound)) or np.max(np.abs(sound)) > 1:
        raise ValueError(path.name + " is broken")
    if path.suffix == ".wav":
        soundfile.write(path, sound, RATE, subtype="PCM_16")
        return
    # The encoder fails on very long single blocks, so the sound is handed over in pieces.
    with soundfile.SoundFile(path, "w", RATE, 1 if sound.ndim == 1 else sound.shape[1], format="OGG", subtype="VORBIS", compression_level=0.3) as file:
        for start in range(0, len(sound), RATE):
            file.write(sound[start:start + RATE])


def make(name):
    if name in effects.EFFECTS:
        for file, sound in effects.build(name):
            write(TARGET / "Effects" / (file + ".wav"), sound)
    elif name in loops.LOOPS:
        write(TARGET / "Loops" / (name + ".ogg"), loops.build(name))
    elif name in music.STEMS:
        write(TARGET / "Music" / (name + ".ogg"), music.build(name))
    else:
        raise SystemExit("Unknown sound: " + name)
    return name


def main():
    names = sys.argv[1:] or [*music.STEMS, *loops.LOOPS, *effects.EFFECTS]
    with ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as pool:
        for name in pool.map(make, names):
            print(name)


if __name__ == "__main__":
    main()
