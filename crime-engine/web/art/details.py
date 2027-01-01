"""python details.py : the telling spot of every piece of evidence. Writes site/data/details.json."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))

from crime_art import evidence, look

result = {}
for name, make in evidence.MODELS.items():
    look.reset()
    detail = make().detail
    if detail:
        (x, y, z), (a, b, c) = detail
        result[name] = [[round(float(v), 4) for v in (x, z, -y)], [round(float(v), 4) for v in (a, c, -b)]]
(ROOT / "web/site/data/details.json").write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
