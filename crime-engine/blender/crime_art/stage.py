"""A room as data: furniture with its moving parts, the places where evidence can lie, lamps, sounds and views.

Everything is written in metres with z up. A piece of furniture stands around the origin and its front, the side a person
walks up to, looks towards -y. Stage collects the pieces of one environment, makes the Blender objects and writes the
FBX file together with a list for the project builder. That list is already in Unity's coordinates.
"""

import json
import math
from dataclasses import dataclass, field
from typing import Optional

import bpy
import numpy as np
from mathutils import Matrix, Vector

from . import paths
from .export import export_fbx
from .mesh import Shape, box, finish, join, sheet

SLOTS = {"DeskTop": 4, "Drawer": 2, "FloorOpen": 4, "UnderRug": 2, "UnderFurniture": 3, "Shelf": 3, "Safe": 1, "DoorHandle": 1, "WindowFrame": 1,
         "WindowGlass": 1, "TrashBin": 2, "SeatCushion": 1, "SideTable": 3, "Counter": 2, "Cabinet": 2, "CeilingCorner": 1, "WallSurface": 2, "Computer": 1, "Body": 1}
UP, FRONT = (0.0, 0.0, 1.0), (0.0, -1.0, 0.0)


@dataclass
class Anchor:
    kind: str
    at: tuple
    up: tuple = UP                     # Away from the surface.
    front: tuple = FRONT               # Towards the person who reads or looks. The lower edge on a wall.
    part: Optional[str] = None         # Travels with this part.
    cover: Optional[str] = None        # Hidden until this part is open.
    outside: Optional[tuple] = None    # Place, up and front of a print on the closed door.


@dataclass
class Part:
    """Something that moves."""
    shape: Shape
    pivot: tuple = (0.0, 0.0, 0.0)
    motion: Optional[str] = None       # Slide, Turn, Shape, or None for a part that a script moves.
    axis: tuple = (0.0, -1.0, 0.0)
    amount: float = 0.0
    noun: str = ""
    seconds: float = 0.9
    sound: str = "Drawer"              # DrawerOpen and DrawerClose, DoorOpen and DoorClose, ...
    target: Optional[np.ndarray] = None  # Points of the open state, for the motion Shape.


@dataclass
class Lamp:
    at: tuple
    lumen: float
    kelvin: float = 3000
    kind: str = "Point"                # Point, Spot, Tube, Rectangle
    to: tuple = (0.0, 0.0, -1.0)
    along: tuple = (1.0, 0.0, 0.0)     # Long side of a tube or a rectangle.
    size: tuple = (0.03, 0.0)
    angle: float = 90.0
    inner: float = 40.0                # Percent.
    range: float = 9.0
    near: float = 0.12                 # Closer things throw no shadow, such as the stem of the lamp itself.
    shadows: bool = True
    haze: float = 1.0                  # Share in the light shafts.
    flicker: Optional[tuple] = None    # Seconds of calm and depth.
    hum: bool = False
    evening: bool = False              # Off by day.
    color: Optional[int] = None
    glow: Optional[str] = None         # The part that shines, for lamps that flicker.


@dataclass
class Piece:
    shape: Optional[Shape] = None
    parts: dict = field(default_factory=dict)
    anchors: list = field(default_factory=list)
    lamps: list = field(default_factory=list)
    marks: dict = field(default_factory=dict)      # Name: place, direction of view, up.
    loose: list = field(default_factory=list)      # (name, shape, place): things that can be pushed.
    solid: bool = True
    shadow: bool = True
    cloth: bool = False                # Hangs from its upper edge and moves.
    width: float = 0.0
    depth: float = 0.0
    height: float = 0.0


def turned(vector, degrees):
    a = math.radians(degrees)
    x, y, z = vector
    return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)


def unity(vector):
    """From Blender's axes to Unity's."""
    x, y, z = (float(v) for v in vector)
    return [round(-x, 5) + 0.0, round(z, 5) + 0.0, round(-y, 5) + 0.0]


class Stage:
    def __init__(self, kind, searchable=True):
        self.kind = kind
        self.searchable = searchable
        self.objects = []
        self.data = {"environment": kind, "points": [], "openables": [], "lamps": [], "loops": [], "views": [], "workstations": [], "variations": [], "tints": [],
                     "rain": [], "cloth": [], "loose": [], "noCollider": [], "noShadow": [], "surfaces": [], "probes": [], "moving": [], "outside": []}
        self._meshes = {}
        self._count = {}
        self._names = {}
        self._keep = []
        self._groups = {}

    # -- Objects ------------------------------------------------------------------------------------------------------

    def _name(self, base):
        number = self._names.get(base, 0) + 1
        self._names[base] = number
        return base if number == 1 else f"{base}_{number}"

    def _object(self, name, shape, at, turn, parent=None):
        # The same shape in two places shares one mesh, which the graphics card then draws in one go.
        mesh = self._meshes.get(id(shape))
        if mesh is None:
            thing = shape.to_object(name)
            self._meshes[id(shape)] = thing.data
            self._keep.append(shape)
        else:
            thing = bpy.data.objects.new(name, mesh)
            bpy.context.scene.collection.objects.link(thing)
        thing.name = name
        thing.location = at
        thing.rotation_euler = (0, 0, math.radians(turn))
        if parent is not None:
            thing.parent = parent
        self.objects.append(thing)
        return thing

    def put(self, piece, x=0.0, y=0.0, turn=0.0, z=0.0, name=None, use=None, group=None, lamps=True, sound=None, evening=None):
        """Places a piece of furniture.

        use limits the evidence points that are taken from it, as a dictionary from kind to number or False for none.
        group is (name, option): only one option of a group is shown in the game.
        """
        name = self._name(name or "Piece")

        def world(point):
            px, py, pz = turned(point, turn)
            return (px + x, py + y, pz + z)

        thing = None
        if piece.shape is not None:
            thing = self._object(name, piece.shape, (x, y, z), turn)
        elif piece.parts:
            thing = bpy.data.objects.new(name, None)
            thing.location, thing.rotation_euler = (x, y, z), (0, 0, math.radians(turn))
            bpy.context.scene.collection.objects.link(thing)
            self.objects.append(thing)
        if not piece.solid:
            self.data["noCollider"].append(name)
        if not piece.shadow:
            self.data["noShadow"].append(name)
        if piece.cloth:
            self.data["cloth"].append(name)
        if sound:
            self.data["surfaces"].append({"object": name, "sound": sound})
        if group:
            options = self._groups.setdefault(group[0], {})
            options.setdefault(group[1], []).append(name)
        for key, part in piece.parts.items():
            child = self._object(f"{name}_{key}", part.shape, part.pivot, 0.0, thing)
            if part.target is not None and use is False:
                continue  # Nothing is hidden below this rug, so nobody has to lift it.
            self.data["moving"].append(child.name)
            if part.motion:
                self.data["openables"].append({
                    "part": child.name, "motion": part.motion, "axis": unity(part.axis), "amount": part.amount if part.motion != "Turn" else -part.amount,
                    "noun": part.noun, "seconds": part.seconds, "open": part.sound + "Open" if part.sound != "Rug" else "RugLift", "close": part.sound + "Close" if part.sound != "Rug" else "RugLift"})
            if part.target is not None and child.data.shape_keys is None:
                child.shape_key_add(name="Rest")
                key_ = child.shape_key_add(name="Open")
                key_.data.foreach_set("co", np.asarray(part.target, dtype=np.float32).ravel())
                key_.value = 0.0
        for anchor in piece.anchors:
            if use is False or (use is not None and anchor.kind in use and use[anchor.kind] <= 0) or (use is not None and anchor.kind not in use):
                continue
            if use is not None:
                use = {**use, anchor.kind: use[anchor.kind] - 1}
            self.point(anchor.kind, world(anchor.at), turned(anchor.up, turn), turned(anchor.front, turn), f"{name}_{anchor.part}" if anchor.part else None,
                       f"{name}_{anchor.cover}" if anchor.cover else None,
                       (world(anchor.outside[0]), turned(anchor.outside[1], turn), turned(anchor.outside[2], turn)) if anchor.outside else None)
        if lamps:
            for lamp in piece.lamps:
                self.lamp(lamp, world(lamp.at), turned(lamp.to, turn), turned(lamp.along, turn), evening, f"{name}_{lamp.glow}" if lamp.glow else None)
        for key, shape, at in piece.loose:
            other = self._object(self._name(f"{name}_{key}"), shape, world(at), turn)
            self.data["loose"].append(other.name)
        result = {key: (world(at), turned(look, turn), turned(up, turn)) for key, (at, look, up) in piece.marks.items()}
        result["name"] = name
        return result

    def static(self, shape, name, solid=True, shadow=True, sound=None):
        """A shape that already is where it belongs."""
        return self.put(Piece(shape, solid=solid, shadow=shadow), name=name, sound=sound)["name"]

    # -- What the game needs to know ----------------------------------------------------------------------------------

    def point(self, kind, at, up=UP, front=FRONT, part=None, cover=None, outside=None):
        # The game counts the slots of a kind from 0.
        slot = self._count.get(kind, 0)
        if not self.searchable or slot >= SLOTS[kind]:
            return
        self._count[kind] = slot + 1
        entry = {"kind": kind, "slot": slot, "at": unity(at), "up": unity(up), "forward": unity(front)}
        if part:
            entry["part"] = part
        if cover:
            entry["cover"] = cover
        if outside:
            entry["outside"] = {"at": unity(outside[0]), "up": unity(outside[1]), "forward": unity(outside[2])}
        self.data["points"].append(entry)

    def lamp(self, lamp, at=None, to=None, along=None, evening=None, glow=None):
        entry = {"kind": lamp.kind, "at": unity(at or lamp.at), "to": unity(to or lamp.to), "along": unity(along or lamp.along), "lumen": lamp.lumen, "kelvin": lamp.kelvin,
                 "size": list(lamp.size), "angle": lamp.angle, "inner": lamp.inner, "range": lamp.range, "near": lamp.near, "shadows": lamp.shadows, "haze": lamp.haze,
                 "evening": lamp.evening if evening is None else evening, "hum": lamp.hum}
        if lamp.flicker:
            entry["flicker"] = list(lamp.flicker)
        if lamp.color is not None:
            entry["color"] = lamp.color
        if glow:
            entry["glow"] = glow
        self.data["lamps"].append(entry)

    def loop(self, sound, at, volume=1.0, near=1.0, far=12.0):
        self.data["loops"].append({"loop": sound, "at": unity(at), "volume": volume, "near": near, "far": far})

    def view(self, at, to, lens=28):
        self.data["views"].append({"at": unity(at), "to": unity(Vector(to) - Vector(at)), "lens": lens})

    def mark(self, key, at, to, up=UP):
        self.data[key] = {"at": unity(at), "forward": unity(to), "up": unity(up)}

    def workstation(self, screen, prompt, at, size, handle=None):
        self.data["workstations"].append({"screen": screen, "prompt": prompt, "at": unity(at), "size": [abs(v) for v in unity(size)], "handle": unity(handle or at)})

    def tint(self, name, material, colors):
        self.data["tints"].append({"object": name, "material": material, "colors": list(colors)})

    def probe(self, low, high):
        """A box with its own reflections."""
        low, high = Vector(low), Vector(high)
        self.data["probes"].append({"at": unity((low + high) / 2), "size": [abs(v) for v in unity(high - low)]})

    def set(self, **values):
        self.data.update(values)

    # -- Output -------------------------------------------------------------------------------------------------------

    def missing(self):
        return {kind: count - self._count.get(kind, 0) for kind, count in SLOTS.items() if self._count.get(kind, 0) < count}

    def balance(self):
        """What the camera has to do so that white looks almost white under these lamps: the temperature of Unity's White Balance."""
        lamps = [lamp for lamp in self.data["lamps"] if not lamp["evening"] and "color" not in lamp]
        mean = sum(lamp["lumen"] * 1e6 / lamp["kelvin"] for lamp in lamps) / sum(lamp["lumen"] for lamp in lamps)
        # A room keeps some of its colour, or evening and morning would look the same.
        return round(-65 * (_redness(1e6 / (mean * 0.58 + 1e6 / 6500 * 0.42)) - 0.31271) / 0.1, 1)

    def write(self):
        for group in self._groups.values():
            self.data["variations"].append([names for _, names in sorted(group.items())])
        finish([t for t in self.objects if t.type == "MESH"])
        self.data["balance"] = self.balance()
        folder = paths.folder("Environments")
        export_fbx(folder / f"{self.kind}.fbx", self.objects)
        (folder / f"{self.kind}.json").write_text(json.dumps(self.data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------------------------------------------------
# Walls
# ---------------------------------------------------------------------------------------------------------------------

def _wall(length, height, openings, inner, outer, thickness, dado=None):
    """A wall from x = 0 to length whose room side looks towards -y. openings are (x0, x1, z0, z1)."""
    levels = [0.0, height] + [v for o in openings for v in o[2:]]
    if dado:
        levels.append(dado[0])
    xs = sorted({0.0, length} | {v for o in openings for v in o[:2]})
    zs = sorted({round(v, 5) for v in levels if 0 <= v <= height})
    points, uv, mats, counts = [], [], [], []
    names = [inner, outer] + ([dado[1]] if dado else [])

    def quad(corners, coordinates, mat):
        points.extend(corners)
        uv.extend(coordinates)
        mats.append(mat)
        counts.append(4)

    def is_open(x, z):
        return any(o[0] < x < o[1] and o[2] < z < o[3] for o in openings)

    t = thickness
    for x0, x1 in zip(xs, xs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            if is_open((x0 + x1) / 2, (z0 + z1) / 2):
                continue
            front = 2 if dado and z1 <= dado[0] + 1e-6 else 0
            quad([(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)], [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], front)
            quad([(x1, t, z0), (x0, t, z0), (x0, t, z1), (x1, t, z1)], [(-x1, z0), (-x0, z0), (-x0, z1), (-x1, z1)], 1)
    for x0, x1, z0, z1 in openings:
        quad([(x0, 0, z0), (x0, 0, z1), (x0, t, z1), (x0, t, z0)], [(0, z0), (0, z1), (t, z1), (t, z0)], 0)
        quad([(x1, 0, z1), (x1, 0, z0), (x1, t, z0), (x1, t, z1)], [(0, z1), (0, z0), (t, z0), (t, z1)], 0)
        quad([(x0, 0, z1), (x1, 0, z1), (x1, t, z1), (x0, t, z1)], [(x0, 0), (x1, 0), (x1, t), (x0, t)], 0)
        if z0 > 0.001:
            quad([(x1, 0, z0), (x0, 0, z0), (x0, t, z0), (x1, t, z0)], [(x1, 0), (x0, 0), (x0, t), (x1, t)], 0)
    quad([(0, 0, height), (length, 0, height), (length, t, height), (0, t, height)], [(0, 0), (length, 0), (length, t), (0, t)], 1)
    return Shape(points, np.arange(len(points)), counts, uv, mats, names)


@dataclass
class Opening:
    side: str                      # N, E, S, W
    at: float                      # Middle, measured from the left end when looking at the wall from inside.
    width: float
    height: float
    sill: float = 0.0


def _redness(kelvin):
    """The first coordinate of the colour of a glowing body."""
    t = 1000 / kelvin
    return -0.2661239 * t ** 3 - 0.2343589 * t ** 2 + 0.8776956 * t + 0.17991 if kelvin < 4000 else -3.0258469 * t ** 3 + 2.1070379 * t ** 2 + 0.2226347 * t + 0.24039


class Room:
    """Four walls, a floor and a ceiling around the origin of its own rectangle."""

    SIDES = {"N": 0.0, "E": -90.0, "S": 180.0, "W": 90.0}

    def __init__(self, stage, width, depth, height, floor, walls, ceiling="PlasterCeiling", openings=(), outer="PlasterGray", thickness=0.22, at=(0.0, 0.0), sound="FootstepWood",
                 dado=None, skirting=None, cornice=None, skip=(), name="Room", floor_turn=0.0, accents=None):
        self.stage, self.width, self.depth, self.height, self.at, self.thickness = stage, width, depth, height, at, thickness
        self.openings = list(openings)
        base = sheet(width + 2 * thickness, depth + 2 * thickness, floor)
        if floor_turn:
            c, s = math.cos(math.radians(floor_turn)), math.sin(math.radians(floor_turn))
            base.uv = base.uv @ np.array([[c, s], [-s, c]])
        stage.static(base.move(*at), name + "Floor", sound=sound)
        if ceiling:
            # A slab above the ceiling keeps the sun out.
            slab = box(width + 2 * thickness, depth + 2 * thickness, 0.25, outer, 0).move(*at, height + 0.02)
            stage.static(sheet(width, depth, ceiling).turn(x=180).move(*at, height) + slab, name + "Ceiling")
        trims = []
        for side, turn in self.SIDES.items():
            if side in skip:
                continue
            length = self.length(side)
            holes = [(o.at - o.width / 2, o.at + o.width / 2, o.sill, o.sill + o.height) for o in self.openings if o.side == side]
            material = (accents or {}).get(side, walls)
            shape = _wall(length, height, holes, material, outer, thickness, dado)
            stage.static(shape.turn(z=turn).move(*self.place(side, 0, 0)), f"{name}Wall{side}")
            for profile, z in ((skirting, 0.0), (cornice, height)):
                if profile is None:
                    continue
                from .kit import moulding

                runs = [(0.0, length)]
                if z == 0.0:
                    for x0, x1, low, _ in sorted(holes):
                        if low < 0.1:
                            last = runs.pop()
                            runs += [(last[0], x0 - 0.07), (x1 + 0.07, last[1])]
                for x0, x1 in runs:
                    if x1 - x0 > 0.02:
                        trims.append(moulding(profile, x1 - x0).move(x=x0, z=z).turn(z=turn).move(*self.place(side, 0, 0)))
        if trims:
            stage.static(join(trims), name + "Trim", solid=False)
        # Posts close the corners between the walls.
        posts = [box(thickness, thickness, height + 0.02, outer, 0).move(at[0] + x * (width + thickness) / 2, at[1] + y * (depth + thickness) / 2) for x in (-1, 1) for y in (-1, 1)]
        stage.static(join(posts), name + "Corners")

    def length(self, side):
        return self.width if side in "NS" else self.depth

    def place(self, side, along, off=0.0, z=0.0):
        """A place on a wall: how far from its left end when looking at it, and how far in front of it."""
        w, d = self.width / 2, self.depth / 2
        x, y = self.at
        if side == "N":
            return (x - w + along, y + d - off, z)
        if side == "E":
            return (x + w - off, y + d - along, z)
        if side == "S":
            return (x + w - along, y - d + off, z)
        return (x - w + off, y - d + along, z)

    def against(self, piece, side, along, gap=0.015, z=0.0, turn=0.0, **options):
        """Puts a piece with its back to a wall."""
        x, y, _ = self.place(side, along, gap + piece.depth / 2)
        return self.stage.put(piece, x, y, self.SIDES[side] + turn, z, **options)

    def on(self, piece, side, along, z, gap=0.0, **options):
        """Hangs something whose back is at y = 0 on a wall."""
        x, y, _ = self.place(side, along, gap)
        return self.stage.put(piece, x, y, self.SIDES[side], z, **options)

    def fill(self, piece, opening, **options):
        """Puts a door or window into its opening. Such pieces stand with the room side at y = 0."""
        x, y, _ = self.place(opening.side, opening.at)
        return self.stage.put(piece, x, y, self.SIDES[opening.side], opening.sill, **options)

    def point(self, kind, side, along, z, off=0.0):
        """A place for evidence on the wall itself. Its lower edge looks down."""
        normal = turned((0, -1, 0), self.SIDES[side])
        self.stage.point(kind, self.place(side, along, off + 0.001, z), normal, (0, 0, -1))

    def corner(self, side, along_end=True, z=None):
        """A place in the upper corner at one end of a wall. A small bracket like those for detectors closes the corner behind it."""
        reach = 0.21
        x, y, top = self.place(side, self.length(side) if along_end else 0.0, 0.0, z or self.height)
        sx, sy = (1 if x < self.at[0] else -1), (1 if y < self.at[1] else -1)
        a, b, c = (Vector(p) for p in ((x + sx * reach, y, top - 0.002), (x, y + sy * reach, top - 0.002), (x, y, top - reach)))
        up = (b - a).cross(c - a).normalized()
        if up.dot(Vector((sx, sy, -1))) < 0:
            a, b, up = b, a, -up
        middle = (a + b + c) / 3
        down = Vector((0, 0, -1))
        front = (down - up * down.dot(up)).normalized()
        flat = [((p - middle).dot(up.cross(front)), (p - middle).dot(-front)) for p in (a, b, c)]
        self.stage.static(Shape([tuple(p) for p in (a, b, c)], [0, 1, 2], [3], flat, [0], ["PlasticLight"]), "Bracket")
        self.stage.point("CeilingCorner", tuple(middle), tuple(up), tuple(front))
