"""Store, office, police station, laboratory and street: the pieces that kit.py does not have. The same rules apply."""

import math
from functools import lru_cache

import numpy as np

from .kit import FRONT_, UP_, WALL_DOWN, WALL_UP, _rng, cushion, drawer_box, folder_stack, knob, legs, lever, pull, spines
from .mesh import Shape, ball, box, box_uv, circle, curve, cylinder, join, lathe, loft, picture, pipe, prism, rectangle, rounded, sheet, sweep, torus, tube
from .stage import Anchor, Lamp, Part, Piece

# ---------------------------------------------------------------------------------------------------------------------
# Store
# ---------------------------------------------------------------------------------------------------------------------


@lru_cache(None)
def pallet(w=1.2, d=0.8):
    parts = [box(w, 0.098, 0.022, "WoodPine", 0.002, grain="x").move(0, y, 0.122) for y in np.linspace(-d / 2 + 0.05, d / 2 - 0.05, 6)]
    parts += [box(0.1, d, 0.022, "WoodPine", 0.002, grain="y").move(x, 0, 0.1) for x in (-w / 2 + 0.05, 0, w / 2 - 0.05)] + [box(w, 0.1, 0.018, "WoodPine", 0.002, grain="x").move(0, y) for y in (-d / 2 + 0.05, 0, d / 2 - 0.05)]
    parts += [box(0.1, 0.1, 0.083, "WoodPine", 0.003, grain="x").move(x, y, 0.017) for x in (-w / 2 + 0.05, 0, w / 2 - 0.05) for y in (-d / 2 + 0.05, 0, d / 2 - 0.05)]
    return Piece(join(parts), width=w, depth=d, height=0.144)


@lru_cache(None)
def carton(x=0.4, y=0.3, z=0.3, open_=False, seed=1):
    rng = _rng(seed)
    parts = []
    if open_:
        parts += [box(x, 0.006, z, "Cardboard", 0).move(0, s * (y / 2 - 0.003)) for s in (-1, 1)] + [box(0.006, y - 0.012, z, "Cardboard", 0).move(s * (x / 2 - 0.003)) for s in (-1, 1)] + [box(x - 0.012, y - 0.012, 0.006, "Cardboard", 0)]
        parts += [box(x - 0.01, y * 0.48, 0.005, "Cardboard", 0).move(0, s * y * 0.24, 0).turn(x=s * rng.uniform(15, 55)).move(0, s * y / 2, z) for s in (-1, 1)]
        parts += [box(x * 0.48, y - 0.01, 0.005, "Cardboard", 0).move(s * x * 0.24, 0, 0).turn(y=-s * rng.uniform(20, 60)).move(s * x / 2, 0, z) for s in (-1, 1)]
        parts.append(box(x - 0.03, y - 0.03, z * 0.45, "PaperBrown", 0.01))
    else:
        parts += [box(x, y, z, "Cardboard", 0.004), box(x + 0.001, 0.05, 0.0015, "PlasticBeige", 0).move(0, 0, z - 0.0005), box(x + 0.0015, 0.05, 0.06, "PlasticBeige", 0).move(0, 0, z - 0.0595)]
        if min(x, z) > 0.18:
            parts.append(picture(min(0.2, x * 0.55), min(0.13, z * 0.5), "CartonPrint").turn(x=90).move(-x * 0.12, -y / 2 - 0.0008, z * 0.45))
    return join(parts)


@lru_cache(None)
def carton_load(w=1.1, d=0.72, h=0.9, seed=1, wrap=False):
    """Cartons of one size stacked on a pallet."""
    rng = _rng(seed)
    x, y, z = ((0.36, 0.36, 0.3), (0.55, 0.36, 0.22), (0.36, 0.24, 0.3))[seed % 3]
    nx, ny, nz = int(w / x), int(d / y), max(1, int(h / z))
    single = carton(x - 0.006, y - 0.006, z - 0.003)
    parts = []
    for k in range(nz):
        for i in range(nx):
            for j in range(ny):
                if k == nz - 1 and rng.random() < 0.18:
                    continue
                parts.append(single.turn(z=(180 if rng.random() < 0.4 else 0) + rng.normal(0, 0.8)).move((i - (nx - 1) / 2) * x, (j - (ny - 1) / 2) * y, k * z))
    if wrap:
        parts.append(box(nx * x + 0.02, ny * y + 0.02, nz * z - 0.02, "PlasticClear", 0.03))
    return join(parts)


@lru_cache(None)
def crate(w=0.9, d=0.65, h=0.62):
    """A closed wooden box with a printed label."""
    parts = []
    boards = max(3, round(h / 0.125))
    each = h / boards
    for k in range(boards):
        parts += [box(w - 0.02, 0.018, each - 0.004, "WoodPine", 0.002, grain="x").move(0, s * (d / 2 - 0.02), k * each + 0.002) for s in (-1, 1)] + [box(0.018, d - 0.05, each - 0.004, "WoodPine", 0.002, grain="y").move(s * (w / 2 - 0.02), 0, k * each + 0.002) for s in (-1, 1)]
    tops = max(3, round(d / 0.13))
    parts += [box(w, d / tops - 0.004, 0.018, "WoodPine", 0.002, grain="x").move(0, -d / 2 + (j + 0.5) * d / tops, h) for j in range(tops)] + [box(w - 0.05, d - 0.05, 0.01, "WoodPine", 0, grain="x").move(z=0.01)]
    for x in (-1, 1):
        for y in (-1, 1):
            parts += [box(0.075, 0.018, h, "WoodPine", 0.002, grain="z").move(x * (w / 2 - 0.04), y * (d / 2 - 0.003)), box(0.018, 0.075, h, "WoodPine", 0.002, grain="z").move(x * (w / 2 - 0.003), y * (d / 2 - 0.045))]
    parts.append(picture(min(0.4, w * 0.45), min(0.26, h * 0.42), "CrateLabel").turn(x=90).move(0, -d / 2 + 0.0095, h * 0.5))
    middle = 0.0 if tops % 2 else d / tops / 2
    return Piece(join(parts), anchors=[Anchor("SideTable", (0.0, middle, h + 0.018))], width=w, depth=d, height=h + 0.018)


@lru_cache(None)
def barrel(mat="SteelBlue"):
    r, h = 0.29, 0.88
    line = [(0, 0.012), (r - 0.02, 0.012), (r - 0.006, 0.0), (r, 0.01), (r - 0.006, 0.03), (r - 0.006, 0.28), (r + 0.006, 0.295), (r - 0.006, 0.31), (r - 0.006, 0.57), (r + 0.006, 0.585), (r - 0.006, 0.6), (r - 0.006, h - 0.03), (r, h - 0.01), (r - 0.006, h), (r - 0.02, h - 0.012), (0, h - 0.012)]
    return Piece(lathe(line, mat, 44) + cylinder(0.034, 0.014, "SteelScratched", bevel=0.003, sides=24).move(0.17, 0, h - 0.012) + cylinder(0.018, 0.012, "SteelScratched", bevel=0.003, sides=20).move(-0.19, 0.03, h - 0.012), width=0.6, depth=0.6, height=h)


@lru_cache(None)
def pallet_rack(bays=1, w=2.7, d=1.0, h=4.6, levels=(0.16, 1.75, 3.2), seed=1, skip=()):
    """High racking with loaded pallets. skip lists (bay, level, place) that stay empty."""
    rng = _rng(seed)
    parts = []
    total = bays * w
    for i in range(bays + 1):
        x = -total / 2 + i * w
        for y in (-1, 1):
            parts += [box(0.09, 0.075, h, "SteelBlue", 0.003).move(x, y * (d / 2 - 0.04)), box(0.13, 0.12, 0.01, "SteelBlue", 0.001).move(x, y * (d / 2 - 0.04))]
        for k in range(int(h / 0.62)):
            a, b = (-1, 1) if k % 2 else (1, -1)
            parts.append(tube([(x, a * (d / 2 - 0.07), 0.2 + k * 0.62), (x, b * (d / 2 - 0.07), 0.2 + (k + 1) * 0.62 - 0.04)], 0.014, "SteelBlue", 6, smooth=False))
        parts.append(box(0.16, 0.02, 0.36, "SteelYellow", 0.003).move(x, -d / 2 - 0.02))
    base = pallet().shape
    for bay in range(bays):
        cx = -total / 2 + (bay + 0.5) * w
        for li, z in enumerate(levels):
            if z > 0.3:
                parts += [box(w - 0.09, 0.05, 0.12, "SteelOrange", 0.003).move(cx, y * (d / 2 - 0.04), z - 0.12) for y in (-1, 1)] + [picture(0.18, 0.075, "CrateLabel").turn(x=90).move(cx + k * 0.65, -d / 2 + 0.0145, z - 0.06) for k in (-1, 1)]
            for place in (0, 1):
                if (bay, li, place) in skip:
                    continue
                x = cx + (place - 0.5) * (w / 2 - 0.02)
                parts.append(base.turn(z=rng.normal(0, 0.8)).move(x, 0, z if z > 0.3 else 0))
                top = (z if z > 0.3 else 0) + 0.145
                kind = rng.random()
                if kind < 0.6:
                    parts.append(carton_load(1.1, 0.74, rng.uniform(0.65, 1.1), int(rng.integers(3)), rng.random() < 0.4).turn(z=rng.normal(0, 1)).move(x, 0, top))
                elif kind < 0.8:
                    parts += [crate(0.95, 0.72, 0.62).shape.turn(z=rng.normal(0, 1.5)).move(x, 0, top)]
                else:
                    parts += [barrel(("SteelBlue", "SteelRed", "SteelGreen")[int(rng.integers(3))]).shape.move(x + s * 0.3, 0, top) for s in (-1, 1)]
    return Piece(join(parts), width=total + 0.1, depth=d, height=h)


@lru_cache(None)
def metal_shelf(w=1.2, d=0.46, h=2.0, levels=5, free=((2, 0), (2, 1), (3, 0)), seed=1, mat="SteelGalvanized", board="SteelGalvanized", under=True):
    """An open metal rack with boxes. Free places are for evidence."""
    rng = _rng(seed)
    parts = [box(0.036, 0.036, h, mat, 0.002).move(x * (w / 2 - 0.018), y * (d / 2 - 0.018)) for x in (-1, 1) for y in (-1, 1)]
    base = 0.25
    step = (h - base - 0.03) / (levels - 1)
    anchors = []
    for level in range(levels):
        z = base + level * step
        parts += [box(w - 0.01, d - 0.01, 0.012, board, 0.001, grain="x").move(z=z - 0.012)] + [box(w - 0.04, 0.012, 0.045, mat, 0.001, grain="x").move(0, y * (d / 2 - 0.006), z - 0.045) for y in (-1, 1)] + [box(0.012, d - 0.04, 0.045, mat, 0.001).move(x * (w / 2 - 0.006), 0, z - 0.045) for x in (-1, 1)]
        for half in (0, 1):
            x0 = (half - 0.5) * (w / 2)
            if (level, half) in free:
                anchors.append(Anchor("Shelf", (x0, -0.03, z)))
                continue
            kind = rng.random()
            room = min(step - 0.06, 0.36)
            if kind < 0.6:
                x, y = rng.uniform(0.3, w / 2 - 0.08), rng.uniform(0.26, d - 0.08)
                parts.append(carton(round(x, 1), round(y, 1), round(room * rng.uniform(0.6, 0.95), 2), False, int(rng.integers(4))).turn(z=rng.normal(0, 4)).move(x0, 0, z))
            elif kind < 0.8:
                parts += [plastic_box(int(rng.integers(3))).turn(z=rng.normal(0, 3)).move(x0, 0, z)]
            else:
                parts += [paint_tin(int(rng.integers(3))).move(x0 + dx, dy, z) for dx, dy in ((-0.14, 0.02), (0.02, -0.05), (0.15, 0.06))]
    if under:
        anchors += [Anchor("UnderFurniture", (x * w * 0.24, -d / 2 + 0.14, 0)) for x in (-1, 1)]
    return Piece(join(parts), anchors=anchors, width=w, depth=d, height=h)


@lru_cache(None)
def plastic_box(kind=0):
    mat = ("PlasticBlue", "PlasticGray", "PlasticRed")[kind]
    outer, inner = rectangle(0.4, 0.3, 0.03, 4), rectangle(0.385, 0.285, 0.025, 4)
    low, floor = np.array(outer) * 0.93, np.array(inner) * 0.93
    at = lambda ring, z: np.column_stack([ring, np.full(len(ring), z)])
    body = loft([at(floor, 0.012), at(inner, 0.22), at(outer, 0.22), at(outer, 0.205), at(np.array(outer) * 0.97, 0.2), at(low, 0.0)][::-1], mat)
    return body + box(0.33, 0.23, 0.13, "PaperBrown", 0.02).move(z=0.012)


@lru_cache(None)
def paint_tin(kind=0):
    label = ("PaperBlue", "PaperRed", "PaperYellow")[kind]
    return lathe([(0, 0.004), (0.078, 0.004), (0.082, 0.0), (0.082, 0.008), (0.08, 0.01), (0.08, 0.165), (0.083, 0.168), (0.083, 0.175), (0.076, 0.175), (0.074, 0.17), (0, 0.17)], "SteelGalvanized", 32) + lathe([(0.0806, 0.02), (0.0806, 0.15)], label, 32)


@lru_cache(None)
def pallet_truck():
    parts = [box(0.16, 1.1, 0.055, "SteelRed", 0.008).move(x * 0.185, -0.62, 0.075) for x in (-1, 1)] + [box(0.54, 0.12, 0.42, "SteelRed", 0.02, 3).move(0, 0.0, 0.1), box(0.3, 0.18, 0.18, "SteelRed", 0.02, 3).move(0, 0.12, 0.14), cylinder(0.05, 0.3, "SteelScratched", bevel=0.004, sides=24).move(0, 0.13, 0.28)]
    parts += [cylinder(0.09, 0.055, "PlasticBlack", bevel=0.01, sides=32).turn(y=90).move(x, 0.13, 0.09) for x in (-0.09, 0.035)] + [cylinder(0.04, 0.07, "PlasticYellow", bevel=0.004, sides=24).turn(y=90).move(x * 0.185 - 0.035, -1.05, 0.041) for x in (-1, 1)]
    parts += [tube([(0, 0.15, 0.4), (0, 0.32, 1.12)], 0.018, "SteelRed", 14, smooth=False), tube([(-0.02, 0.32, 1.12), (-0.14, 0.33, 1.14), (-0.17, 0.36, 1.26), (0, 0.37, 1.3), (0.17, 0.36, 1.26), (0.14, 0.33, 1.14), (0.02, 0.32, 1.12)], 0.015, "PlasticBlack", 12)]
    return Piece(join(parts), width=0.6, depth=1.5, height=1.3)


@lru_cache(None)
def forklift():
    """A small electric forklift that waits beside the racks."""
    y = "SteelYellow"
    parts = [box(1.02, 1.5, 0.36, y, 0.05, 3).move(0, 0.12, 0.22), box(1.0, 0.62, 0.52, y, 0.1, 4).move(0, 0.62, 0.42), box(0.96, 0.36, 0.52, "SteelBlack", 0.12, 4).move(0, 0.88, 0.2), box(0.98, 0.3, 0.72, y, 0.04, 3).move(0, -0.5, 0.42)]
    for x in (-1, 1):
        for cy, r, w in ((-0.42, 0.26, 0.2), (0.66, 0.21, 0.17)):
            wheel = lathe(rounded([(0.05, 0), (r * 0.62, 0), (r * 0.66, 0.012), (r - 0.03, 0.0, 0.02), (r, 0.03, 0.02), (r, w - 0.03, 0.02), (r - 0.03, w, 0.02), (0.05, w)], 0.004, 3, closed=False), "Rubber", 40) + cylinder(r * 0.6, w * 0.96, "SteelWorn", bevel=0.01, sides=32).move(z=0.004)
            parts.append(wheel.turn(y=90 * x).move(x * 0.4, cy, r))
        parts += [tube([(x * 0.44, -0.6, 1.1), (x * 0.43, -0.46, 2.06), (x * 0.43, 0.5, 2.06), (x * 0.44, 0.72, 0.9)], 0.028, "SteelBlack", 12), box(0.075, 0.13, 2.05, "SteelBlack", 0.004).move(x * 0.31, -0.74, 0.12), box(0.1, 1.05, 0.036, "SteelScratched", 0.006).move(x * 0.24, -1.36, 0.1), box(0.1, 0.045, 0.5, "SteelScratched", 0.006).move(x * 0.24, -0.86, 0.1)]
    parts += [box(0.9, 0.04, 0.09, "SteelBlack", 0.006).move(0, -0.83, z) for z in (0.22, 0.5)] + [box(0.62, 0.05, 0.06, "SteelBlack", 0.004).move(0, -0.74, z) for z in (0.7, 1.5, 2.1)] + [box(0.03, 0.03, 0.75, "SteelBlack", 0.003).move(x, -0.83, 0.5) for x in np.linspace(-0.4, 0.4, 6)] + [box(0.86, 0.04, 0.05, "SteelBlack", 0.004).move(0, -0.83, 1.22)]
    parts += [box(0.86, 0.045, 0.02, "SteelBlack", 0.002).move(0, yy, 2.075) for yy in np.linspace(-0.42, 0.44, 8)]
    parts += [cushion(0.46, 0.44, 0.12, "LeatherBlack", 0.015, 2).move(0, 0.42, 0.9), cushion(0.46, 0.12, 0.48, "LeatherBlack", 0.015, 3).turn(x=-10).move(0, 0.64, 0.98), torus(0.15, 0.014, "PlasticBlack", 36, 10).turn(x=-32).move(-0.06, -0.12, 1.16), tube([(-0.06, -0.12, 1.15), (-0.06, -0.38, 0.95)], 0.02, "PlasticBlack", 10, smooth=False)]
    parts += [cylinder(0.05, 0.05, "LampOff", bevel=0.01, sides=24).turn(x=90).move(x * 0.42, -0.5, 1.72) for x in (-1, 1)] + [cylinder(0.05, 0.09, "PlasticOrange", bevel=0.02, sides=24, segments=3).move(0.3, 0.44, 2.09)]
    parts.append(picture(0.34, 0.12, "Warning").turn(x=90).turn(z=90).move(0.511, 0.1, 0.42))
    return Piece(join(parts), width=1.1, depth=2.9, height=2.15)


@lru_cache(None)
def shutter(w=3.2, h=3.0, mat="SteelGalvanized", box_=True, open_=0.0, wall=0.24, lock=True, front=0.0):
    """A roller door in its rails. Its room side is y = 0. open_ is the free height below it."""
    pitch = 0.09
    count = int(round((h - open_) / pitch))
    steps = 6
    profile = []
    for i in range(count):
        z0 = open_ + i * pitch
        profile += [(0.012 * math.sin(math.pi * k / steps) ** 0.7 if 0 < k < steps else 0.0, z0 + pitch * (k / steps) * 0.93) for k in range(steps + 1)]
    profile = np.array(profile)
    y = wall * 0.4 + front
    rows = np.stack([np.stack([np.full(len(profile), x), y - profile[:, 0], profile[:, 1]], axis=1) for x in (-w / 2 + 0.03, w / 2 - 0.03)])
    curtain_ = loft(rows, mat, closed=False)
    parts = [curtain_, curtain_.move(y=0.004).flipped(), box(w - 0.05, 0.05, 0.08, "SteelScratched", 0.004).move(0, y, open_)]
    parts += [box(0.09, 0.09, h, "SteelScratched", 0.004).move(x * (w / 2 - 0.02), y) for x in (-1, 1)]
    if box_:
        parts.append(box(w + 0.16, 0.36, 0.4, mat, 0.01).move(0, -0.19 + front, h - 0.02))
    anchors = []
    if lock:
        parts += [box(0.16, 0.02, 0.05, "SteelScratched", 0.003).move(0, y - 0.018, open_ + 0.95), box(0.1, 0.016, 0.12, "SteelScratched", 0.004).move(0, y - 0.016, open_ + 0.9), tube([(-0.045, y - 0.024, open_ + 0.98), (-0.045, y - 0.06, open_ + 0.98), (0.045, y - 0.06, open_ + 0.98), (0.045, y - 0.024, open_ + 0.98)], 0.008, "Chrome", 10, smooth=False)]
        anchors.append(Anchor("DoorHandle", (0, y - 0.0252, open_ + 0.93), WALL_UP, WALL_DOWN))
    return Piece(join(parts), anchors=anchors, width=w, depth=wall, height=h, marks={"Handle": ((0, y - 0.12, 1.0), FRONT_, UP_)})


@lru_cache(None)
def workbench(w=1.9, d=0.72, h=0.88, top="WoodPine", frame="SteelGreen"):
    """A heavy bench with a vice. Two drawers open."""
    parts = [box(w, d, 0.055, top, 0.005, grain="x").move(z=h - 0.055)]
    parts += [box(0.07, 0.07, h - 0.055, frame, 0.004).move(x * (w / 2 - 0.06), y * (d / 2 - 0.06)) for x in (-1, 1) for y in (-1, 1)] + [box(w - 0.16, 0.05, 0.06, frame, 0.003).move(0, y * (d / 2 - 0.06), h - 0.12) for y in (-1, 1)] + [box(w - 0.12, d - 0.14, 0.02, frame, 0.002).move(z=0.17)]
    movers, anchors = {}, []
    dw, dh = 0.44, 0.17
    z = h - 0.055 - dh - 0.012
    for side, label in ((1, "Right"), (-1, "Left")):
        cx = side * (w / 2 - 0.1 - dw / 2)
        parts += [box(0.016, d - 0.1, dh + 0.012, frame, 0.001).move(cx + s * (dw / 2 + 0.006), 0, z) for s in (-1, 1)] + [box(dw + 0.03, d - 0.1, 0.012, frame, 0.001).move(cx, 0, z - 0.012)]
        slide = drawer_box(dw - 0.01, d - 0.16, dh - 0.01, frame, pull(0.14), "SteelGalvanized")
        movers[label] = Part(slide, (cx, -d / 2 + 0.045, z + 0.004), "Slide", (0, -1, 0), 0.38, "الدرج")
        anchors.append(Anchor("Drawer", (cx, -d / 2 + 0.045 + 0.19, z + 0.0225), part=label, cover=label))
    # The vice is bolted to the left front corner.
    vx, vy = -w / 2 + 0.2, -d / 2 + 0.1
    vice = [box(0.16, 0.2, 0.05, "SteelBlue", 0.01).move(0, 0.02), box(0.11, 0.1, 0.13, "SteelBlue", 0.012).move(0, 0.06, 0.04), box(0.13, 0.03, 0.06, "SteelScratched", 0.004).move(0, 0.0, 0.12), box(0.11, 0.07, 0.12, "SteelBlue", 0.012).move(0, -0.1, 0.05), box(0.13, 0.03, 0.06, "SteelScratched", 0.004).move(0, -0.055, 0.12), cylinder(0.013, 0.2, "SteelScratched", bevel=0.002, sides=16).turn(x=90).move(0, -0.04, 0.1), cylinder(0.007, 0.18, "SteelScratched", bevel=0.002, sides=12).turn(y=90).move(-0.09, -0.225, 0.1)]
    parts += [p.move(vx, vy, h) for p in vice]
    parts += [plastic_box(1).move(-w * 0.22, 0.02, 0.19), paint_tin(1).move(0.05, 0.05, 0.19), paint_tin(0).move(0.24, 0.12, 0.19), carton(0.4, 0.3, 0.25).turn(z=8).move(w * 0.3, 0.03, 0.19)]
    anchors += [Anchor("DeskTop", (w * 0.36, -0.13, h)), Anchor("DeskTop", (w * 0.15, 0.12, h)), Anchor("DeskTop", (-w * 0.1, 0.16, h)), Anchor("DeskTop", (w * 0.38, 0.17, h)), Anchor("Computer", (w * 0.02, -0.14, h))]
    return Piece(join(parts), movers, anchors, marks={"Lamp": ((-w * 0.3, d * 0.33, h), FRONT_, UP_), "Extra": ((w * 0.3, d * 0.33, h), FRONT_, UP_)}, width=w, depth=d, height=h)


@lru_cache(None)
def tool_board(w=1.6, h=0.9):
    """A perforated panel with hand tools. Its back is at y = 0."""
    parts = [box(w, 0.02, h, "SteelGray", 0.003).move(0, -0.02, -h / 2)]
    y = -0.045

    def spanner(length):
        return (box(length * 0.1, 0.008, length * 0.8, "SteelScratched", 0.002).move(z=length * 0.1) + lathe([(0, 0), (length * 0.1, 0), (length * 0.1, 0.009), (0, 0.009)], "SteelScratched", 18).turn(x=90).move(0, 0.0045, length * 0.94) + lathe([(length * 0.05, 0), (length * 0.09, 0), (length * 0.09, 0.009), (length * 0.05, 0.009)], "SteelScratched", 18).turn(x=90).move(0, 0.0045, length * 0.06))

    x = -w / 2 + 0.12
    for length in (0.3, 0.27, 0.24, 0.21, 0.18):
        parts.append(spanner(length).move(x, y, 0.38 - length))
        x += 0.065
    for i, mat in enumerate(("PlasticRed", "PlasticYellow", "PlasticBlue", "PlasticBlack")):
        parts += [cylinder(0.014, 0.1, mat, bevel=0.004, sides=16).move(x + 0.05 + i * 0.055, y, 0.28), cylinder(0.0035, 0.13, "Chrome", bevel=0, sides=10).move(x + 0.05 + i * 0.055, y, 0.15)]
    hammer = tube([(0, 0, 0), (0, 0, 0.27)], 0.012, "WoodOak", 12, scales=(1.15, 0.8), smooth=False) + box(0.11, 0.026, 0.026, "SteelScratched", 0.005).move(-0.01, 0, 0.262)
    parts += [hammer.move(x + 0.38, y, 0.1), hammer.scale(0.85).move(x + 0.52, y, 0.13)]
    saw = prism([(0, 0), (0.4, 0.035), (0.4, 0.06), (0, 0.13)], 0.0015, "SteelScratched").turn(x=90) + box(0.12, 0.024, 0.13, "WoodOak", 0.012, 3).move(-0.05, 0, 0.0)
    parts += [saw.turn(y=8).move(-w / 2 + 0.2, y + 0.01, -0.12), torus(0.09, 0.012, "Rubber", 36, 8).turn(x=90).move(w / 2 - 0.2, y, -0.05), torus(0.075, 0.009, "PlasticOrange", 36, 8).turn(x=90).move(w / 2 - 0.2, y - 0.012, -0.06)]
    pliers = [tube([(s * 0.012, 0, 0.13), (s * 0.03, 0, 0.07), (s * 0.022, 0, 0)], 0.007, "PlasticRed", 10) for s in (-1, 1)] + [box(0.022, 0.012, 0.06, "SteelScratched", 0.004).move(0, 0, 0.12)]
    parts += [join(pliers).move(0.22 + k * 0.11, y, -0.3) for k in range(3)] + [box(0.22, 0.09, 0.1, "PlasticBlue", 0.006).move(-0.3 + k * 0.24, -0.065, -0.42) for k in range(2)]
    return Piece(join(parts), solid=False, width=w, depth=0.1, height=h)


@lru_cache(None)
def packing_counter(w=2.2, d=0.8, h=0.9):
    parts = [box(w, d, 0.04, "WoodPainted", 0.004, grain="x").move(z=h - 0.04)] + [box(0.05, 0.05, h - 0.04, "SteelGalvanized", 0.002).move(x * (w / 2 - 0.05), y * (d / 2 - 0.05)) for x in (-1, 1) for y in (-1, 1)] + [box(w - 0.06, d - 0.06, 0.02, "WoodPainted", 0.002, grain="x").move(z=0.25)]
    parts += [cylinder(0.09, 0.9, "PaperBrown", bevel=0.002, sides=36).turn(y=90).move(-w / 2 + 0.12, d / 2 - 0.13, h + 0.13)] + [box(0.02, 0.1, 0.24, "SteelGalvanized", 0.002).move(x, d / 2 - 0.13, h) for x in (-w / 2 + 0.1, -w / 2 + 1.04)]
    parts += [carton(0.4, 0.3, 0.3, True).turn(z=12).move(w * 0.33, 0.12, h), carton(0.5, 0.4, 0.3).move(-0.4, 0, 0.27), carton(0.4, 0.3, 0.24).turn(z=5).move(0.3, 0.05, 0.27), box(0.3, 0.22, 0.05, "SteelBlack", 0.008).move(w * 0.05, 0.17, h), box(0.27, 0.2, 0.012, "SteelBrushed", 0.003).move(w * 0.05, 0.17, h + 0.05), box(0.09, 0.02, 0.05, "LampGreen", 0.001).move(w * 0.05, 0.05, h + 0.005)]
    anchors = [Anchor("Counter", (w * 0.1, -0.2, h)), Anchor("Counter", (-w * 0.27, -0.2, h))]
    return Piece(join(parts), anchors=anchors, width=w, depth=d, height=h)


@lru_cache(None)
def steel_cabinet(w=1.05, d=0.5, h=1.95, mat="SteelGray", look=1.12):
    """An office or store cabinet of sheet steel. Behind each door a place stays free."""
    t = 0.012
    parts = [box(t, d - 0.02, h, mat, 0.002).move(x * (w / 2 - t / 2), 0.01) for x in (-1, 1)] + [box(w - 2 * t, d - 0.03, t, mat, 0).move(0, 0.01, z) for z in (0.06, h - t)] + [box(w - 0.02, 0.01, h, mat, 0).move(0, d / 2 - 0.005), box(w - 0.02, d - 0.04, 0.06, mat, 0).move(0, 0.01), box(0.012, d - 0.05, h - 0.08, mat, 0).move(0, 0.015, 0.07)]
    levels = (0.07, 0.42, 0.77, look, look + 0.4)
    rng = _rng(5)
    for z in levels:
        parts.append(box(w - 2 * t, d - 0.05, 0.014, mat, 0.001).move(0, 0.01, z))
        for side in (-1, 1):
            if z == look:
                continue
            row, _ = spines(int(rng.integers(3, 6)), 0.27, 0.29, 0.32, int(rng.integers(100)), "CaseFiles", 12, (0.05, 0.075))
            parts.append(row.scale(1, 1, 0.92).move(side * w / 4 - 0.19, -0.12, z + 0.014))
    movers = {}
    lw, lh = w / 2 - 0.003, h - 0.075
    for side, label in ((-1, "Left"), (1, "Right")):
        leaf = box(lw, 0.018, lh, mat, 0.003).move(lw / 2) + box(lw - 0.08, 0.004, lh - 0.1, mat, 0.002).move(lw / 2, -0.0095, 0.05)
        if side < 0:
            leaf = leaf + lever("Chrome", -1).scale(0.7).move(lw - 0.045, -0.011, lh * 0.52)
        movers[label] = Part(leaf.mirror("x") if side > 0 else leaf, (side * (w / 2 - 0.001), -d / 2 + 0.009, 0.066), "Turn", (0, 0, 1), side * 108.0, "الخزانة", 1.0, "Door")
    anchors = [Anchor("Cabinet", (side * w / 4, 0.012, look + 0.014), cover=label) for side, label in ((-1, "Left"), (1, "Right"))]
    return Piece(join(parts), movers, anchors, width=w, depth=d, height=h)


@lru_cache(None)
def ladder(h=2.4):
    parts = [box(0.03, 0.075, h, "Aluminium", 0.004).move(x * 0.21) for x in (-1, 1)] + [box(0.4, 0.045, 0.028, "Aluminium", 0.003).move(0, 0, 0.28 + i * 0.28) for i in range(int((h - 0.3) / 0.28))] + [box(0.034, 0.08, 0.05, "Rubber", 0.006).move(x * 0.21) for x in (-1, 1)]
    return Piece(join(parts).turn(x=-12), width=0.5, depth=0.6, height=h)


@lru_cache(None)
def extinguisher():
    body = lathe(rounded([(0, 0), (0.075, 0, 0.012), (0.075, 0.42, 0.05), (0.024, 0.47, 0.012), (0.024, 0.5, 0.002), (0, 0.5)], 0.002, 6, closed=False), "LacquerRed", 40)
    parts = [body, box(0.03, 0.09, 0.05, "SteelBlack", 0.006).move(0, -0.02, 0.495), box(0.022, 0.12, 0.01, "SteelBlack", 0.003).turn(x=14).move(0, -0.06, 0.55), lathe([(0.0757, 0.14), (0.0757, 0.3)], "Paper", 40), tube([(0.03, -0.01, 0.52), (0.1, -0.01, 0.5), (0.105, -0.01, 0.3), (0.085, -0.01, 0.12)], 0.011, "Rubber", 10), tube([(0.085, -0.01, 0.13), (0.084, -0.01, 0.03)], 0.018, "PlasticBlack", 14, scales=(0.7, 1.1), smooth=False)]
    return Piece(join(parts), width=0.18, depth=0.18, height=0.58)


@lru_cache(None)
def column(h=6.0, mat="SteelBlue", s=0.24):
    web = [(-s / 2, -s / 2), (s / 2, -s / 2), (s / 2, -s / 2 + 0.016), (0.008, -s / 2 + 0.016), (0.008, s / 2 - 0.016), (s / 2, s / 2 - 0.016), (s / 2, s / 2), (-s / 2, s / 2), (-s / 2, s / 2 - 0.016), (-0.008, s / 2 - 0.016), (-0.008, -s / 2 + 0.016), (-s / 2, -s / 2 + 0.016)]
    foot = box(s + 0.16, s + 0.16, 0.025, mat, 0.002) + join([cylinder(0.014, 0.05, "SteelGalvanized", bevel=0.002, sides=6).move(x * (s / 2 + 0.045), y * (s / 2 + 0.045), 0.02) for x in (-1, 1) for y in (-1, 1)])
    guard = [box(s + 0.1, 0.012, 1.1, "SteelYellow", 0.002).move(0, y * (s / 2 + 0.045), 0.025) for y in (-1, 1)]
    return Piece(prism(web, h - 0.025, mat).move(z=0.025) + foot + join(guard), width=s + 0.16, depth=s + 0.16, height=h)


@lru_cache(None)
def truss(span=12.0, h=0.9, mat="SteelBlue"):
    """A roof girder along x. Its upper edge is at z = 0."""
    parts = [box(span, 0.12, 0.09, mat, 0.003).move(z=-0.09), box(span, 0.12, 0.09, mat, 0.003).move(z=-h)]
    count = int(round(span / 1.2))
    for i in range(count):
        a, b = -span / 2 + i * span / count, -span / 2 + (i + 1) * span / count
        z0, z1 = (-h + 0.06, -0.05) if i % 2 else (-0.05, -h + 0.06)
        parts.append(sweep(rectangle(0.06, 0.06), [(a, 0, z0), (b, 0, z1)], mat, up=(0, 1, 0)))
    return Piece(join(parts), solid=False)


@lru_cache(None)
def high_bay(drop=0.6, lumen=5200, kelvin=4600, angle=112, haze=1.6, flicker=None, hum=False):
    shade = lathe(rounded([(0.05, 0.3), (0.075, 0.28), (0.085, 0.16), (0.24, 0.0), (0.235, 0.0), (0.08, 0.155), (0, 0.16)], 0.004, 3, closed=False), "SteelWorn", 44)
    parts = [shade.move(z=-drop - 0.3), cylinder(0.075, 0.13, "SteelBlack", bevel=0.01, sides=30).move(z=-drop - 0.05), tube([(0, 0, 0), (0, 0, -drop)], 0.005, "SteelScratched", 8, smooth=False), ball(0.06, "LampWhite", 24, 16).scale(1, 1, 1.3).move(z=-drop - 0.26)]
    lamp = Lamp((0, 0, -drop - 0.29), lumen, kelvin, "Spot", (0, 0, -1), size=(0.12, 0), angle=angle, inner=30, range=14, haze=haze, flicker=flicker, hum=hum)
    return Piece(join(parts), lamps=[lamp], solid=False)


@lru_cache(None)
def bulkhead(lumen=420, kelvin=3000):
    """An oval lamp on a wall, behind a wire guard."""
    ring = rectangle(0.22, 0.12, 0.055, 8)
    at = lambda s, y: np.column_stack([np.array(ring) * s, np.full(len(ring), y)])
    body = loft([at(1, 0), at(1, 0.03), at(0.92, 0.034)], "SteelBlack")
    glass = loft([at(0.9, 0.03), at(0.88, 0.055), at(0.7, 0.078), at(0.3, 0.086)], "LampWarm")
    parts = [(body + glass).turn(x=90)] + [tube([(x, -0.03, -0.055), (x, -0.095, -0.03), (x, -0.095, 0.03), (x, -0.03, 0.055)], 0.0025, "SteelScratched", 6) for x in (-0.05, 0.0, 0.05)]
    return Piece(join(parts), lamps=[Lamp((0, -0.13, 0), lumen, kelvin, "Point", size=(0.05, 0), range=6, haze=1.0)], solid=False)


@lru_cache(None)
def duct(length=6.0, r=0.2):
    parts = [cylinder(r, length, "SteelGalvanized", bevel=0, sides=36).turn(y=90).move(-length / 2)] + [torus(r, 0.008, "SteelGalvanized", 36, 6).turn(y=90).move(x) for x in np.arange(-length / 2, length / 2 + 0.01, 1.0)]
    parts += [box(0.5, 0.02, 0.16, "SteelWorn", 0.004).turn(x=35).move(x, -r * 0.86, -r * 0.62) for x in np.arange(-length / 2 + 1, length / 2, 2.0)]
    return Piece(join(parts), solid=False)


@lru_cache(None)
def cable_tray(length=6.0):
    parts = [box(length, 0.2, 0.003, "SteelGalvanized", 0)] + [box(length, 0.003, 0.05, "SteelGalvanized", 0).move(0, y * 0.1) for y in (-1, 1)] + [tube([(-length / 2, y, 0.01), (0, y + 0.01, 0.012), (length / 2, y, 0.01)], r, m, 6) for y, r, m in ((-0.06, 0.009, "Rubber"), (-0.03, 0.007, "PlasticGray"), (0.0, 0.009, "Rubber"), (0.04, 0.012, "PlasticOrange"))]
    return Piece(join(parts), solid=False)


# ---------------------------------------------------------------------------------------------------------------------
# Office
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def partition(w=3.0, h=2.8, door_at=None, frame="SteelBlack", frosted=(0.8, 1.45), panes=3):
    """A glass wall. Its middle is y = 0."""
    f = 0.045
    parts = [box(w, 0.06, f, frame, 0.002).move(z=z) for z in (0, h - f)] + [box(f, 0.06, h - 2 * f, frame, 0.002).move(x, 0, f) for x in np.linspace(-w / 2 + f / 2, w / 2 - f / 2, panes + 1)]
    parts.append(sheet(w - 2 * f, h - 2 * f, "Glass").turn(x=90).move(0, 0, h / 2))
    if frosted:
        parts.append(sheet(w - 2 * f, frosted[1] - frosted[0], "GlassFrosted").turn(x=90).move(0, -0.004, (frosted[0] + frosted[1]) / 2))
    return Piece(join(parts), width=w, depth=0.06, height=h)


@lru_cache(None)
def copier():
    parts = [box(0.62, 0.62, 0.72, "PlasticLight", 0.012, 3).move(z=0.04), box(0.6, 0.6, 0.04, "PlasticBlack", 0), box(0.62, 0.56, 0.1, "PlasticGray", 0.012, 3).move(0, 0.02, 0.92), box(0.6, 0.5, 0.05, "PlasticLight", 0.014, 3).move(0, 0.03, 1.02), box(0.24, 0.13, 0.02, "PlasticBlack", 0.004).turn(x=30).move(0.14, -0.33, 0.95), box(0.14, 0.08, 0.004, "LampBlue", 0.001).turn(x=30).move(0.12, -0.338, 0.968)]
    parts += [box(0.56, 0.012, 0.15, "PlasticGray", 0.004).move(0, -0.313, 0.09 + k * 0.17) for k in range(3)] + [box(0.12, 0.012, 0.02, "PlasticBlack", 0.002).move(0, -0.321, 0.2 + k * 0.17) for k in range(3)] + [box(0.03, 0.4, 0.16, "PlasticLight", 0).move(x * 0.295, 0.08, 0.76) for x in (-1, 1)] + [box(0.42, 0.36, 0.02, "Paper", 0.001).move(0, -0.02, 0.765)]
    return Piece(join(parts), width=0.62, depth=0.66, height=1.08)


@lru_cache(None)
def water_dispenser():
    parts = [box(0.32, 0.32, 0.98, "PlasticWhite", 0.016, 3), box(0.24, 0.05, 0.22, "PlasticGray", 0.008).move(0, -0.142, 0.62), box(0.22, 0.05, 0.012, "PlasticBlack", 0.002).move(0, -0.16, 0.6)]
    parts += [cylinder(0.011, 0.045, m, bevel=0.003, sides=14).turn(x=90).move(x, -0.16, 0.78) for x, m in ((-0.05, "PlasticBlue"), (0.05, "PlasticRed"))]
    line = rounded([(0, 0), (0.05, 0), (0.05, 0.05, 0.01), (0.132, 0.1, 0.03), (0.135, 0.38, 0.03), (0.09, 0.42, 0.02), (0, 0.42)], 0.004, 6, closed=False)
    parts += [lathe(line, "Water", 40).move(z=0.96), lathe([(0.1355, 0.17), (0.1355, 0.18)], "PlasticBlue", 40).move(z=0.96)]
    parts += [cylinder(0.035, 0.24, "PlasticClear", bevel=0.002, sides=24).move(0.2, -0.02, 0.6)]
    return Piece(join(parts), width=0.34, depth=0.34, height=1.38)


@lru_cache(None)
def coffee_machine():
    parts = [box(0.28, 0.36, 0.06, "PlasticBlack", 0.008), box(0.28, 0.16, 0.36, "PlasticBlack", 0.012, 3).move(0, 0.1), box(0.28, 0.36, 0.1, "SteelBrushed", 0.012, 3).move(0, 0, 0.3), box(0.22, 0.2, 0.006, "SteelBrushed", 0.001).move(0, -0.07, 0.06), cylinder(0.02, 0.05, "Chrome", bevel=0.003, sides=20).move(0, -0.09, 0.25), box(0.08, 0.004, 0.03, "LampGreen", 0.001).move(0, -0.181, 0.335)]
    return join(parts)


@lru_cache(None)
def whiteboard(w=1.8, h=1.1, written=True):
    parts = [box(w, 0.02, h, "LacquerWhite", 0.002).move(0, -0.012, -h / 2)] + [box(w + 0.03, 0.028, 0.025, "Aluminium", 0.004).move(0, -0.014, z) for z in (-h / 2 - 0.012, h / 2 - 0.012)] + [box(0.025, 0.028, h, "Aluminium", 0.004).move(x * (w / 2 + 0.002), -0.014, -h / 2) for x in (-1, 1)] + [box(w * 0.5, 0.07, 0.015, "Aluminium", 0.003).move(0, -0.045, -h / 2 - 0.02)]
    parts += [cylinder(0.008, 0.12, m, bevel=0.002, sides=12).turn(y=90).move(-0.25 + i * 0.16, -0.045, -h / 2 + 0.004) for i, m in enumerate(("PlasticRed", "PlasticBlue", "PlasticBlack"))]
    if written:
        parts.append(picture(w * 0.52, h * 0.7, "NoticeBoardPapers").turn(x=90).move(w * 0.18, -0.0225, 0.02))
    return Piece(join(parts), solid=False, width=w, depth=0.06, height=h)


@lru_cache(None)
def filing_cabinet(drawers=4, mat="SteelGray"):
    w, d, each = 0.46, 0.6, 0.31
    h = drawers * each + 0.08
    parts = [box(w, d - 0.02, h, mat, 0.004).move(0, 0.01)]
    for i in range(drawers):
        z = 0.05 + i * each
        parts += [box(w - 0.02, 0.02, each - 0.01, mat, 0.004).move(0, -d / 2 + 0.008, z), pull(0.13, "Chrome").move(0, -d / 2 - 0.002, z + each * 0.62), box(0.09, 0.003, 0.035, "Paper", 0).move(0, -d / 2 - 0.0035, z + each * 0.78)]
    parts.append(cylinder(0.009, 0.006, "Chrome", bevel=0.001, sides=18).turn(x=90).move(w / 2 - 0.05, -d / 2 - 0.002, h - 0.06))
    return Piece(join(parts), width=w, depth=d, height=h)


@lru_cache(None)
def server_rack():
    w, d, h = 0.6, 0.8, 2.0
    rng = _rng(3)
    parts = [box(w, d, h, "SteelBlack", 0.004)] + [box(w - 0.08, 0.006, h - 0.1, "LacquerBlack", 0).move(0, -d / 2 - 0.001, 0.05)]
    z = 0.12
    while z < h - 0.2:
        k = int(rng.integers(1, 4)) * 0.044
        parts.append(box(w - 0.1, 0.02, k - 0.004, "SteelDark", 0.001).move(0, -d / 2 - 0.004, z))
        parts += [box(0.006, 0.003, 0.004, str(rng.choice(["LampGreen", "LampGreen", "LampBlue", "LampRed"])), 0).move(-w / 2 + 0.08 + 0.014 * i, -d / 2 - 0.0155, z + k / 2) for i in range(int(rng.integers(2, 7)))]
        z += k + (0.044 if rng.random() < 0.2 else 0)
    return Piece(join(parts), width=w, depth=d, height=h)


@lru_cache(None)
def meeting_table(w=2.4, d=1.1, h=0.74, top="WoodWalnut", base="SteelBlack"):
    parts = [prism(rectangle(w, d, 0.16, 8), 0.035, top, 0.006, 3, grain="x").move(z=h - 0.035)]
    for x in (-1, 1):
        parts += [box(0.09, d * 0.62, 0.02, base, 0.004).move(x * w * 0.3), box(0.07, 0.3, h - 0.05, base, 0.006).move(x * w * 0.3, 0, 0.015)]
    parts.append(box(w * 0.55, 0.05, 0.06, base, 0.004).move(z=h - 0.12))
    return Piece(join(parts), anchors=[Anchor("SideTable", (x * w * 0.29, y, h)) for x, y in ((-1, -0.12), (0.05, 0.08), (1, -0.1))], width=w, depth=d, height=h)


@lru_cache(None)
def ceiling_grid(w, d, step=0.6, drop=0.0):
    """The rails of a suspended ceiling. The tiles are the ceiling itself."""
    parts = [box(w, 0.024, 0.006, "PlasticWhite", 0).move(0, y, -0.004) for y in np.arange(-math.floor(d / 2 / step) * step, d / 2, step)] + [box(0.024, d, 0.006, "PlasticWhite", 0).move(x, 0, -0.004) for x in np.arange(-math.floor(w / 2 / step) * step, w / 2, step)]
    return Piece(join(parts), solid=False, shadow=False)


# ---------------------------------------------------------------------------------------------------------------------
# Police
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def evidence_wall(w=3.2, h=1.5, seed=2):
    """The big cork board with papers, photographs and red thread. Its back is at y = 0, its middle at z = 0."""
    rng = _rng(seed)
    f = 0.05
    parts = [box(w - 0.02, 0.018, h - 0.02, "PaperBrown", 0).move(0, -0.012, -h / 2 + 0.01)] + [box(w + 0.02, 0.035, f, "WoodOak", 0.005, grain="x").move(0, -0.018, z) for z in (-h / 2 - 0.02, h / 2 - 0.03)] + [box(f, 0.035, h, "WoodOak", 0.005, grain="z").move(x * (w / 2 - 0.015), -0.018, -h / 2) for x in (-1, 1)]
    pins = []
    names = ("PhotoPair", "DocumentPageText", "Note", "DocumentPage", "PhotoPair", "Receipt", "Note", "ContractPage", "PhotoPair", "DocumentPageText", "Note", "PhotoPair")
    sizes = {"PhotoPair": (0.2, 0.14), "DocumentPageText": (0.17, 0.24), "DocumentPage": (0.17, 0.24), "Note": (0.12, 0.09), "Receipt": (0.075, 0.19), "ContractPage": (0.17, 0.24)}
    parts.append(picture(0.92, 0.66, "CityPlan").turn(z=-1).turn(x=90).move(0.05, -0.0225, 0.12))
    for i, name in enumerate(names):
        a, b = sizes[name]
        column, row = i % 6, i // 6
        x = -w / 2 + 0.33 + column * (w - 0.66) / 5 + rng.normal(0, 0.03)
        z = (0.33 - row * 0.7) + rng.normal(0, 0.04)
        if abs(x - 0.05) < 0.6 and z > -0.2:
            z = -0.42 + rng.normal(0, 0.03)
        parts.append(picture(a, b, name).turn(z=rng.normal(0, 5)).turn(x=90).move(x, -0.0235 - 0.0006 * i, z))
        pin = (x, -0.031, z + b / 2 - 0.018)
        pins.append(pin)
        parts.append(cylinder(0.0055, 0.012, str(rng.choice(["PlasticRed", "PlasticRed", "PlasticYellow", "PlasticBlue"])), bevel=0.001, sides=14).turn(x=90).move(pin[0], pin[1] + 0.008, pin[2]))
    hub = (0.12, -0.034, 0.2)
    for i in (0, 2, 5, 7, 8, 10):
        a, b = np.array(pins[i]), np.array(hub)
        points = [a + (b - a) * t - (0, 0, 0.05 * math.sin(math.pi * t) * np.linalg.norm(b - a) * 0.5) for t in np.linspace(0, 1, 7)]
        parts.append(tube(points, 0.0014, "PlasticRed", 5, detail=1, smooth=False))
    parts.append(cylinder(0.0065, 0.014, "PlasticRed", bevel=0.001, sides=14).turn(x=90).move(hub[0], hub[1] + 0.012, hub[2]))
    return Piece(join(parts), solid=False, width=w, depth=0.04, height=h)


@lru_cache(None)
def lockers(count=4, mat="SteelBlue"):
    w, d, h = 0.32, 0.46, 1.85
    parts = [box(w * count, d - 0.01, h, mat, 0.003).move(0, 0.006, 0.05), box(w * count - 0.04, d - 0.08, 0.05, "SteelBlack", 0).move(0, 0.02)]
    for i in range(count):
        x = (i - (count - 1) / 2) * w
        parts.append(box(w - 0.012, 0.012, h - 0.02, mat, 0.004).move(x, -d / 2 + 0.004, 0.06))
        parts += [box(w * 0.5, 0.004, 0.008, "SteelBlack", 0).move(x, -d / 2 - 0.0025, z) for z in (1.62, 1.65, 1.68, 1.71, 0.25, 0.28)]
        parts.append(box(0.022, 0.018, 0.09, "Chrome", 0.004).move(x + w * 0.34, -d / 2 - 0.006, 0.98))
        tag = picture(0.07, 0.045, "LockerNumbers", 0.002)
        single = np.repeat(np.array(tag.names)[tag.mats] == "LockerNumbers", tag.counts)
        tag.uv[single] = tag.uv[single] * 0.25 + ((i % 4) * 0.25, 0.75 - (i // 4) * 0.25)
        parts.append(tag.turn(x=90).move(x, -d / 2 - 0.0022, 1.5))
    return Piece(join(parts), width=w * count, depth=d, height=h + 0.05)


@lru_cache(None)
def pinned(name="CityPlan", w=1.5, h=1.08, frame="Aluminium"):
    """A framed print on the wall. Its back is at y = 0, its middle at z = 0."""
    parts = [picture(w, h, name, 0.01, "PlasticBlack").turn(x=90).move(0, -0.006, 0)] + [box(w + 0.03, 0.022, 0.022, frame, 0.003).move(0, -0.011, z) for z in (-h / 2 - 0.013, h / 2 - 0.009)] + [box(0.022, 0.022, h + 0.02, frame, 0.003).move(x * (w / 2 + 0.004), -0.011, -h / 2 - 0.01) for x in (-1, 1)]
    return Piece(join(parts), solid=False, width=w, depth=0.03, height=h)


@lru_cache(None)
def flag(mat="ClothRed", second="ClothWhite", h=2.2):
    """A flag of no real country on a stand."""
    parts = [lathe(rounded([(0, 0), (0.17, 0, 0.01), (0.16, 0.03, 0.01), (0.04, 0.06, 0.02), (0.022, 0.16, 0.01), (0, 0.16)], 0.004, 5, closed=False), "Brass", 44), cylinder(0.015, h, "WoodWalnut", bevel=0, sides=18), lathe([(0, 0), (0.012, 0), (0.024, 0.03), (0.004, 0.11), (0, 0.112)], "Gold", 18).move(z=h)]
    folds = 5
    n = 41
    for band, (z0, z1, m) in enumerate(((h - 0.06, h - 0.42, mat), (h - 0.42, h - 1.0, second), (h - 1.0, h - 1.42, mat))):
        rows = []
        for k in range(9):
            t = k / 8
            z = z0 + (z1 - z0) * t
            total = (h - 0.06 - z) / 1.36
            u = np.linspace(0, 1, n)
            spread = 0.1 + 0.2 * total
            phase = 2 * np.pi * folds * u + 1.4 * total
            rows.append(np.stack([0.018 + u * spread + 0.012 * np.cos(phase), 0.03 * (0.4 + total) * np.sin(phase), np.full(n, z) - 0.05 * u * (1 + total)], axis=1))
        parts.append(loft(rows, m, closed=False))
    return Piece(join(parts), width=0.4, depth=0.36, height=h + 0.1)


@lru_cache(None)
def bench(w=1.5, seat="WoodOak", metal="SteelBlack"):
    parts = [box(w, 0.09, 0.028, seat, 0.004, grain="x").move(0, y, 0.43) for y in (-0.15, -0.05, 0.05, 0.15)] + [box(0.05, 0.38, 0.03, metal, 0.003).move(x * w * 0.36, 0, 0.4) for x in (-1, 1)] + [box(0.05, 0.05, 0.4, metal, 0.003).move(x * w * 0.36, y) for x in (-1, 1) for y in (-0.15, 0.15)]
    return Piece(join(parts), width=w, depth=0.4, height=0.46)


# ---------------------------------------------------------------------------------------------------------------------
# Interview room
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def interview_table(w=1.35, d=0.78, h=0.745):
    parts = [box(w, d, 0.032, "TableSteel", 0.004, grain="x").move(z=h - 0.032), box(w - 0.08, d - 0.08, 0.05, "SteelBlack", 0.002).move(z=h - 0.08)]
    parts += [box(0.05, 0.05, h - 0.03, "SteelBlack", 0.003).move(x * (w / 2 - 0.06), y * (d / 2 - 0.06)) for x in (-1, 1) for y in (-1, 1)] + [box(0.04, d - 0.16, 0.04, "SteelBlack", 0.003).move(x * (w / 2 - 0.06), 0, 0.16) for x in (-1, 1)] + [box(0.12, 0.12, 0.008, "SteelBlack", 0.001).move(x * (w / 2 - 0.06), y * (d / 2 - 0.06)) for x in (-1, 1) for y in (-1, 1)]
    return Piece(join(parts), width=w, depth=d, height=h)


@lru_cache(None)
def steel_chair(mat="SteelBlack", seat="PlasticGray"):
    """A plain chair. The person looks towards -y."""
    parts = [tube([(x * 0.2, -0.2, 0.01), (x * 0.19, -0.18, 0.44), (x * 0.19, 0.2, 0.44)], 0.0115, mat, 12, smooth=False) for x in (-1, 1)] + [tube([(x * 0.2, 0.24, 0.01), (x * 0.19, 0.19, 0.44), (x * 0.18, 0.26, 0.86)], 0.0115, mat, 12) for x in (-1, 1)]
    parts += [tube([(-0.18, 0.26, 0.86), (0.18, 0.26, 0.86)], 0.0115, mat, 12, smooth=False), tube([(-0.195, 0.22, 0.2), (0.195, 0.22, 0.2)], 0.008, mat, 10, smooth=False), cushion(0.42, 0.42, 0.045, seat, 0.004, 3).move(0, 0, 0.44)]
    back = box(0.36, 0.022, 0.24, seat, 0.008, 3)
    back.points[:, 1] += 0.03 * (1 - (back.points[:, 0] / 0.18) ** 2)
    parts.append(back.turn(x=-9).move(0, 0.225, 0.62))
    return Piece(join(parts), width=0.46, depth=0.5, height=0.88)


@lru_cache(None)
def one_way_mirror(w=2.0, h=1.0):
    parts = [box(w + 0.1, 0.05, 0.05, "SteelBlack", 0.003).move(0, -0.02, z) for z in (-h / 2 - 0.05, h / 2)] + [box(0.05, 0.05, h, "SteelBlack", 0.003).move(x * (w / 2 + 0.025), -0.02, -h / 2) for x in (-1, 1)] + [box(w, 0.012, h, "GlassMirror", 0).move(0, -0.012, -h / 2)]
    return Piece(join(parts), solid=False, width=w + 0.1, depth=0.05, height=h + 0.1)


@lru_cache(None)
def wall_table(w=1.3, d=0.46, h=0.86):
    """A narrow table that is fixed to the wall."""
    parts = [box(w, d, 0.035, "WoodGray", 0.004, grain="x").move(z=h - 0.035)] + [box(0.04, 0.04, h - 0.035, "SteelBlack", 0.003).move(x * (w / 2 - 0.04), -d / 2 + 0.04) for x in (-1, 1)] + [box(w - 0.06, 0.02, 0.08, "SteelBlack", 0.002).move(0, d / 2 - 0.02, h - 0.115)]
    return Piece(join(parts), width=w, depth=d, height=h)


@lru_cache(None)
def recorder():
    parts = [box(0.2, 0.14, 0.045, "PlasticBlack", 0.006), box(0.07, 0.03, 0.002, "LampGreen", 0.0005).move(-0.045, 0.03, 0.0452), cylinder(0.006, 0.004, "LampRed", bevel=0.001, sides=14).move(0.075, 0.045, 0.044)]
    parts += [box(0.022, 0.016, 0.006, "PlasticGray", 0.0015).move(-0.07 + 0.03 * i, -0.035, 0.044) for i in range(5)] + [tube([(0.06, 0.02, 0.045), (0.06, 0.03, 0.12), (0.06, -0.02, 0.17)], 0.003, "Chrome", 8), cylinder(0.008, 0.03, "PlasticBlack", bevel=0.002, sides=16).turn(x=65).move(0.06, -0.018, 0.168)]
    return join(parts)


@lru_cache(None)
def watch_camera():
    """A camera under the ceiling. It looks towards -y and down."""
    body = [box(0.09, 0.2, 0.08, "PlasticWhite", 0.012, 3), cylinder(0.026, 0.02, "LacquerBlack", bevel=0.003, sides=28).turn(x=90).move(0, -0.1, 0.042), cylinder(0.018, 0.024, "GlassSolid", bevel=0.003, sides=24).turn(x=90).move(0, -0.1, 0.042), cylinder(0.003, 0.003, "LampRed", bevel=0, sides=10).turn(x=90).move(0.03, -0.1, 0.066)]
    return Piece(join(body).turn(x=22).move(0, -0.13, -0.17) + tube([(0, 0, 0), (0, -0.02, -0.07), (0, -0.08, -0.1)], 0.012, "PlasticWhite", 10) + cylinder(0.04, 0.012, "PlasticWhite", bevel=0.003, sides=24).move(z=-0.012), solid=False)


@lru_cache(None)
def foam_wall(w=1.2, h=0.9):
    return Piece(box(w, 0.045, h, "Foam", 0.004).move(0, -0.0225, -h / 2), solid=False, width=w, depth=0.045, height=h)


# ---------------------------------------------------------------------------------------------------------------------
# Laboratory
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def lab_bench(w=1.8, d=0.75, h=0.9, sink=False, top="LacquerBlack", front="SteelWhite", knee=False):
    parts = [box(w, d, 0.03, top, 0.004).move(z=h - 0.03)]
    units = max(2, round(w / 0.6))
    each = w / units
    for i in range(units):
        x = -w / 2 + (i + 0.5) * each
        if knee and i == units // 2:
            continue
        parts.append(box(each - 0.002, d - 0.06, h - 0.13, front, 0).move(x, 0.02, 0.1))
        if i % 2:
            parts += [box(each - 0.008, 0.02, h - 0.14, front, 0.003).move(x, -d / 2 + 0.045, 0.102), pull(0.14).turn(y=90).move(x - each * 0.36, -d / 2 + 0.035, h - 0.2)]
        else:
            z = 0.102
            for dh in (0.3, 0.26, 0.2):
                parts += [box(each - 0.008, 0.02, dh - 0.006, front, 0.003).move(x, -d / 2 + 0.045, z), pull(0.14).move(x, -d / 2 + 0.035, z + dh - 0.05)]
                z += dh
        parts.append(box(each - 0.002, d - 0.12, 0.1, "PlasticBlack", 0).move(x, 0.03))
    if sink:
        ring = np.array(rectangle(0.5, 0.38, 0.04, 6)) + (0, -0.03)
        parts[0] = prism([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], 0.03, top, 0.003, holes=[ring]).move(z=h - 0.03)
        at = lambda s, z: np.column_stack([(ring - (0, -0.03)) * s + (0, -0.03), np.full(len(ring), z)])
        parts += [loft([at(0.9, h - 0.21), at(0.97, h - 0.2), at(1.0, h - 0.002)], "SteelBrushed", caps=(True, False)).flipped()]
        parts.append(tube([(0, 0.22, h), (0, 0.22, h + 0.3), (0, 0.16, h + 0.36), (0, 0.06, h + 0.36), (0, 0.02, h + 0.27)], 0.011, "Chrome", 12))
    return Piece(join(parts), width=w, depth=d, height=h)


@lru_cache(None)
def microscope():
    parts = [box(0.17, 0.22, 0.035, "PlasticWhite", 0.01, 3), box(0.06, 0.07, 0.3, "PlasticWhite", 0.012, 3).move(0, 0.08, 0.03), box(0.06, 0.16, 0.05, "PlasticWhite", 0.012, 3).move(0, 0.03, 0.31), box(0.13, 0.12, 0.012, "LacquerBlack", 0.002).move(0, -0.02, 0.135), cylinder(0.022, 0.03, "LampWhite", bevel=0.003, sides=24).move(0, -0.02, 0.035)]
    parts += [cylinder(0.026, 0.02, "PlasticBlack", bevel=0.003, sides=28).move(0, -0.03, 0.29)] + [cylinder(0.009, 0.05, "Chrome", bevel=0.002, sides=18).turn(x=a, y=b).move(x, y, 0.29) for x, y, a, b in ((0, -0.036, 180, 0), (0.016, -0.02, 180, -22), (-0.016, -0.02, 180, 22))]
    parts += [cylinder(0.016, 0.1, "PlasticBlack", bevel=0.003, sides=20).turn(x=48).move(x * 0.032, -0.04, 0.345) for x in (-1, 1)] + [box(0.1, 0.07, 0.05, "PlasticWhite", 0.012, 3).turn(x=20).move(0, -0.03, 0.33)]
    parts += [cylinder(0.02, 0.026, "PlasticBlack", bevel=0.003, sides=26).turn(y=90 * s).move(s * 0.03, 0.07, 0.1) for s in (-1, 1)] + [box(0.076, 0.026, 0.0012, "Glass", 0).move(0, -0.03, 0.1475)]
    return join(parts)


@lru_cache(None)
def comparison_microscope():
    """Two stages under one bridge: for bullets and tool marks."""
    parts = [box(0.62, 0.36, 0.04, "PlasticWhite", 0.01, 3)]
    for x in (-1, 1):
        parts += [box(0.08, 0.09, 0.42, "PlasticWhite", 0.012, 3).move(x * 0.2, 0.11, 0.03), cylinder(0.06, 0.02, "LacquerBlack", bevel=0.003, sides=36).move(x * 0.16, -0.03, 0.2), cylinder(0.02, 0.16, "Chrome", bevel=0.002, sides=20).move(x * 0.16, -0.03, 0.04), cylinder(0.025, 0.09, "PlasticBlack", bevel=0.004, sides=26).move(x * 0.16, -0.03, 0.3), cylinder(0.012, 0.04, "Chrome", bevel=0.002, sides=18).move(x * 0.16, -0.03, 0.262)]
        parts += [tube([(x * 0.27, 0.06, 0.3), (x * 0.3, -0.05, 0.34), (x * 0.22, -0.06, 0.27)], 0.006, "PlasticBlack", 8), cylinder(0.013, 0.02, "LampWhite", bevel=0.002, sides=16).turn(y=-60 * x).move(x * 0.215, -0.06, 0.265)]
    parts += [box(0.46, 0.1, 0.08, "PlasticWhite", 0.014, 3).move(0, -0.01, 0.39), box(0.12, 0.12, 0.09, "PlasticWhite", 0.014, 3).move(0, -0.08, 0.41)] + [cylinder(0.016, 0.09, "PlasticBlack", bevel=0.003, sides=20).turn(x=50).move(s * 0.03, -0.12, 0.47) for s in (-1, 1)]
    return join(parts)


@lru_cache(None)
def centrifuge():
    parts = [box(0.36, 0.42, 0.22, "PlasticWhite", 0.03, 4), lathe(rounded([(0, 0.075), (0.09, 0.07, 0.02), (0.15, 0.03, 0.02), (0.155, 0.0)], 0.004, 5, closed=False)[::-1], "PlasticGray", 48).move(0, 0.03, 0.218), box(0.24, 0.02, 0.1, "LacquerBlack", 0.003).turn(x=18).move(0, -0.205, 0.05), box(0.09, 0.006, 0.035, "LampBlue", 0.001).turn(x=18).move(-0.05, -0.214, 0.09)]
    parts += [cylinder(0.012, 0.01, "PlasticGray", bevel=0.002, sides=18).turn(x=108).move(0.03 + 0.032 * i, -0.209, 0.1) for i in range(3)]
    return join(parts)


@lru_cache(None)
def analyser(w=0.7, label=True):
    """A gas chromatograph with its oven door and a tower for the samples."""
    parts = [box(w, 0.55, 0.5, "PlasticLight", 0.014, 3), box(w * 0.58, 0.02, 0.34, "PlasticGray", 0.01).move(-w * 0.16, -0.28, 0.08), box(w * 0.24, 0.012, 0.2, "LacquerBlack", 0.003).move(w * 0.33, -0.278, 0.24), picture(w * 0.2, 0.12, "LabScreen").turn(x=90).move(w * 0.33, -0.2855, 0.36), cylinder(0.075, 0.09, "PlasticWhite", bevel=0.008, sides=36).move(-w * 0.12, -0.1, 0.5), box(0.12, 0.12, 0.22, "PlasticLight", 0.01, 3).move(w * 0.12, -0.06, 0.5)]
    parts += [tube([(-w * 0.12, 0.05, 0.5), (-w * 0.1, 0.1, 0.64), (w * 0.1, 0.12, 0.62), (w * 0.2, 0.2, 0.5)], 0.003, "Copper", 6)] + [cylinder(0.008, 0.028, "GlassAmber", bevel=0.001, sides=14).move(-w * 0.12 + math.cos(a) * 0.055, -0.1 + math.sin(a) * 0.055, 0.585) for a in np.linspace(0, 5.6, 9)]
    return join(parts)


@lru_cache(None)
def test_tubes():
    parts = [box(0.24, 0.07, 0.006, "PlasticBlue", 0.001).move(z=z) for z in (0.0, 0.035, 0.075)] + [box(0.006, 0.07, 0.08, "PlasticBlue", 0.001).move(x * 0.119) for x in (-1, 1)]
    rng = _rng(2)
    for i in range(8):
        for y in (-0.016, 0.016):
            x = -0.098 + i * 0.028
            parts.append(lathe(rounded([(0, 0.004), (0.0065, 0.008, 0.004), (0.007, 0.115), (0.0078, 0.115), (0.0078, 0.118), (0.006, 0.118)], 0.001, 3, closed=False), "GlassSolid", 14).move(x, y))
            parts.append(lathe([(0, 0.007), (0.0058, 0.011), (0.0058, 0.03 + rng.uniform(0, 0.03)), (0, 0.03 + rng.uniform(0, 0.03))], str(rng.choice(["Tea", "GlassGreen", "Water", "GlassAmber"])), 12).move(x, y))
            parts.append(cylinder(0.0072, 0.012, str(rng.choice(["PlasticRed", "PlasticBlue", "PlasticGreen", "PlasticYellow"])), bevel=0.001, sides=14).move(x, y, 0.112))
    return join(parts)


@lru_cache(None)
def glassware(seed=1):
    """Flasks, a beaker and a measuring cylinder."""
    rng = _rng(seed)
    flask = lathe(rounded([(0, 0), (0.05, 0, 0.008), (0.048, 0.02, 0.01), (0.013, 0.1, 0.012), (0.013, 0.13), (0.016, 0.133)], 0.002, 5, closed=False), "GlassSolid", 36) + lathe([(0, 0.004), (0.046, 0.006), (0.037, 0.042), (0, 0.042)], "Tea" if seed % 2 else "GlassGreen", 30)
    beaker = lathe(rounded([(0, 0), (0.036, 0, 0.006), (0.036, 0.09), (0.039, 0.093)], 0.002, 5, closed=False), "GlassSolid", 32) + lathe([(0, 0.004), (0.034, 0.006), (0.034, 0.04), (0, 0.04)], "Water", 28)
    measure = cylinder(0.034, 0.006, "GlassSolid", bevel=0.001, sides=6) + lathe([(0, 0.006), (0.0145, 0.008), (0.0145, 0.23), (0.018, 0.234)], "GlassSolid", 24)
    return flask.move(-0.09, 0.02) + flask.scale(0.8).move(0.02, 0.07) + beaker.move(0.03, -0.04) + measure.move(0.12, 0.03)


@lru_cache(None)
def fume_hood(w=1.5, d=0.85, h=2.35):
    """A closed work place with an exhaust, half open sash and lamp."""
    base = 0.9
    t = 0.06
    parts = [box(w, d, base - 0.04, "SteelWhite", 0.004), box(w - 0.03, d - 0.04, 0.04, "LacquerBlack", 0.004).move(z=base - 0.04)] + [box(w / 2 - 0.01, 0.018, base - 0.14, "SteelWhite", 0.003).move(x * w / 4, -d / 2 - 0.006, 0.08) for x in (-1, 1)] + [pull(0.14).turn(y=90).move(x * 0.05, -d / 2 - 0.014, 0.72) for x in (-1, 1)]
    parts += [box(t, d, h - base - 0.3, "SteelWhite", 0.004).move(x * (w / 2 - t / 2), 0, base) for x in (-1, 1)] + [box(w, d, 0.3, "SteelWhite", 0.004).move(z=h - 0.3), box(w - 2 * t, 0.02, h - base - 0.3, "SteelWhite", 0).move(0, d / 2 - 0.02, base)]
    parts += [box(w - 2 * t, 0.008, 0.62, "Glass", 0).move(0, -d / 2 + 0.05, base + 0.52), box(w - 2 * t, 0.03, 0.035, "Aluminium", 0.004).move(0, -d / 2 + 0.05, base + 0.49), cylinder(0.16, 0.6, "SteelGalvanized", bevel=0, sides=32).move(0, 0.1, h)]
    parts += [box(w - 2 * t - 0.1, 0.08, 0.02, "LampWhite", 0.002).move(0, 0, h - 0.322), box(0.1, 0.012, 0.16, "LacquerBlack", 0.002).move(w / 2 - 0.09, -d / 2 - 0.004, 1.72)] + [box(0.02, 0.004, 0.012, m, 0.001).move(w / 2 - 0.09, -d / 2 - 0.0115, 1.75 + 0.035 * i) for i, m in enumerate(("LampGreen", "PlasticGray", "LampRed"))]
    parts += [glassware(1).move(-0.3, 0.05, base), test_tubes().move(0.25, 0.1, base), box(0.2, 0.2, 0.07, "PlasticWhite", 0.008, 3).move(0.2, -0.14, base), cylinder(0.075, 0.008, "SteelBrushed", bevel=0.002, sides=36).move(0.2, -0.12, base + 0.07), glassware(2).scale(0.9).move(0.23, -0.1, base + 0.078)]
    return Piece(join(parts), lamps=[Lamp((0, 0, h - 0.34), 900, 4600, "Tube", (0, 0, -1), size=(w - 0.3, 0.03), range=3, shadows=False, haze=0.0)], width=w, depth=d, height=h)


@lru_cache(None)
def lab_fridge(w=0.7, d=0.68, h=1.95):
    t = 0.045
    parts = [box(t, d - 0.06, h, "SteelWhite", 0.004).move(x * (w / 2 - t / 2), 0.03) for x in (-1, 1)] + [box(w, d - 0.06, t, "SteelWhite", 0.004).move(0, 0.03, z) for z in (0.12, h - t)] + [box(w, d - 0.06, 0.12, "SteelWhite", 0.004).move(0, 0.03), box(w - 0.04, 0.03, h - 0.16, "SteelWhite", 0).move(0, d / 2 - 0.02, 0.14)]
    rng = _rng(9)
    for z in np.linspace(0.3, 1.55, 5):
        parts.append(box(w - 2 * t, d - 0.16, 0.006, "GlassSolid", 0).move(0, 0.03, z))
        x = -w / 2 + 0.12
        while x < w / 2 - 0.1:
            kind = rng.random()
            if kind < 0.5:
                parts.append(box(0.13, 0.13, 0.06, str(rng.choice(["PlasticBlue", "PlasticWhite", "PlasticRed"])), 0.004).move(x + 0.03, 0.0, z + 0.006))
                x += 0.17
            else:
                parts += [bottle_(float(rng.uniform(0.1, 0.17)), str(rng.choice(["GlassAmber", "PlasticWhite", "GlassSolid"]))).move(x, -0.02, z + 0.006)]
                x += 0.1
    parts += [box(w, 0.045, 0.07, "SteelWhite", 0.004).move(0, -d / 2 + 0.025, zz) for zz in (0.13, h - 0.07)] + [box(0.06, 0.045, h - 0.27, "SteelWhite", 0.004).move(x * (w / 2 - 0.03), -d / 2 + 0.025, 0.2) for x in (-1, 1)] + [box(w - 0.11, 0.012, h - 0.26, "Glass", 0).move(0, -d / 2 + 0.03, 0.195)]
    parts += [tube([(w / 2 - 0.03, -d / 2, 0.85), (w / 2 - 0.03, -d / 2 - 0.045, 0.85), (w / 2 - 0.03, -d / 2 - 0.045, 1.25), (w / 2 - 0.03, -d / 2, 1.25)], 0.009, "Chrome", 12, smooth=False), box(0.09, 0.004, 0.035, "LampBlue", 0.001).move(0, -d / 2 + 0.001, h - 0.055), box(w - 0.14, 0.02, 0.012, "LampWhite", 0.001).move(0, -d / 2 + 0.07, h - t - 0.014)]
    return Piece(join(parts), lamps=[Lamp((0, -d / 2 + 0.09, h - 0.08), 260, 5200, "Tube", (0, 0.1, -1), size=(w - 0.16, 0.02), range=2, shadows=False, haze=0.0)], width=w, depth=d, height=h)


def bottle_(h, mat):
    r = h * 0.27
    return lathe(rounded([(0, 0), (r, 0, 0.004), (r, h * 0.68, 0.014), (r * 0.5, h * 0.82, 0.006), (r * 0.5, h * 0.88), (0, h * 0.88)], 0.001, 4, closed=False), mat, 24) + cylinder(r * 0.6, h * 0.16, "PlasticBlack", bevel=0.001, sides=20).move(z=h * 0.86) + lathe([(r + 0.0005, h * 0.15), (r + 0.0005, h * 0.52)], "Paper", 24)


@lru_cache(None)
def reagents(count=7, seed=4):
    rng = _rng(seed)
    return join([bottle_(float(rng.uniform(0.13, 0.2)), str(rng.choice(["GlassAmber", "GlassAmber", "GlassSolid", "PlasticWhite"]))).move(i * 0.115 + rng.normal(0, 0.006), rng.normal(0, 0.012)) for i in range(count)])


@lru_cache(None)
def wall_shelf(w=1.6, d=0.26, mat="SteelWhite"):
    """A shelf on two brackets. Its back is at y = 0, its upper side at z = 0."""
    parts = [box(w, d, 0.025, mat, 0.003).move(0, -d / 2, -0.025)] + [box(0.025, d * 0.8, 0.02, "SteelScratched", 0.002).move(x * w * 0.36, -d * 0.4, -0.045) for x in (-1, 1)] + [box(0.025, 0.012, 0.18, "SteelScratched", 0.002).move(x * w * 0.36, -0.006, -0.205) for x in (-1, 1)]
    return Piece(join(parts), solid=False, width=w, depth=d)


@lru_cache(None)
def exam_table(w=0.78, l=2.0, h=0.88):
    """The stainless table of the medical examiner, empty and clean."""
    ring = np.array(rectangle(w, l, 0.05, 6))
    at = lambda s, z: np.column_stack([ring * s, np.full(len(ring), z)])
    basin = loft([at((0.6, 0.86), h - 0.05), at((0.93, 0.965), h - 0.035), at((0.95, 0.98), h), at((1, 1), h), at((1, 1), h - 0.035), at((0.72, 0.9), h - 0.09)][::-1], "SteelBrushed")
    basin.uv = box_uv(basin.points, basin.loops, basin.counts)
    parts = [basin]
    parts += [box(0.34, 0.5, h - 0.1, "SteelBrushed", 0.01).move(0, 0.1), box(0.46, 0.7, 0.05, "SteelBrushed", 0.01).move(0, 0.1), lathe([(0.02, 0), (0.0, 0.002)], "SteelBlack", 20).move(0, -l * 0.36, h - 0.046)]
    parts += [box(w * 0.6, 0.012, 0.03, "SteelBrushed", 0.003).move(0, l / 2 - 0.14, h - 0.035)] + [tube([(0.24, l / 2 - 0.03, h - 0.02), (0.24, l / 2 - 0.02, h + 0.2), (0.24, l / 2 - 0.16, h + 0.24)], 0.01, "Chrome", 12)]
    return Piece(join(parts), width=w, depth=l, height=h)


@lru_cache(None)
def surgical_lamp(drop=0.75, lumen=1500):
    parts = [cylinder(0.09, 0.03, "PlasticWhite", bevel=0.006, sides=32).move(z=-0.03), tube([(0, 0, 0), (0, 0, -drop * 0.45), (0.42, 0, -drop * 0.5), (0.42, 0, -drop + 0.03)], 0.02, "PlasticWhite", 14, smooth=False)]
    parts += [lathe(rounded([(0, 0.08), (0.12, 0.075, 0.02), (0.29, 0.03, 0.02), (0.3, 0.0, 0.005), (0.28, 0.0)], 0.004, 5, closed=False)[::-1], "PlasticWhite", 48).move(0.42, 0, -drop), lathe([(0.28, 0.0), (0, 0.004)], "PlasticLight", 40).move(0.42, 0, -drop)]
    parts += [cylinder(0.045, 0.006, "LampWhite", bevel=0.001, sides=24).move(0.42 + math.cos(a) * r, math.sin(a) * r, -drop - 0.005) for a, r in [(0, 0)] + [(k * math.pi / 3, 0.16) for k in range(6)]]
    parts.append(tube([(0.42, 0, -drop), (0.42, 0, -drop - 0.1)], 0.012, "PlasticGray", 12, smooth=False))
    return Piece(join(parts), lamps=[Lamp((0.42, 0, -drop - 0.03), lumen, 4300, "Spot", (0, 0, -1), size=(0.2, 0), angle=78, inner=45, range=5, haze=1.0)], solid=False)


@lru_cache(None)
def cold_store(columns=2, rows=3):
    """The closed steel doors of the cold room."""
    w, h = 0.78, 0.62
    parts = [box(columns * w + 0.08, 0.1, rows * h + 0.12, "SteelBrushed", 0.004)]
    for i in range(columns):
        for j in range(rows):
            x, z = (i - (columns - 1) / 2) * w, 0.07 + j * h
            parts += [box(w - 0.05, 0.05, h - 0.05, "SteelBrushed", 0.012, 3).move(x, -0.07, z), box(0.05, 0.035, 0.16, "Chrome", 0.008).move(x + w / 2 - 0.1, -0.11, z + h * 0.32), box(0.1, 0.004, 0.06, "Paper", 0).move(x - w / 2 + 0.14, -0.0965, z + h * 0.62)] + [cylinder(0.012, 0.09, "Chrome", bevel=0.002, sides=14).move(x - w / 2 + 0.035, -0.09, z + zz) for zz in (0.08, h - 0.2)]
    return Piece(join(parts), width=columns * w + 0.08, depth=0.2, height=rows * h + 0.12)


@lru_cache(None)
def lab_stool():
    parts = [torus(0.2, 0.01, "Chrome", 40, 8).move(z=0.26), cylinder(0.024, 0.42, "Chrome", bevel=0.002, sides=20).move(z=0.12), cushion(0.36, 0.36, 0.07, "PlasticBlack", 0.012, 4).move(0, 0, 0.55)]
    for i in range(5):
        a = math.radians(i * 72)
        parts += [tube([(0, 0, 0.13), (math.cos(a) * 0.25, math.sin(a) * 0.25, 0.07)], 0.014, "PlasticBlack", 10, smooth=False), cylinder(0.026, 0.02, "Rubber", bevel=0.004, sides=20).turn(y=90).turn(z=i * 72 + 90).move(math.cos(a) * 0.25, math.sin(a) * 0.25, 0.028), tube([(0, 0, 0.26), (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.26)], 0.006, "Chrome", 8, smooth=False)]
    return Piece(join(parts), width=0.52, depth=0.52, height=0.62)


@lru_cache(None)
def drying_cabinet(w=0.8, d=0.55, h=2.0):
    """A glazed cabinet where clothing dries. A red lamp shows that it runs."""
    parts = [box(w, d - 0.04, 0.4, "SteelWhite", 0.004).move(0, 0.02), box(w, d - 0.04, 0.14, "SteelWhite", 0.004).move(0, 0.02, h - 0.14)] + [box(0.03, d - 0.04, h - 0.5, "SteelWhite", 0.002).move(x * (w / 2 - 0.015), 0.02, 0.38) for x in (-1, 1)] + [box(w - 0.04, 0.02, h - 0.5, "SteelWhite", 0).move(0, d / 2 - 0.02, 0.38), box(w - 0.02, 0.014, h - 0.56, "Glass", 0).move(0, -d / 2 + 0.02, 0.41), cylinder(0.01, w - 0.06, "Chrome", bevel=0, sides=14).turn(y=90).move(-w / 2 + 0.03, 0.03, h - 0.24)]
    parts += [box(0.012, 0.004, 0.012, m, 0.001).move(w / 2 - 0.1 - i * 0.03, -d / 2 + 0.0375, h - 0.075) for i, m in enumerate(("LampRed", "LampGreen"))]
    a = np.linspace(0, 2 * np.pi, 49)[:-1]
    rows = []
    for k in range(12):
        t = k / 11
        rows.append(np.stack([np.cos(a) * (0.17 + 0.03 * t) * (1 + 0.05 * np.sin(a * 6 + k)), np.sin(a) * (0.05 + 0.03 * t) * (1 + 0.12 * np.sin(a * 9 + k * 0.5)) + 0.03, np.full(48, h - 0.34 - t * 0.68)], axis=1))
    parts += [loft(rows[::-1], "ClothWhite"), tube([(0, 0.03, h - 0.24), (0, 0.03, h - 0.29), (-0.17, 0.03, h - 0.35)], 0.004, "Chrome", 6), tube([(0, 0.03, h - 0.29), (0.17, 0.03, h - 0.35)], 0.004, "Chrome", 6)]
    return Piece(join(parts), width=w, depth=d, height=h)


# ---------------------------------------------------------------------------------------------------------------------
# Prosecutor
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def scales_of_justice(metal="Brass"):
    parts = [cylinder(0.07, 0.022, "MarbleDark", bevel=0.004, sides=40), lathe(rounded([(0, 0.022), (0.045, 0.022, 0.006), (0.012, 0.06, 0.01), (0.008, 0.3), (0.015, 0.31, 0.004), (0.006, 0.34, 0.004), (0, 0.345)], 0.002, 5, closed=False), metal, 28), tube([(-0.14, 0, 0.3), (-0.07, 0, 0.325), (0, 0, 0.315), (0.07, 0, 0.325), (0.14, 0, 0.3)], 0.005, metal, 10)]
    for x, dz in ((-0.14, 0.0), (0.14, 0.0)):
        parts += [tube([(x, 0, 0.298), (x + math.cos(a) * 0.042, math.sin(a) * 0.042, 0.142)], 0.0008, metal, 5, smooth=False) for a in (0.5, 2.6, 4.7)] + [lathe([(0, 0.128), (0.03, 0.131), (0.045, 0.142), (0.0435, 0.142), (0.029, 0.133), (0, 0.13)], metal, 30).move(x)]
    return join(parts)


@lru_cache(None)
def name_plate():
    """A wedge with an engraved plate that looks towards -y."""
    wedge = prism([(-0.03, 0), (0.03, 0), (0.004, 0.055), (-0.004, 0.055)], 0.26, "Brass", 0.001)
    wedge = wedge.move(z=-0.13).turn(x=90).turn(z=90)
    return wedge + picture(0.22, 0.036, "AwardPlate").turn(x=64.7).move(0, -0.0176, 0.0275)


# ---------------------------------------------------------------------------------------------------------------------
# Street
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def house(w=14.0, d=10.0, h=18.0, seed=1):
    """A block of flats across the street. Its windows light up at night."""
    rng = _rng(seed)
    tile_w, tile_h = 9.6, 9.6
    parts = []
    for x0, y0, x1, y1 in ((-w / 2, -d / 2, w / 2, -d / 2), (w / 2, -d / 2, w / 2, d / 2), (w / 2, d / 2, -w / 2, d / 2), (-w / 2, d / 2, -w / 2, -d / 2)):
        length = math.hypot(x1 - x0, y1 - y0)
        off = rng.integers(4) / 4
        parts.append(Shape([(x0, y0, 0), (x1, y1, 0), (x1, y1, h), (x0, y0, h)], [0, 1, 2, 3], [4], [(off, 0), (off + length / tile_w, 0), (off + length / tile_w, h / tile_h), (off, h / tile_h)], [0], ["Facade"]))
    parts += [box(w + 0.3, d + 0.3, 0.5, "ConcreteWall", 0).move(z=h), box(w * 0.3, d * 0.4, 2.4, "ConcreteWall", 0).move(w * 0.15, 0, h + 0.5)]
    return Piece(join(parts), solid=False)


@lru_cache(None)
def street_lamp(h=6.0, lumen=5200):
    parts = [cylinder(0.09, 0.8, "SteelBlack", top=0.075, bevel=0.004, sides=24), tube([(0, 0, 0.8), (0, 0, h - 0.5), (0, -0.35, h), (0, -1.1, h + 0.05)], 0.045, "SteelBlack", 14), box(0.24, 0.6, 0.09, "SteelBlack", 0.02, 3).move(0, -1.3, h), box(0.17, 0.45, 0.01, "LampWarm", 0.002).move(0, -1.32, h - 0.008)]
    lamp = Lamp((0, -1.32, h - 0.05), lumen, 2400, "Spot", (0, 0.05, -1), size=(0.1, 0), angle=128, inner=20, range=16, haze=2.2, evening=True)
    return Piece(join(parts), lamps=[lamp], solid=False)


@lru_cache(None)
def bollard():
    return Piece(cylinder(0.07, 0.9, "SteelBlack", bevel=0.012, sides=24, segments=3) + lathe([(0.0706, 0.74), (0.0706, 0.8)], "PlasticWhite", 24), width=0.14, depth=0.14, height=0.9)
