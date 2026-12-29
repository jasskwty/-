"""Surfaces that repeat: wood, stone, concrete, cloth, leather and metal.

Each function returns colour, height in millimetres, roughness, and where needed metal. The normal map and the
occlusion come from the height, so a joint that is 2 mm deep in the picture is 2 mm deep for the light as well.
"""

from dataclasses import dataclass
from typing import Any

import numpy as np

from .noise import blur, cells, edge, grid, mix, ramp, rgb, scratches, smooth, spectral, warp

REGISTRY = {}


@dataclass
class Maps:
    base: Any
    height: Any
    rough: Any
    metal: Any = 0.0


def surface(tile, size=1024, seed=1):
    """Registers a surface. tile is the width of the picture in metres."""

    def register(function):
        def make():
            return function(np.random.default_rng(seed), size)

        REGISTRY[function.__name__] = (make, tile, size)
        return function

    return register


# ---------------------------------------------------------------------------------------------------------------------
# Wood
# ---------------------------------------------------------------------------------------------------------------------

def _grain(rng, n, rings=46, wave=3.2):
    """Cut wood with its fibres along x. Returns the growth rings and the fibres, both 0 to 1.

    rings is their number across the picture. wave says how many rings the cut wanders through, which draws the
    pointed arches of a flat cut.
    """
    broad = spectral(n, rng, 1, 5, 1.9, (3.2, 1.0))
    small = spectral(n, rng, 4, 40, 1.4, (7.0, 1.0))
    v = (np.arange(n) / n)[:, None]
    phase = v * rings + broad * wave + small * 0.22
    turn = phase % 1.0
    ring = smooth(turn, 0.0, 0.78) * (1 - smooth(turn, 0.78, 1.0))
    ring = ring * (0.62 + 0.38 * np.sin(np.floor(phase) * 2.4 + 1.0))
    fibre = spectral(n, rng, 8, 512, 0.45, (26.0, 1.0))
    fine = spectral(n, rng, 80, 512, 0.1, (12.0, 1.0))
    return ring, np.clip(0.5 + 0.19 * fibre + 0.1 * fine, 0, 1)


def _pores(rng, n, amount):
    field = spectral(n, rng, 60, 512, 0.1, (22.0, 1.0))
    return smooth(field, amount, amount + 0.9)


def _wood(rng, n, colors, rings, pore, gloss, wave=3.2):
    ring, fibre = _grain(rng, n, rings, wave)
    broad = spectral(n, rng, 1, 7, 1.2, (4.0, 1.0))
    pores = _pores(rng, n, pore)
    tone = np.clip(0.60 - 0.36 * ring + 0.44 * (fibre - 0.5) * 2 * 0.62 + 0.08 * broad, 0, 1)
    base = ramp(tone, *colors) * (1 - 0.3 * pores)[..., None]
    height = 0.05 * fibre - 0.09 * pores - 0.02 * ring
    rough = np.clip(gloss + 0.12 * pores + 0.05 * (fibre - 0.5) + 0.03 * spectral(n, rng, 1, 12), 0.05, 1)
    return Maps(base, height, rough)


@surface(1.2, seed=11)
def WoodWalnut(rng, n):
    return _wood(rng, n, (0x22140C, 0x3B2416, 0x553620, 0x6A472B), 44, 1.35, 0.34, 3.6)


@surface(1.2, seed=12)
def WoodOak(rng, n):
    return _wood(rng, n, (0x80603C, 0x9C7850, 0xB08D62, 0xBF9D74), 52, 1.25, 0.46, 2.6)


@surface(1.0, seed=13)
def WoodPine(rng, n):
    """Raw boards of a pallet or a crate."""
    maps = _wood(rng, n, (0x7A5C3C, 0xA07E55, 0xB8976B, 0xC9AB80), 26, 1.6, 0.78, 2.4)
    dirt = smooth(spectral(n, rng, 1, 30, 1.0, (2.0, 1.0)), 0.2, 2.2)
    maps.base = mix(maps.base, rgb(0x4B4035), 0.22 * dirt)
    maps.height = maps.height * 3 + 0.06 * spectral(n, rng, 30, 400, 0.4, (10.0, 1.0))
    return maps


@surface(1.2, seed=14)
def WoodPainted(rng, n):
    """White lacquer over wood. The brush shows a little."""
    brush = spectral(n, rng, 20, 400, 0.5, (18.0, 1.0))
    base = np.ones((n, n, 3)) * rgb(0xD9D6CE) * (1 + 0.012 * spectral(n, rng, 1, 8))[..., None]
    return Maps(base, 0.03 * brush, np.clip(0.33 + 0.035 * brush + 0.03 * spectral(n, rng, 1, 10), 0, 1))


def _boards(rng, n, columns, rows, colors, gap_mm, gloss, tile):
    """Floorboards: every board is cut from another part of the tree."""
    shift = rng.random(rows) * columns
    number, u, v, row = grid(n, columns, rows, shift)
    count = columns * rows
    ring, fibre = _grain(rng, n, 150, 7.0)
    pores = _pores(rng, n, 1.45)
    ys, xs = np.mgrid[0:n, 0:n]
    jump_x, jump_y = rng.integers(0, n, count)[number], rng.integers(0, n, count)[number]
    sx, sy = (xs + jump_x) % n, (ys + jump_y) % n
    ring, fibre, pores = ring[sy, sx], fibre[sy, sx], pores[sy, sx]
    tint = rng.normal(0, 1, count)[number]
    tone = np.clip(0.36 + 0.42 * fibre - 0.26 * ring + 0.1 * tint, 0, 1)
    wide = tile / columns * 1000
    deep = tile / rows * 1000
    joint = edge(u, v, gap_mm / wide, gap_mm / deep)
    base = ramp(tone, *colors) * (1 - 0.3 * pores)[..., None] * (0.25 + 0.75 * joint)[..., None]
    traffic = spectral(n, rng, 1, 6, 0.8)
    height = 0.05 * fibre - 0.08 * pores + 1.1 * joint + 0.16 * rng.normal(0, 1, count)[number]
    marks = scratches(n, rng, 160, 0.05)
    rough = np.clip(gloss + 0.07 * traffic + 0.1 * pores + 0.16 * marks + 0.4 * (1 - joint), 0.05, 1)
    return Maps(base, height - 0.03 * marks, rough)


@surface(2.4, 2048, seed=21)
def FloorOak(rng, n):
    return _boards(rng, n, 2, 14, (0x6B4A2B, 0x8D683F, 0xA58053, 0xB89467), 1.6, 0.36, 2.4)


@surface(1.44, 2048, seed=22)
def FloorHerringbone(rng, n):
    """Dark parquet laid as herringbone."""
    ys, xs = np.mgrid[0:n, 0:n] / n
    long, blocks = 4, 2  # A block is four units long and one unit wide, eight units fill the tile.
    x, y = xs * 8, ys * 8
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    d = (cx + cy) % (2 * long)
    lies = d < long
    # Along x a block covers cells whose offset runs from 0 to 3, along y the other four offsets.
    start_x = np.where(lies, cx - d, cx)
    start_y = np.where(lies, cy, cy - (d - long))
    u = np.where(lies, (x - start_x) / long, (y - start_y) / long)
    v = np.where(lies, y - start_y, x - start_x)
    number = ((start_x % 8) * 8 + (start_y % 8)) * 2 + lies
    ring, fibre = _grain(rng, n, 96, 5.0)
    pores = _pores(rng, n, 1.45)
    jx, jy = rng.integers(0, n, 128)[number], rng.integers(0, n, 128)[number]
    px = ((u * long * n / 8) + jx).astype(int) % n
    py = ((v * n / 8) + jy).astype(int) % n
    ring, fibre, pores = ring[py, px], fibre[py, px], pores[py, px]
    tint = rng.normal(0, 1, 128)[number]
    joint = edge(u, v, 1.0 / 720, 1.0 / 180)
    tone = np.clip(0.36 + 0.42 * fibre - 0.26 * ring + 0.11 * tint, 0, 1)
    base = ramp(tone, 0x2A180E, 0x46291A, 0x5F3B25, 0x74492F) * (1 - 0.25 * pores)[..., None] * (0.3 + 0.7 * joint)[..., None]
    height = 0.04 * fibre - 0.06 * pores + 0.8 * joint + 0.12 * tint
    rough = np.clip(0.27 + 0.05 * spectral(n, rng, 1, 7) + 0.1 * pores + 0.4 * (1 - joint) + 0.14 * scratches(n, rng, 120, 0.05), 0.05, 1)
    return Maps(base, height, rough)


# ---------------------------------------------------------------------------------------------------------------------
# Stone, tiles, concrete
# ---------------------------------------------------------------------------------------------------------------------

def _veins(rng, n, count, sharp):
    """Mineral veins: long lines that fork, fade and come back."""
    field = np.zeros((n, n))
    for i in range(count):
        line = spectral(n, rng, 1, 14 + 10 * i, 2.3, (1.0, rng.uniform(1.4, 2.4))) + 0.05 * spectral(n, rng, 10, 120, 0.9)
        width = 0.35 + 0.65 * smooth(spectral(n, rng, 1, 9, 1.0), -1.0, 1.6)
        field = np.maximum(field, np.exp(-np.abs(line) * sharp / width) * smooth(spectral(n, rng, 1, 4), -0.9, 1.0) / (1 + 0.6 * i))
    return field


def _slabs(rng, n, columns, rows, joint_mm, tile):
    number, u, v, _ = grid(n, columns, rows)
    joint = edge(u, v, joint_mm / (tile / columns * 1000), joint_mm / (tile / rows * 1000))
    return number, joint, rng.normal(0, 1, columns * rows)[number]


@surface(2.4, 2048, seed=31)
def MarbleWhite(rng, n):
    veins = _veins(rng, n, 3, 9)
    cloud = spectral(n, rng, 1, 40, 1.5)
    _, joint, tint = _slabs(rng, n, 2, 2, 1.2, 2.4)
    base = ramp(0.62 + 0.13 * cloud, 0xB9B8B6, 0xD3D2CF, 0xE6E4E0)
    base = mix(base, rgb(0x7C7F85), 0.75 * veins) * (1 + 0.015 * tint)[..., None]
    base = mix(rgb(0x8A857C), base, joint)
    return Maps(base, 0.5 * joint, np.clip(0.1 + 0.03 * cloud + 0.5 * (1 - joint) + 0.05 * veins, 0.04, 1))


@surface(1.6, seed=32)
def MarbleDark(rng, n):
    veins = _veins(rng, n, 4, 30)
    cloud = spectral(n, rng, 1, 60, 1.3)
    base = mix(ramp(0.4 + 0.15 * cloud, 0x0B0B0C, 0x17171A, 0x26262A), rgb(0xC9C4BA), 0.8 * veins)
    return Maps(base, 0.01 * cloud, np.clip(0.09 + 0.02 * cloud, 0.03, 1))


@surface(1.2, seed=33)
def Terrazzo(rng, n):
    d1, d2, number = cells(n, 2600, rng)
    size = rng.random(2600)[number]
    chip = smooth(d2 - d1, 2.5, 5.0) * (size > 0.35)
    colors = np.array([rgb(c) for c in (0x8C8579, 0xB5AEA2, 0x5A5751, 0x9A7F63, 0xCFC9BD)])
    base = mix(rgb(0xA8A297) * (1 + 0.03 * spectral(n, rng, 2, 200))[..., None], colors[rng.integers(0, 5, 2600)[number]], chip)
    worn = spectral(n, rng, 1, 6)
    return Maps(base, 0.02 * chip, np.clip(0.24 + 0.06 * worn + 0.05 * (1 - chip), 0.05, 1))


@surface(1.2, seed=34)
def TileWhite(rng, n):
    """Glazed wall tiles, 20 by 10 centimetres, laid in a running bond."""
    number, u, v, _ = grid(n, 6, 12, np.arange(12) % 2 * 0.5)
    joint = edge(u, v, 2.2 / 200, 2.2 / 100)
    pillow = np.minimum(1, np.minimum(np.minimum(u, 1 - u) * 14, np.minimum(v, 1 - v) * 7)) ** 0.5
    tint = rng.normal(0, 1, 72)[number]
    base = mix(rgb(0x9A968C) * (1 + 0.06 * spectral(n, rng, 4, 200))[..., None], rgb(0xD8DAD6) * (1 + 0.012 * tint)[..., None], joint)
    tilt = rng.normal(0, 0.05, 72)[number] * (u - 0.5) + rng.normal(0, 0.05, 72)[number] * (v - 0.5)
    return Maps(base, 1.4 * joint + 0.35 * pillow + tilt * joint, np.clip(0.11 + 0.6 * (1 - joint) + 0.02 * spectral(n, rng, 1, 10), 0.04, 1))


@surface(2.4, seed=35)
def TileFloor(rng, n):
    """Large stoneware tiles, 60 centimetres."""
    number, joint, tint = _slabs(rng, n, 4, 4, 3.0, 2.4)
    speck = spectral(n, rng, 30, 500, 0.4)
    base = mix(rgb(0x5B5853), rgb(0x9B9891) * (1 + 0.03 * tint + 0.035 * speck + 0.03 * spectral(n, rng, 1, 12))[..., None], joint)
    return Maps(base, 1.2 * joint + 0.02 * speck, np.clip(0.34 + 0.05 * spectral(n, rng, 1, 7) + 0.4 * (1 - joint), 0.05, 1))


def _concrete(rng, n, dark, light):
    broad = spectral(n, rng, 1, 14, 1.3)
    mid = spectral(n, rng, 8, 120, 0.8)
    fine = spectral(n, rng, 100, 512, 0.2)
    d1, _, number = cells(n, 900, rng)
    hole = (1 - smooth(d1, 0.8, 3.2)) * (rng.random(900)[number] > 0.55)
    tone = np.clip(0.5 + 0.16 * broad + 0.07 * mid + 0.05 * fine, 0, 1)
    base = ramp(tone, dark, light) * (1 - 0.5 * hole)[..., None]
    return base, 0.25 * mid + 0.06 * fine - 1.3 * hole, broad


def _cracks(rng, n, amount):
    line = np.abs(spectral(n, rng, 2, 60, 1.35))
    return np.exp(-line * 55) * smooth(spectral(n, rng, 1, 4), amount, amount + 0.8)


@surface(4.0, 2048, seed=41)
def ConcreteFloor(rng, n):
    base, height, broad = _concrete(rng, n, 0x5A5751, 0x8D8982)
    crack = _cracks(rng, n, 0.5)
    oil = smooth(spectral(n, rng, 1, 9, 1.0), 1.15, 1.9)
    number, joint, _ = _slabs(rng, n, 1, 1, 6.0, 4.0)
    base = mix(base, rgb(0x2E2B27), 0.65 * oil) * (1 - 0.6 * crack)[..., None] * (0.35 + 0.65 * joint)[..., None]
    marks = scratches(n, rng, 260, 0.08, 1.2)
    rough = np.clip(0.62 + 0.09 * broad - 0.22 * oil + 0.1 * marks, 0.1, 1)
    return Maps(base * (1 + 0.1 * marks)[..., None], 0.5 * height - 2 * crack + 3 * joint, rough)


@surface(4.0, 2048, seed=41)
def ConcreteWet(rng, n):
    """The same floor after a roof has leaked: water fills the low places."""
    maps = ConcreteFloor(rng, n)
    low = spectral(n, np.random.default_rng(5), 1, 16, 1.5)
    depth = smooth(low + 0.1 * maps.height, 0.35, 0.8)
    damp = smooth(low, -0.35, 0.5)
    maps.base = maps.base * (1 - 0.45 * damp)[..., None]
    maps.height = maps.height * (1 - depth)
    maps.rough = mix(mix(maps.rough, 0.34, 0.7 * damp), 0.03, depth)
    return maps


@surface(2.4, 2048, seed=42)
def ConcreteWall(rng, n):
    """Cast in place: board joints and the holes of the ties."""
    base, height, broad = _concrete(rng, n, 0x6E6B66, 0x9F9C95)
    number, joint, tint = _slabs(rng, n, 1, 2, 5.0, 2.4)
    ys, xs = np.mgrid[0:n, 0:n] / n
    tie = np.zeros((n, n))
    for cx in (0.25, 0.75):
        for cy in (0.25, 0.75):
            r = np.hypot(xs - cx, ys - cy) * 2400
            tie = np.maximum(tie, 1 - smooth(r, 11, 14))
    streak = smooth(spectral(n, rng, 2, 60, 0.8, (1.0, 9.0)), 0.4, 2.6)
    base = base * (1 + 0.035 * tint)[..., None] * (1 - 0.22 * streak)[..., None] * (0.55 + 0.45 * joint)[..., None] * (1 - 0.55 * tie)[..., None]
    return Maps(base, 0.4 * height + 1.5 * joint - 9 * tie, np.clip(0.72 + 0.05 * broad, 0, 1))


@surface(2.0, seed=43)
def AsphaltWet(rng, n):
    d1, d2, number = cells(n, 21000, rng)
    stone = np.clip(1 - d1 / (d2 + 1e-3), 0, 1)
    gray = rng.random(21000)[number]
    low = spectral(n, rng, 1, 14, 1.4)
    depth = smooth(low, 0.45, 0.95)
    base = ramp(0.3 + 0.5 * gray * stone, 0x0C0D0F, 0x1B1C1E, 0x343433) * (1 - 0.3 * depth)[..., None]
    height = 1.6 * stone * (1 - depth) + 0.5 * low * (1 - depth)
    return Maps(base, height, mix(np.clip(0.42 + 0.2 * (1 - stone), 0, 1), 0.03, depth))


@surface(1.2, seed=44)
def Brick(rng, n):
    number, u, v, _ = grid(n, 5, 16, np.arange(16) % 2 * 0.5 + 0.02 * rng.normal(size=16))
    rough_edge = spectral(n, rng, 20, 200, 0.7)
    joint = edge(np.clip(u + 0.012 * rough_edge, 0, 1), np.clip(v + 0.035 * rough_edge, 0, 1), 9 / 240, 9 / 75)
    tint = rng.normal(0, 1, 80)[number]
    clay = ramp(0.5 + 0.2 * tint + 0.09 * spectral(n, rng, 4, 200, 0.7), 0x4E2A20, 0x7C4433, 0x97604A)
    base = mix(rgb(0x7E786F) * (1 + 0.08 * spectral(n, rng, 10, 400, 0.4))[..., None], clay, joint)
    height = 5.5 * joint + 0.35 * spectral(n, rng, 10, 400, 0.6) + 0.3 * tint * joint
    return Maps(base, height, np.clip(0.86 - 0.08 * joint, 0, 1))


@surface(1.6, seed=45)
def BlockPainted(rng, n):
    """Concrete blocks under many coats of paint, as in the corridors of old offices."""
    number, u, v, _ = grid(n, 4, 8, np.arange(8) % 2 * 0.5)
    joint = edge(u, v, 11 / 400, 11 / 200)
    pits = smooth(spectral(n, rng, 60, 400, 0.5), 1.2, 2.4) * joint
    coat = spectral(n, rng, 20, 260, 0.6)
    drip = smooth(spectral(n, rng, 2, 40, 0.9, (1.0, 7.0)), 1.0, 2.8)
    base = np.ones((n, n, 3)) * rgb(0xC6C3B8) * (1 + 0.02 * spectral(n, rng, 1, 9) - 0.13 * drip - 0.25 * pits)[..., None]
    return Maps(base, 2.2 * joint + 0.12 * coat - 1.1 * pits, np.clip(0.44 + 0.04 * coat + 0.05 * spectral(n, rng, 1, 8), 0, 1))


# ---------------------------------------------------------------------------------------------------------------------
# Walls and ceilings
# ---------------------------------------------------------------------------------------------------------------------

@surface(2.0, seed=51)
def Plaster(rng, n):
    """Painted with a roller. White, so a room can tint it."""
    roller = spectral(n, rng, 70, 330, 0.3)
    trowel = spectral(n, rng, 2, 16, 1.0)
    base = np.ones((n, n, 3)) * rgb(0xDAD9D6) * (1 + 0.008 * spectral(n, rng, 1, 9) + 0.006 * roller)[..., None]
    return Maps(base, 0.09 * roller + 0.35 * trowel, np.clip(0.74 + 0.02 * roller, 0, 1))


@surface(2.4, seed=52)
def PlasterOld(rng, n):
    """Repainted too often, with cracks and a stain where the pipe runs."""
    maps = Plaster(rng, n)
    crack = _cracks(rng, n, 0.2)
    stain = smooth(spectral(n, rng, 1, 14, 1.3), 0.5, 2.2)
    flake = smooth(spectral(n, rng, 3, 90, 1.0), 2.0, 2.15)
    base = mix(maps.base, rgb(0xA08A66), 0.35 * stain) * (1 - 0.55 * crack)[..., None]
    maps.base = mix(base, rgb(0x9C978C), flake)
    maps.height = maps.height * 1.4 - 1.2 * crack - 0.8 * flake
    maps.rough = np.clip(maps.rough + 0.08 * flake, 0, 1)
    return maps


@surface(0.62, seed=53)
def Wallpaper(rng, n):
    """A damask of two greens. The ornament has more sheen than the ground."""
    ornament = _damask(n)
    weave = spectral(n, rng, 100, 512, 0.1, (1.0, 6.0))
    base = mix(rgb(0x2C3A33), rgb(0x4A5B4C), ornament) * (1 + 0.03 * weave + 0.03 * spectral(n, rng, 1, 6))[..., None]
    return Maps(base, 0.12 * ornament + 0.02 * weave, np.clip(0.66 - 0.2 * ornament, 0, 1))


def _damask(n):
    import skia

    surface_ = skia.Surface(n, n)
    canvas = surface_.getCanvas()
    canvas.clear(skia.ColorBLACK)
    paint = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE)
    line = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE, Style=skia.Paint.kStroke_Style, StrokeWidth=0.012)
    dark = skia.Paint(AntiAlias=True, Color=skia.ColorBLACK)

    def leaf(angle, reach, width, at=(0.0, 0.0)):
        canvas.save()
        canvas.translate(*at)
        canvas.rotate(angle)
        path = skia.Path()
        path.moveTo(0, 0)
        path.cubicTo(width, -reach * 0.3, width * 0.9, -reach * 0.75, 0, -reach)
        path.cubicTo(-width * 0.9, -reach * 0.75, -width, -reach * 0.3, 0, 0)
        canvas.drawPath(path, paint)
        vein = skia.Paint(dark)
        vein.setStyle(skia.Paint.kStroke_Style)
        vein.setStrokeWidth(0.007)
        canvas.drawLine(0, -reach * 0.12, 0, -reach * 0.85, vein)
        canvas.restore()

    def motif():
        for angle in (0, 38, -38, 78, -78):
            leaf(angle, 0.2 if angle == 0 else 0.16, 0.05)
        for angle in (120, -120, 160, -160):
            leaf(angle, 0.13, 0.04)
        canvas.drawCircle(0, 0, 0.035, dark)
        canvas.drawCircle(0, 0, 0.02, paint)
        for side in (1, -1):
            path = skia.Path()
            path.moveTo(0, 0.24)
            path.cubicTo(side * 0.17, 0.2, side * 0.23, 0.02, side * 0.2, -0.12)
            path.cubicTo(side * 0.18, -0.22, side * 0.08, -0.25, side * 0.09, -0.16)
            canvas.drawPath(path, line)
            for t, turn in ((0.15, 62), (0.02, 80), (-0.1, 55)):
                leaf(side * turn, 0.07, 0.022, (side * (0.17 + 0.04 * (0.15 - t)), t))

    canvas.scale(n, n)
    band = skia.Paint(line)
    band.setStrokeWidth(0.03)
    core = skia.Paint(dark)
    core.setStyle(skia.Paint.kStroke_Style)
    core.setStrokeWidth(0.011)
    for x in (-0.5, 0.0, 0.5, 1.0):
        for side in (1, -1):
            for paint_ in (band, core):
                path = skia.Path()
                start = x + 0.25
                path.moveTo(start, -0.5)
                for half in range(4):
                    y = -0.5 + half * 0.5
                    to = side * 0.25 * (1 if half % 2 == 0 else -1)
                    path.cubicTo(start, y + 0.2, start + to, y + 0.3, start + to, y + 0.5)
                    start += to
                canvas.drawPath(path, paint_)
    for x, y in ((0.5, 0.5), (0, 0), (1, 0), (0, 1), (1, 1)):
        canvas.save()
        canvas.translate(x, y)
        canvas.drawCircle(0, 0, 0.31, dark)
        canvas.scale(1.1, 1.18)
        motif()
        canvas.restore()
    return blur(surface_.toarray(colorType=skia.kRGBA_8888_ColorType)[..., 0] / 255.0, 1.0)


@surface(1.2, seed=54)
def CeilingTile(rng, n):
    """Mineral fibre with its worm-like fissures, two tiles across."""
    fissure = smooth(np.abs(spectral(n, rng, 20, 160, 0.9)), 0.0, 0.16)
    patch = smooth(spectral(n, rng, 8, 60, 0.8), 0.1, 0.9)
    hole = (1 - fissure) * patch
    d1, _, number = cells(n, 5200, rng)
    dots = (1 - smooth(d1, 1.0, 2.6)) * (rng.random(5200)[number] > 0.5)
    deep = np.maximum(hole, dots)
    base = np.ones((n, n, 3)) * rgb(0xD3D1CA) * (1 - 0.45 * deep + 0.01 * spectral(n, rng, 1, 8))[..., None]
    return Maps(base, -1.6 * deep + 0.05 * spectral(n, rng, 60, 500, 0.2), np.full((n, n), 0.92))


@surface(0.6, seed=55)
def PanelPerforated(rng, n):
    """Sheet with a grid of holes that swallows sound."""
    _, u, v, _ = grid(n, 32, 32)
    hole = 1 - smooth(np.hypot(u - 0.5, v - 0.5), 0.2, 0.27)
    coat = spectral(n, rng, 80, 400, 0.2)
    base = np.ones((n, n, 3)) * rgb(0xB9B8B2) * (1 - 0.9 * hole)[..., None]
    return Maps(base, -2.2 * hole + 0.02 * coat, np.clip(0.5 + 0.02 * coat + 0.3 * hole, 0, 1))


# ---------------------------------------------------------------------------------------------------------------------
# Cloth and leather
# ---------------------------------------------------------------------------------------------------------------------

def _weave(rng, n, threads, twill=0, slub=0.0):
    """Threads over and under each other. Returns height 0 to 1 and which system of threads is on top."""
    ys, xs = np.mgrid[0:n, 0:n] / n
    x = xs * threads + slub * spectral(n, rng, 2, 60, 0.8, (1.0, 4.0))
    y = ys * threads + slub * spectral(n, rng, 2, 60, 0.8, (4.0, 1.0))
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    over = (cx + cy) % 2 == 0 if twill == 0 else (cx + cy) % (twill + 1) != 0
    along_x = np.sin((y - cy) * np.pi) * (0.55 + 0.45 * np.sin((x - cx) * np.pi))
    along_y = np.sin((x - cx) * np.pi) * (0.55 + 0.45 * np.sin((y - cy) * np.pi))
    return np.where(over, along_x, along_y), over


def _cloth(rng, n, color, threads, depth, contrast=0.35, twill=0, slub=0.1, spread=0.05):
    high, over = _weave(rng, n, threads, twill, slub)
    tone = 1 - contrast * (1 - high) + spread * spectral(n, rng, 2, 120, 0.6) * 0.5 + np.where(over, spread, -spread)
    base = np.ones((n, n, 3)) * rgb(color) * tone[..., None]
    return Maps(base, depth * high, np.clip(0.9 - 0.12 * high, 0, 1))


@surface(0.25, 512, seed=61)
def FabricLinen(rng, n):
    return _cloth(rng, n, 0xC9C1B1, 104, 0.2, slub=0.16, spread=0.06)


@surface(0.3, 512, seed=62)
def FabricSofa(rng, n):
    return _cloth(rng, n, 0x8C8A86, 72, 0.4, 0.45, slub=0.1, spread=0.09)


@surface(0.2, 512, seed=63)
def FabricWool(rng, n):
    """Fine twill of a suit. White, so the wardrobe can tint it."""
    return _cloth(rng, n, 0xCFCFCF, 160, 0.1, 0.35, twill=2, slub=0.15, spread=0.06)


@surface(0.15, 512, seed=64)
def FabricCotton(rng, n):
    return _cloth(rng, n, 0xE6E6E4, 150, 0.05, 0.14, slub=0.2, spread=0.015)


@surface(0.2, 512, seed=65)
def FabricCrepe(rng, n):
    maps = _cloth(rng, n, 0xCDCDCD, 170, 0.06, 0.2, slub=0.14, spread=0.02)
    maps.height = maps.height + 0.05 * spectral(n, rng, 20, 200, 0.6)
    return maps


@surface(0.4, 512, seed=66)
def FabricVelvet(rng, n):
    pile = spectral(n, rng, 40, 256, 0.2)
    crush = spectral(n, rng, 1, 12, 1.2)
    base = np.ones((n, n, 3)) * rgb(0x55131B) * (0.95 + 0.08 * pile + 0.035 * crush)[..., None]
    return Maps(base, 0.06 * pile + 0.12 * crush, np.clip(0.8 - 0.05 * crush, 0, 1))


@surface(1.0, seed=67)
def CarpetOffice(rng, n):
    """Loop pile tiles of half a metre, turned against each other."""
    ys, xs = np.mgrid[0:n, 0:n]
    quarter = ((xs * 2 // n) + (ys * 2 // n)) % 2 == 0
    loops, _ = _weave(rng, n, 170, 0, 0.5)
    stripe = spectral(n, rng, 2, 200, 0.5, (1.0, 14.0))
    stripe = np.where(quarter, stripe, stripe.T)
    _, joint, _ = _slabs(rng, n, 2, 2, 1.0, 1.0)
    tone = np.clip(0.45 + 0.17 * stripe + 0.12 * spectral(n, rng, 60, 500, 0.1), 0, 1)
    base = ramp(tone, 0x23262C, 0x3A3F48, 0x545A64) * (0.55 + 0.45 * loops)[..., None] * (0.6 + 0.4 * joint)[..., None]
    return Maps(base, 1.6 * loops + 0.8 * joint, np.full((n, n), 0.96))


@surface(0.5, 512, seed=68)
def CarpetPlain(rng, n):
    pile = spectral(n, rng, 40, 256, 0.15)
    base = np.ones((n, n, 3)) * rgb(0xA79B8B) * (0.9 + 0.14 * pile + 0.05 * spectral(n, rng, 1, 14))[..., None]
    return Maps(base, 1.2 * pile, np.full((n, n), 0.97))


def _leather(rng, n, color, wear):
    d1, d2, _ = cells(n, 9000, rng)
    grain = smooth((d2 - d1) / (d1 + d2 + 1e-6), 0.02, 0.4)
    crease = np.exp(-np.abs(spectral(n, rng, 2, 26, 1.2)) * 14) * smooth(spectral(n, rng, 1, 5), 0.0, 1.5)
    broad = spectral(n, rng, 1, 14, 1.0)
    rub = smooth(blur(broad, n / 60), -0.6, 1.4) * wear
    base = np.ones((n, n, 3)) * rgb(color) * (0.76 + 0.26 * grain + 0.05 * broad - 0.22 * crease)[..., None]
    base = mix(base, base * 1.18, rub)
    return Maps(base, 0.13 * grain - 0.3 * crease, np.clip(0.52 - 0.14 * grain + 0.05 * broad + 0.12 * crease, 0.1, 1))


@surface(0.5, seed=71)
def LeatherBrown(rng, n):
    return _leather(rng, n, 0x4A2415, 1.0)


@surface(0.5, seed=72)
def LeatherBlack(rng, n):
    return _leather(rng, n, 0x1B1A1A, 0.4)


# ---------------------------------------------------------------------------------------------------------------------
# Metal, plastic, board
# ---------------------------------------------------------------------------------------------------------------------

def _smudge(rng, n):
    """Fingers, dust and wiping."""
    return 0.6 * spectral(n, rng, 1, 26, 1.1) + 0.4 * spectral(n, rng, 2, 90, 0.8, (1.0, 3.0))


@surface(0.6, seed=81)
def SteelBrushed(rng, n):
    line = spectral(n, rng, 2, 512, 0.25, (60.0, 1.0))
    base = np.ones((n, n, 3)) * rgb(0xB9BABB) * (1 + 0.035 * line)[..., None]
    return Maps(base, 0.006 * line, np.clip(0.31 + 0.035 * line + 0.05 * _smudge(rng, n), 0.05, 1), 1.0)


@surface(0.5, seed=82)
def SteelScratched(rng, n):
    """Blades, tools and handles."""
    marks = np.maximum(scratches(n, rng, 900, 0.12, 0.7), 0.6 * scratches(n, rng, 500, 0.4, 0.6, 0.3))
    base = np.ones((n, n, 3)) * rgb(0xA9A9A8) * (1 + 0.04 * spectral(n, rng, 1, 30) + 0.12 * marks)[..., None]
    return Maps(base, -0.012 * marks, np.clip(0.26 + 0.16 * marks + 0.07 * _smudge(rng, n), 0.05, 1), 1.0)


@surface(1.0, seed=83)
def SteelPainted(rng, n):
    """Grey enamel. It is gone where things have hit it, and rust starts there."""
    chip_field = spectral(n, rng, 6, 200, 0.9)
    chip = smooth(chip_field, 2.45, 2.6)
    halo = smooth(chip_field, 2.1, 2.5) * (1 - chip)
    peel = spectral(n, rng, 40, 300, 0.4)
    dirt = smooth(spectral(n, rng, 1, 30, 1.1), 0.4, 2.6)
    base = np.ones((n, n, 3)) * rgb(0xAAB0AE) * (1 + 0.01 * peel - 0.18 * dirt)[..., None]
    base = mix(mix(base, rgb(0x6E4A30), 0.7 * halo), rgb(0x5B4A40), chip)
    marks = scratches(n, rng, 120, 0.07)
    return Maps(base, 0.02 * peel - 0.1 * chip, np.clip(0.38 + 0.02 * peel + 0.14 * dirt + 0.3 * chip + 0.1 * marks, 0, 1), 0.7 * chip)


@surface(0.8, seed=84)
def SteelGalvanized(rng, n):
    d1, d2, number = cells(n, 1500, rng, (1.0, 0.8))
    tone = rng.random(1500)[number]
    line = spectral(n, rng, 10, 300, 0.5)
    base = np.ones((n, n, 3)) * rgb(0x9DA2A5) * (0.94 + 0.09 * tone + 0.03 * line)[..., None]
    white = smooth(spectral(n, rng, 1, 40, 1.0), 0.9, 2.6)
    base = mix(base, rgb(0xB5B7B4), 0.5 * white)
    return Maps(base, 0.01 * line, np.clip(0.4 + 0.09 * tone + 0.2 * white, 0, 1), 1 - 0.6 * white)


@surface(1.0, seed=85)
def Rust(rng, n):
    broad = spectral(n, rng, 1, 40, 1.1)
    fine = spectral(n, rng, 30, 500, 0.4)
    tone = np.clip(0.45 + 0.2 * broad + 0.1 * fine, 0, 1)
    metal = smooth(broad, 1.0, 1.8)
    base = mix(ramp(tone, 0x2E1710, 0x5E2F1A, 0x8A4A24, 0xA5683B), rgb(0x6F6C69), metal)
    return Maps(base, 0.35 * fine * (1 - metal) + 0.3 * broad, np.clip(0.86 - 0.35 * metal, 0, 1), 0.8 * metal)


@surface(0.4, 512, seed=86)
def Brass(rng, n):
    tarnish = smooth(spectral(n, rng, 1, 26, 1.7), -1.0, 3.0)
    marks = scratches(n, rng, 260, 0.12, 0.6)
    base = mix(rgb(0xC9A55E) * (1 + 0.04 * marks)[..., None], rgb(0x94723A), 0.55 * tarnish)
    return Maps(base, -0.006 * marks, np.clip(0.2 + 0.2 * tarnish + 0.1 * marks, 0, 1), 1.0)


@surface(0.3, 512, seed=87)
def PlasticFine(rng, n):
    """The fine grain of moulded housings. White, so it can be tinted."""
    grain = spectral(n, rng, 50, 230, 0.2)
    smudge = _smudge(rng, n)
    base = np.ones((n, n, 3)) * rgb(0xDADADA) * (1 + 0.01 * smudge)[..., None]
    return Maps(base, 0.02 * grain, np.clip(0.44 + 0.03 * grain + 0.05 * smudge, 0, 1))


@surface(0.6, 512, seed=88)
def Smooth(rng, n):
    """Lacquer, glass and porcelain: flat, but touched."""
    smudge = _smudge(rng, n)
    return Maps(np.ones((n, n, 3)) * rgb(0xEDEDED), np.zeros((n, n)), np.clip(0.1 + 0.045 * smudge, 0.02, 1))


@surface(0.5, 512, seed=89)
def RubberMat(rng, n):
    _, u, v, _ = grid(n, 12, 12)
    stud = 1 - smooth(np.hypot(u - 0.5, v - 0.5), 0.27, 0.34)
    dust = spectral(n, rng, 1, 60, 0.8)
    base = np.ones((n, n, 3)) * rgb(0x1E1F20) * (1 + 0.25 * smooth(dust, 0, 2.5) + 0.12 * stud)[..., None]
    return Maps(base, 1.4 * stud + 0.02 * spectral(n, rng, 50, 250, 0.2), np.clip(0.78 - 0.12 * stud, 0, 1))


@surface(0.6, seed=90)
def Cardboard(rng, n):
    ys, _ = np.mgrid[0:n, 0:n] / n
    flute = np.sin(ys * 2 * np.pi * 92)
    fibre = spectral(n, rng, 10, 500, 0.4, (3.0, 1.0))
    scuff = smooth(spectral(n, rng, 2, 60, 1.0), 1.0, 2.6)
    base = np.ones((n, n, 3)) * rgb(0x9A7A55) * (1 + 0.03 * flute + 0.05 * fibre + 0.02 * spectral(n, rng, 1, 9))[..., None]
    return Maps(mix(base, rgb(0xB59A78), 0.4 * scuff), 0.05 * flute + 0.02 * fibre, np.clip(0.84 + 0.02 * fibre, 0, 1))


@surface(0.3, 512, seed=91)
def Paper(rng, n):
    fibre = spectral(n, rng, 10, 250, 0.4)
    base = np.ones((n, n, 3)) * rgb(0xE4E0D5) * (1 + 0.012 * fibre)[..., None]
    return Maps(base, 0.012 * fibre, np.full((n, n), 0.86))


@surface(0.4, 512, seed=92)
def Foam(rng, n):
    d1, d2, _ = cells(n, 5200, rng)
    hole = smooth(d1, 0.5, 5.0)
    base = np.ones((n, n, 3)) * rgb(0x34363A) * (0.6 + 0.4 * hole)[..., None]
    return Maps(base, 0.5 * hole, np.full((n, n), 0.95))


@surface(1.0, 512, seed=93)
def Skin(rng, n):
    """Pores for a detail layer, 10 centimetres of skin per tile when it is used at a tiling of ten."""
    d1, d2, _ = cells(n, 3400, rng)
    lines = smooth((d2 - d1) / (d1 + d2 + 1e-6), 0.0, 0.35)
    d3, _, number = cells(n, 1500, rng)
    pore = (1 - smooth(d3, 0.6, 2.6)) * (0.4 + 0.6 * rng.random(1500)[number])
    height = 0.6 * lines - 1.1 * pore
    return Maps(np.full((n, n, 3), 0.5), height, np.clip(0.5 - 0.12 * lines + 0.2 * pore, 0, 1))
