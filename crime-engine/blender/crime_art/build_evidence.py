"""python -m crime_art.build_evidence [names...] : models, FBX files and pictures of the evidence."""

import json
import sys
import time

import bpy
from mathutils import Vector

from . import evidence, look, paths
from .export import empty, export_fbx
from .materials import MATERIALS
from .mesh import finish

TRACES = {"fingerprint", "shoeprint", "toolmark", "wipe_marks", "trace_drops", "residue", "hair", "fiber", "body_outline"}
WALL = {"wall_clock", "alarm_panel", "camera_module"}
SCREENS = {"phone", "burner_phone", "wristwatch", "cash_bundle"}  # No light may be mirrored in them.
VIEWS = {"award_plaque": (-14, 62), "statuette": (-16, 50), "shoe": (-50, 30), "laptop": (-28, 24), "photo_frame": (-24, 18), "document": (-10, 66), "contract": (-10, 66), "ledger": (-14, 52), "receipt": (-14, 58),
         "note_torn": (-8, 64), "envelope": (-12, 60), "card": (-12, 62), "phone": (-20, 58), "burner_phone": (-16, 60), "cargo_crate": (-32, 20), "tea_glass": (-28, 20),
         "coffee_cup": (-30, 26), "jacket": (60, 42), "tumbler_glass": (-28, 16), "pill_bottle": (-3, 22), "jewelry_case": (-26, 34), "watch_box": (-26, 34), "body_sheet": (-58, 34)}


def build(name):
    look.reset()
    prop = evidence.MODELS[name]()
    thing = prop.shape.to_object(name)
    finish([thing])
    objects = [thing]
    if prop.detail:
        place, facing = (Vector(v) for v in prop.detail)
        objects.append(empty("Detail", place))
        objects.append(empty("Detail_F", place + facing.normalized() * 0.1))
    export_fbx(paths.folder("Evidence") / f"{name}.fbx", objects)
    return thing


def shoot(name, thing):
    """The picture that stands for the item in the case file."""
    target = paths.SPRITES / f"ev_{name}.png"
    if name in WALL:
        thing.rotation_euler = (1.5708, 0, 0)
        look.portrait([thing], target, 512, -22, 12)
    elif name in TRACES:
        look.evidence_photo(thing, target, name)
    else:
        azimuth, elevation = VIEWS.get(name, (-30, 42))
        look.portrait([thing], target, 512, azimuth, elevation, rim=name not in SCREENS)


def main():
    names = sys.argv[1:] or list(evidence.MODELS)
    for name in names:
        start = time.time()
        thing = build(name)
        triangles = sum(len(p.vertices) - 2 for p in thing.data.polygons)
        if "__" not in name:
            shoot(name, thing)
        materials = sorted({m.name for m in thing.data.materials})
        unknown = [m for m in materials if m not in MATERIALS]
        print(f"{name:16} {triangles:7} triangles  {time.time() - start:5.1f} s  {'UNKNOWN ' + str(unknown) if unknown else ''}", flush=True)


if __name__ == "__main__":
    main()
