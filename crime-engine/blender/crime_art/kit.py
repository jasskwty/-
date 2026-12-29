"""Furniture, doors, windows and lamps for homes and offices.

Pieces stand around the origin, their front looks towards -y. Every function is cached, so the same piece in two rooms or
two corners is one mesh.
"""

import math
from functools import lru_cache

import bpy  # noqa: F401  mathutils only exists once Blender has been loaded.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from .mesh import (Shape, ball, box, circle, curve, cylinder, join, lathe, loft, picture, pipe, prism, rectangle, rounded, sheet, subdivided, sweep, torus, tube)
from .stage import Anchor, Lamp, Part, Piece
from .textures.noise import smooth, spectral

WALL_UP, WALL_DOWN = (0.0, -1.0, 0.0), (0.0, 0.0, -1.0)


def on_top(shape, x, y, reach=0.05):
    """The highest place of a soft surface around a spot, seen from above."""
    points = [Vector(p) for p in shape.points]
    faces, start = [], 0
    for count in shape.counts:
        faces.append(tuple(int(i) for i in shape.loops[start:start + count]))
        start += count
    tree = BVHTree.FromPolygons(points, faces)
    found = [tree.ray_cast(Vector((x + dx * reach, y + dy * reach, 5.0)), Vector((0, 0, -1)))[0] for dx in (-1, 0, 1) for dy in (-1, 0, 1)]
    return (x, y, max(p.z for p in found if p is not None) + 0.0005)


def _rng(seed):
    return np.random.default_rng(seed)


# ---------------------------------------------------------------------------------------------------------------------
# Building blocks
# ---------------------------------------------------------------------------------------------------------------------

def extrude(profile, length, mat):
    """A profile of (out of the wall, height) points, drawn along x."""
    ring = np.array([(-p[0], p[1]) for p in profile], dtype=float)
    after = np.roll(ring, -1, 0)
    if np.sum(ring[:, 0] * after[:, 1] - after[:, 0] * ring[:, 1]) < 0:
        ring = ring[::-1]
    rings = [np.column_stack([np.full(len(ring), x), ring]) for x in (0.0, length)]
    return loft(rings, mat)


def moulding(profile, length):
    mat, points = profile
    return extrude(points, length, mat)


def skirt(mat="WoodPainted", h=0.12, t=0.016):
    return mat, [(0, 0), (t, 0), (t, h * 0.72), (t * 0.65, h * 0.82), (t * 0.5, h), (0, h)]


def crown(mat="PlasterCeiling", s=0.12):
    return mat, [(0, -s), (s * 0.12, -s), (s * 0.18, -s * 0.8), (s * 0.45, -s * 0.52), (s * 0.78, -s * 0.24), (s * 0.84, -s * 0.12), (s, -s * 0.1), (s, 0), (0, 0)]


def legs(w, d, h, mat, r=0.018, inset=0.05, taper=0.7):
    leg = cylinder(r * taper, h, mat, top=r, bevel=0.001, sides=14)
    return [leg.move(sx * (w / 2 - inset), sy * (d / 2 - inset)) for sx in (-1, 1) for sy in (-1, 1)]


def knob(mat="Brass", r=0.012):
    return lathe(rounded([(0, 0), (r * 0.55, 0), (r * 0.45, r * 0.8), (r, r * 1.3), (r * 0.8, r * 2.1), (0, r * 2.2)], r * 0.2, 3, closed=False), mat, 20).turn(x=90)


def pull(length=0.12, mat="SteelBrushed", out=0.028):
    return tube([(-length / 2, 0, 0), (-length / 2, -out, 0), (length / 2, -out, 0), (length / 2, 0, 0)], 0.0045, mat, 8, smooth=False)


def spines(count, depth, low, high, seed, name="Books", tiles=16, thick=(0.018, 0.045), gap=0.0):
    """A row of books or folders. Their backs come from one picture, one stripe per book."""
    rng = _rng(seed)
    points, loops, uv, mats = [], [], [], []
    x = 0.0
    for _ in range(count):
        t, h, d = rng.uniform(*thick), rng.uniform(low, high), depth * rng.uniform(0.86, 1.0)
        tile = int(rng.integers(tiles)) / tiles
        a, b = tile + 0.004, tile + 1 / tiles - 0.004
        front = rng.uniform(0, 0.012)
        base = len(points)
        points += [(x, front, 0), (x + t, front, 0), (x + t, front, h), (x, front, h), (x, front + d, 0), (x + t, front + d, 0), (x + t, front + d, h), (x, front + d, h)]
        m = (a + b) / 2
        for face, where, mat in (((0, 1, 2, 3), ((a, 0), (b, 0), (b, 1), (a, 1)), 0), ((1, 5, 6, 2), ((m, 0.05), (m + 0.002, 0.05), (m + 0.002, 0.09), (m, 0.09)), 0),
                                 ((4, 0, 3, 7), ((m, 0.05), (m + 0.002, 0.05), (m + 0.002, 0.09), (m, 0.09)), 0), ((3, 2, 6, 7), ((0, 0), (t, 0), (t, d), (0, d)), 1)):
            loops += [base + i for i in face]
            uv += where
            mats.append(mat)
        x += t + gap + (0.001 if rng.random() < 0.9 else 0.004)
    return Shape(points, loops, [4] * len(mats), uv, mats, [name, "Paper"]), x


def books(width, depth, height, seed, name="Books", tiles=16, thick=(0.018, 0.045)):
    """Books that fill a width, with the last one leaning."""
    count = max(1, int(width / (sum(thick) / 2 + 0.0015)) - 1)
    while count > 1:
        row, used = spines(count, depth, height * 0.72, height * 0.96, seed, name, tiles, thick)
        if used <= width:
            break
        count -= 1
    if count == 1:
        row, used = spines(1, depth, height * 0.72, height * 0.96, seed, name, tiles, thick)
    if width - used > 0.075:
        last, _ = spines(1, depth, height * 0.72, height * 0.8, seed + 7, name, tiles, thick)
        row = row + last.turn(y=-9).move(used + 0.004, 0, 0.0055)
    return row


@lru_cache(None)
def paper_stack(seed=1, count=5, x=0.21, y=0.297, text="DocumentPageText"):
    rng = _rng(seed)
    parts = [box(x, y, 0.006 * count, "Paper", 0.0006).turn(z=rng.normal(0, 1.5))]
    for i in range(3):
        parts.append(picture(x, y, text).turn(z=rng.normal(0, 4)).move(rng.normal(0, 0.006), rng.normal(0, 0.006), 0.006 * count + 0.0006 + i * 0.0005))
    return join(parts)


@lru_cache(None)
def folder_stack(seed=1, count=5):
    rng = _rng(seed)
    parts, z = [], 0.0
    for _ in range(count):
        t = rng.uniform(0.006, 0.018)
        mat = str(rng.choice(["PaperBrown", "PaperBlue", "PaperGreen", "PaperYellow", "PaperBrown"]))
        parts.append((box(0.24, 0.32, t, mat, 0.001) + box(0.225, 0.316, t * 0.7, "Paper", 0.0005).move(0.0, -0.004, t * 0.15)).turn(z=rng.normal(0, 5)).move(rng.normal(0, 0.008), rng.normal(0, 0.008), z))
        z += t + 0.0005
    return join(parts)


@lru_cache(None)
def pen_cup(mat="LeatherBlack"):
    cup = pipe(0.038, 0.034, 0.1, mat, 0.001, 28) + cylinder(0.034, 0.004, mat, bevel=0, sides=28)
    rng = _rng(4)
    pens = [cylinder(0.0038, 0.15, str(rng.choice(["PlasticBlue", "PlasticBlack", "PlasticRed", "WoodPine"])), bevel=0.0008, sides=10).turn(rng.normal(0, 8), rng.normal(0, 8)).move(*rng.normal(0, 0.012, 2), 0.006) for _ in range(6)]
    return join([cup] + pens)


@lru_cache(None)
def mug(mat="PorcelainBlue"):
    line = rounded([(0, 0), (0.038, 0, 0.004), (0.04, 0.09, 0.001), (0.0365, 0.09, 0.001), (0.0345, 0.008, 0.004), (0, 0.007)], 0.001, 4, closed=False)
    handle = sweep(circle(0.0045, 10) * (1.4, 0.8), curve([(0.037, 0, 0.074), (0.058, 0, 0.074), (0.064, 0, 0.045), (0.054, 0, 0.02), (0.037, 0, 0.018)], 6), mat)
    return lathe(line, mat, 40) + handle + lathe([(0, 0.07), (0.0355, 0.07)], "Coffee", 32)


@lru_cache(None)
def desk_phone():
    body = box(0.17, 0.2, 0.035, "PlasticBlack", 0.008, 3).turn(x=7).move(z=0.012)
    receiver = join([box(0.048, 0.2, 0.022, "PlasticBlack", 0.009, 3), box(0.05, 0.05, 0.026, "PlasticBlack", 0.009, 3).move(0, -0.076, -0.006), box(0.05, 0.05, 0.026, "PlasticBlack", 0.009, 3).move(0, 0.076, -0.006)]).move(-0.055, 0, 0.056)
    keys = [box(0.015, 0.012, 0.004, "PlasticGray", 0.001).move(0.02 + 0.021 * i, -0.06 + 0.019 * j, 0.041 + 0.0023 * j) for i in range(3) for j in range(4)]
    screen = box(0.07, 0.03, 0.002, "LacquerBlack", 0.0005).turn(x=7).move(0.04, 0.055, 0.0535)
    return join([body, receiver, screen] + keys)


@lru_cache(None)
def monitor(screen="DeskScreen", w=0.56, h=0.33):
    panel = box(w, 0.022, h, "PlasticBlack", 0.004).move(0, 0.0, 0.13)
    face = picture(w - 0.014, h - 0.014, screen).turn(x=90).move(0, -0.0115, 0.13 + h / 2)
    neck = box(0.05, 0.018, 0.17, "PlasticBlack", 0.004).move(0, 0.022, 0.0)
    foot = prism(rectangle(0.22, 0.17, 0.03), 0.01, "PlasticBlack", 0.003)
    return join([panel, face, neck, foot])


@lru_cache(None)
def keyboard():
    base = box(0.435, 0.135, 0.016, "PlasticBlack", 0.004)
    return base + picture(0.42, 0.122, "Keyboard").move(0, 0, 0.0163) + ball(0.03, "PlasticBlack", 20, 12).scale(1, 1.7, 0.62).move(0.29, -0.01, 0)


@lru_cache(None)
def computer_tower():
    return box(0.18, 0.42, 0.4, "PlasticBlack", 0.006) + box(0.15, 0.004, 0.02, "SteelDark", 0.001).move(0, -0.211, 0.33) + cylinder(0.008, 0.004, "LampBlue", bevel=0.001, sides=16).turn(x=90).move(0.06, -0.21, 0.37)


@lru_cache(None)
def vase(mat="PorcelainBlue", h=0.3):
    line = curve([(r * h, z * h, 0) for r, z in ((0, 0), (0.2, 0.0), (0.34, 0.22), (0.36, 0.42), (0.2, 0.74), (0.13, 0.86), (0.17, 1.0))], 6)[:, :2]
    line[:, 0] = np.maximum(line[:, 0], 0)
    line[0] = (0, 0)
    inner = [(max(r - 0.012, 0.001), z) for r, z in line[::-1][:18]]
    return lathe(list(map(tuple, line)) + inner, mat, 44)


@lru_cache(None)
def plant(h=1.35, seed=3, pot="PorcelainBlue"):
    """A tall pot plant with long arched leaves."""
    rng = _rng(seed)
    pot_ = lathe(rounded([(0, 0), (0.13, 0, 0.01), (0.18, 0.3, 0.004), (0.165, 0.3, 0.004), (0.155, 0.26), (0, 0.255)], 0.002, 4, closed=False), pot, 40)
    earth = lathe([(0, 0.262), (0.158, 0.26)], "Coffee", 24)
    parts = [pot_, earth]
    for i in range(26):
        a = i * 2.4 + rng.normal(0, 0.2)
        reach = rng.uniform(0.25, 0.55) * h * 0.72
        top = 0.26 + rng.uniform(0.45, 1.0) * (h - 0.3)
        start = np.array((math.cos(a) * 0.03, math.sin(a) * 0.03, 0.25))
        line = curve([start, start + (math.cos(a) * reach * 0.22, math.sin(a) * reach * 0.22, (top - 0.25) * 0.62), start + (math.cos(a) * reach * 0.62, math.sin(a) * reach * 0.62, top - 0.25),
                      start + (math.cos(a) * reach, math.sin(a) * reach, (top - 0.25) * rng.uniform(0.62, 0.85))], 5)
        t = np.linspace(0, 1, len(line))
        width = 0.034 * np.sin(np.clip(t * 1.05 + 0.02, 0, 1) * np.pi) ** 0.6 * h / 1.35 + 0.0015
        side = np.array((-math.sin(a), math.cos(a), 0))
        rows = np.stack([line - side * width[:, None] + (0, 0, 0.006), line, line + side * width[:, None] + (0, 0, 0.006)], axis=1)
        leaf = loft(rows, "Leaf", closed=False)
        parts.append(leaf)
    return Piece(join(parts), width=0.4, depth=0.4, height=h)


# ---------------------------------------------------------------------------------------------------------------------
# Desks and tables
# ---------------------------------------------------------------------------------------------------------------------

def drawer_box(w, d, h, front, handle, inner="WoodOak", face_h=None, face_w=None):
    """The origin is the middle of the front, at the bottom. The box goes back along +y."""
    face_h, face_w = face_h or h, face_w or w
    t = 0.012
    body = [box(w - 0.02, d, 0.008, inner, 0, grain="x").move(0, d / 2, 0.01)]
    for x in (-1, 1):
        body.append(box(t, d, h - 0.03, inner, 0.001, grain="y").move(x * (w / 2 - 0.016), d / 2, 0.01))
    body.append(box(w - 0.03, t, h - 0.03, inner, 0.001, grain="x").move(0, d - t / 2, 0.01))
    body.append(box(face_w, 0.02, face_h, front, 0.003, grain="x").move(0, -0.002, -(face_h - h) / 2))
    body.append(handle.move(0, -0.012, h / 2))
    return join(body)


@lru_cache(None)
def desk(w=1.9, d=0.9, h=0.76, wood="WoodWalnut", pad="LeatherGreen", metal="Brass"):
    """A heavy desk with two pedestals. The chair stands at the front, visitors at the back."""
    top_z = h - 0.045
    parts = [box(w, d, 0.045, wood, 0.008, 3, grain="x").move(z=top_z), box(w - 0.06, d - 0.06, 0.02, wood, 0.004).move(z=top_z - 0.02)]
    if pad:
        parts.append(box(w * 0.4, d * 0.56, 0.004, pad, 0.002).move(0, -0.08, h - 0.001))
    pw, pd = 0.46, d - 0.1
    foot = 0.07
    ph = top_z - 0.02
    movers = {}
    rows = [(0.17, 0.5), (0.17, 0.0), (0.24, 0.0)]
    for side, label in ((1, "Right"), (-1, "Left")):
        cx = side * (w / 2 - 0.05 - pw / 2)
        parts += [box(pw + 0.02, pd + 0.02, foot, wood, 0.004, grain="x").move(cx, 0), box(pw, pd, 0.02, wood, 0, grain="x").move(cx, 0, foot)]
        for x in (-1, 1):
            parts.append(box(0.022, pd, ph - foot, wood, 0.002, grain="z").move(cx + x * (pw / 2 - 0.011), 0, foot))
        parts.append(box(pw - 0.04, 0.02, ph - foot, wood, 0.0, grain="x").move(cx, pd / 2 - 0.011, foot))
        z = ph - 0.012
        for i, (dh, _) in enumerate(rows):
            z -= dh
            slide = drawer_box(pw - 0.05, pd - 0.08, dh - 0.016, wood, join([knob(metal).move(x * 0.09) for x in (-1, 1)]))
            if i == 0:
                movers[label] = Part(slide, (cx, -pd / 2 + 0.006, z + 0.008), "Slide", (0, -1, 0), 0.4, "الدرج")
            else:
                parts.append(slide.move(cx, -pd / 2 + 0.006, z + 0.008))
            parts.append(box(pw - 0.044, 0.03, 0.012, wood, 0.0, grain="x").move(cx, -pd / 2 + 0.03, z - 0.004))
    parts.append(box(w - 2 * pw - 0.08, 0.022, h * 0.62, wood, 0.002, grain="x").move(0, pd / 2 - 0.03, h * 0.31))
    dz = ph - 0.012 - 0.17 + 0.008 + 0.0185
    row = min(0.21, d / 2 - 0.185)
    front = -pd / 2
    anchors = [Anchor("Drawer", (w / 2 - 0.05 - pw / 2, front + 0.2, dz), part="Right", cover="Right"), Anchor("Drawer", (-(w / 2 - 0.05 - pw / 2), front + 0.2, dz), part="Left", cover="Left"),
               Anchor("DeskTop", (w * 0.33, -row, h)), Anchor("DeskTop", (-w * 0.335, -row, h)), Anchor("DeskTop", (-w * 0.34, row, h)), Anchor("DeskTop", (w * 0.34, row, h)),
               Anchor("Computer", (0, 0.02, h + 0.003))]
    marks = {"Lamp": ((-w * 0.14, d * 0.36, h), FRONT_, UP_), "Extra": ((w * 0.13, d * 0.36, h), FRONT_, UP_)}
    return Piece(join(parts), movers, anchors, marks=marks, width=w, depth=d, height=h)


UP_, FRONT_ = (0.0, 0.0, 1.0), (0.0, -1.0, 0.0)


@lru_cache(None)
def office_desk(w=1.6, d=0.8, h=0.74, top="WoodOak", frame="SteelWhite", front="PlasticWhite"):
    """A modern desk: a thin top on a metal frame with a rolling drawer unit on each side."""
    parts = [box(w, d, 0.028, top, 0.004, grain="x").move(z=h - 0.028)]
    for x in (-1, 1):
        for y in (-1, 1):
            parts.append(box(0.05, 0.05, h - 0.028, frame, 0.004).move(x * (w / 2 - 0.04), y * (d / 2 - 0.04)))
        parts.append(box(0.045, d - 0.12, 0.045, frame, 0.004).move(x * (w / 2 - 0.04), 0, h - 0.075))
    parts.append(box(w - 0.12, 0.02, 0.3, frame, 0.002).move(0, d / 2 - 0.05, h - 0.36))
    movers, anchors = {}, []
    uw, ud, uh = 0.43, d - 0.12, 0.56
    for side, label in ((1, "Right"), (-1, "Left")):
        cx = side * (w / 2 - 0.09 - uw / 2)
        z0 = 0.06
        parts += [box(uw, ud, 0.018, front, 0.002).move(cx, -0.04, z0), box(uw, ud, 0.018, front, 0.002).move(cx, -0.04, z0 + uh - 0.018), box(uw - 0.02, 0.016, uh, front, 0).move(cx, -0.04 + ud / 2 - 0.01, z0)]
        for x in (-1, 1):
            parts.append(box(0.016, ud, uh, front, 0.002).move(cx + x * (uw / 2 - 0.008), -0.04, z0))
            for y in (-1, 1):
                parts.append(cylinder(0.024, 0.02, "Rubber", bevel=0.004, sides=20).turn(y=90).move(cx + x * (uw / 2 - 0.05) - 0.01, -0.04 + y * (ud / 2 - 0.05), 0.026))
        z = z0 + uh - 0.02
        for i, dh in enumerate((0.16, 0.16, 0.2)):
            z -= dh
            slide = drawer_box(uw - 0.036, ud - 0.06, dh - 0.01, front, pull(0.13), "SteelWhite", face_w=uw - 0.004)
            pivot = (cx, -0.04 - ud / 2 + 0.002, z + 0.004)
            if i == 0:
                movers[label] = Part(slide, pivot, "Slide", (0, -1, 0), 0.38, "الدرج")
                anchors.append(Anchor("Drawer", (cx, -0.04 - ud / 2 + 0.19, z + 0.0225), part=label, cover=label))
            else:
                parts.append(slide.move(*pivot))
    row = min(0.19, d / 2 - 0.185)
    anchors += [Anchor("DeskTop", (x * w * 0.335, y * row, h)) for x, y in ((1, -1), (-1, -1), (-1, 1), (1, 1))] + [Anchor("Computer", (0, 0.0, h))]
    marks = {"Lamp": ((-w * 0.13, d * 0.34, h), FRONT_, UP_), "Extra": ((w * 0.14, d * 0.36, h), FRONT_, UP_)}
    return Piece(join(parts), movers, anchors, marks=marks, width=w, depth=d, height=h)


@lru_cache(None)
def coffee_table(w=1.2, d=0.64, h=0.42, wood="WoodWalnut", glass=False, slots=3):
    if glass:
        parts = [prism(rectangle(w, d, 0.03), 0.012, "GlassSolid", 0.003).move(z=h - 0.012), box(w * 0.86, d * 0.78, 0.018, wood, 0.003, grain="x").move(z=h * 0.36)]
        parts += [box(0.026, 0.026, h - 0.012, "SteelBlack", 0.002).move(x * (w / 2 - 0.08), y * (d / 2 - 0.07)) for x in (-1, 1) for y in (-1, 1)]
    else:
        parts = [prism(rectangle(w, d, 0.04), 0.032, wood, 0.008, 3, grain="x").move(z=h - 0.032), box(w - 0.18, d - 0.16, 0.05, wood, 0.003, grain="x").move(z=h - 0.082)]
        parts += [box(0.045, 0.045, h - 0.03, wood, 0.004, grain="z").move(x * (w / 2 - 0.09), y * (d / 2 - 0.08)) for x in (-1, 1) for y in (-1, 1)]
    anchors = [Anchor("SideTable", (x, y, h)) for x, y in ((-w * 0.3, -0.02), (w * 0.03, 0.04), (w * 0.33, -0.05))[:slots]]
    return Piece(join(parts), anchors=anchors, width=w, depth=d, height=h)


@lru_cache(None)
def side_table(r=0.25, h=0.55, wood="WoodWalnut", metal="Brass"):
    parts = [cylinder(r, 0.025, wood, bevel=0.008, sides=48, segments=3).move(z=h - 0.025), cylinder(0.018, h - 0.04, metal, bevel=0, sides=20).move(z=0.018), cylinder(r * 0.72, 0.018, metal, bevel=0.004, sides=40)]
    return Piece(join(parts), anchors=[Anchor("SideTable", (0, 0, h))], width=2 * r, depth=2 * r, height=h)


@lru_cache(None)
def dining_table(w=1.4, d=0.82, h=0.75, wood="WoodOak"):
    parts = [box(w, d, 0.034, wood, 0.006, 3, grain="x").move(z=h - 0.034)]
    parts += [box(w - 0.2, 0.022, 0.08, wood, 0.002, grain="x").move(0, y * (d / 2 - 0.07), h - 0.114) for y in (-1, 1)] + [box(0.022, d - 0.16, 0.08, wood, 0.002, grain="y").move(x * (w / 2 - 0.09), 0, h - 0.114) for x in (-1, 1)]
    parts += [box(0.06, 0.06, h - 0.034, wood, 0.005, grain="z").move(x * (w / 2 - 0.07), y * (d / 2 - 0.07)) for x in (-1, 1) for y in (-1, 1)]
    return Piece(join(parts), width=w, depth=d, height=h)


# ---------------------------------------------------------------------------------------------------------------------
# Seats
# ---------------------------------------------------------------------------------------------------------------------

def cushion(x, y, z, mat, puff=0.02, seed=1, segments=14):
    """A soft block: rounded, and swollen in the middle of its faces."""
    shape = subdivided(box(x, y, z, mat, min(x, y, z) * 0.28, 3), 2, simple=True)
    p = shape.points
    c = np.array((0, 0, z / 2))
    n = (p - c) / (np.array((x, y, z)) / 2)
    for axis, a, b in ((0, 1, 2), (1, 0, 2), (2, 0, 1)):
        bulge = (1 - np.clip(np.abs(n[:, a]), 0, 1) ** 2.4) * (1 - np.clip(np.abs(n[:, b]), 0, 1) ** 2.4)
        p[:, axis] += np.sign(n[:, axis]) * np.abs(n[:, axis]) ** 3 * bulge * puff
    dents = np.sin(p[:, 0] * 23 + seed) * np.sin(p[:, 1] * 19 + seed * 2) * np.sin(p[:, 2] * 27 + seed)
    p += (p - c) * dents[:, None] * 0.018
    return shape


@lru_cache(None)
def sofa(w=2.1, d=0.92, mat="SofaGray", feet="WoodBlack", seats=3, pillows=("CushionMustard", "CushionTeal")):
    arm, clear = 0.2, 0.165
    inner = w - 2 * arm
    parts = [box(w - 0.02, d - 0.05, 0.14, mat, 0.03, 3).move(0, 0.01, clear)]
    parts += [leg for leg in legs(w - 0.04, d - 0.06, clear + 0.01, feet, 0.022, 0.07)]
    for x in (-1, 1):
        parts.append(cushion(arm, d - 0.04, 0.47, mat, 0.008, 3 + x).move(x * (w / 2 - arm / 2), 0, clear + 0.02))
    parts.append(cushion(w - 0.06, 0.2, 0.68, mat, 0.008, 9).move(0, d / 2 - 0.11, clear + 0.02))
    each = inner / seats
    for i in range(seats):
        x = -inner / 2 + each * (i + 0.5)
        parts.append(cushion(each - 0.006, d - 0.24, 0.17, mat, 0.022, 11 + i).move(x, -0.09, clear + 0.125))
        parts.append(cushion(each - 0.012, 0.19, 0.44, mat, 0.03, 21 + i).turn(x=-11).move(x, d / 2 - 0.26, clear + 0.27))
    for i, (cover, x) in enumerate(zip(pillows, (-inner / 2 + 0.2, inner / 2 - 0.22))):
        parts.append(cushion(0.42, 0.13, 0.42, cover, 0.045, 31 + i).turn(y=(-8, 11)[i]).turn(x=-24).move(x, d / 2 - 0.44, clear + 0.3))
    shape = join(parts)
    anchors = [Anchor("SeatCushion", on_top(shape, inner / 2 - each + 0.1, -0.2)), Anchor("UnderFurniture", (-w * 0.2, -d / 2 + 0.14, 0)), Anchor("UnderFurniture", (w * 0.22, -d / 2 + 0.15, 0))]
    return Piece(shape, anchors=anchors, width=w, depth=d, height=0.85)


@lru_cache(None)
def armchair(mat="LeatherBrown", feet="WoodWalnut", w=0.86, d=0.86):
    clear = 0.16
    parts = [box(w - 0.02, d - 0.06, 0.13, mat, 0.03, 3).move(0, 0.01, clear)] + legs(w - 0.04, d - 0.08, clear + 0.01, feet, 0.022, 0.07)
    for x in (-1, 1):
        parts.append(cushion(0.17, d - 0.06, 0.44, mat, 0.01, 3 + x).move(x * (w / 2 - 0.085), 0, clear + 0.02))
    parts.append(cushion(w - 0.05, 0.19, 0.72, mat, 0.01, 8).turn(x=-6).move(0, d / 2 - 0.12, clear + 0.02))
    parts.append(cushion(w - 0.35, d - 0.24, 0.16, mat, 0.026, 6).move(0, -0.09, clear + 0.12))
    shape = join(parts)
    return Piece(shape, anchors=[Anchor("SeatCushion", on_top(shape, 0.06, -0.12)), Anchor("UnderFurniture", (0, -d / 2 + 0.14, 0))], width=w, depth=d, height=0.87)


@lru_cache(None)
def office_chair(mat="LeatherBlack", base="PlasticBlack", high=True):
    """A swivel chair. The person looks towards -y."""
    parts = []
    for i in range(5):
        a = math.radians(i * 72 + 18)
        parts.append(sweep(rectangle(0.045, 0.028, 0.008, 2), [(math.cos(a) * 0.03, math.sin(a) * 0.03, 0.105), (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.075)], base, scales=(1.1, 0.7), up=(0, 0, 1)))
        for s in (-1, 1):
            parts.append(cylinder(0.028, 0.016, "Rubber", bevel=0.005, sides=20).turn(y=90).turn(z=math.degrees(a) + 90).move(math.cos(a) * 0.3 - math.sin(a) * 0.014 * s, math.sin(a) * 0.3 + math.cos(a) * 0.014 * s, 0.028))
    parts += [cylinder(0.026, 0.2, "PlasticBlack", bevel=0.002, sides=20).move(z=0.09), cylinder(0.014, 0.16, "Chrome", bevel=0, sides=18).move(z=0.27), box(0.2, 0.22, 0.03, "SteelBlack", 0.004).move(0, 0.02, 0.41)]
    parts.append(cushion(0.5, 0.5, 0.085, mat, 0.022, 5).move(0, 0, 0.435))
    height = 0.72 if high else 0.5
    back = cushion(0.47, 0.085, height, mat, 0.022, 7)
    back.points[:, 1] += 0.09 * ((back.points[:, 0] / 0.235) ** 2) * -0.45 + 0.02 * np.sin(back.points[:, 2] / height * np.pi)
    parts.append(back.turn(x=-9).move(0, 0.255, 0.53))
    parts.append(tube([(0, 0.1, 0.42), (0, 0.29, 0.43), (0, 0.345, 0.56), (0, 0.36, 0.75)], 0.017, "SteelBlack", 10))
    for x in (-1, 1):
        parts.append(tube([(x * 0.22, 0.05, 0.43), (x * 0.3, 0.05, 0.47), (x * 0.3, 0.06, 0.62)], 0.013, "SteelBlack", 10))
        parts.append(box(0.055, 0.27, 0.028, "PlasticBlack", 0.01, 3).move(x * 0.3, 0.03, 0.62))
    return Piece(join(parts), width=0.62, depth=0.66, height=1.25)


@lru_cache(None)
def chair(wood="WoodOak", seat="CushionTeal"):
    h = 0.45
    parts = [box(0.42, 0.42, 0.03, wood, 0.005, grain="x").move(z=h - 0.03)]
    if seat:
        parts.append(cushion(0.39, 0.38, 0.045, seat, 0.012, 2).move(0, -0.01, h - 0.004))
    parts += [box(0.034, 0.034, h - 0.03, wood, 0.003, grain="z").move(x * 0.185, -0.185) for x in (-1, 1)]
    for x in (-1, 1):
        parts.append(sweep(rectangle(0.034, 0.03, 0.004, 2), [(x * 0.185, 0.19, 0), (x * 0.185, 0.185, h), (x * 0.18, 0.235, 0.92)], wood, up=(1, 0, 0)))
    parts += [box(0.35, 0.018, 0.06, wood, 0.004, grain="x").turn(x=-6).move(0, 0.2 + i * 0.012, 0.58 + i * 0.13) for i in range(3)]
    parts += [box(0.35, 0.02, 0.03, wood, 0.002, grain="x").move(0, y, 0.2) for y in (-0.185, 0.19)]
    return Piece(join(parts), width=0.44, depth=0.46, height=0.94)


@lru_cache(None)
def visitor_chair(mat="LeatherBlack", metal="Chrome"):
    frame = [tube([(x * 0.27, 0.25, 0.012), (x * 0.27, -0.25, 0.012), (x * 0.27, -0.25, 0.64), (x * 0.27, 0.18, 0.66)], 0.0125, metal, 12, smooth=False) for x in (-1, 1)]
    frame += [tube([(-0.27, y, z), (0.27, y, z)], 0.0125, metal, 12, smooth=False) for y, z in ((0.25, 0.012), (-0.2, 0.41), (0.2, 0.41))]
    parts = frame + [cushion(0.52, 0.5, 0.085, mat, 0.02, 4).move(0, -0.01, 0.41), cushion(0.52, 0.08, 0.46, mat, 0.02, 5).turn(x=-12).move(0, 0.245, 0.46)]
    parts += [box(0.05, 0.36, 0.025, "PlasticBlack", 0.008, 3).move(x * 0.27, -0.03, 0.655) for x in (-1, 1)]
    return Piece(join(parts), width=0.6, depth=0.62, height=0.92)


# ---------------------------------------------------------------------------------------------------------------------
# Shelves, cupboards, safe, bins
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def bookcase(w=1.0, h=2.2, d=0.34, wood="WoodWalnut", levels=6, free=((3, 0), (4, 1)), seed=1, name="Books", tiles=16, back=True, closed=0):
    """free lists (level, half) where nothing stands, for evidence. closed levels at the bottom have doors."""
    t = 0.026
    parts = [box(t, d, h, wood, 0.002, grain="z").move(x * (w / 2 - t / 2)) for x in (-1, 1)]
    parts += [box(w + 0.03, d + 0.02, 0.035, wood, 0.006, grain="x").move(0, -0.005, h), box(w, d - 0.02, 0.08, wood, 0.002, grain="x").move(0, 0.008, 0)]
    if back:
        parts.append(box(w - t, 0.01, h - 0.08, wood, 0, grain="z").move(0, d / 2 - 0.006, 0.08))
    step = (h - 0.08) / levels
    rng = _rng(seed)
    anchors = []
    for level in range(levels):
        z = 0.08 + step * level
        parts.append(box(w - 2 * t, d - 0.015, 0.022, wood, 0.0015, grain="x").move(0, 0.004, z))
        room = step - 0.03
        inner = w - 2 * t - 0.01
        if level < closed:
            continue
        for half in (0, 1):
            x0 = -inner / 2 + half * inner / 2
            if (level, half) in free:
                anchors.append(Anchor("Shelf", (x0 + inner / 4, d / 2 - 0.183, z + 0.022)))
                continue
            kind = rng.random()
            if kind < 0.74:
                fill = inner / 2 * rng.uniform(0.7, 0.98)
                parts.append(books(fill, d * 0.68, room, int(rng.integers(1000)), name, tiles, (0.02, 0.046) if name == "Books" else (0.045, 0.075)).move(x0 + 0.004, -d / 2 + 0.03, z + 0.022))
            elif kind < 0.88:
                parts.append(books(inner / 2 * 0.42, d * 0.66, room, int(rng.integers(1000)), name, tiles).turn(y=90).move(x0 + 0.08, -d / 2 + 0.05, z + 0.024 + inner / 2 * 0.4))
            else:
                parts.append(vase(str(rng.choice(["PorcelainBlue", "Porcelain", "Brass"])), min(0.24, room * 0.85)).move(x0 + inner / 4, 0, z + 0.022))
    movers = {}
    if closed:
        tall = 0.08 + step * closed
        for side, label in ((-1, "Left"), (1, "Right")):
            leaf = cupboard_leaf(w / 2 - 0.004, tall - 0.1, wood)
            movers[label] = Part(leaf.mirror("x") if side > 0 else leaf, (side * (w / 2 - 0.001), -d / 2 - 0.004, 0.092), "Turn", (0, 0, 1), side * 105.0, "باب الخزانة", sound="Door")
        for side, label in ((-1, "Left"), (1, "Right")):
            anchors.append(Anchor("Cabinet", (side * w / 4, -0.02, 0.08 + 0.022), cover=label))
    return Piece(join(parts), movers, anchors, width=w, depth=d, height=h)


def cupboard_leaf(w, h, mat, metal="Brass", panel=True, t=0.02):
    """A cupboard door. Its hinge is at the left edge, x = 0, and it opens towards -y."""
    parts = []
    if panel:
        f = min(0.07, w * 0.2)
        for x in (f / 2, w - f / 2):
            parts.append(box(f, t, h, mat, 0.002, grain="z").move(x, 0, 0))
        for z in (0, h - f):
            parts.append(box(w - 2 * f, t, f, mat, 0.002, grain="x").move(w / 2, 0, z))
        parts.append(box(w - 2 * f + 0.004, t * 0.45, h - 2 * f + 0.004, mat, 0.0, grain="z").move(w / 2, 0.003, f - 0.002))
        parts.append(box(w - 2 * f - 0.05, t * 0.7, h - 2 * f - 0.05, mat, 0.005, grain="z").move(w / 2, 0.001, f + 0.025))
    else:
        parts.append(box(w, t, h, mat, 0.002, grain="z").move(w / 2))
    parts.append(knob(metal, 0.011).move(w - 0.04, -t / 2, h / 2))
    return join(parts)


@lru_cache(None)
def cupboard(w=1.1, h=2.05, d=0.5, wood="WoodWalnut", metal="Brass", panel=True, inner=None, look=1.12):
    """A tall cupboard. Behind each door one shelf at a comfortable height stays free."""
    t = 0.022
    inner = inner or wood
    parts = [box(t, d, h - 0.08, wood, 0.002, grain="z").move(x * (w / 2 - t / 2), 0, 0.08) for x in (-1, 1)]
    parts += [box(w - 0.04, d - 0.05, 0.08, wood, 0.002, grain="x").move(0, 0.02), box(w + 0.03, d + 0.03, 0.03, wood, 0.006, grain="x").move(0, -0.005, h), box(w - 0.02, 0.01, h - 0.08, inner, 0, grain="z").move(0, d / 2 - 0.006, 0.08),
              box(0.018, d - 0.04, h - 0.1, inner, 0, grain="z").move(0, 0.01, 0.08)]
    levels = [0.08, 0.45, 0.8, look, look + 0.36, look + 0.68]
    rng = _rng(int(w * 100))
    for z in levels:
        parts.append(box(w - 2 * t, d - 0.05, 0.018, inner, 0.001, grain="x").move(0, 0.015, z))
    for i, z in enumerate(levels):
        for side in (-1, 1):
            if z == look:
                continue
            what = rng.random()
            x = side * w / 4
            if what < 0.4:
                parts.append(folder_stack(int(rng.integers(5)), 5).turn(z=90).move(x, 0.02, z + 0.018))
            elif what < 0.75:
                parts.append(box(0.32, 0.3, 0.2, str(rng.choice(["Cardboard", "PaperBlue", "Cardboard"])), 0.003).turn(z=rng.normal(0, 3)).move(x, 0.03, z + 0.018))
    movers = {}
    for side, label in ((-1, "Left"), (1, "Right")):
        leaf = cupboard_leaf(w / 2 - 0.003, h - 0.095, wood, metal, panel)
        movers[label] = Part(leaf.mirror("x") if side > 0 else leaf, (side * (w / 2 - 0.001), -d / 2 - 0.008, 0.088), "Turn", (0, 0, 1), side * 108.0, "الخزانة", 1.1, "Door")
    anchors = [Anchor("Cabinet", (side * (w / 4 - 0.004), 0.012, look + 0.018), cover=label) for side, label in ((-1, "Left"), (1, "Right"))]
    return Piece(join(parts), movers, anchors, width=w, depth=d, height=h)


@lru_cache(None)
def sideboard(w=1.6, h=0.82, d=0.46, wood="WoodWalnut", metal="Brass", anchors=False):
    t = 0.024
    parts = [box(w, d, 0.03, wood, 0.006, grain="x").move(z=h - 0.03), box(w - 0.02, d - 0.02, h - 0.15, wood, 0.002, grain="x").move(0, 0.01, 0.12)] + legs(w - 0.06, d - 0.04, 0.13, wood, 0.02, 0.05)
    count = 4
    each = (w - 0.03) / count
    for i in range(count):
        leaf = cupboard_leaf(each - 0.005, h - 0.18, wood, metal)
        parts.append((leaf if i % 2 == 0 else leaf.mirror("x").move(x=each - 0.005)).move(-w / 2 + 0.0175 + i * each, -d / 2 + 0.0, 0.132))
    places = [Anchor("Counter", (x * w * 0.24, -0.04, h)) for x in (-1, 1)] if anchors else []
    return Piece(join(parts), anchors=places, width=w, depth=d, height=h)


@lru_cache(None)
def safe(w=0.5, d=0.48, h=0.6, stand=0.42, base="WoodWalnut"):
    t = 0.045
    parts = [box(w + 0.06, d + 0.03, stand, base, 0.004, grain="x")] if stand > 0 else []
    if stand > 0:
        parts += [cupboard_leaf(w + 0.02, stand - 0.06, base).move(-w / 2 - 0.01, -d / 2 - 0.014, 0.03)]
    body = [box(t, d, h, "SteelGreen", 0.006).move(x * (w / 2 - t / 2)) for x in (-1, 1)] + [box(w, d, t, "SteelGreen", 0.006).move(z=z) for z in (0, h - t)] + [box(w - 0.02, t, h - 0.02, "SteelGreen", 0).move(0, d / 2 - t / 2, 0.01)]
    inside = [box(w - 2 * t + 0.002, 0.004, h - 2 * t, "ClothGray", 0).move(0, d / 2 - t - 0.002, t), box(w - 2 * t, d - t - 0.05, 0.012, "SteelGreen", 0.001).move(0, 0.0, h * 0.52), sheet(w - 2 * t, d - t - 0.02, "ClothGray").move(0, -0.005, t + 0.001)]
    inside += [paper_stack(3, 3).turn(z=90).move(0, 0.02, t + 0.001)]
    parts += [p.move(z=stand) for p in body + inside]
    lw, lh = w - 0.05, h - 0.05
    leaf = [box(lw, 0.05, lh, "SteelGreen", 0.006).move(-lw / 2, 0, 0), box(lw - 0.07, 0.035, lh - 0.07, "SteelScratched", 0.004).move(-lw / 2, 0.036, 0.035)]
    leaf += [cylinder(0.013, 0.03, "Chrome", bevel=0.002, sides=16).turn(y=-90).move(-lw + 0.02, 0.045, z) for z in (lh * 0.25, lh * 0.5, lh * 0.75)]
    dial = [cylinder(0.038, 0.012, "Chrome", bevel=0.003, sides=48).turn(x=90), cylinder(0.026, 0.022, "GunMetal", bevel=0.003, sides=36).turn(x=90)] + [box(0.0012, 0.002, 0.006, "GunMetal", 0).move(0, -0.0125, 0.029).turn(y=i * 15) for i in range(24)]
    leaf += [p.move(-lw * 0.5, -0.025, lh * 0.62) for p in dial]
    leaf += [p.move(-lw * 0.68, -0.025, lh * 0.36) for p in (cylinder(0.018, 0.02, "Chrome", bevel=0.003, sides=24).turn(x=90), tube([(0, -0.024, 0), (0.0, -0.032, -0.085)], 0.0085, "Chrome", 12, scales=(1.1, 0.8), smooth=False))]
    leaf += [picture(0.09, 0.022, "AwardPlate").turn(x=90).move(-lw * 0.5, -0.0256, lh * 0.88)]
    hinge = (lw / 2, -d / 2 - 0.005, stand + 0.025)
    movers = {"Door": Part(join(leaf), hinge, "Turn", (0, 0, 1), 112.0, "الخزنة", 1.5, "Safe")}
    front = (-lw * 0.31, -d / 2 - 0.0315, stand + lh * 0.62)
    anchor = Anchor("Safe", (0, -0.06, stand + h * 0.52 + 0.013), cover="Door", outside=((front[0], front[1], front[2]), WALL_UP, WALL_DOWN))
    return Piece(join(parts), movers, [anchor], width=w + 0.06, depth=d + 0.03, height=stand + h)


@lru_cache(None)
def trash_bin(mat="SteelBlack", r=0.168, h=0.36, paper=True):
    line = rounded([(0, 0), (r * 0.78, 0, 0.006), (r, h, 0.003), (r - 0.004, h, 0.002), (r * 0.78 - 0.004, 0.006, 0.004), (0, 0.006)], 0.002, 3, closed=False)
    parts = [lathe(line, mat, 36), torus(r, 0.004, mat, 36, 8).move(z=h - 0.004)]
    rng = _rng(6)
    fill = h - 0.172
    if paper:
        for i in range(9):
            q = ball(0.05, "Paper", 9, 6)
            q.points *= 1 + 0.22 * np.sin(q.points * 170 + i).sum(1)[:, None] / 3
            parts.append(q.scale(1, 1, 0.8).turn(*rng.uniform(0, 360, 3)).grounded().move(*(rng.uniform(-0.055, 0.055, 2)), fill - 0.175 + i * 0.012))
    parts.append(lathe([(0, fill - 0.03), (r * 0.86, fill - 0.035)], "PlasticBlack", 24))
    shape = join(parts)
    return Piece(shape, anchors=[Anchor("TrashBin", on_top(shape, 0.0, 0.0, 0.055))], width=2 * r, depth=2 * r, height=h)


# ---------------------------------------------------------------------------------------------------------------------
# Rugs, curtains, walls
# ---------------------------------------------------------------------------------------------------------------------

def _folded(p, corner, reach=0.66, r=0.06):
    """Folds the corner of a rug back onto itself."""
    n = np.array((np.sign(corner[0]), np.sign(corner[1]))) / math.sqrt(2)
    s = (p[:, 0] - corner[0]) * n[0] + (p[:, 1] - corner[1]) * n[1] + reach
    result = p.copy()
    turn = s / r
    on_roll = (s > 0) & (turn < math.pi)
    beyond = turn >= math.pi
    along = np.where(on_roll, r * np.sin(turn), np.where(beyond, -(s - math.pi * r), s))
    lay = np.clip((s - math.pi * r) / 0.24, 0, 1)
    height = np.where(on_roll, r * (1 - np.cos(turn)), np.where(beyond, 2 * r - (2 * r - 0.018) * (lay * lay * (3 - 2 * lay)), 0.0))
    move = np.where(s > 0, along - s, 0.0)
    result[:, 0] += n[0] * move
    result[:, 1] += n[1] * move
    # On the way back the rug lies upside down, so its own thickness points the other way.
    flip = np.where(on_roll, np.cos(turn), np.where(beyond, -1.0, 1.0))
    result[:, 2] = height + p[:, 2] * flip + np.where(beyond, 0.008, 0.0)
    return result


@lru_cache(None)
def rug(w=2.4, d=1.6, mat="Rug", back="FabricLinen", t=0.009, corner=(1, -1), noun="طرف السجادة"):
    single = mat == "Rug"
    columns, rows = int(w / 0.075), int(d / 0.075)
    top = sheet(w, d, mat, columns, rows, unit=single).move(z=t)
    under = sheet(w, d, back, columns, rows).flipped().move(z=0.0015)
    rim = []
    for (x0, y0), (x1, y1), n in (((-1, -1), (1, -1), columns), ((1, -1), (1, 1), rows), ((1, 1), (-1, 1), columns), ((-1, 1), (-1, -1), rows)):
        s = np.linspace(0, 1, n + 1)
        x, y = (x0 + (x1 - x0) * s) * w / 2, (y0 + (y1 - y0) * s) * d / 2
        rim.append(loft([np.stack([x, y, np.full(n + 1, z)], axis=1) for z in (0.0015, t)], back, closed=False))
    shape = join([top, under] + rim)
    c = np.array((corner[0] * w / 2, corner[1] * d / 2))
    part = Part(shape, (0, 0, 0), "Shape", (0, 0, 1), 1.0, noun, 1.0, "Rug", _folded(shape.points, c))
    n = np.array((corner[0], corner[1])) / math.sqrt(2)
    side = np.array((-n[1], n[0]))
    front = (0.0, -1.0, 0.0)
    anchors = [Anchor("UnderRug", (*(c - n * 0.27 + side * s), 0.0), front=front, cover="Cloth") for s in (0.1, -0.12)]
    return Piece(None, {"Cloth": part}, anchors, solid=False, width=w, depth=d, height=t)


@lru_cache(None)
def curtain(w=0.8, h=2.5, mat="CurtainGray", folds=7, seed=1, gathered=0.0):
    """Hangs from its upper edge, which is at z = 0. The builder turns it into cloth that moves."""
    rng = _rng(seed)
    wander = spectral(64, rng, 1, 5, 1.4)

    def shape(u, v):
        down = 1 - v
        n = wander[(v * 63).astype(int), (u * 63).astype(int)]
        width = w * (1 - gathered * np.sin(np.pi * np.clip(down * 1.25, 0, 1)) * 0.5)
        phase = 2 * np.pi * folds * u + 0.5 * n * down
        depth = 0.032 + 0.018 * down
        return np.stack([(u - 0.5) * width + 0.012 * np.cos(phase) + 0.01 * n * down, depth * np.sin(phase) + 0.012 * n * down, -h * down], axis=1)

    return Piece(sheet(w, h, mat, folds * 10, 18, shape), solid=False, cloth=True, width=w, depth=0.1, height=h)


@lru_cache(None)
def curtain_rail(w=2.4, metal="Brass"):
    rail = [cylinder(0.014, w, metal, bevel=0.001, sides=18).turn(y=90).move(-w / 2, -0.115, 0)] + [ball(0.026, metal, 20, 12).move(x * w / 2, -0.115, -0.026) for x in (-1, 1)]
    rail += [tube([(x * (w / 2 - 0.12), 0, 0), (x * (w / 2 - 0.12), -0.115, 0)], 0.008, metal, 10, smooth=False) for x in (-1, 1)]
    return Piece(join(rail), solid=False)


@lru_cache(None)
def window(w=1.6, h=1.6, frame="WoodPainted", panes=2, rows=1, wall=0.22, sill=0.9, stone="MarbleWhite", glass="Glass"):
    """Its lower left corner in the opening is (-w / 2, 0). The room side of the wall is y = 0."""
    f, y0 = 0.07, wall * 0.42
    parts = [box(f, 0.07, h, frame, 0.004, grain="z").move(x * (w / 2 - f / 2), y0) for x in (-1, 1)] + [box(w - 2 * f, 0.07, f, frame, 0.004, grain="x").move(0, y0, z) for z in (0, h - f)]
    inner = w - 2 * f
    for i in range(1, panes):
        parts.append(box(f, 0.08, h - 2 * f, frame, 0.004, grain="z").move(-inner / 2 + inner * i / panes, y0, f))
    for j in range(1, rows):
        parts.append(box(inner, 0.05, 0.035, frame, 0.003, grain="x").move(0, y0, f + (h - 2 * f) * j / rows - 0.0175))
    if sill > 0.05:
        parts.append(box(w + 0.1, wall * 0.42 + 0.045, 0.03, stone, 0.006).move(0, wall * 0.21 - 0.0225, -0.03))
    handle_x = (-inner / 2 + inner / panes + 0.0) if panes > 1 else inner / 2 + f / 2
    handle_z = min(h * 0.45, max(0.12, 1.12 - sill))
    parts += [p.move(handle_x, y0 - 0.04, handle_z) for p in (box(0.026, 0.008, 0.07, "Chrome", 0.002).move(z=-0.035), tube([(0, -0.004, 0), (0, -0.036, 0), (0.0, -0.036, -0.11)], 0.0075, "Chrome", 10, smooth=False))]
    parts.append(sheet(inner + 0.01, h - 2 * f + 0.01, glass).turn(x=90).move(0, y0 + 0.004, h / 2))
    anchors = [Anchor("WindowFrame", (handle_x, y0 - 0.0412, handle_z + 0.14), WALL_UP, WALL_DOWN), Anchor("WindowGlass", (0, -0.42, -sill))]
    return Piece(join(parts), anchors=anchors, width=w, depth=wall, height=h, marks={"Rain": ((0, y0 + 0.012, h / 2), WALL_UP, UP_)})


@lru_cache(None)
def rain_pane(w, h, tile=0.45):
    """Rain on the outside of a window. Every field of the mesh shows the whole picture, which repeats at its edges."""
    columns, rows = max(1, round(w / tile)), max(1, round(h / tile))
    pane = sheet(w, h, "RainGlass", columns, rows, unit=True)
    pane.uv = np.tile([(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)], (columns * rows, 1))
    return Piece(pane.turn(x=90), solid=False, shadow=False)


@lru_cache(None)
def blinds(w=1.5, h=1.5, mat="PlasticLight", tilt=38, step=0.05):
    slat = box(w, 0.046, 0.0014, mat, 0).turn(x=tilt)
    parts = [slat.move(0, 0, -0.06 - i * step) for i in range(int(h / step) - 1)] + [box(w + 0.01, 0.05, 0.045, mat, 0.004).move(z=-0.045), box(w, 0.03, 0.018, mat, 0.004).move(z=-h)]
    parts += [box(0.003, 0.003, h - 0.05, mat, 0).move(x * w * 0.36, -0.024, -h) for x in (-1, 1)]
    return Piece(join(parts), solid=False, width=w, depth=0.06, height=h)


def lever(mat="Chrome", side=1):
    """A door handle on its plate, on a surface that looks towards -y."""
    plate = box(0.056, 0.007, 0.235, mat, 0.003).move(z=-0.145)
    grip = tube([(0, 0, 0.03), (0, -0.052, 0.03), (side * 0.03, -0.058, 0.03), (side * 0.125, -0.054, 0.028)], 0.0095, mat, 14, scales=(1.1, 1.0, 1.0, 0.8))
    key = cylinder(0.0075, 0.004, "GunMetal", bevel=0.001, sides=18).turn(x=90).move(0, -0.003, -0.115)
    return join([plate, grip, key])


@lru_cache(None)
def door(w=0.96, h=2.12, style="panel", mat="WoodWalnut", metal="Brass", wall=0.22, casing=None, plate=None):
    """A closed door in its frame. style: panel, plain, glass, steel."""
    casing = casing or mat
    c = 0.085
    parts = []
    for y, sign in ((0.0, -1), (wall, 1)):
        parts += [box(c, 0.02, h + c, casing, 0.004, grain="z").move(x * (w / 2 + c / 2 - 0.012), y + sign * 0.008) for x in (-1, 1)] + [box(w - 0.02, 0.02, c, casing, 0.004, grain="x").move(0, y + sign * 0.008, h)]
    parts += [box(0.03, wall + 0.004, h, casing, 0, grain="z").move(x * (w / 2 - 0.015), wall / 2) for x in (-1, 1)] + [box(w - 0.06, wall + 0.004, 0.03, casing, 0, grain="x").move(0, wall / 2, h - 0.03)]
    lw, lh, y = w - 0.066, h - 0.04, 0.05
    if style in ("panel", "plain", "steel"):
        parts.append(box(lw, 0.042, lh, mat, 0.003, grain="z").move(0, y, 0.006))
        if style == "panel":
            for z0, z1 in ((0.16, 0.86), (1.12, lh - 0.13)):
                for x in (-1, 1):
                    pw = lw / 2 - 0.17
                    for face in (-1, 1):
                        cx = x * (lw / 4 - 0.018)
                        ring = [box(pw, 0.012, 0.022, mat, 0.004, grain="x").move(cx, y + face * 0.024, z) for z in (z0, z1 - 0.022)] + [box(0.022, 0.012, z1 - z0, mat, 0.004, grain="z").move(cx + s * (pw / 2 - 0.011), y + face * 0.024, z0) for s in (-1, 1)]
                        parts += ring + [box(pw - 0.1, 0.012, z1 - z0 - 0.1, mat, 0.006, grain="z").move(cx, y + face * 0.022, z0 + 0.05)]
        if style == "steel":
            parts += [box(lw, 0.006, 0.26, "SteelScratched", 0.001).move(0, y - 0.022, 0.012), box(0.24, 0.05, 0.4, "SteelBlack", 0.004).move(0, y, 1.38), box(0.2, 0.054, 0.36, "GlassSmoked", 0.0).move(0, y, 1.4)]
    else:
        f = 0.09
        parts += [box(f, 0.042, lh, mat, 0.003, grain="z").move(x * (lw / 2 - f / 2), y, 0.006) for x in (-1, 1)] + [box(lw - 2 * f, 0.042, hh, mat, 0.003, grain="x").move(0, y, z) for z, hh in ((0.006, 0.22), (lh - f + 0.006, f))]
        parts.append(box(lw - 2 * f + 0.01, 0.008, lh - f - 0.21, "Glass", 0).move(0, y, 0.222))
    hx, hz = lw / 2 - 0.068, 1.06
    for face in (-1, 1):
        grip = lever(metal, -1)
        parts.append((grip if face < 0 else grip.turn(z=180).mirror("x")).move(hx, y + face * 0.021, hz))
    parts += [cylinder(0.009, 0.09, metal, bevel=0.002, sides=14).move(-lw / 2 - 0.004, y - 0.022, z) for z in (0.24, 1.06, 1.84)]
    if plate is not None:
        sign = picture(0.36, 0.09, "DoorPlates", 0.006, "SteelBrushed")
        for index, loop in enumerate(np.repeat(np.array(sign.names)[sign.mats] == "DoorPlates", sign.counts)):
            if loop:
                sign.uv[index, 1] = 0.75 - plate * 0.25 + sign.uv[index, 1] * 0.25
        parts.append(sign.turn(x=90).move(0, y - 0.022, 1.66))
    anchors = [Anchor("DoorHandle", (hx, y - 0.0285, hz - 0.062), WALL_UP, WALL_DOWN)]
    return Piece(join(parts), anchors=anchors, width=w, depth=wall, height=h, marks={"Handle": ((hx, y - 0.08, hz + 0.03), FRONT_, UP_)})


@lru_cache(None)
def painting(name, w=1.0, h=0.7, frame="Gold", border=0.055):
    profile = rounded([(0, 0), (border, 0), (border, 0.014), (border * 0.7, 0.022), (border * 0.35, 0.034), (0.004, 0.026)], 0.003, 3)
    rails = []
    for length, turn, offset in ((w, 0, h / 2), (w, 180, h / 2), (h, 90, w / 2), (h, 270, w / 2)):
        rails.append(loft([[(end * (length / 2 - q[0]), offset - q[0], q[1]) for q in profile] for end in (-1, 1)], frame).turn(z=turn))
    canvas = picture(w - 2 * border + 0.006, h - 2 * border + 0.006, name).move(z=0.012)
    return Piece((join(rails) + canvas).turn(x=90), solid=False, width=w, depth=0.035, height=h)


@lru_cache(None)
def clock(r=0.16, rim="LacquerBlack"):
    """A wall clock that shows the time of the case. Its hands are parts of their own."""
    ring = lathe(rounded([(r * 0.84, 0), (r, 0), (r * 1.02, 0.014), (r * 0.95, 0.032), (r * 0.9, 0.026), (r * 0.895, 0.01)], 0.003, 3, closed=False), rim, 64)
    a = np.linspace(0, 2 * np.pi, 65)[:-1]
    disc = np.stack([np.cos(a) * r * 0.9, np.sin(a) * r * 0.9, np.full(64, 0.0105)], axis=1)
    face = Shape(disc, np.arange(64), [64], disc[:, :2] / (1.8 * r) + 0.5, [0], ["ClockFace"])
    glass = lathe([(r * 0.9, 0.024), (r * 0.5, 0.0275), (0, 0.0285)], "Glass", 64)

    def hand(length, width, mat, z):
        return (box(width, length * 1.18, 0.0012, mat, 0.0002).move(0, length * 0.41, 0) + cylinder(width * 1.2, 0.002, mat, bevel=0.0003, sides=18)).turn(x=90).move(0, -z, 0)

    parts = {"Hour": Part(hand(r * 0.45, 0.0075, "PlasticBlack", 0.0135)), "Minute": Part(hand(r * 0.68, 0.005, "PlasticBlack", 0.0155)), "Second": Part(hand(r * 0.72, 0.0018, "PlasticRed", 0.0175))}
    return Piece(join([ring, face, glass]).turn(x=90), parts, solid=False, width=2 * r, depth=0.035, height=2 * r)


@lru_cache(None)
def alarm_box():
    return Piece(box(0.12, 0.028, 0.16, "PlasticLight", 0.005).move(0, -0.014, -0.08) + box(0.07, 0.003, 0.035, "LacquerBlack", 0.001).move(0, -0.029, 0.02), solid=False)


@lru_cache(None)
def switch():
    return Piece(box(0.082, 0.009, 0.082, "PlasticWhite", 0.003).move(0, -0.0045, -0.041) + box(0.034, 0.006, 0.055, "PlasticWhite", 0.002).turn(x=4).move(0, -0.0105, -0.0275), solid=False)


@lru_cache(None)
def radiator(w=1.0, h=0.6):
    count = int(w / 0.055)
    parts = [box(0.044, 0.09, h, "SteelWhite", 0.016, 3).move(-w / 2 + (i + 0.5) * w / count, 0, 0.1) for i in range(count)] + [cylinder(0.014, w, "SteelWhite", bevel=0, sides=12).turn(y=90).move(-w / 2, 0, z) for z in (0.14, h + 0.04)]
    return Piece(join(parts), width=w, depth=0.1, height=h + 0.1)


@lru_cache(None)
def air_conditioner():
    body = prism(rounded([(0, 0), (0.2, 0.0, 0.03), (0.22, 0.09, 0.04), (0.2, 0.29, 0.03), (0, 0.29)], 0.004, 5), 0.86, "PlasticWhite", 0.004)
    body = body.turn(x=90).turn(z=90).move(0.43, 0, 0).turn(z=180)
    body = body.move(*(-(body.low + body.high) / 2 * (1, 0, 0)))
    body.points[:, 1] -= body.points[:, 1].max()
    return Piece(body + box(0.78, 0.004, 0.05, "PlasticBlack", 0.001).turn(x=-30).move(0, body.low[1] + 0.03, 0.02) + box(0.05, 0.003, 0.008, "LampGreen", 0.001).move(0.32, body.low[1] - 0.0015, 0.1), solid=False)


# ---------------------------------------------------------------------------------------------------------------------
# Lamps
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def desk_lamp(metal="Brass", shade="LacquerGreen", on=True):
    """A banker's lamp: a long shade over a brass stem."""
    parts = [cylinder(0.085, 0.022, metal, bevel=0.006, sides=48), tube([(0, 0, 0.02), (0, 0, 0.3)], 0.009, metal, 14, smooth=False), ball(0.014, metal, 18, 12).move(0, 0, 0.31)]
    a = np.linspace(0.12, np.pi - 0.12, 15)
    ring = [(0, -math.cos(t) * 0.062, 0.24 + math.sin(t) * 0.075) for t in a]
    outer = np.array([[(x, p[1], p[2]) for p in ring] for x in (-0.13, 0.13)])
    parts += [loft(outer, shade, closed=False).flipped(), loft(outer * (0.99, 0.965, 1) - (0, 0, 0.0015), "LacquerWhite", closed=False)]
    for x in (-1, 1):
        cap = np.array([(x * 0.13, p[1], p[2]) for p in ring])
        parts.append(prism([(p[1], p[2]) for p in cap], 0.002, shade).turn(x=90).turn(z=90).move(x * 0.13 - (0.001 if x < 0 else 0.001), 0, 0))
    bulb = cylinder(0.012, 0.19, "LampWarm" if on else "LampOff", bevel=0.003, sides=18).turn(y=90).move(-0.095, 0, 0.268)
    lamp = Lamp((0, 0, 0.235), 330, 2700, "Spot", (0, -0.12, -1), size=(0.05, 0), angle=132, inner=30, range=3.2, haze=0.5)
    return Piece(join(parts + [bulb]), lamps=[lamp] if on else [], solid=False, width=0.28, depth=0.17, height=0.33)


@lru_cache(None)
def office_lamp(metal="SteelBlack"):
    parts = [cylinder(0.085, 0.02, metal, bevel=0.004, sides=40), tube([(0, 0.0, 0.02), (0, 0.06, 0.24), (0, -0.12, 0.44)], 0.007, metal, 10, smooth=False)]
    head = lathe(rounded([(0.018, 0.06), (0.03, 0.05), (0.06, 0.0), (0.057, 0.0), (0.028, 0.045), (0, 0.048)], 0.002, 3, closed=False), metal, 36) + lathe([(0, 0.012), (0.052, 0.008)], "LampWarm", 28).flipped()
    parts.append(head.turn(x=-22).move(0, -0.15, 0.4))
    return Piece(join(parts), lamps=[Lamp((0, -0.15, 0.39), 380, 3000, "Spot", (0, -0.35, -1), size=(0.05, 0), angle=100, range=3.0, haze=0.5)], solid=False, width=0.2, depth=0.3, height=0.46)


@lru_cache(None)
def floor_lamp(metal="Brass", h=1.62, lumen=620):
    parts = [cylinder(0.14, 0.024, metal, bevel=0.006, sides=48), tube([(0, 0, 0.02), (0, 0, h - 0.1)], 0.011, metal, 14, smooth=False)]
    parts.append(lathe([(0.2, h - 0.3), (0.13, h)], "LampShade", 48))
    parts += [torus(r, 0.003, metal, 40, 6).move(z=z) for r, z in ((0.2, h - 0.3), (0.13, h - 0.004))] + [ball(0.035, "LampWarm", 18, 12).move(z=h - 0.2)]
    lamps = [Lamp((0, 0, h - 0.14), lumen, 2700, "Point", size=(0.09, 0), range=6.5, haze=0.7)]
    return Piece(join(parts), lamps=lamps, width=0.42, depth=0.42, height=h)


@lru_cache(None)
def table_lamp(mat="PorcelainBlue", lumen=360):
    body = vase(mat, 0.26)
    parts = [body, tube([(0, 0, 0.25), (0, 0, 0.36)], 0.006, "Brass", 10, smooth=False), lathe([(0.15, 0.3), (0.1, 0.5)], "LampShade", 40), ball(0.028, "LampWarm", 16, 10).move(z=0.36)]
    return Piece(join(parts), lamps=[Lamp((0, 0, 0.4), lumen, 2700, "Point", size=(0.07, 0), range=5, haze=0.7)], solid=False, width=0.3, depth=0.3, height=0.5)


@lru_cache(None)
def pendant(drop=0.8, r=0.2, mat="SteelBlack", lumen=1500, kelvin=2900, angle=118, haze=1.4):
    """Hangs from the ceiling, which is at z = 0."""
    shade = lathe(rounded([(0.02, 0.16), (0.05, 0.15), (r * 0.7, 0.09), (r, 0.0), (r - 0.004, 0.0), (r * 0.7 - 0.004, 0.086), (0.045, 0.145), (0, 0.15)], 0.004, 3, closed=False), mat, 48)
    inside = lathe([(r - 0.005, 0.001), (r * 0.7 - 0.005, 0.085), (0.044, 0.143)], "LacquerWhite", 48).flipped()
    parts = [shade.move(z=-drop - 0.16), inside.move(z=-drop - 0.16), cylinder(0.004, drop, "Rubber", bevel=0, sides=8).move(z=-drop), cylinder(0.05, 0.03, mat, bevel=0.004, sides=28).move(z=-0.03), ball(0.04, "LampWarm", 20, 12).move(z=-drop - 0.12)]
    return Piece(join(parts), lamps=[Lamp((0, 0, -drop - 0.15), lumen, kelvin, "Spot", (0, 0, -1), size=(0.06, 0), angle=angle, inner=35, range=8, haze=haze)], solid=False, height=drop + 0.16)


@lru_cache(None)
def chandelier(drop=0.55, arms=6, r=0.36, lumen=1700):
    parts = [cylinder(0.055, 0.03, "Brass", bevel=0.006, sides=32).move(z=-0.03), cylinder(0.007, drop, "Brass", bevel=0, sides=12).move(z=-drop), vase("Brass", 0.24).move(z=-drop - 0.2)]
    for i in range(arms):
        a = 2 * math.pi * i / arms
        c, s = math.cos(a), math.sin(a)
        parts.append(tube([(c * 0.03, s * 0.03, -drop - 0.1), (c * r * 0.55, s * r * 0.55, -drop - 0.22), (c * r, s * r, -drop - 0.1)], 0.007, "Brass", 10))
        parts += [p.move(c * r, s * r, -drop - 0.1) for p in (lathe([(0.0, 0.0), (0.035, 0.004), (0.038, 0.01)], "Brass", 24), cylinder(0.0095, 0.07, "Wax", bevel=0.001, sides=16), lathe([(0.03, 0.055), (0.052, 0.13), (0.05, 0.13), (0.028, 0.057)], "GlassFrosted", 28), ball(0.017, "LampWarm", 14, 10).scale(1, 1, 1.5).move(z=0.068))]
    return Piece(join(parts), lamps=[Lamp((0, 0, -drop - 0.12), lumen, 2800, "Point", size=(0.2, 0), range=9, haze=0.8)], solid=False, height=drop + 0.4)


@lru_cache(None)
def neon(length=1.2, drop=0.0, tubes=2, lumen=2600, kelvin=4300, flicker=None, hum=True, cage=False, haze=1.0, housing="SteelWhite", cone=None):
    """A fluorescent lamp at the ceiling or on chains. cone is the angle of a beam that throws shadows and shows in the haze."""
    w = 0.05 * tubes + 0.05
    parts = [box(length + 0.06, w, 0.05, housing, 0.005).move(z=-drop - 0.05)]
    parts += [sweep(rectangle(w, 0.0015), [(-length / 2 - 0.02, 0, -drop - 0.052), (length / 2 + 0.02, 0, -drop - 0.052)], housing, up=(0, 1, 0))]
    glow = []
    for i in range(tubes):
        y = (i - (tubes - 1) / 2) * 0.055
        glow.append(cylinder(0.013, length, "LampNeon", bevel=0.001, sides=18).turn(y=90).move(-length / 2, y, -drop - 0.075))
        parts += [box(0.018, 0.034, 0.045, "PlasticWhite", 0.003).move(x * (length / 2 + 0.006), y, -drop - 0.095) for x in (-1, 1)]
    if drop > 0.02:
        parts += [tube([(x * length * 0.36, 0, 0), (x * length * 0.36, 0, -drop)], 0.0022, "SteelScratched", 6, smooth=False) for x in (-1, 1)]
    if cage:
        parts += [tube([(x, -w / 2 - 0.01, -drop - 0.05), (x, -w / 2, -drop - 0.115), (x, w / 2, -drop - 0.115), (x, w / 2 + 0.01, -drop - 0.05)], 0.0016, "SteelScratched", 5, smooth=False) for x in np.linspace(-length / 2, length / 2, 15)]
    at = (0, 0, -drop - 0.12)
    share = 0.25 if cone else 1.0
    lamps = [Lamp(at, lumen * share, kelvin, "Tube", size=(length, 0.03), range=9, shadows=False, haze=0.0)]
    if cone:
        lamps = [Lamp(at, lumen * (1 - share), kelvin, "Spot", size=(0.12, 0), angle=cone, inner=20, range=9, haze=haze)] + lamps
    movers = {}
    if flicker:
        # The tubes are an object of their own, so that the game can dim them.
        movers["Glow"] = Part(join(glow))
        lamps[0].flicker, lamps[0].glow, lamps[0].hum = flicker, "Glow", hum
    else:
        parts += glow
        lamps[0].hum = hum
    return Piece(join(parts), movers, lamps=lamps, solid=False, shadow=False, width=length, depth=w, height=drop + 0.1)


@lru_cache(None)
def panel_light(x=0.6, y=0.6, lumen=1900, kelvin=4000, haze=0.6):
    parts = [box(x + 0.03, y + 0.03, 0.02, "PlasticWhite", 0.002).move(z=-0.02), sheet(x, y, "LampPanel").turn(x=180).move(z=-0.0215)]
    return Piece(join(parts), lamps=[Lamp((0, 0, -0.03), lumen, kelvin, "Rectangle", (0, 0, -1), (1, 0, 0), (x, y), range=8, haze=haze)], solid=False, shadow=False)


@lru_cache(None)
def downlight(lumen=520, kelvin=3000, angle=64, haze=0.7):
    parts = [pipe(0.055, 0.042, 0.006, "Chrome", 0.0015, 32).move(z=-0.006), lathe([(0, -0.002), (0.042, -0.002)], "LampWarm", 28).flipped()]
    return Piece(join(parts), lamps=[Lamp((0, 0, -0.02), lumen, kelvin, "Spot", (0, 0, -1), size=(0.04, 0), angle=angle, inner=25, range=6, haze=haze)], solid=False, shadow=False)


@lru_cache(None)
def wall_lamp(lumen=260):
    parts = [cylinder(0.045, 0.02, "Brass", bevel=0.004, sides=28).turn(x=90), tube([(0, -0.02, 0), (0, -0.09, -0.02), (0, -0.1, 0.03)], 0.006, "Brass", 10), lathe([(0.075, 0.03), (0.05, 0.17)], "LampShade", 32).move(0, -0.1, 0), ball(0.022, "LampWarm", 14, 10).move(0, -0.1, 0.06)]
    return Piece(join(parts), lamps=[Lamp((0, -0.13, 0.1), lumen, 2700, "Point", size=(0.05, 0), range=4, haze=0.6, shadows=False)], solid=False)
