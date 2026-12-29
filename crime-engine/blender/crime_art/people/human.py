"""The human base mesh: shape targets, joints, rig weights and everything that is fitted to it.

Inside this module lengths are decimetres with y up and the face looking along +z, as in the library. `metres` turns
points into Blender's space: metres, z up, the face looking along -y.
"""

import gzip
import json
from dataclasses import dataclass, field
from functools import lru_cache

import numpy as np

from .library import path

COUNT = 19158


def metres(points, floor=0.0):
    points = np.asarray(points, dtype=float)
    return np.stack([points[..., 0], -points[..., 2], points[..., 1] - floor], axis=-1) * 0.1


# ---------------------------------------------------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------------------------------------------------

@dataclass
class Mesh:
    """Polygons with texture coordinates, grouped by name."""

    points: np.ndarray
    uv: np.ndarray
    groups: dict = field(default_factory=dict)          # name: (corners as point and uv indices, corner counts)

    def faces(self, name):
        """All faces of a group with the same number of corners each: point indices and uv indices."""
        corners, counts = self.groups[name]
        size = counts.max()
        assert (counts == size).all(), name
        return corners[:, 0].reshape(-1, size), corners[:, 1].reshape(-1, size)


def read_obj(file):
    points, uv, groups, current = [], [], {}, "all"
    with open(file, encoding="utf-8", errors="replace") as lines:
        for line in lines:
            parts = line.split()
            if not parts:
                continue
            if parts[0] == "v":
                points.append([float(v) for v in parts[1:4]])
            elif parts[0] == "vt":
                uv.append([float(v) for v in parts[1:3]])
            elif parts[0] == "g":
                current = parts[1] if len(parts) > 1 else "all"
            elif parts[0] == "f":
                corners, counts = groups.setdefault(current, ([], []))
                for corner in parts[1:]:
                    indices = corner.split("/")
                    corners.append((int(indices[0]) - 1, int(indices[1]) - 1 if len(indices) > 1 and indices[1] else -1))
                counts.append(len(parts) - 1)
    return Mesh(np.array(points), np.array(uv), {name: (np.array(c), np.array(n)) for name, (c, n) in groups.items()})


@lru_cache(None)
def base():
    return read_obj(path("mpfb", "3dobjs", "base.obj"))


@lru_cache(None)
def _target_files():
    folder = path("mpfb", "targets")
    return {str(file.relative_to(folder))[: -len(".target.gz")]: file for file in folder.rglob("*.target.gz")}


@lru_cache(None)
def target(name):
    """The movement of every point for one shape."""
    moved = np.zeros((COUNT, 3))
    with gzip.open(_target_files()[name], "rt") as lines:
        for line in lines:
            parts = line.split()
            if len(parts) == 4 and parts[0][0] != "#":
                moved[int(parts[0])] = [float(v) for v in parts[1:]]
    return moved


# ---------------------------------------------------------------------------------------------------------------------
# A person
# ---------------------------------------------------------------------------------------------------------------------

def _between(value, steps):
    """Shares of the named steps on either side of a value."""
    names, places = zip(*steps)
    value = min(max(value, places[0]), places[-1])
    for (a, x), (b, y) in zip(steps, steps[1:]):
        if value <= y:
            share = (value - x) / (y - x)
            return {name: weight for name, weight in ((a, 1 - share), (b, share)) if weight > 1e-6}
    return {names[-1]: 1.0}


def grown(gender, years, muscle=0.5, weight=0.5, height=0.5, ideal=0.5, race=(0.8, 0.1, 0.1), details=None):
    """The points of a person. gender is 0 for a woman and 1 for a man, race are the shares of the three origins of the library."""
    ages = _between(0.5 + (years - 25) / 130 if years >= 25 else 0.1875 + (years - 11) / 14 * 0.3125, (("baby", 0.0), ("child", 0.1875), ("young", 0.5), ("old", 1.0)))
    genders = _between(gender, (("female", 0.0), ("male", 1.0)))
    muscles = _between(muscle, (("minmuscle", 0.0), ("averagemuscle", 0.5), ("maxmuscle", 1.0)))
    weights = _between(weight, (("minweight", 0.0), ("averageweight", 0.5), ("maxweight", 1.0)))
    heights = _between(height, (("minheight", 0.0), (None, 0.5), ("maxheight", 1.0)))
    shapes = _between(ideal, (("uncommonproportions", 0.0), (None, 0.5), ("idealproportions", 1.0)))
    points = base().points.copy()

    def add(name, share):
        if name in _target_files():
            points[:] += target(name) * share

    for age, a in ages.items():
        for sex, s in genders.items():
            for origin, r in zip(("caucasian", "african", "asian"), race):
                add(f"macrodetails/{origin}-{sex}-{age}", a * s * r)
            for m, x in muscles.items():
                for w, y in weights.items():
                    share = a * s * x * y
                    add(f"macrodetails/universal-{sex}-{age}-{m}-{w}", share)
                    for h, z in heights.items():
                        add(f"macrodetails/height/{sex}-{age}-{m}-{w}-{h}", share * z)
                    for p, z in shapes.items():
                        add(f"macrodetails/proportions/{sex}-{age}-{m}-{w}-{p}", share * z)
                    if sex == "female":
                        add(f"breast/female-{age}-{m}-{w}-averagecup-averagefirmness", share)
    return detailed(points, details or {})


def detailed(points, details):
    """Adds named shapes. 'nose/nose-hump': 0.4 uses the -incr target, a negative value the opposite one."""
    points = points.copy()
    opposite = {"incr": "decr", "up": "down", "out": "in", "forward": "backward", "convex": "concave", "uncompress": "compress"}
    for name, value in details.items():
        folder, _, stem = name.partition("/")
        sides = [stem.replace("*", side) for side in "lr"] if "*" in stem else [stem]
        for side in sides:
            for more, less in [(m, l) for m, l in opposite.items()] + [("", "")]:
                full = f"{folder}/{side}-{more if value >= 0 else less}" if more else f"{folder}/{side}"
                if full in _target_files():
                    points += target(full) * abs(value)
                    break
            else:
                raise KeyError(name)
    return points


# ---------------------------------------------------------------------------------------------------------------------
# Skeleton
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def _rig():
    return json.loads(path("mpfb", "rigs", "standard", "rig.game_engine.json").read_text(encoding="utf-8"))


@lru_cache(None)
def _weights():
    return json.loads(path("mpfb", "rigs", "standard", "weights.game_engine.json").read_text(encoding="utf-8"))["weights"]


@lru_cache(None)
def bone_names():
    """Parents come before their children."""
    rig = _rig()
    order = []

    def visit(name):
        if name not in order:
            if rig[name]["parent"]:
                visit(rig[name]["parent"])
            order.append(name)

    for name in sorted(rig):
        visit(name)
    return order


def parent(name):
    return _rig()[name]["parent"] or None


@lru_cache(None)
def _cube(name):
    corners, _ = base().groups[name]
    return np.unique(corners[:, 0])


def _place(end, points):
    if end["strategy"] == "CUBE":
        return points[_cube(end["cube_name"])].mean(0)
    if end["strategy"] == "VERTEX":
        return points[end["vertex_index"]]
    return points[end["vertex_indices"]].mean(0)


def joints(points):
    """Name: start and end of each bone."""
    return {name: (_place(bone["head"], points), _place(bone["tail"], points)) for name, bone in _rig().items()}


@lru_cache(None)
def weights():
    """Points by bones, in the order of `bone_names`. Every row adds up to one."""
    table = np.zeros((COUNT, len(bone_names())))
    for i, name in enumerate(bone_names()):
        for index, value in _weights().get(name, ()):
            table[int(index), i] = value
    total = table.sum(1, keepdims=True)
    return np.divide(table, total, out=np.zeros_like(table), where=total > 0)


# ---------------------------------------------------------------------------------------------------------------------
# Things that are fitted to the body
# ---------------------------------------------------------------------------------------------------------------------

@dataclass
class Fitted:
    """Clothes or hair. Every point hangs on three points of the base mesh."""

    mesh: Mesh
    anchors: np.ndarray          # Points by 3
    shares: np.ndarray           # Points by 3
    offsets: np.ndarray          # Points by 3
    scales: tuple                # For x, y and z: two points and the distance they had
    hidden: np.ndarray           # Points of the body that the thing covers
    folder: object = None

    def on(self, body):
        """The points on a body."""
        size = np.array([abs(body[a, axis] - body[b, axis]) / d if d else 1.0 for axis, (a, b, d) in enumerate(self.scales)])
        return (body[self.anchors] * self.shares[..., None]).sum(1) + self.offsets * size

    def carried(self, values):
        """Values per point of the base mesh, brought to the points of the thing: weights or the movement of a shape."""
        return (values[self.anchors] * self.shares.reshape(self.shares.shape + (1,) * (values.ndim - 1))).sum(1)


@lru_cache(None)
def fitted(*parts):
    """Reads an .mhclo file."""
    file = path(*parts)
    anchors, shares, offsets, scales, hidden, mode, obj = [], [], [], {}, [], None, None
    with open(file, encoding="utf-8", errors="replace") as lines:
        for line in lines:
            words = line.split("#")[0].split()
            if not words:
                continue
            if words[0] == "obj_file":
                obj = " ".join(words[1:])
            elif words[0] in ("x_scale", "y_scale", "z_scale"):
                scales["xyz".index(words[0][0])] = (int(words[1]), int(words[2]), float(words[3]))
            elif words[0] == "verts":
                mode = "verts"
            elif words[0] == "delete_verts":
                mode = "hidden"
            elif mode == "verts" and words[0].lstrip("-").isdigit():
                if len(words) == 1:
                    anchors.append((int(words[0]),) * 3)
                    shares.append((1.0, 0.0, 0.0))
                    offsets.append((0.0, 0.0, 0.0))
                else:
                    anchors.append([int(w) for w in words[:3]])
                    shares.append([float(w) for w in words[3:6]])
                    offsets.append([float(w) for w in words[6:9]] if len(words) >= 9 else (0.0, 0.0, 0.0))
            elif mode == "hidden" and (words[0] == "-" or words[0].isdigit()):
                numbers = " ".join(words).replace(" - ", "-").split()
                for number in numbers:
                    first, _, last = number.partition("-")
                    hidden.extend(range(int(first), int(last or first) + 1))
            elif words[0] == "weights":
                mode = None
    return Fitted(read_obj(file.parent / obj), np.array(anchors), np.array(shares), np.array(offsets), tuple(scales.get(i, (0, 0, 0.0)) for i in range(3)),
                  np.unique(np.array(hidden, dtype=int)), file.parent)
