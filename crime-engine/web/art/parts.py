"""python parts.py : where the hinges and slides of every place are. Writes site/data/parts.json."""

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))

import bpy

from crime_art import environments, look

result = {}
for kind in environments.BUILDERS:
    look.reset()
    stage = environments.build(kind)
    bpy.context.view_layer.update()
    result[kind] = {}
    for name in stage.data["moving"]:
        thing = bpy.data.objects[name]
        at = thing.matrix_world.translation
        turn = thing.parent.matrix_world.to_euler().z if thing.parent else 0.0
        result[kind][name] = [round(at.x, 5), round(at.z, 5), round(-at.y, 5), round(math.degrees(turn), 3)]
(ROOT / "web/site/data").mkdir(parents=True, exist_ok=True)
(ROOT / "web/site/data/parts.json").write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
