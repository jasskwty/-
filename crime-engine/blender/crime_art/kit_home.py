"""Kitchen, bedroom and shop: the pieces that kit.py does not have. The same rules apply."""

import math
from functools import lru_cache

import numpy as np

from .kit import FRONT_, UP_, _rng, cupboard_leaf, cushion, drawer_box, knob, legs, on_top, pull
from .mesh import Shape, ball, box, circle, curve, cylinder, join, lathe, loft, picture, pipe, prism, rectangle, rounded, sheet, sweep, torus, tube
from .stage import Anchor, Lamp, Part, Piece
from .textures.noise import spectral

# ---------------------------------------------------------------------------------------------------------------------
# Kitchen
# ---------------------------------------------------------------------------------------------------------------------


def _oblong(x, y, radius, segments, at):
    """A rounded rectangle around a point."""
    return np.array(rectangle(x, y, radius, segments)) + at


@lru_cache(None)
def tap(metal="Chrome"):
    neck = curve([(0, 0, 0.02), (0, 0, 0.22), (0, -0.05, 0.31), (0, -0.14, 0.31), (0, -0.18, 0.24)], 8)
    return cylinder(0.026, 0.03, metal, bevel=0.004, sides=28) + tube(neck, 0.012, metal, 14, detail=1, smooth=False) + tube([(0.02, 0, 0.055), (0.075, -0.01, 0.085)], 0.007, metal, 12, smooth=False)


@lru_cache(None)
def pot(r=0.11, h=0.12, mat="SteelBrushed"):
    body = lathe(rounded([(0, 0), (r, 0, 0.012), (r, h, 0.002), (r - 0.004, h, 0.001), (r - 0.004, 0.006, 0.01), (0, 0.005)], 0.002, 4, closed=False), mat, 44)
    lid = lathe(rounded([(0, h + 0.026), (r * 0.5, h + 0.021), (r + 0.003, h + 0.004), (r + 0.003, h), (0, h)], 0.003, 4, closed=False)[::-1], mat, 44)
    grips = [tube([(s * (r - 0.002), -0.03, h * 0.8), (s * (r + 0.03), -0.026, h * 0.8), (s * (r + 0.03), 0.026, h * 0.8), (s * (r - 0.002), 0.03, h * 0.8)], 0.0055, "PlasticBlack", 10) for s in (-1, 1)]
    return join([body, lid, ball(0.014, "PlasticBlack", 18, 12).move(z=h + 0.022)] + grips)


@lru_cache(None)
def kettle(mat="SteelBrushed"):
    body = lathe(rounded([(0, 0.02), (0.082, 0.02, 0.01), (0.07, 0.19, 0.03), (0.03, 0.215, 0.01), (0, 0.216)], 0.002, 6, closed=False), mat, 44)
    return body + cylinder(0.085, 0.02, "PlasticBlack", bevel=0.004, sides=40) + tube([(0, 0.05, 0.2), (0, 0.13, 0.2), (0, 0.14, 0.1), (0, 0.082, 0.05)], 0.0105, "PlasticBlack", 12, scales=(1, 1.2, 1.1, 0.9)) + tube([(0, -0.055, 0.15), (0, -0.105, 0.195)], 0.016, mat, 14, scales=(1.3, 0.8), smooth=False) + ball(0.012, "PlasticBlack", 16, 10).move(z=0.214)


@lru_cache(None)
def bottle(mat="GlassGreen", h=0.3, r=0.036):
    line = rounded([(0, 0), (r, 0, 0.006), (r, h * 0.62, 0.03), (r * 0.36, h * 0.78, 0.02), (r * 0.36, h, 0.002), (0, h)], 0.002, 6, closed=False)
    label = lathe([(r + 0.0006, h * 0.18), (r + 0.0006, h * 0.5)], "Paper", 28)
    return lathe(line, mat, 28) + label + cylinder(r * 0.4, 0.02, "PlasticBlack", bevel=0.002, sides=20).move(z=h - 0.012)


@lru_cache(None)
def fruit_bowl():
    rng = _rng(5)
    bowl = lathe(rounded([(0, 0.006), (0.05, 0.0, 0.004), (0.14, 0.075, 0.03), (0.137, 0.078, 0.002), (0.05, 0.01, 0.03), (0, 0.01)], 0.002, 6, closed=False), "Porcelain", 44)
    fruit = []
    for i, (x, y, z) in enumerate(((0.045, 0.02, 0.02), (-0.045, 0.03, 0.02), (0.0, -0.05, 0.02), (0.0, 0.01, 0.075))):
        mat = ("LacquerRed", "PlasticOrange", "PlasticGreen", "PlasticOrange")[i]
        q = ball(0.037, mat, 22, 14)
        q.points[:, 2] -= 0.01 * np.exp(-((q.points[:, 0] ** 2 + q.points[:, 1] ** 2) / 0.00018)) * (q.points[:, 2] > 0.037)
        fruit.append((q + cylinder(0.0014, 0.014, "WoodBlack", bevel=0, sides=6).move(z=0.066)).turn(rng.uniform(-20, 20), rng.uniform(-20, 20)).move(x, y, z))
    return join([bowl] + fruit)


@lru_cache(None)
def kitchen(w=3.0, front="WoodPainted", top="MarbleDark", splash="TileWhite", metal="SteelBrushed", wall_units=True, seed=2):
    """A kitchen along a wall: cupboards, sink, stove with oven and hood. Its back is at y = 0.3."""
    d, h, foot = 0.6, 0.9, 0.1
    t = 0.04
    units = max(4, round(w / 0.6))
    each = w / units
    parts = [box(w - 0.02, d - 0.09, foot, "PlasticBlack", 0).move(0, 0.03), box(w, d - 0.04, h - foot - t, front, 0.0, grain="z").move(0, 0.02, foot)]
    sink_at, stove_at = 1, units - 2
    x_of = lambda i: -w / 2 + each * (i + 0.5)
    for i in range(units):
        x = x_of(i)
        if i == stove_at:
            parts += [box(each - 0.006, 0.022, h - foot - t - 0.13, metal, 0.004).move(x, -d / 2 + 0.028, foot + 0.002), box(each - 0.12, 0.006, 0.34, "GlassSmoked", 0.003).move(x, -d / 2 + 0.0155, foot + 0.15), box(each - 0.006, 0.022, 0.12, metal, 0.004).move(x, -d / 2 + 0.028, h - t - 0.125)]
            parts.append(tube([(x - each / 2 + 0.06, -d / 2 + 0.015, 0.63), (x - each / 2 + 0.06, -d / 2 - 0.02, 0.63), (x + each / 2 - 0.06, -d / 2 - 0.02, 0.63), (x + each / 2 - 0.06, -d / 2 + 0.015, 0.63)], 0.008, "Chrome", 12, smooth=False))
            parts += [cylinder(0.019, 0.026, "PlasticBlack", bevel=0.004, sides=24).turn(x=90).move(x + k * 0.1 - 0.2, -d / 2 + 0.018, h - t - 0.065) for k in range(5)]
        elif i == units - 1 or i == 0:
            z = foot + 0.003
            for dh in (0.31, 0.25, 0.19):
                parts.append(box(each - 0.006, 0.02, dh - 0.006, front, 0.003, grain="x").move(x, -d / 2 + 0.028, z))
                parts.append(pull(0.16).move(x, -d / 2 + 0.018, z + dh - 0.045))
                z += dh
        else:
            leaf = cupboard_leaf(each - 0.006, h - foot - t - 0.006, front, "SteelBrushed")
            parts.append((leaf if i % 2 else leaf.mirror("x").move(x=each - 0.006)).move(x - each / 2 + 0.003, -d / 2 + 0.028, foot + 0.003))
    # Worktop with an opening for the sink.
    sx, sw, sd = x_of(sink_at) + each * 0.35, each * 1.15, 0.4
    sx = max(sx, -w / 2 + sw / 2 + 0.06)
    top_ring = prism(np.array([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]), t, top, 0.004, 2, holes=[_oblong(sw, sd, 0.04, 6, (sx, -0.02))])
    parts.append(top_ring.move(z=h - t))
    basin = [(_oblong(sw * s, sd * s2, 0.04 + 0.02 * k, 6, (sx, -0.02)), z) for k, (s, s2, z) in enumerate(((1.0, 1.0, h - 0.002), (0.985, 0.98, h - 0.012), (0.965, 0.95, h - 0.17), (0.86, 0.8, h - 0.185), (0.1, 0.12, h - 0.19)))]
    parts.append(loft([np.column_stack([ring, np.full(len(ring), z)]) for ring, z in basin][::-1], metal, caps=(True, False)).flipped())
    rim = _oblong(sw + 0.03, sd + 0.03, 0.05, 6, (sx, -0.02))
    parts.append(prism(rim, 0.003, metal, 0.0012, holes=[_oblong(sw, sd, 0.04, 6, (sx, -0.02))]).move(z=h))
    parts += [lathe([(0.03, 0.0), (0.024, -0.004), (0, -0.004)], "Chrome", 28).flipped().move(sx, -0.02, h - 0.184), tap().move(sx, d / 2 - 0.075, h)]
    # Hob, pan, hood.
    hx = x_of(stove_at)
    parts += [box(each - 0.03, 0.5, 0.008, "LacquerBlack", 0.003).move(hx, -0.01, h)] + [torus(r, 0.0011, "PlasticGray", 40, 4).move(hx + x, -0.01 + y, h + 0.0081) for x, y, r in ((-0.13, -0.12, 0.09), (0.13, -0.12, 0.075), (-0.13, 0.12, 0.075), (0.13, 0.12, 0.09))]
    parts.append(pot().turn(z=20).move(hx + 0.13, 0.11, h + 0.009))
    parts.append(sheet(w, 0.55, splash).turn(x=90).move(0, d / 2 - 0.004, h + 0.275))
    lamps = []
    if wall_units:
        z0, wh, wd = 1.45, 0.74, 0.34
        yw = d / 2 - wd / 2
        for i in range(units):
            x = x_of(i)
            if i == stove_at:
                hood = [(_oblong(each - 0.02, 0.44, 0.01, 2, (hx, d / 2 - 0.22)), z0 + 0.12), (_oblong(each - 0.02, 0.44, 0.01, 2, (hx, d / 2 - 0.22)), z0 + 0.17), (_oblong(0.26, 0.24, 0.01, 2, (hx, d / 2 - 0.12)), z0 + 0.32), (_oblong(0.26, 0.24, 0.01, 2, (hx, d / 2 - 0.12)), z0 + wh)]
                parts.append(loft([np.column_stack([ring, np.full(len(ring), z)]) for ring, z in hood], metal))
                continue
            parts.append(box(each - 0.001, wd - 0.02, wh, front, 0.0, grain="z").move(x, yw + 0.01, z0))
            leaf = cupboard_leaf(each - 0.006, wh - 0.006, front, "SteelBrushed")
            leaf_ = leaf if i % 2 else leaf.mirror("x").move(x=each - 0.006)
            parts.append(leaf_.move(x - each / 2 + 0.003, yw - wd / 2 + 0.01, z0 + 0.003))
        parts.append(box(w - each * 1.6, 0.03, 0.012, "LampWarm", 0.002).move(-each * 0.8, d / 2 - 0.12, z0 - 0.013))
        lamps.append(Lamp((-each * 0.8, d / 2 - 0.13, z0 - 0.02), 620, 3000, "Tube", (0, -0.25, -1), size=(w - each * 1.7, 0.02), range=3.2, shadows=False, haze=0.0))
    counter = [Anchor("Counter", (x_of(units - 1) - 0.02, -0.12, h)), Anchor("Counter", (-w / 2 + 0.2 if sx - sw / 2 + w / 2 > 0.42 else sx + sw / 2 + 0.2, -0.13, h))]
    parts += [kettle().turn(z=-60).move(x_of(units - 1) + 0.08, 0.14, h), bottle("GlassGreen", 0.27, 0.03).move(sx + sw / 2 + 0.12, d / 2 - 0.09, h), bottle("GlassAmber", 0.23, 0.028).move(sx + sw / 2 + 0.2, d / 2 - 0.1, h)]
    return Piece(join(parts), anchors=counter, lamps=lamps, width=w, depth=d, height=2.2)


@lru_cache(None)
def fridge(mat="SteelBrushed", w=0.62, d=0.64, h=1.86):
    split = 0.62
    parts = [box(w - 0.004, d - 0.07, h - 0.02, "PlasticGray", 0.004).move(0, 0.035, 0.02), box(w, 0.06, split - 0.03, mat, 0.008, 3).move(0, -d / 2 + 0.032, 0.03), box(w, 0.06, h - split - 0.006, mat, 0.008, 3).move(0, -d / 2 + 0.032, split + 0.006)]
    for z0, z1 in ((split + 0.1, split + 0.62), (split - 0.42, split - 0.08)):
        parts.append(tube([(-w / 2 + 0.05, -d / 2 + 0.004, z0), (-w / 2 + 0.05, -d / 2 - 0.035, z0), (-w / 2 + 0.05, -d / 2 - 0.035, z1), (-w / 2 + 0.05, -d / 2 + 0.004, z1)], 0.0085, "Chrome", 12, smooth=False))
    rng = _rng(8)
    for i, (x, z, a) in enumerate(((0.04, 1.42, 4), (0.16, 1.3, -6), (0.09, 1.16, 2))):
        parts.append((picture(0.1, 0.072 if i else 0.14, "Note" if i else "Receipt", 0.0) + cylinder(0.011, 0.004, ("PlasticRed", "PlasticBlue", "PlasticYellow")[i], bevel=0.001, sides=18).move(0, 0.03 if i else 0.055, 0)).turn(z=a).turn(x=90).move(x, -d / 2 - 0.0015, z))
    return Piece(join(parts), width=w, depth=d, height=h)


@lru_cache(None)
def microwave():
    parts = [box(0.48, 0.34, 0.28, "PlasticBlack", 0.006), box(0.34, 0.008, 0.23, "GlassSmoked", 0.003).move(-0.055, -0.172, 0.025), box(0.1, 0.006, 0.23, "PlasticGray", 0.002).move(0.18, -0.171, 0.025), box(0.07, 0.003, 0.024, "LampGreen", 0.0005).move(0.18, -0.1745, 0.21)]
    parts += [box(0.018, 0.004, 0.013, "PlasticLight", 0.001).move(0.158 + 0.022 * i, -0.1745, 0.06 + 0.024 * j) for i in range(3) for j in range(5)]
    return join(parts)


# ---------------------------------------------------------------------------------------------------------------------
# Living room and bedroom
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def television(w=1.24, screen="LacquerBlack"):
    h = w * 9 / 16
    parts = [box(w, 0.035, h, "PlasticBlack", 0.004).move(z=0.07), box(w - 0.012, 0.003, h - 0.016, screen, 0).move(0, -0.018, 0.078)]
    parts += [sweep(rectangle(0.03, 0.012, 0.003, 2), [(x * w * 0.33, -0.12, 0.013), (x * w * 0.33, 0, 0.08), (x * w * 0.33, 0.12, 0.013)], "PlasticBlack", up=(1, 0, 0)) for x in (-1, 1)]
    return Piece(join(parts), width=w, depth=0.26, height=h + 0.07)


@lru_cache(None)
def bed(w=1.6, l=2.05, wood="WoodWalnut", cover="CushionTeal", sheet_mat="ClothWhite", messy=0.35, seed=4):
    """The head is at the back. The cover hangs over the sides, more or less tidy."""
    rng = _rng(seed)
    clear = 0.2
    parts = [box(w + 0.06, l - 0.06, 0.16, wood, 0.006, grain="x").move(0, -0.01, clear), box(w + 0.12, 0.06, 1.05, wood, 0.012, 3, grain="x").move(0, l / 2 - 0.0, 0.0)]
    parts += [box(0.08, 0.08, clear + 0.02, wood, 0.006, grain="z").move(x * (w / 2 - 0.04), y) for x in (-1, 1) for y in (-l / 2 + 0.08, l / 2 - 0.1)]
    base, mh = clear + 0.12, 0.22
    parts.append(cushion(w - 0.03, l - 0.09, mh, sheet_mat, 0.006, 3).move(0, -0.015, base))
    top = base + mh
    for i, x in enumerate((-0.25, 0.25)):
        parts.append(cushion(w * 0.42, 0.4, 0.13, sheet_mat, 0.03, 7 + i).turn(x=16, z=(4, -7)[i]).move(x * w, l / 2 - 0.27, top + 0.005))
    # The cover is a sheet that lies on the mattress and falls down its sides.
    over, drop_ = 0.3, 0.66
    ripple = spectral(128, rng, 2, 12, 1.5)
    reach = w / 2 + over

    def shape(u, v):
        x = (u - 0.5) * 2 * reach
        y = -l / 2 - 0.1 + v * (l * drop_ + 0.1)
        n = ripple[(v * 127).astype(int), (u * 127).astype(int)]
        n2 = ripple[(u * 127).astype(int), (v * 127).astype(int)]
        half = w / 2 + 0.012
        hang = np.maximum(np.abs(x) - half, 0)
        z = np.full_like(x, top + 0.03) + 0.05 * messy * (n - n.min()) + 0.006 * (n2 - n2.min())
        px = np.sign(x) * np.minimum(np.abs(x), half) + np.sign(x) * (0.02 + 0.016 * n2) * np.minimum(hang * 8, 1)
        z = np.where(hang > 0, top + 0.03 - hang + 0.02 * n * np.minimum(hang * 4, 1), z)
        front = np.maximum(-l / 2 + 0.015 - y, 0)
        z = z - front * 2.2
        y = np.maximum(y, -l / 2 - 0.004 + 0.012 * n2)
        # The upper edge is folded back.
        back = np.clip((v - 0.93) / 0.07, 0, 1)
        z = z + 0.03 * np.sin(back * np.pi / 2) * (hang <= 0)
        return np.stack([px, y, z], axis=1)

    parts.append(sheet(2 * reach, l * drop_ + 0.1, cover, 46, 46, shape))
    whole = join(parts)
    anchors = [Anchor("UnderFurniture", (-w * 0.2, -l / 2 + 0.12, 0)), Anchor("UnderFurniture", (w * 0.2, -l / 2 + 0.13, 0)), Anchor("SeatCushion", on_top(whole, w / 2 - 0.24, l / 2 - 0.62))]
    return Piece(whole, anchors=anchors, width=w + 0.12, depth=l + 0.06, height=1.05)


@lru_cache(None)
def nightstand(wood="WoodWalnut", metal="Brass", w=0.48, d=0.46, h=0.54):
    """A little cabinet with one drawer that opens."""
    t = 0.02
    parts = [box(w, d, 0.024, wood, 0.005, grain="x").move(z=h - 0.024)] + [box(t, d - 0.02, h - 0.12, wood, 0.002, grain="z").move(x * (w / 2 - t / 2 - 0.005), 0, 0.1) for x in (-1, 1)] + legs(w - 0.02, d - 0.02, 0.12, wood, 0.016, 0.04)
    parts += [box(w - 0.04, d - 0.03, 0.016, wood, 0, grain="x").move(0, 0.0, z) for z in (0.1, h - 0.21)] + [box(w - 0.04, 0.012, h - 0.13, wood, 0, grain="x").move(0, d / 2 - 0.02, 0.1)]
    slide = drawer_box(w - 0.056, d - 0.05, 0.155, wood, knob(metal))
    pivot = (0, -d / 2 + 0.012, h - 0.19)
    parts.append(box(0.24, 0.18, 0.05, "PaperBlue", 0.002).turn(z=8).move(0, 0.02, 0.117))
    anchors = [Anchor("Drawer", (0, -d / 2 + 0.205, h - 0.19 + 0.0185), part="Drawer", cover="Drawer"), Anchor("SideTable", (0.09, -0.05, h))]
    return Piece(join(parts), {"Drawer": Part(slide, pivot, "Slide", (0, -1, 0), 0.3, "الدرج")}, anchors, marks={"Lamp": ((-0.09, 0.07, h), FRONT_, UP_)}, width=w, depth=d, height=h)


@lru_cache(None)
def mirror(w=0.6, h=1.5, frame="WoodWalnut"):
    parts = [box(w, 0.03, h, frame, 0.006, grain="z").move(0, -0.015, -h / 2), box(w - 0.07, 0.004, h - 0.07, "GlassMirror", 0.001).move(0, -0.031, -h / 2 + 0.035)]
    return Piece(join(parts), solid=False, width=w, depth=0.035, height=h)


@lru_cache(None)
def coat_stand(wood="WoodWalnut", clothes=True):
    parts = [tube([(0, 0, 0.03), (0, 0, 1.72)], 0.019, wood, 16, smooth=False), ball(0.03, wood, 18, 12).move(z=1.7)]
    for i in range(4):
        a = math.radians(45 + i * 90)
        c, s = math.cos(a), math.sin(a)
        parts.append(tube([(0, 0, 0.16), (c * 0.13, s * 0.13, 0.13), (c * 0.25, s * 0.25, 0.012)], 0.013, wood, 10))
        parts.append(tube([(0, 0, 1.52), (c * 0.08, s * 0.08, 1.53), (c * 0.14, s * 0.14, 1.6)], 0.009, wood, 10))
    if clothes:
        rng = _rng(12)
        rings = []
        for k in range(16):
            t = k / 15
            wide, deep = 0.05 + 0.13 * min(1, t * 2.4) + 0.05 * t, 0.035 + 0.05 * min(1, t * 2) + 0.03 * t
            a = np.linspace(0, 2 * np.pi, 41)[:-1]
            fold = 1 + (0.05 + 0.12 * t) * np.sin(a * 7 + 1.5 * math.sin(k * 0.4)) + 0.05 * np.sin(a * 11 + k * 0.3)
            rings.append(np.stack([np.cos(a) * wide * fold + 0.1, np.sin(a) * deep * fold + 0.1, np.full(40, 1.58 - t * 0.98)], axis=1))
        parts.append(loft(rings[::-1], "ClothNavy"))
    return Piece(join(parts), width=0.5, depth=0.5, height=1.75)


@lru_cache(None)
def shoe_rack(wood="WoodOak"):
    parts = [box(0.02, 0.3, 0.5, wood, 0.003, grain="z").move(x * 0.4) for x in (-1, 1)] + [box(0.78, 0.3, 0.018, wood, 0.002, grain="x").move(0, 0, z) for z in (0.1, 0.3, 0.482)]
    return Piece(join(parts), width=0.82, depth=0.3, height=0.5)


# ---------------------------------------------------------------------------------------------------------------------
# Jewellery
# ---------------------------------------------------------------------------------------------------------------------

def gem(r=0.004, mat="GlassSolid"):
    """A cut stone."""
    return lathe([(0, 0), (r, r * 0.86), (r * 0.62, r * 1.18), (0, r * 1.18)], mat, 8)


@lru_cache(None)
def ring(metal="Gold", stone="GlassSolid", r=0.0092):
    return torus(r, 0.0011, metal, 20, 6).turn(x=90).move(z=r) + lathe([(0.0008, 0), (0.0026, 0.0024), (0.0024, 0.0025)], metal, 10).move(z=2 * r) + gem(0.0036, stone).move(z=2 * r + 0.0004)


@lru_cache(None)
def ring_tray(seed=1, mat="VelvetBlack"):
    """A velvet pad with rows of rings."""
    rng = _rng(seed)
    parts = [box(0.22, 0.15, 0.022, mat, 0.006, 3)]
    stones = ["GlassSolid", "GlassGreen", "LampBlue", "GlassSolid", "LacquerRed"]
    for i in range(6):
        for j in range(3):
            if rng.random() < 0.1:
                continue
            parts.append(ring(str(rng.choice(["Gold", "Gold", "Silver"])), str(rng.choice(["GlassSolid", "GlassSolid", "GlassGreen", "LacquerRed"]))).turn(z=rng.normal(0, 4)).move(-0.0825 + i * 0.033, -0.045 + j * 0.045, 0.017))
    return join(parts)


@lru_cache(None)
def bust(metal="Gold", h=0.24, mat="VelvetBlack", seed=1):
    """A stand in the form of a neck that carries a necklace."""
    def outline(t):
        # Half width and depth from the foot to the neck.
        return np.interp(t, (0, 0.12, 0.42, 0.62, 0.74, 0.86, 1.0), (0.06, 0.075, 0.088, 0.074, 0.036, 0.029, 0.03)), np.interp(t, (0, 0.2, 0.5, 0.75, 1.0), (0.03, 0.04, 0.036, 0.027, 0.027))

    rings = []
    a = np.linspace(0, 2 * np.pi, 33)[:-1]
    for t in np.linspace(0, 1, 18):
        wide, deep = outline(t)
        rings.append(np.stack([np.cos(a) * wide * h / 0.24, np.sin(a) * deep * h / 0.24 + 0.012 * (t - 0.5), np.full(32, t * h)], axis=1))
    body = loft(rings, mat)
    # The chain follows the front of the bust.
    points = []
    for s in np.linspace(-1, 1, 41):
        z = 0.3 + 0.55 * abs(s) ** 1.5
        wide, deep = outline(z)
        x = s * wide * 0.98
        y = -math.sqrt(max(0.0, 1 - (x / (wide * 1.0)) ** 2)) * deep + 0.012 * (z - 0.5) - 0.0022
        points.append((x * h / 0.24, y * h / 0.24, z * h))
    points = np.array(points)
    parts = [body, tube(points, 0.0013, metal, 6, detail=1, smooth=False)]
    for i in range(12, 29, 2):
        size = 0.0046 * (1 - abs(i - 20) / 26)
        stone = "GlassSolid" if seed % 2 else "GlassGreen"
        parts.append((lathe([(0, 0), (size, 0.0005), (size * 0.98, 0.0018)], metal, 12) + gem(size * 0.84, stone).move(z=0.0008)).turn(x=90).move(points[i, 0], points[i, 1] - 0.0008, points[i, 2] - 0.0052))
    return join(parts)


@lru_cache(None)
def bracelet_roll(metal="Gold", mat="VelvetBlue"):
    parts = [cylinder(0.026, 0.2, mat, bevel=0.004, sides=32).turn(y=90).move(-0.1, 0, 0.034), box(0.2, 0.05, 0.012, mat, 0.003)]
    for i in range(5):
        r = 0.0275
        parts.append((torus(r, 0.0018 + 0.0007 * (i % 2), "Gold" if i % 3 else "Silver", 40, 8)).turn(y=90).move(-0.072 + i * 0.036, 0, 0.034))
    return join(parts)


@lru_cache(None)
def display_counter(w=1.5, d=0.56, h=1.0, wood="WoodWalnut", metal="Brass", seed=1):
    """A glass counter. The customer stands at its front, the salesperson at the back."""
    base = h - 0.3
    parts = [box(w - 0.05, d - 0.07, 0.07, "LacquerBlack", 0), box(w, d, base - 0.07, wood, 0.004, grain="x").move(z=0.07), box(w - 0.12, 0.006, base - 0.25, wood, 0.003, grain="x").move(0, -d / 2 - 0.003, 0.16)]
    parts += [box(w - 0.02, 0.008, 0.008, metal, 0.001).move(0, -d / 2 - 0.003, z) for z in (0.12, base - 0.06)]
    gh = h - base
    parts += [sheet(w - 0.03, d - 0.03, "VelvetBlack").move(z=base + 0.001), box(w, d, 0.01, "GlassSolid", 0.002).move(z=h - 0.01)]
    parts += [box(w - 0.016, 0.006, gh - 0.01, "Glass", 0).move(0, -d / 2 + 0.006, base)] + [box(0.006, d - 0.02, gh - 0.01, "Glass", 0).move(x * (w / 2 - 0.006), 0, base) for x in (-1, 1)]
    parts += [box(0.012, 0.012, gh - 0.01, metal, 0.001).move(x * (w / 2 - 0.006), y * (d / 2 - 0.006), base) for x in (-1, 1) for y in (-1, 1)]
    parts += [box(w, 0.012, 0.012, metal, 0.001).move(0, y * (d / 2 - 0.006), h - 0.022) for y in (-1, 1)] + [box(w - 0.05, 0.02, 0.01, "LampWarm", 0.001).move(0, -d / 2 + 0.03, h - 0.022)]
    rng = _rng(seed)
    x = -w / 2 + 0.17
    while x < w / 2 - 0.12:
        kind = int(rng.integers(4))
        y = rng.normal(0.02, 0.01)
        if kind == 0:
            parts += [ring_tray(int(rng.integers(6))).turn(x=12).move(x, y - 0.06, base + 0.017), ring_tray(int(rng.integers(6)), "VelvetBlue").turn(x=12).move(x, y + 0.12, base + 0.017)]
        elif kind == 1:
            parts += [bust("Gold" if rng.random() < 0.7 else "Silver", 0.2, "VelvetBlack", int(rng.integers(2))).move(x, y + 0.02, base + 0.001)]
        elif kind == 2:
            parts += [bracelet_roll().move(x, y - 0.09, base + 0.001), bracelet_roll("Gold", "VelvetBlack").move(x, y + 0.08, base + 0.001)]
        else:
            parts += [ring_tray(int(rng.integers(6))).turn(x=12).move(x, y - 0.06, base + 0.017), bust("Gold", 0.18, "VelvetBlue", 1).move(x, y + 0.13, base + 0.001)]
        x += 0.27 + rng.uniform(0, 0.03)
    lamps = [Lamp((0, -d / 2 + 0.04, h - 0.03), 420, 3400, "Tube", (0, 0.35, -1), size=(w - 0.1, 0.01), range=1.8, shadows=False, haze=0.0)]
    anchors = [Anchor("Counter", (w * 0.2, -0.04, h)), Anchor("Counter", (-w * 0.26, 0.02, h))]
    return Piece(join(parts), anchors=anchors, lamps=lamps, width=w, depth=d, height=h)


@lru_cache(None)
def showcase(w=1.2, h=2.25, d=0.36, wood="WoodWalnut", metal="Brass", seed=1, free=((1, 1),)):
    """A lit showcase against the wall. Fields in free carry nothing and have no glass in front."""
    base = 0.55
    t = 0.03
    parts = [box(w, d, base, wood, 0.004, grain="x")] + [cupboard_leaf(w / 2 - 0.012, base - 0.09, wood, metal).move(-w / 2 + 0.01 + i * (w / 2 - 0.002), -d / 2 - 0.012, 0.075) for i in range(2)]
    parts += [box(t, d, h - base, wood, 0.002, grain="z").move(x * (w / 2 - t / 2), 0, base) for x in (-1, 1)] + [box(w + 0.02, d + 0.02, 0.09, wood, 0.006, grain="x").move(z=h - 0.09), box(w - 0.04, 0.012, h - base - 0.08, "VelvetBlack", 0).move(0, d / 2 - 0.01, base)]
    parts += [box(w - 2 * t, 0.014, 0.012, "LampWarm", 0.001).move(0, -d / 2 + 0.05, h - 0.103), box(w - 0.02, 0.01, 0.012, metal, 0.001).move(0, -d / 2 - 0.004, base + 0.006)]
    levels = 3
    step = (h - base - 0.11) / levels
    rng = _rng(seed)
    anchors = []
    for level in range(levels):
        z = base + step * level
        if level:
            parts += [box(w - 2 * t - 0.004, d - 0.05, 0.008, "GlassSolid", 0.001).move(0, 0.005, z - 0.008)]
        for half in (0, 1):
            x0 = (half - 0.5) * (w / 2 - t / 2)
            if (level, half) in free:
                anchors.append(Anchor("Shelf", (x0, -0.02, z + (0.0 if level else 0.001))))
                continue
            for k in (-1, 1):
                x = x0 + k * 0.125
                if rng.random() < 0.62:
                    parts.append(bust("Gold" if rng.random() < 0.75 else "Silver", rng.uniform(0.22, 0.3), "VelvetBlack" if level % 2 else "VelvetBlue", int(rng.integers(2))).move(x, 0.02, z))
                else:
                    parts += [box(0.1, 0.1, 0.09, "LacquerBlack", 0.004).move(x, 0.03, z), ring("Gold").scale(1.35).move(x, 0.03, z + 0.09)]
            parts.append(box(w / 2 - t - 0.006, 0.006, step - 0.022, "Glass", 0).move(x0, -d / 2 + 0.012, z + 0.006))
    lamps = [Lamp((0, -d / 2 + 0.06, h - 0.115), 520, 3300, "Tube", (0, 0.3, -1), size=(w - 0.2, 0.01), range=2.6, shadows=False, haze=0.0)]
    return Piece(join(parts), anchors=anchors, lamps=lamps, width=w, depth=d, height=h)


@lru_cache(None)
def card_terminal():
    body = box(0.078, 0.16, 0.03, "PlasticBlack", 0.008, 3)
    return (body + box(0.056, 0.046, 0.002, "LampBlue", 0.0005).move(0, 0.038, 0.0295) + join([box(0.014, 0.01, 0.004, "PlasticGray", 0.001).move(-0.019 + 0.019 * i, -0.06 + 0.017 * j, 0.029) for i in range(3) for j in range(4)])).turn(x=9).grounded()


@lru_cache(None)
def cash_register():
    parts = [box(0.41, 0.42, 0.11, "PlasticBlack", 0.005), box(0.37, 0.006, 0.07, "SteelDark", 0.002).move(0, -0.212, 0.02), box(0.03, 0.012, 0.02, "Chrome", 0.002).move(0.14, -0.217, 0.045)]
    parts += [box(0.33, 0.022, 0.22, "PlasticBlack", 0.005).turn(x=-22).move(0, 0.05, 0.15), picture(0.3, 0.19, "DeskScreen").turn(x=68).move(0, 0.02, 0.26), box(0.06, 0.05, 0.08, "PlasticBlack", 0.004).move(0, 0.08, 0.1)]
    return join(parts)


@lru_cache(None)
def stool(metal="Chrome", seat="LeatherBlack", h=0.7):
    parts = [cylinder(0.2, 0.014, metal, bevel=0.005, sides=44), cylinder(0.022, h - 0.1, metal, bevel=0, sides=20).move(z=0.014), torus(0.15, 0.008, metal, 40, 8).move(z=h * 0.36)]
    parts += [tube([(0, 0, h * 0.36), (math.cos(a) * 0.15, math.sin(a) * 0.15, h * 0.36)], 0.006, metal, 8, smooth=False) for a in (0.5, 2.6, 4.7)]
    parts.append(lathe(rounded([(0, h - 0.09), (0.165, h - 0.09, 0.012), (0.175, h - 0.02, 0.022), (0.1, h, 0.03), (0, h)], 0.004, 5, closed=False), seat, 44))
    return Piece(join(parts), width=0.4, depth=0.4, height=h)


@lru_cache(None)
def shop_window(w=2.6, h=2.6, frame="SteelBlack", wall=0.22, bars=1, glass="Glass", mullions=2):
    """Plate glass down to the ground in a thin frame."""
    f, y = 0.05, wall * 0.5
    parts = [box(f, 0.09, h, frame, 0.003).move(x * (w / 2 - f / 2), y) for x in (-1, 1)] + [box(w - 2 * f, 0.09, k, frame, 0.003).move(0, y, z) for z, k in ((0, 0.12), (h - f, f))]
    parts += [box(f * 0.8, 0.07, h - 0.12 - f, frame, 0.003).move(-w / 2 + w * i / mullions, y, 0.12) for i in range(1, mullions)]
    parts.append(sheet(w - 2 * f, h - 0.12 - f, glass).turn(x=90).move(0, y, 0.12 + (h - 0.12 - f) / 2))
    return Piece(join(parts), anchors=[Anchor("WindowFrame", (-w / 2 + w / mullions if mullions > 1 else w / 2 - f / 2, y - 0.0362 if mullions > 1 else y - 0.0462, 1.2), (0, -1, 0), (0, 0, -1)), Anchor("WindowGlass", (w * 0.22, -0.45, 0))], width=w, depth=wall, height=h)


@lru_cache(None)
def glass_door(w=1.0, h=2.3, frame="SteelBlack", wall=0.22, plate=None):
    f, y = 0.05, wall * 0.5
    parts = [box(f, 0.1, h, frame, 0.003).move(x * (w / 2 - f / 2), y) for x in (-1, 1)] + [box(w - 2 * f, 0.1, f, frame, 0.003).move(0, y, h - f)]
    lw, lh = w - 2 * f - 0.012, h - f - 0.02
    s = 0.075
    parts += [box(s, 0.045, lh, frame, 0.003).move(x * (lw / 2 - s / 2), y, 0.01) for x in (-1, 1)] + [box(lw - 2 * s, 0.045, k, frame, 0.003).move(0, y, z) for z, k in ((0.01, 0.16), (lh - s + 0.01, s))]
    parts.append(sheet(lw - 2 * s, lh - 0.16 - s, "Glass").turn(x=90).move(0, y, 0.17 + (lh - 0.16 - s) / 2))
    hx = lw / 2 - s / 2
    for side in (-1, 1):
        parts.append(tube([(hx, y + side * 0.02, 0.95), (hx, y + side * 0.065, 0.95), (hx, y + side * 0.065, 1.35), (hx, y + side * 0.02, 1.35)], 0.0115, "Chrome", 14, smooth=False))
    parts += [box(0.05, 0.006, 0.16, "SteelBrushed", 0.002).move(hx, y - 0.0245, 0.77), cylinder(0.0075, 0.004, "GunMetal", bevel=0.001, sides=18).turn(x=90).move(hx, y - 0.0255, 0.797)]
    return Piece(join(parts), anchors=[Anchor("DoorHandle", (hx, y - 0.029, 0.85), (0, -1, 0), (0, 0, -1))], marks={"Handle": ((hx, y - 0.1, 1.15), FRONT_, UP_)}, width=w, depth=wall, height=h)
