"""python -m crime_art.build_environment [--blend] [names...] : writes the models and the lists of the places."""

import sys
import time

import bpy

from . import environments, look, paths
from .materials import MATERIALS


def build(kind, keep_blend=False):
    start = time.time()
    look.reset()
    stage = environments.build(kind)
    stage.write()
    if keep_blend:
        # The file for people who want to go on working by hand.
        look.dress_all()
        paths.PREVIEWS.mkdir(exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(paths.PREVIEWS / f"{kind}.blend"))
    meshes = {t.data for t in stage.objects if t.type == "MESH"}
    triangles = sum(len(p.vertices) - 2 for t in stage.objects if t.type == "MESH" for p in t.data.polygons)
    size = (paths.folder("Environments") / f"{kind}.fbx").stat().st_size / 1e6
    print(f"{kind:18} {len(stage.objects):4} objects {len(meshes):4} meshes {triangles:8} triangles {size:6.1f} MB {len(stage.data['lamps']):3} lamps {time.time() - start:5.1f} s", flush=True)
    unknown = sorted({m.name for mesh in meshes for m in mesh.materials} - set(MATERIALS))
    if unknown:
        print(f"{kind} uses materials that nobody has described: {unknown}", flush=True)
    if stage.missing() and kind in environments.SEARCHABLE:
        print(f"{kind} has too few points: {stage.missing()}", flush=True)
    return stage


def main():
    names = [a for a in sys.argv[1:] if not a.startswith("--")] or list(environments.BUILDERS)
    for name in names:
        build(name, "--blend" in sys.argv)


if __name__ == "__main__":
    main()
