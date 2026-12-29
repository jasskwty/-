"""python -m crime_art.check_environment [names...] : can every item be found in every place where it may lie?

Puts all models on all points of a place and walks through it like the player: with the same body, eyes and rules as
DetectiveController and DiscoveryRules in the game. It reports items that cut into furniture, that float, and that
nobody could ever notice. Pieces of furniture that cut into each other are listed as well.
"""

import json
import math
import sys
import time
from collections import defaultdict

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from . import environments, look, paths

RADIUS, STEP = 0.26, 0.34                     # The player's capsule, and the height that needs no jump.
STANDING, CROUCHED, USE = 1.78, 1.05, 2.3     # Heights of the body, and how far the hand reaches.
REACH = {"NakedEye": 3.2, "ObliqueAngle": 1.7, "UvLight": 1.9, "Magnifier": 0.9, "FingerprintPowder": 1.1}
SPREAD = {"Drawer": 4, "Safe": 4, "Cabinet": 6, "Shelf": 6, "DeskTop": 10, "Computer": 10, "Counter": 10}
CELL, ENOUGH = 0.1, 0.4
PLACEMENTS = json.loads((paths.ROOT / "blender" / "crime_art" / "placements.json").read_text(encoding="utf-8"))
FIXED = {"body_sheet", "body_outline", "alarm_panel", "cargo_crate"}


def eye(crouched, flat, height):
    """Height of the eyes and how far they are in front of the body when they look at something. See DetectiveController."""
    if not crouched:
        return STANDING - 0.13, 0.13
    lean = 0.0
    for _ in range(12):
        z, ahead = CROUCHED - 0.13 - 0.3 * lean, 0.13 + 0.12 * lean
        pitch = math.degrees(math.atan2(z - height, max(1e-3, flat - ahead)))
        t = min(1.0, max(0.0, (pitch - 15) / 45))
        lean = 0.5 * lean + 0.5 * t * t * (3 - 2 * t)
    return z, ahead


def visibility(method, anchor, distance, slope):
    """DiscoveryRules.Visibility for an item in the middle of the view, with the right tool in the hand. slope is the angle between lamp and surface."""
    reach = 3.6 if anchor == "CeilingCorner" else REACH[method]
    if distance > reach:
        return 0.0
    value = 1 - max(0.0, distance - reach * 0.45) / (reach * 0.55)
    if method == "ObliqueAngle" and anchor != "CeilingCorner" and slope > 32:
        value *= max(0.35, 1 - (slope - 32) / 40)
    return value


def blender(vector):
    x, y, z = vector
    return Vector((-x, -z, y))


def triangles(thing, matrix=None):
    """Points and triangles of an object in the space of the room."""
    mesh = thing.data
    points = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", points)
    m = np.array(matrix if matrix is not None else thing.matrix_world)
    points = points.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
    mesh.calc_loop_triangles()
    faces = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
    mesh.loop_triangles.foreach_get("vertices", faces)
    return points, faces.reshape(-1, 3)


def tree(parts):
    points, faces, base = [], [], 0
    for p, f in parts:
        points.append(p)
        faces.append(f + base)
        base += len(p)
    if not points:
        return None
    return BVHTree.FromPolygons(np.concatenate(points).tolist(), np.concatenate(faces).tolist(), all_triangles=True)


def evidence_models():
    """The exported models, with their origin on the surface they lie on."""
    models = {}
    for path in sorted((paths.ART / "Evidence").glob("*.fbx")):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=str(path))
        bpy.context.view_layer.update()
        new = [t for t in bpy.data.objects if t not in before]
        models[path.stem] = [triangles(t) for t in new if t.type == "MESH"]
        for thing in new:
            bpy.data.objects.remove(thing, do_unlink=True)
    return models


def walkable(solid, low, high, start):
    """Where the player can stand upright or crouched and get to from the door. Returns the cells and their height."""
    xs, ys = np.arange(low[0] + CELL / 2, high[0], CELL), np.arange(low[1] + CELL / 2, high[1], CELL)
    around = [Vector((math.cos(a), math.sin(a), 0)) for a in np.linspace(0, 2 * np.pi, 13)[:-1]]
    free = {}
    for tall in (STANDING, CROUCHED):
        heights = [z for z in (STEP + 0.02, 0.5, 0.7, 0.9, 1.03, 1.25, 1.5, 1.74) if z < tall]
        cells = np.zeros((len(xs), len(ys)), bool)
        for i, x in enumerate(xs):
            for j, y in enumerate(ys):
                cells[i, j] = not any(solid.ray_cast(Vector((x, y, z)), d, RADIUS)[0] for z in heights for d in around)
        free[tall] = cells
    reached = np.zeros_like(free[CROUCHED])
    seed = (int((start[0] - low[0]) / CELL), int((start[1] - low[1]) / CELL))
    stack = [seed] if free[STANDING][seed] else []
    while stack:
        i, j = stack.pop()
        if reached[i, j]:
            continue
        reached[i, j] = True
        for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if 0 <= a < len(xs) and 0 <= b < len(ys) and not reached[a, b] and free[CROUCHED][a, b]:
                stack.append((a, b))
    return xs, ys, reached, free


def check(kind, models):
    start = time.time()
    stage = environments.build(kind)
    data = stage.data
    bpy.context.view_layer.update()
    ghosts = set(data["noCollider"])
    openables = {o["part"]: o for o in data["openables"]}
    things = {t.name: t for t in stage.objects if t.type == "MESH"}
    soft = {n for n, t in things.items() if n in ghosts or (t.parent and t.parent.name in ghosts)}
    outside = {n for n in things if n.startswith(("House", "Street", "Pavement", "Bollard", "Sign", "HighWindow"))}
    geometry = {n: triangles(t) for n, t in things.items() if n not in outside}
    solid = tree([g for n, g in geometry.items() if n not in soft])
    everything = {n: tree([g]) for n, g in geometry.items()}
    problems = []

    # Furniture against furniture. What stands on something else touches it, so everything is lifted a little first.
    options = {}
    for group in stage._groups.values():
        for option, members in group.items():
            for member in members:
                options[member] = (id(group), option)
    lifted = {n: tree([(p + (0, 0, 0.006), f)]) for n, (p, f) in geometry.items()}
    names = [n for n in geometry if not n.startswith(("Room", "CeilingGrid", "Chandelier", "FloorLines", "Bracket"))]
    boxes = {n: (geometry[n][0].min(0), geometry[n][0].max(0)) for n in names}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            la, ha = boxes[a]
            lb, hb = boxes[b]
            if np.any(ha < lb) or np.any(hb < la):
                continue
            pa, pb = things[a].parent, things[b].parent
            family = {n for n in (a, b, pa and pa.name, pb and pb.name) if n}
            if (pa and pa.name == b) or (pb and pb.name == a) or (pa and pa == pb):
                continue
            if any(n.startswith("Rug") or n.startswith("Mat") for n in family) or (a in options and b in options and options[a][0] == options[b][0]):
                continue
            top, low_one = (a, b) if boxes[a][0][2] >= boxes[b][0][2] else (b, a)
            hits = lifted[top].overlap(everything[low_one])
            if len(hits) > 3 and not any(n.startswith(("Curtain", "Rail", "Blinds", "Window")) for n in family):
                problems.append(f"{a} cuts into {b} ({len(hits)})")

    floor = geometry["RoomFloor"][0]
    walls = np.concatenate([g[0] for n, g in geometry.items() if n.startswith("RoomWall")])
    low, high = walls.min(0) + 0.2, walls.max(0) - 0.2
    xs, ys, reached, free = walkable(solid, low, high, blender(data["spawn"]["at"]))
    area = reached.sum() * CELL * CELL
    if area < 4:
        problems.append(f"only {area:.1f} square metres can be walked on")
    cells = np.argwhere(reached)
    bodies = np.column_stack([xs[cells[:, 0]], ys[cells[:, 1]]]) if len(cells) else np.zeros((0, 2))
    upright = free[STANDING][cells[:, 0], cells[:, 1]] if len(cells) else np.zeros(0, bool)
    opened_trees = {}

    def opened(entry):
        """The room with the cover of a point open."""
        cover = entry.get("cover")
        if cover is None:
            return solid
        if cover not in opened_trees:
            o, thing = openables[cover], things[cover]
            axis = blender(o["axis"])
            rest = thing.matrix_basis
            if o["motion"] == "Slide":
                local = Matrix.Translation(axis * o["amount"]) @ rest
            elif o["motion"] == "Turn":
                local = Matrix.Translation(rest.translation) @ Matrix.Rotation(-math.radians(o["amount"]), 4, axis) @ rest.to_quaternion().to_matrix().to_4x4()
            else:
                local = rest
            world = thing.parent.matrix_world @ local
            opened_trees[cover] = (tree([g for n, g in geometry.items() if n not in soft and n != cover] + ([triangles(thing, world)] if cover not in soft else [])), world @ thing.matrix_world.inverted())
        return opened_trees[cover][0]

    worst = {}
    for entry in data["points"]:
        spot = f"{entry['kind']} {entry['slot']}"
        for model, uses in PLACEMENTS.items():
            for anchor, method in uses:
                if anchor != entry["kind"]:
                    continue
                # A print on something closed lies on its door.
                on_door = method == "FingerprintPowder" and "outside" in entry
                frame = entry["outside"] if on_door else entry
                room = solid if on_door else opened(entry)
                shift = opened_trees[entry["cover"]][1] if entry.get("part") else Matrix.Identity(4)
                at, up, front = shift @ blender(frame["at"]), shift.to_3x3() @ blender(frame["up"]), shift.to_3x3() @ blender(frame["forward"])
                basis = Matrix(((-front).cross(up), -front, up)).transposed()
                spread = SPREAD.get(anchor, 28) if model not in FIXED and up.z > 0.7 else 0
                parts = models.get(f"{model}__{anchor}") or models[model]
                for turn in {-spread, 0, spread}:
                    m = np.array(basis @ Matrix.Rotation(math.radians(turn), 3, "Z"))
                    placed = [(p @ m.T + np.array(at + up * 0.004), f) for p, f in parts]
                    hits = tree(placed).overlap(room)
                    # Paper may touch something, and a key has to stick in its lock.
                    if len(hits) > 6 and f"{model}__{anchor}" != "key__DoorHandle":
                        worst[(spot, model, "cut")] = max(worst.get((spot, model, "cut"), 0), len(hits))
                hit = room.ray_cast(at + up * 0.03, -up, 0.4)
                gap = (hit[3] - 0.03) if hit[0] else 9
                if abs(gap) > 0.012 and anchor not in ("SeatCushion", "UnderRug", "TrashBin"):
                    worst[(spot, "", "gap")] = round(gap, 3)
                points = np.concatenate([p for p, _ in placed])
                local = (points - np.array(at)) @ np.array(basis)
                centre = at + basis @ Vector((local.min(0) + local.max(0)) / 2)
                target = centre + up * 0.015
                found = []
                reach = 3.6 if anchor == "CeilingCorner" else REACH[method]
                away = np.hypot(bodies[:, 0] - centre.x, bodies[:, 1] - centre.y)
                for k in np.argsort(away):
                    flat = float(away[k])
                    if flat > reach + 0.3 or len(found) >= 60:
                        break
                    ahead = Vector((centre.x - bodies[k, 0], centre.y - bodies[k, 1], 0)) / max(flat, 0.01)
                    for crouched in (False, True):
                        if not crouched and not upright[k]:
                            continue
                        z, forward = eye(crouched, flat, centre.z)
                        place_ = Vector((bodies[k, 0], bodies[k, 1], z)) + ahead * forward
                        way = target - place_
                        if abs(math.degrees(math.atan2(-way.z, max(1e-3, flat - forward)))) > 78:
                            continue
                        value = visibility(method, anchor, (centre - place_).length, math.degrees(math.asin(min(1.0, abs((centre - place_).normalized().dot(up))))))
                        if value < ENOUGH:
                            continue
                        block = room.ray_cast(place_, way.normalized(), way.length)
                        if block[0] is None or (block[0] - target).length < 0.03:
                            found.append(value)
                if len(found) < 4:
                    worst[(spot, model, "hidden")] = (len(found), method)
    for (spot, model, what), value in sorted(worst.items(), key=str):
        problems.append(f"{spot:18} {model:16} {what} {value}")
    for station in data["workstations"]:
        at, half = blender(station["at"]), Vector((station["size"][0], station["size"][2], station["size"][1])) / 2
        seen = 0
        for (bx, by), tall_ok in zip(bodies, upright):
            eyes = Vector((bx, by, STANDING - 0.13))
            nearest = Vector([min(max(eyes[i], at[i] - half[i]), at[i] + half[i]) for i in range(3)])
            way = nearest - eyes
            if tall_ok and 0.05 < way.length < USE - 0.2:
                block = solid.ray_cast(eyes, way.normalized(), way.length)
                seen += block[0] is None or (block[0] - nearest).length < 0.05
        if seen < 8:
            problems.append(f"workstation {station['screen']} can be used from {seen} spots")
    for lamp in data["lamps"]:
        at = blender(lamp["at"])
        if lamp["shadows"] and lamp["kind"] in ("Point", "Spot"):
            to = blender(lamp["to"]).normalized()
            block = solid.ray_cast(at + to * lamp["near"], to, 0.16 - lamp["near"] / 2)
            if block[0] is not None:
                problems.append(f"a lamp at {tuple(round(v, 2) for v in at)} shines into something {block[3]:.2f} m away")
    print(f"== {kind}: {area:.0f} m2 to walk on, {len(problems)} remarks, {time.time() - start:.0f} s")
    for text in problems:
        print("   ", text)
    sys.stdout.flush()


def main():
    names = sys.argv[1:] or list(environments.SEARCHABLE)
    look.reset()
    models = evidence_models()
    for name in names:
        look.reset()
        check(name, models)


if __name__ == "__main__":
    main()
