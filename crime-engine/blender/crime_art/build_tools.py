"""python -m crime_art.build_tools : the field kit, the numbered tent and the pen."""

import json
import sys

import bpy  # noqa: F401  (Blender's other modules only exist after this one)
from mathutils import Vector

from . import look, materials, paths, tools
from .export import empty, export_fbx
from .mesh import finish


def _mark(name, at):
    return empty(name, Vector(at))


def build(name, tool):
    thing = tool.shape.to_object(name)
    finish([thing])
    objects = [thing]
    if tool.grip:
        place, fingers, back = (Vector(v) for v in tool.grip)
        objects += [_mark("Grip", place), _mark("Grip_F", place + fingers.normalized() * 0.1), _mark("Grip_U", place + back.normalized() * 0.1)]
    for key, at in tool.marks.items():
        objects.append(_mark(key, at))
    export_fbx(paths.folder("Tools") / f"{name}.fbx", objects)
    return thing


def write_grips():
    """How the game holds the tools. x right, y up, z forward, in metres."""
    kit = [(name, make()) for name, make in tools.TOOLS.items()]
    entries = [{"tool": name, "offset": tool.eye, "curl": tool.curl, "thumb": tool.thumb, "elbow": tool.elbow} for name, tool in kit]
    (paths.folder("Tools") / "tools.json").write_text(json.dumps({"tools": entries}, indent=1), encoding="utf-8")


def main():
    everything = {**tools.TOOLS, "MarkerTent": tools.tent, "Pen": tools.pen}
    names = sys.argv[1:] or list(everything)
    for name in names:
        look.reset()
        thing = build(name, everything[name]())
        print(f"{name:18} {sum(len(p.vertices) - 2 for p in thing.data.polygons):6} triangles", flush=True)
        look.portrait([thing], paths.PREVIEWS / f"tool_{name}.png", 420, 148 if name not in ("MarkerTent", "Pen") else -28, 24, 24)
    write_grips()
    materials.write()


if __name__ == "__main__":
    main()
