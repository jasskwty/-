"""The 55 things a detective can find. Every function returns a model in the pose in which it lies there.

z points away from the surface, the side towards the viewer is -y. Models on a wall have their back on the ground plane
and their upper edge towards +y.
"""

import math
from dataclasses import dataclass
from typing import Optional

import numpy as np
from scipy.ndimage import gaussian_filter, grey_closing
from scipy.spatial import Voronoi, cKDTree

from . import cloth
from .bake import sculpt_to_game
from .mesh import (Shape, ball, box, circle, curve, cut, cylinder, displaced, join, lathe, loft, modified, picture, pipe, prism, rectangle,
                   remeshed, rounded, sheet, subdivided, sweep, thickened, torus, tube)
from .textures.noise import cells, smooth, spectral

MODELS = {}


@dataclass
class Prop:
    shape: Shape
    detail: Optional[tuple] = None  # The telling spot: its place and the direction it faces.


def model(function):
    MODELS[function.__name__] = function
    return function


def lying_at(place):
    """A second model of the same thing for places where it cannot lie as usual. The game looks for it by its name."""
    def register(function):
        MODELS[function.__name__.lstrip("_").rsplit("_in_", 1)[0] + "__" + place] = function
        return function
    return register


def _rng(seed):
    return np.random.default_rng(seed)


def _field(points, seed, scale, slope=1.2, low=1, high=60):
    """Smooth noise in space, from three crossed pictures."""
    size = 256
    result = np.zeros(len(points))
    for axis, (a, b) in enumerate(((0, 1), (1, 2), (2, 0))):
        noise = spectral(size, _rng(seed + axis), low, high, slope)
        u = (points[:, a] / scale * size).astype(int) % size
        v = (points[:, b] / scale * size).astype(int) % size
        result += noise[v, u]
    return result / 3


# ---------------------------------------------------------------------------------------------------------------------
# Heavy and sharp things
# ---------------------------------------------------------------------------------------------------------------------

def falcon(height=0.21):
    """A sitting falcon, modelled roughly from simple bodies, melted together and then covered with feathers."""
    # Cuts through the body from the belly to the crown: height, how far back, half width, half depth.
    cuts = [(0.016, 0.032, 0.006, 0.005), (0.026, 0.028, 0.022, 0.018), (0.045, 0.02, 0.034, 0.029), (0.07, 0.01, 0.0405, 0.035), (0.095, 0.004, 0.0415, 0.034), (0.113, 0.0, 0.0365, 0.03),
            (0.127, -0.004, 0.0275, 0.0245), (0.138, -0.0075, 0.0232, 0.0228), (0.15, -0.0105, 0.0235, 0.0255), (0.161, -0.011, 0.0222, 0.0258), (0.1695, -0.0095, 0.0165, 0.0195), (0.1745, -0.008, 0.007, 0.0085)]
    rows = curve(np.array([(c[0], c[1], 0) for c in cuts]), 5)
    widths = curve(np.array([(c[2], c[3], 0) for c in cuts]), 5)
    angles = np.linspace(0, 2 * np.pi, 41)[:-1]
    parts = [loft([np.stack([np.cos(angles) * w[0], r[1] + np.sin(angles) * w[1], np.full(40, r[0])], axis=1) for r, w in zip(rows, widths)], "Bronze"),
             loft([np.array([(-w, y + 0.007, z), (w, y + 0.007, z), (w, y - 0.004, z), (-w, y - 0.004, z)]) for w, y, z in ((0.018, 0.04, 0.05), (0.0185, 0.056, 0.02), (0.0165, 0.069, -0.012))], "Bronze")]
    for side in (-1, 1):
        # A folded wing. Its tip lies on the tail.
        wing = curve([(side * 0.034, -0.004, 0.112), (side * 0.0425, 0.008, 0.088), (side * 0.0385, 0.028, 0.052), (side * 0.022, 0.05, 0.018), (side * 0.008, 0.064, -0.004)], 6)
        parts.append(sweep(circle(0.0175, 14) * (0.42, 1.25), wing, "Bronze", scales=(0.55, 1.15, 1.1, 0.75, 0.3), up=(side, 0, 0)))
        parts.append(tube([(side * 0.018, -0.008, 0.05), (side * 0.0195, -0.017, 0.028), (side * 0.0195, -0.017, 0.008)], 0.0135, "Bronze", scales=(1.3, 1.1, 0.5)))
        for toe in (-26, 0, 26, 180):
            a = math.radians(toe)
            reach = 0.026 if toe != 180 else 0.016
            parts.append(tube([(side * 0.0195, -0.016, 0.003), (side * 0.0195 + math.sin(a) * reach * 0.6, -0.016 - math.cos(a) * reach * 0.6, 0.0065),
                               (side * 0.0195 + math.sin(a) * reach, -0.016 - math.cos(a) * reach, -0.004)], 0.0042, "Bronze", scales=(1.1, 1.0, 0.4)))
        # The brow throws a shadow over the eye, which gives the bird its stern look.
        parts.append(tube([(side * 0.0065, -0.0365, 0.1625), (side * 0.0152, -0.0295, 0.1655), (side * 0.02, -0.0165, 0.1635)], 0.0036, "Bronze", scales=(0.7, 1.0, 0.6)))
        parts.append(ball(0.0043, "Bronze").move(side * 0.0148, -0.0285, 0.1535))
    beak = curve([(0, -0.031, 0.157), (0, -0.0435, 0.1575), (0, -0.0515, 0.1505), (0, -0.0515, 0.1415)], 5)
    parts.append(sweep(circle(0.0088, 12), beak, "Bronze", scales=(1.1, 0.9, 0.5, 0.12)))
    body = remeshed(join(parts), 0.0019, 5)

    def feathers(p):
        """Rows of scales. They grow towards the tail and stop at the face and the feet."""
        x, y, z = p.T
        row_height = 0.0075 + 0.006 * smooth(-z, -0.13, 0.0)
        across = np.arctan2(x, -(y - 0.02)) * 0.05
        row = np.floor(-z / row_height)
        v = (-z / row_height) - row
        width = row_height * 0.95
        u = np.mod(across / width + 0.5 * np.mod(row, 2), 1.0) - 0.5
        edge = 1 - 2.6 * u * u
        scale = smooth(edge - v, 0.0, 0.16) * (0.35 + 0.65 * v)
        quill = np.exp(-np.abs(u) * 30) * 0.4 * (v < edge)
        amount = smooth(z, 0.0, 0.03) * (1 - smooth(z, 0.132, 0.148)) * (1 - 0.75 * smooth(-y, 0.03, 0.045))
        return 0.0009 * (scale + quill) * amount + 0.0002 * _field(p, 5, 0.09, 0.8, 2, 90)

    fine = modified(body, ("SUBSURF", {"levels": 1}))
    return displaced(fine, feathers).scale(height / 0.184)


@model
def statuette():
    bird = falcon().grounded()
    block = box(0.095, 0.105, 0.034, "MarbleDark", 0.003) + box(0.084, 0.094, 0.006, "Bronze", 0.0015).move(z=0.034)
    figure = sculpt_to_game("Statuette", bird, 5200, 1024)
    standing = block + figure.move(0, 0.006, 0.0385)
    # It fell and lies on its side.
    lying = standing.turn(x=-90).turn(z=24)
    return Prop(lying.grounded().move(*(-(lying.low + lying.high) / 2)[:2]), ((0.0, 0.0, 0.03), (0, 0, 1)))


@model
def award_plaque():
    outline = curve([(0, -0.15), (0.06, -0.128), (0.104, -0.075), (0.116, 0.01), (0.112, 0.105), (0.06, 0.112), (0, 0.128),
                     (-0.06, 0.112), (-0.112, 0.105), (-0.116, 0.01), (-0.104, -0.075), (-0.06, -0.128)], 6, True)
    wood = prism([tuple(p) for p in outline], 0.026, "WoodWalnut", 0.006, 3, grain="y")
    rim = prism([tuple(p) for p in outline * 0.88], 0.0275, "Brass", 0.0012)
    field = prism([tuple(p) for p in outline * 0.85], 0.0285, "WoodCherry", 0.001, grain="y")
    plate = picture(0.142, 0.11, "AwardPlate", 0.0022, "Brass", 0.004).move(0, 0.004, 0.0285)
    screws = [cylinder(0.0028, 0.0012, "Brass", bevel=0.0004, sides=16).move(x, y, 0.0307) for x in (-0.066, 0.066) for y in (-0.046, 0.054)]
    star = [ball(0.0055, "Gold", 16, 8).scale(1, 1, 0.5).move(x, -0.082 - abs(x) * -0.4, 0.0285) for x in (-0.03, 0, 0.03)]
    return Prop(join([wood, rim, field, plate] + screws + star), ((0, 0, 0.03), (0, 0, 1)))


@model
def wrench():
    """An adjustable spanner."""
    handle = rounded([(-0.012, -0.075), (0.012, -0.075), (0.0165, 0.06), (0.034, 0.075, 0.01), (0.041, 0.118, 0.006), (0.024, 0.132, 0.004), (0.017, 0.098, 0.004),
                      (-0.006, 0.098, 0.003), (-0.006, 0.082, 0.003), (-0.03, 0.078, 0.006), (-0.0165, 0.056, 0.02)], 0.004, 4)
    body = prism(handle, 0.0125, "SteelScratched", 0.0022, 2)
    ring = prism([tuple(p) for p in circle(0.0175, 36)], 0.0135, "SteelScratched", 0.0022, 2, holes=[[tuple(p) for p in circle(0.008, 24)]]).move(0, -0.083, -0.0005)
    groove = prism(rounded([(-0.006, -0.055), (0.006, -0.055), (0.0085, 0.036), (-0.0085, 0.036)], 0.005, 4), 0.004, "SteelDark", 0.001)
    jaw = prism(rounded([(-0.04, 0.082), (-0.012, 0.082), (-0.011, 0.1), (-0.017, 0.101), (-0.023, 0.132), (-0.036, 0.124), (-0.044, 0.1)], 0.003, 3), 0.0115, "SteelScratched", 0.0015).move(0.0045, -0.003, 0.0005)
    worm = join([cylinder(0.0074, 0.0016, "SteelDark", bevel=0.0004, sides=20).move(z=i * 0.0021) for i in range(7)]).turn(y=90).move(-0.019, 0.0705, 0.0062)
    shape = join([body, ring, groove.move(z=0.0095), groove.move(z=-0.001), jaw, worm])
    return Prop(shape.grounded().turn(z=35), ((-0.03, 0.09, 0.012), (0, 0, 1)))


def _blade(length, width, thickness, mat, belly=0.0, tip=1.6, steps=40, rows=8, edge=0.75):
    """A blade that lies on its side: thick at the back, thin at the edge, and pointed."""
    t = np.linspace(0, 1, steps + 1)
    spine = width * (0.5 - 0.25 * smooth(t, 0.55, 1.0) ** 1.4)
    lower = -width * 0.5 + (width * 0.75) * np.clip((t - 0.45) / 0.55, 0, 1) ** tip + belly * np.sin(t * np.pi)
    rings = []
    for i in range(steps + 1):
        v = np.linspace(0, 1, rows + 1)
        y = spine[i] + (lower[i] - spine[i]) * v
        half = thickness / 2 * np.where(v < edge, 1 - 0.35 * v / edge, 0.65 * (1 - v) / (1 - edge)) * (1 - 0.6 * t[i] ** 3)
        half = np.maximum(half, 0.00008)
        upper = np.stack([np.full(rows + 1, t[i] * length), y, half], axis=1)
        under = upper[::-1] * (1, 1, -1)
        rings.append(np.vstack([upper, under]))
    return loft(rings, mat)


@model
def kitchen_knife():
    blade = _blade(0.2, 0.046, 0.0024, "SteelScratched")
    bolster = box(0.014, 0.03, 0.016, "SteelScratched", 0.003).move(-0.006, 0.006, -0.008)
    grip_line = rounded([(-0.128, -0.012, 0.008), (-0.1, -0.011), (-0.07, -0.0135, 0.02), (-0.03, -0.011, 0.02), (-0.013, -0.009), (-0.013, 0.02), (-0.06, 0.019, 0.03), (-0.132, 0.017, 0.01)], 0.006, 4)
    scales = [prism(grip_line, 0.0075, "WoodBlack", 0.003, 3, grain="x").move(z=z) for z in (0.0012, -0.0087)]
    tang = prism(grip_line, 0.0026, "SteelScratched", 0.0).move(z=-0.0013).scale(1.004, 1.02, 1)
    rivets = [cylinder(0.0034, 0.0192, "Brass", bevel=0.0006, sides=16).move(x, 0.004, -0.0096) for x in (-0.112, -0.072, -0.034)]
    shape = join([blade, bolster, tang] + scales + rivets).turn(x=1.5).grounded()
    return Prop(shape.move(-0.03).turn(z=-28), ((0.06, -0.02, 0.006), (0, 0, 1)))


@model
def letter_opener():
    blade = _blade(0.135, 0.016, 0.0032, "Silver", tip=2.4, edge=0.5)
    profile = [(0, 0), (0.0055, 0.001), (0.0062, 0.006), (0.0042, 0.011), (0.0052, 0.017), (0.0072, 0.03), (0.0076, 0.044), (0.0058, 0.06), (0.0046, 0.066), (0.0064, 0.07), (0.0082, 0.076), (0.0068, 0.083), (0, 0.086)]
    line = curve([(p[0], p[1], 0) for p in profile], 4)[:, :2]
    line[:, 0] = np.maximum(line[:, 0], 0)
    line[0, 0] = line[-1, 0] = 0
    handle = lathe(line, "Brass", 28).turn(y=-90)
    collar = ball(0.0075, "Brass", 20, 10).scale(0.5, 1.5, 0.8).move(0, 0, -0.006)
    stone = ball(0.0036, "LacquerRed", 16, 10).move(-0.045, 0, 0.0045)
    return Prop(join([blade, handle, collar, stone]).move(-0.03).grounded().turn(z=38), ((0.03, 0.02, 0.005), (0, 0, 1)))


@model
def box_cutter():
    body = prism(rounded([(-0.075, -0.0115), (0.066, -0.0115), (0.079, -0.003), (0.079, 0.007), (0.06, 0.0115), (-0.066, 0.0115), (-0.079, 0.004), (-0.079, -0.006)], 0.004, 4), 0.0145, "PlasticYellow", 0.003, 3)
    slot = box(0.092, 0.0052, 0.002, "PlasticBlack", 0.0008).move(0.012, 0.001, 0.0132)
    slider = box(0.018, 0.0085, 0.004, "PlasticBlack", 0.0014).move(0.034, 0.001, 0.0142) + join([box(0.0012, 0.008, 0.0008, "PlasticBlack", 0.0003).move(0.028 + i * 0.003, 0.001, 0.0181) for i in range(5)])
    grips = [box(0.0022, 0.018, 0.0007, "PlasticBlack", 0.0003).move(-0.06 + i * 0.006, 0, 0.0143) for i in range(8)]
    outline = [(0.074, -0.0052), (0.1, -0.0052), (0.108, 0.0042), (0.074, 0.0042)]
    blade = prism(outline, 0.0007, "SteelScratched", 0.0001).move(z=0.0068)
    lines = [box(0.0003, 0.0094, 0.0009, "SteelDark", 0).turn(z=-30).move(x, -0.0005, 0.0067) for x in (0.082, 0.0885, 0.095)]
    return Prop(join([body, slot, slider, blade] + grips + lines).grounded().turn(z=-52), ((0.05, -0.07, 0.008), (0, 0, 1)))


@model
def crowbar():
    hexagon = circle(0.0098, 6)
    path = curve([(-0.27, 0, 0), (-0.1, 0, 0), (0.12, 0, 0), (0.235, 0, 0), (0.272, 0.012, 0), (0.285, 0.044, 0), (0.268, 0.078, 0), (0.236, 0.092, 0)], 7)
    bar = sweep(hexagon, path, "SteelBlue", scales=(0.55, 1, 1, 1, 1, 1, 0.95, 0.8, 0.45), up=(0, 0, 1))
    chisel = loft([np.array([(x, w, h), (x, -w, h), (x, -w, -h), (x, w, -h)]) for x, w, h in ((-0.262, 0.0085, 0.007), (-0.292, 0.0125, 0.0045), (-0.318, 0.0165, 0.0012))], "SteelScratched")
    claws = [loft([np.array([(x, y + 0.0045, z + w), (x, y + 0.0045, z - w), (x, y - 0.0045 * k, z - w), (x, y - 0.0045 * k, z + w)]) for x, y, w, k in
                   ((0.246, 0.088, 0.0045, 1.2), (0.226, 0.0935, 0.0055, 1.0), (0.204, 0.094, 0.005, 0.5), (0.192, 0.0925, 0.003, 0.05))], "SteelScratched")
             for z in (0.0072, -0.0072)]
    shape = join([bar, chisel] + claws)
    return Prop(shape.grounded().turn(z=14), ((0.22, 0.13, 0.012), (0, 0, 1)))


@model
def pistol():
    """A compact pistol of no real make, lying on its left side."""
    slide = prism(rounded([(0.004, 0.0005), (0.18, 0.0005), (0.18, 0.0215), (0.174, 0.0265), (0.008, 0.0265), (0.002, 0.02)], 0.002, 3), 0.0255, "GunMetal", 0.0028, 3).move(z=0.0022)
    grooves = join([box(0.0014, 0.0205, 0.004, "GunMetal", 0).turn(z=-8).move(0.0125 + i * 0.0036, 0.0132, z) for i in range(8) for z in (0.0258, 0.0003)])
    port = box(0.034, 0.0125, 0.012, "GunMetal", 0.0008).move(0.093, 0.0215, 0.0175)
    slide = cut(cut(slide, grooves), port)
    chamber = box(0.0325, 0.0095, 0.018, "SteelScratched", 0.0015).move(0.093, 0.0185, 0.0062)
    barrel = pipe(0.0072, 0.0046, 0.012, "SteelScratched", 0.0006, 24).turn(y=90).move(0.1725, 0.0132, 0.015)
    bore = cylinder(0.0046, 0.002, "LampOff", bevel=0, sides=20).paint("Rubber").turn(y=90).move(0.176, 0.0132, 0.015)
    guide = cylinder(0.0036, 0.006, "GunMetal", bevel=0.0005, sides=16).turn(y=90).move(0.1755, -0.0035, 0.015)
    outline = rounded([(0.176, 0.0), (0.0, 0.0), (-0.0135, -0.0035, 0.004), (-0.0125, -0.0095, 0.004), (0.0015, -0.018, 0.014), (-0.0035, -0.05, 0.02), (-0.0195, -0.0985, 0.004), (0.0285, -0.1065, 0.003),
                       (0.0375, -0.08, 0.02), (0.047, -0.046, 0.012), (0.055, -0.05, 0.004), (0.092, -0.0485, 0.008), (0.1035, -0.0195, 0.006), (0.176, -0.0175, 0.003)], 0.001, 4)
    hole = rounded([(0.056, -0.0205), (0.0565, -0.0435), (0.09, -0.0425), (0.0975, -0.0205)], 0.006, 4)
    frame = prism(outline, 0.0245, "PlasticBlack", 0.0028, 3, holes=[hole]).move(z=0.0027)
    grip = prism(rounded([(0.0035, -0.03), (-0.0015, -0.055), (-0.0155, -0.096), (0.025, -0.102), (0.034, -0.076), (0.0435, -0.041), (0.042, -0.03)], 0.004, 4), 0.0295, "Rubber", 0.003, 3).move(z=0.0002)
    grain = [ball(0.0009, "Rubber", 6, 4).scale(1, 1, 0.6).move(0.0195 + 0.0033 * (i - 4) + 0.0013 * (6 - j), -0.066 - (j - 6) * 0.0048, z) for i in range(9) for j in range(12) for z in (0.0292, -0.0005) if abs(i - 4) < 4 or 2 < j < 10]
    magazine = prism(rounded([(-0.0205, -0.0995), (-0.0215, -0.1045), (0.03, -0.1125), (0.031, -0.107)], 0.001, 3), 0.027, "PlasticBlack", 0.001).move(z=0.0015)
    trigger = sweep(circle(0.0034, 10) * (0.8, 1.6), curve([(0.071, -0.019, 0.015), (0.0665, -0.03, 0.015), (0.0715, -0.0405, 0.015)], 6), "GunMetal", scales=(1.1, 1, 0.7))
    rear = box(0.009, 0.0042, 0.02, "GunMetal", 0.0008).move(0.012, 0.0283, 0.005)
    front = box(0.0055, 0.004, 0.0036, "GunMetal", 0.0006).move(0.169, 0.0282, 0.0132) + ball(0.0011, "LampGreen", 10, 6).move(0.1661, 0.0286, 0.0139)
    levers = [box(0.0215, 0.0042, 0.002, "GunMetal", 0.0008).move(0.052, -0.0045, 0.0264), cylinder(0.0032, 0.0016, "GunMetal", bevel=0.0005, sides=16).move(0.0465, -0.028, 0.0268),
              cylinder(0.0022, 0.0008, "SteelDark", bevel=0.0002, sides=14).move(0.077, -0.0095, 0.0268), cylinder(0.0022, 0.0008, "SteelDark", bevel=0.0002, sides=14).move(0.026, -0.013, 0.0268)]
    shape = join([slide, chamber, barrel, bore, guide, frame, grip, magazine, trigger, rear, front] + grain + levers)
    middle = (shape.low + shape.high) / 2
    return Prop(shape.move(-middle[0], -middle[1]).grounded().turn(z=18), ((-0.03, -0.02, 0.03), (0, 0, 1)))


@model
def casing():
    mm = 0.001
    line = [(0, 0.6), (1.2, 0.6), (1.6, 0.25), (2.25, 0.25), (2.3, 0.0), (4.7, 0.0), (4.96, 0.3), (4.96, 1.0), (4.3, 1.35), (4.3, 2.1), (4.92, 2.8), (4.83, 18.9), (4.75, 19.1), (4.45, 19.1), (4.42, 18.8), (4.35, 6.0), (0, 5.6)]
    shape = lathe([(r * mm, z * mm) for r, z in line], "Brass", 32)
    primer = cylinder(2.2 * mm, 0.5 * mm, "Copper", bevel=0.2 * mm, sides=20).move(z=0.12 * mm)
    dent = ball(0.75 * mm, "SteelDark", 12, 8).scale(1, 1, 0.3)
    whole = join([shape, primer, dent]).turn(x=90).grounded().move(0, 0.0095)
    return Prop(whole.turn(z=33), ((0, 0, 0.01), (0, 0, 1)))


@model
def padlock():
    body = box(0.05, 0.022, 0.042, "Brass", 0.0035, 3) + box(0.0505, 0.0225, 0.004, "SteelScratched", 0.001).move(z=0.004) + box(0.0505, 0.0225, 0.004, "SteelScratched", 0.001).move(z=0.034)
    keyhole = cylinder(0.0062, 0.0012, "SteelDark", bevel=0.0003, sides=24) + box(0.0014, 0.0075, 0.0004, "Rubber", 0).move(z=0.001)
    body = body + keyhole.turn(x=180).move(z=0.0006)
    arch = curve([(0.0165, 0, 0.03), (0.0165, 0, 0.056), (0.0135, 0, 0.069), (0, 0, 0.0755), (-0.0135, 0, 0.069), (-0.0165, 0, 0.058)], 7)
    shackle = tube(arch, 0.0043, "SteelScratched", 16, smooth=False)
    # The shackle was cut. Its short end is bright.
    stump = cylinder(0.0043, 0.006, "SteelScratched", bevel=0.0002, sides=16).move(-0.0165, 0, 0.041) + cylinder(0.0041, 0.0004, "Chrome", bevel=0, sides=16).turn(y=14).move(-0.0165, 0, 0.0468)
    shape = join([body, shackle, stump]).turn(x=90).grounded()
    return Prop(shape.move(0, 0.035).turn(z=20), ((0.0, 0.03, 0.016), (0, 0, 1)))


def _key_parts():
    bow = prism([tuple(p) for p in circle(0.0125, 32) * (1, 0.9)], 0.0022, "Brass", 0.0005, holes=[[tuple(p) for p in circle(0.0038, 18) + (-0.0058, 0)]])
    teeth = [(0.0105, -0.0042), (0.0105, 0.0042), (0.045, 0.0042), (0.0488, 0.0008), (0.0462, -0.001), (0.0445, -0.0032), (0.0425, -0.0012), (0.04, -0.0038), (0.0375, -0.0018), (0.035, -0.004), (0.032, -0.0008), (0.029, -0.0035), (0.026, -0.0035), (0.024, -0.0042)]
    blade = prism(teeth, 0.002, "Brass", 0.0003).move(z=0.0001)
    groove = box(0.032, 0.0011, 0.0003, "SteelDark", 0).move(0.028, 0.0019, 0.0021)
    tag = prism(rectangle(0.046, 0.024, 0.006), 0.0032, "PlasticRed", 0.001, holes=[[tuple(p) for p in circle(0.0024, 14) + (0.0185, 0)]])
    label = picture(0.029, 0.018, "Paper", 0.0).move(-0.005, 0, 0.0033)
    return bow + blade + groove, torus(0.0135, 0.0009, "SteelScratched", 40, 8), tag + label


@model
def key():
    metal, ring, tag = _key_parts()
    return Prop(join([metal, ring.turn(x=12, y=-9).move(-0.0185, 0.003, -0.0002), tag.turn(z=52).move(-0.043, 0.018, 0)]).grounded(), ((-0.04, 0.02, 0.005), (0, 0, 1)))


@lying_at("DoorHandle")
def key_in_lock():
    """The key sticks in the lock below the handle, and its ring and tag hang from it."""
    metal, ring, tag = _key_parts()
    lock = -0.053
    parts = [metal.turn(y=90).move(-0.0011, lock, 0.0135), ring.turn(x=4).move(0, lock - 0.0118, 0.0193), tag.turn(y=9, z=90).turn(z=-3).move(0.0006, lock - 0.0415, 0.0172)]
    return Prop(join(parts), ((0, lock - 0.04, 0.02), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# Cups and glass
# ---------------------------------------------------------------------------------------------------------------------

def _saucer(radius, mat):
    line = rounded([(0, 0.002), (radius * 0.52, 0.002), (radius * 0.55, 0.0), (radius * 0.62, 0.0), (radius * 0.66, 0.004), (radius, 0.017, 0.0008), (radius - 0.0015, 0.0185, 0.0008), (radius * 0.6, 0.0075), (radius * 0.36, 0.0062), (0, 0.0062)], 0.002, 3, closed=False)
    return lathe(line, mat, 64)


def _spoon(length=0.118):
    t = np.linspace(0, 1, 40)
    width = np.where(t < 0.3, 0.0128 * np.sqrt(np.clip(1 - ((t - 0.155) / 0.158) ** 2, 0.02, 1)), 0.0024 + 0.0034 * smooth(t, 0.62, 0.98) * np.where(t > 0.985, 0.7, 1))
    dip = np.where(t < 0.3, -0.0052 * (1 - ((t - 0.155) / 0.158) ** 2), 0) + 0.009 * smooth(t, 0.26, 0.5) - 0.004 * smooth(t, 0.6, 1.0)
    rings = []
    for x, w, z in zip(t * length, width, dip):
        v = np.linspace(-1, 1, 9)
        bowl = (v ** 2 - 1) * (0.0045 if x < 0.3 * length else -0.0006) * (w / 0.0128)
        top = np.stack([np.full(9, x), v * w, z + bowl + 0.0011 + 0.0042 * (x < 0.3 * length) * (w / 0.0128)], axis=1)
        under = (top - (0, 0, 0.0013))[::-1]
        rings.append(np.vstack([top, under]))
    return loft(rings, "Silver").move(-length / 2)


@model
def coffee_cup():
    line = rounded([(0, 0.003), (0.0215, 0.003), (0.0225, 0.0), (0.0255, 0.0), (0.0275, 0.006), (0.0385, 0.022, 0.02), (0.0432, 0.066, 0.0011), (0.0408, 0.0665, 0.0011), (0.0362, 0.024, 0.02), (0.0255, 0.0085, 0.008), (0, 0.0075)], 0.001, 5, closed=False)
    cup = lathe(line, "Porcelain", 64)
    stripe = lathe([(0.0427, 0.0575), (0.04295, 0.0605)], "Gold", 64)
    handle = sweep(circle(0.0042, 12) * (1.5, 0.72), curve([(0.0395, 0, 0.0555), (0.057, 0, 0.0565), (0.0645, 0, 0.044), (0.0565, 0, 0.0265), (0.0365, 0, 0.0195)], 7), "Porcelain", scales=(1.25, 0.95, 0.9, 0.95, 1.3))
    coffee = lathe([(0, 0.029), (0.0367, 0.029), (0.0371, 0.0298)], "Coffee", 48)
    stain = lathe([(0.0377, 0.036), (0.0379, 0.0382)], "Coffee", 48)
    spoon = _spoon().turn(z=205).move(0.052, -0.028, 0.0125).turn(z=-10)
    return Prop(_saucer(0.077, "Porcelain") + join([cup, stripe, handle, coffee, stain]).turn(z=-28).move(z=0.0062) + spoon, ((0, -0.03, 0.05), (-0.3, -0.9, 0.3)))


@model
def tea_glass():
    wall = [(0, 0.004), (0.0195, 0.004), (0.021, 0.0), (0.0232, 0.0015), (0.0262, 0.012), (0.0268, 0.022), (0.0218, 0.038), (0.0205, 0.045), (0.0228, 0.06), (0.0282, 0.083), (0.0276, 0.0842),
            (0.0268, 0.083), (0.0215, 0.06), (0.0192, 0.045), (0.0204, 0.038), (0.0252, 0.022), (0.0246, 0.013), (0.0205, 0.0085), (0, 0.0085)]
    line = curve([(r, z, 0) for r, z in wall], 3)[:, :2]
    line[:, 0] = np.maximum(line[:, 0], 0)
    line[[0, -1], 0] = 0
    glass = lathe(line, "Glass", 56)
    inner = [(0, 0.0088), (0.0202, 0.0088), (0.0243, 0.0135), (0.0249, 0.022), (0.0212, 0.0345), (0, 0.0345)]
    tea = lathe(inner, "Tea", 48)
    rim = lathe([(0.0281, 0.0815), (0.02835, 0.0828), (0.0278, 0.0846), (0.0269, 0.0832)], "Gold", 56)
    leaves = [ball(0.0012, "Coffee", 8, 5).scale(1.6, 0.7, 0.4).turn(z=float(a) * 57).move(0.014 * math.cos(a), 0.014 * math.sin(a), 0.009) for a in _rng(3).uniform(0, 6.28, 14)]
    return Prop(_saucer(0.056, "Porcelain") + join([glass, tea, rim] + leaves).move(z=0.0062) + _spoon(0.1).turn(z=160).move(-0.012, -0.043, 0.0115), ((0, -0.03, 0.06), (0, -1, 0.2)))


@model
def tumbler_glass():
    line = rounded([(0, 0.0), (0.0345, 0.0, 0.002), (0.0385, 0.094, 0.0008), (0.0366, 0.094, 0.0008), (0.0325, 0.014, 0.004), (0, 0.0135)], 0.001, 4, closed=False)
    glass = lathe(line, "GlassSolid", 60)
    rest = lathe([(0, 0.0138), (0.0318, 0.0138), (0.0326, 0.0195), (0, 0.0195)], "Water", 48)
    dust = lathe([(0.0325, 0.0205), (0.03275, 0.0228)], "Wax", 48)
    return Prop(glass + rest + dust, ((0, -0.035, 0.05), (0, -1, 0)))


@model
def glass_shards():
    rng = _rng(12)
    points = rng.normal(0, 0.11, (54, 2)) * (1.5, 1.0)
    pattern = Voronoi(points)
    shards = []
    for region in (pattern.regions[i] for i in pattern.point_region):
        if not region or -1 in region:
            continue
        outline = pattern.vertices[region]
        middle = outline.mean(0)
        reach = np.linalg.norm(outline - middle, axis=1).max()
        if reach > 0.09 or np.linalg.norm(middle) > 0.27:
            continue
        flat = [tuple(p) for p in (outline - middle) * rng.uniform(0.82, 0.95)]
        tilt = rng.normal(0, 5, 2) if rng.random() < 0.75 else rng.normal(0, 24, 2)
        piece = prism(flat, 0.004, "GlassSolid", 0.0).turn(tilt[0], tilt[1], rng.uniform(0, 360)).grounded()
        shards.append(piece.move(*(middle * 1.15 + rng.normal(0, 0.012, 2)), 0))
    return Prop(join(shards), ((0, 0, 0.01), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# Electronics
# ---------------------------------------------------------------------------------------------------------------------

@model
def phone():
    x, y, z = 0.0715, 0.1495, 0.0078
    body = prism(rectangle(x, y, 0.0115, 6), z, "GunMetal", 0.0024, 4)
    front = prism(rectangle(x - 0.0022, y - 0.0022, 0.0105, 6), 0.0006, "LacquerBlack", 0.0003).move(z=z - 0.0002)
    screen = picture(x - 0.0058, y - 0.0058, "PhoneScreen", radius=0.008).move(z=z + 0.0005)
    camera = cylinder(0.0017, 0.0002, "LacquerBlack", bevel=0, sides=20).move(0, y / 2 - 0.0075, z + 0.0005)
    buttons = [box(0.0012, length, 0.0024, "SteelDark", 0.0005).move(side * x / 2, at, 0.0028) for side, at, length in ((1, 0.024, 0.014), (-1, 0.036, 0.011), (-1, 0.02, 0.011))]
    crack = [tube([(0.031, -0.062, z + 0.00052), (0.012, -0.043, z + 0.00052), (0.02, -0.02, z + 0.00052), (0.004, 0.004, z + 0.00052)], 0.00012, "Chrome", 4, smooth=False),
             tube([(0.031, -0.062, z + 0.00052), (0.0, -0.058, z + 0.00052), (-0.014, -0.045, z + 0.00052)], 0.00012, "Chrome", 4, smooth=False)]
    return Prop(join([body, front, screen, camera] + buttons + crack), ((0, 0, z), (0, 0, 1)))


@model
def burner_phone():
    body = prism(rounded([(-0.0225, -0.056, 0.012), (0.0225, -0.056, 0.012), (0.0235, 0.0, 0.05), (0.0225, 0.056, 0.01), (-0.0225, 0.056, 0.01), (-0.0235, 0.0, 0.05)], 0.004, 6), 0.0135, "PlasticBlue", 0.0045, 4)
    bezel = prism(rectangle(0.039, 0.042, 0.004), 0.0008, "LacquerBlack", 0.0003).move(0, 0.028, 0.0131)
    screen = picture(0.0335, 0.0268, "BurnerScreen").move(0, 0.0275, 0.0141)
    keys = picture(0.038, 0.0443, "BurnerKeys", 0.0009, "PlasticBlack", 0.004).move(0, -0.0295, 0.0131)
    pad = prism(rectangle(0.017, 0.0105, 0.004), 0.0018, "PlasticGray", 0.0007).move(0, 0.0, 0.0131)
    soft = [prism(rectangle(0.0085, 0.0052, 0.002), 0.0014, colour, 0.0005).move(side * 0.0142, 0.0015, 0.0131) for side, colour in ((-1, "PlasticGreen"), (1, "PlasticRed"))]
    ear = [box(0.0018, 0.0007, 0.0005, "SteelDark", 0).move((i - 2.5) * 0.0028, 0.0515, 0.0132) for i in range(6)]
    return Prop(join([body, bezel, screen, keys, pad] + soft + ear).turn(z=-17), ((0, 0.02, 0.014), (0, 0, 1)))


@model
def laptop():
    w, d = 0.338, 0.232
    base = prism(rectangle(w, d, 0.012, 5), 0.0125, "Aluminium", 0.0028, 3)
    deck = picture(0.285, 0.1, "Keyboard", 0.0006, "PlasticBlack", 0.003).move(0, 0.032, 0.0122)
    pad = prism(rectangle(0.112, 0.07, 0.005), 0.0004, "Aluminium", 0.0002).move(0, -0.064, 0.0124)
    lid = prism(rectangle(w, 0.226, 0.011, 5), 0.0068, "Aluminium", 0.002, 3)
    glass = prism(rectangle(w - 0.006, 0.219, 0.009, 5), 0.0008, "LacquerBlack", 0.0003).move(0, 0.001, 0.0062)
    screen = picture(0.314, 0.1963, "LaptopScreen").move(0, 0.004, 0.0072)
    top = (lid + glass + screen).move(0, 0.113, 0).turn(x=108).move(0, d / 2 - 0.004, 0.013)
    hinge = cylinder(0.0045, 0.22, "SteelDark", bevel=0.001, sides=16).turn(y=90).move(-0.11, d / 2 - 0.004, 0.012)
    feet = [cylinder(0.006, 0.0015, "Rubber", bevel=0.0004, sides=16).move(x * 0.14, y * 0.09, -0.0014) for x in (-1, 1) for y in (-1, 1)]
    ports = [box(0.002, 0.012, 0.004, "SteelDark", 0.0005).move(-w / 2 + 0.0004, 0.05 - i * 0.022, 0.0042) for i in range(3)]
    return Prop(join([base, deck, pad, top, hinge] + feet + ports).grounded(), ((0, 0.1, 0.12), (0, -1, 0.3)))


@model
def usb_drive():
    body = prism(rectangle(0.041, 0.0172, 0.0034, 4), 0.0076, "PlasticRed", 0.0018, 3)
    band = box(0.006, 0.0176, 0.0079, "Aluminium", 0.0008).move(0.012, 0, -0.0001)
    plug = box(0.0125, 0.012, 0.0045, "SteelScratched", 0.0004).move(0.0265, 0, 0.0016)
    holes = [box(0.0024, 0.0024, 0.0002, "Rubber", 0).move(0.0285, y, 0.00606) for y in (-0.0028, 0.0028)]
    tongue = box(0.0002, 0.0102, 0.0024, "PlasticBlack", 0).move(0.0328, 0, 0.0028)
    loop = torus(0.0052, 0.0008, "SteelScratched", 30, 8).move(-0.0238, 0, 0.003)
    light = ball(0.0011, "LampBlue", 10, 6).move(0.002, 0, 0.0068)
    return Prop(join([body, band, plug, tongue, loop, light] + holes).turn(z=-41), ((0, 0, 0.008), (0, 0, 1)))


@model
def camera_module():
    """A hidden camera: a cube with a lens, and its cable. Its back is on the wall."""
    case = box(0.026, 0.026, 0.021, "PlasticBlack", 0.002, 3)
    lens = join([cylinder(0.0085, 0.006, "GunMetal", bevel=0.0008, sides=28).move(z=0.0205), pipe(0.0072, 0.0052, 0.0025, "PlasticBlack", 0.0004, 28).move(z=0.0262),
                 ball(0.0054, "LacquerBlack", 24, 12).scale(1, 1, 0.45).move(z=0.0238)])
    light = ball(0.0011, "LampRed", 10, 6).scale(1, 1, 0.6).move(0.0095, 0.0095, 0.0204)
    bracket = box(0.012, 0.05, 0.0016, "SteelDark", 0.0005) + join([cylinder(0.0022, 0.0011, "SteelScratched", bevel=0.0004, sides=14).move(0, y, 0.0016) for y in (-0.02, 0.02)])
    cable = tube([(0.013, -0.004, 0.006), (0.03, -0.008, 0.005), (0.043, 0.008, 0.004), (0.05, 0.034, 0.003), (0.052, 0.07, 0.0025)], 0.0016, "Rubber", 8)
    chip = box(0.018, 0.012, 0.0014, "PlasticGreen", 0.0002).move(0.052, 0.076, 0.0012) + box(0.007, 0.006, 0.0014, "Rubber", 0.0003).move(0.05, 0.076, 0.0026)
    return Prop(join([bracket, case.move(z=0.0012), lens.move(z=0.0012), light, cable, chip]), ((0, 0, 0.028), (0, 0, 1)))


@model
def alarm_panel():
    x, y = 0.115, 0.151
    case = prism(rectangle(x + 0.012, y + 0.012, 0.012, 5), 0.022, "PlasticLight", 0.004, 3)
    face = picture(x, y, "AlarmFace", 0.0012, "PlasticLight", 0.006).move(z=0.0214)
    # One screw is missing and the cover stands off at one corner.
    screws = [cylinder(0.0024, 0.001, "SteelScratched", bevel=0.0003, sides=14).move(side * 0.057, -0.074, 0.0216) for side in (-1, 1)]
    wire = tube([(0.058, 0.07, 0.004), (0.075, 0.078, 0.008), (0.08, 0.1, 0.004)], 0.0014, "PlasticRed", 8) + tube([(0.056, 0.074, 0.004), (0.068, 0.088, 0.01), (0.066, 0.108, 0.003)], 0.0014, "PlasticBlue", 8)
    return Prop(join([case, face, wire] + screws), ((0, 0, 0.023), (0, 0, 1)))


@model
def wall_clock():
    rim = lathe(rounded([(0.128, 0), (0.152, 0.0), (0.156, 0.02), (0.146, 0.036), (0.138, 0.03), (0.137, 0.012)], 0.004, 4, closed=False), "LacquerBlack", 72)
    back = cylinder(0.139, 0.01, "PlasticBlack", bevel=0.001, sides=72)
    angles = np.linspace(0, 2 * np.pi, 73)[:-1]
    circle_ = np.stack([np.cos(angles) * 0.138, np.sin(angles) * 0.138, np.full(72, 0.0118)], axis=1)
    face = Shape(circle_, np.arange(72), [72], circle_[:, :2] / 0.276 + 0.5, [0], ["ClockStopped"])
    glass = lathe([(0.138, 0.028), (0.1, 0.0305), (0.05, 0.032), (0, 0.0325)], "Glass", 72)
    return Prop(join([back, rim, face, glass]), ((0, 0, 0.03), (0, 0, 1)))


@model
def wristwatch():
    mm = 0.001
    case = lathe([(r * mm, z * mm) for r, z in rounded([(0, 0.4), (15, 0.4), (17.5, 1.4), (20.5, 3.2), (20.5, 7.4), (18.4, 9.6), (16.6, 9.9), (16.4, 8.9), (0, 8.9)], 0.5, 3, closed=False)], "Silver", 64)
    bezel = join([ball(0.55 * mm, "SteelDark", 8, 6).move(18.6 * mm * math.cos(a), 18.6 * mm * math.sin(a), 9.1 * mm) for a in np.linspace(0, 2 * np.pi, 25)[:-1]])
    angles = np.linspace(0, 2 * np.pi, 49)[:-1]
    disc = np.stack([np.cos(angles) * 16.4 * mm, np.sin(angles) * 16.4 * mm, np.full(48, 9.0 * mm)], axis=1)
    face = Shape(disc, np.arange(48), [48], disc[:, :2] / (32.8 * mm) + 0.5, [0], ["WatchFace"])
    glass = lathe([(16.5 * mm, 9.9 * mm), (12 * mm, 10.6 * mm), (0, 10.9 * mm)], "Glass", 48)
    crown = cylinder(2.6 * mm, 3.4 * mm, "Silver", bevel=0.4 * mm, sides=20).turn(y=90).move(20.2 * mm, 0, 5.4 * mm)
    lugs = [box(4.4 * mm, 9 * mm, 5.4 * mm, "Silver", 1.2 * mm).turn(x=side * 14).move(x * 9.2 * mm, side * 21.5 * mm, 2.2 * mm) for side in (-1, 1) for x in (-1, 1)]
    links = []
    for side in (-1, 1):
        at, height, slope = 26.0, 4.6, 0.0
        for i in range(11 if side > 0 else 9):
            slope = -0.12 if i < 3 else 0.0
            height = max(1.6, height + slope * 7)
            width = 17.6 - 0.25 * i
            links.append(box(width * 0.5 * mm, 6.4 * mm, 3.1 * mm, "Silver", 0.7 * mm).move(0, side * at * mm, (height - 1.5) * mm))
            for x in (-1, 1):
                links.append(box(width * 0.235 * mm, 6.2 * mm, 2.7 * mm, "SteelScratched", 0.6 * mm).move(x * width * 0.375 * mm, side * at * mm, (height - 1.4) * mm))
            at += 6.7
        if side > 0:
            links.append(box(17 * mm, 24 * mm, 3 * mm, "Silver", 0.9 * mm).move(0, (at + 8) * mm, 0.2 * mm))
    return Prop(join([case, bezel, face, glass, crown] + lugs + links).grounded().turn(z=27), ((0, 0, 0.011), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# Paper
# ---------------------------------------------------------------------------------------------------------------------

def _page(x, y, mat, seed, lift=0.004, curl=0.0):
    """A sheet that never lies quite flat."""
    rng = _rng(seed)
    a, b, c = rng.uniform(0.4, 1.0, 3)
    corner = rng.uniform(0.3, 1.0)

    def shape(u, v):
        wave = lift * (a * np.sin(u * 2.7 + b * 3) * np.sin(v * 2.2 + c * 2) + 0.6)
        return np.maximum(wave, 0) + curl * smooth(u + v, 1.55, 2.0) * corner + curl * 0.6 * smooth(1 - u + 1 - v, 1.7, 2.0)

    return sheet(x, y, mat, 16, 20, shape, unit=True)


def _double(front, back_mat, gap=0.00012):
    back = front.paint(back_mat).flipped()
    return front.move(z=gap) + back


@model
def document():
    pages = [_double(_page(0.21, 0.297, "DocumentPageText", 4 + i, 0.0015, 0.0), "Paper").turn(z=(2.2, -3.1)[i]).move(0.004 * i, 0.003, 0.0004 + 0.0012 * i) for i in range(2)]
    top = _double(_page(0.21, 0.297, "DocumentPage", 2, 0.003, 0.016), "Paper").move(z=0.0032)
    w = 0.0042
    wire = [(-w, 0.0, 0), (-w, 0.021, 0), (0, 0.0262, 0), (w, 0.021, 0), (w, -0.004, 0), (0.0006, -0.0085, 0), (-w * 0.55, -0.004, 0), (-w * 0.55, 0.016, 0)]
    clip = tube(wire, 0.00048, "SteelScratched", 8, detail=5).turn(z=2).move(-0.066, 0.13, 0.0072)
    return Prop(join(pages + [top, clip]), ((0, 0.02, 0.006), (0, 0, 1)))


@model
def contract():
    cover = prism(rectangle(0.235, 0.315, 0.004), 0.0016, "PaperBlue", 0.0003)
    under = _double(_page(0.21, 0.297, "DocumentPageText", 9, 0.0008), "Paper").move(0.002, -0.002, 0.0022)
    top = _double(_page(0.21, 0.297, "ContractPage", 8, 0.0016, 0.01), "Paper").move(z=0.0034)
    staple = tube([(-0.0055, 0, 0), (0.0055, 0, 0)], 0.0003, "SteelScratched", 6, smooth=False).turn(z=-40).move(0.093, 0.137, 0.0064)
    seal = cylinder(0.0145, 0.0022, "LacquerRed", bevel=0.001, sides=28).deform(lambda p: p * (1 + 0.05 * np.sin(np.arctan2(p[:, 1], p[:, 0]) * 7))[:, None] * (1, 1, 1)).move(-0.066, -0.118, 0.0042)
    return Prop(join([cover, under, top, staple, seal]), ((0, -0.08, 0.006), (0, 0, 1)))


@model
def ledger():
    """An account book, open in the middle."""
    w, d = 0.21, 0.3

    def leaf(u, v):
        x = (u - 0.5) * 2 * w
        s = np.abs(u - 0.5) * 2
        z = 0.022 * (1 - np.exp(-s * 9)) - 0.0085 * smooth(s, 0.25, 1.0)
        return np.stack([x * (0.985 - 0.01 * (1 - s)), (v - 0.5) * d, z + 0.003], axis=1)

    top = sheet(2 * w, d, "LedgerPages", 60, 4, leaf, unit=True)
    sides = []
    s = np.linspace(-1, 1, 61)
    z_top = 0.022 * (1 - np.exp(-np.abs(s) * 9)) - 0.0085 * smooth(np.abs(s), 0.25, 1.0) + 0.003
    for y, flip in ((-d / 2, False), (d / 2, True)):
        rows = np.stack([np.stack([s * w * 0.985, np.full(61, y), np.full(61, 0.0035)], axis=1), np.stack([s * w * 0.985, np.full(61, y), z_top], axis=1)])
        edge = loft(rows, "CashSide", closed=False)
        edge.uv = edge.uv[:, ::-1] * (2.0, 6)
        sides.append(edge.flipped() if not flip else edge)
    for side in (-1, 1):
        rows = np.array([[(side * w * 0.985, -d / 2, 0.0035), (side * w * 0.985, d / 2, 0.0035)], [(side * w * 0.985, -d / 2, z_top[0]), (side * w * 0.985, d / 2, z_top[0])]])
        edge = loft(rows, "CashSide", closed=False)
        edge.uv = edge.uv[:, ::-1] * (2.0, 6)
        sides.append(edge if side < 0 else edge.flipped())
    boards = [prism(rectangle(w + 0.004, d + 0.012, 0.003), 0.0032, "LeatherGreen", 0.001).move(side * (w / 2 + 0.003), 0, 0) for side in (-1, 1)]
    spine = box(0.02, d + 0.012, 0.0022, "LeatherGreen", 0.0008)
    ribbon = sheet(0.006, 0.2, "ClothRed", 1, 12, lambda u, v: np.stack([(u - 0.5) * 0.006 + 0.006 * np.sin(v * 5), -0.17 + v * 0.2, 0.0045 + 0.0195 * smooth(v, 0.08, 0.2) * 0.55], axis=1))
    return Prop(join([top, spine, ribbon] + sides + boards), ((0.1, -0.05, 0.02), (0, 0, 1)))


@model
def receipt():
    def curl(u, v):
        s = v * 0.2
        bend = 0.011 * (1 + np.cos(np.pi * np.clip(v / 0.35, 0, 1))) + 0.02 * smooth(v, 0.72, 1.0) ** 2
        return np.stack([(u - 0.5) * 0.077, s - 0.1 - 0.4 * bend * smooth(v, 0.7, 1), bend + 0.0006 + 0.0012 * np.sin(u * 3 + v * 9)], axis=1)

    strip = _double(sheet(0.077, 0.2, "Receipt", 6, 36, curl, unit=True), "Paper")
    return Prop(strip.grounded().turn(z=12), ((0, 0, 0.004), (0, 0, 1)))


@model
def note_torn():
    size = 256
    rng = _rng(53)
    d1, d2, _ = cells(size, 18, rng)
    e1, e2, _ = cells(size, 60, rng)
    folds = (d2 - d1) / size * 0.035 + (e2 - e1) / size * 0.02
    rows, columns = 64, 84

    def crumple(u, v):
        height = folds[(v * (size - 1) * 0.76).astype(int), (u * (size - 1)).astype(int)]
        return height + 0.012 * np.abs(u - 0.5) ** 1.5 * 2 + 0.004 * smooth(v, 0.7, 1.0)

    paper = sheet(0.15, 0.114, "Note", columns, rows, crumple, unit=True)
    return Prop(paper.grounded().move(z=0.0004), ((0, 0, 0.005), (0, 0, 1)))


@model
def envelope():
    x, y = 0.32, 0.226

    def pillow(u, v):
        edge = np.minimum(np.minimum(u, 1 - u) * x, np.minimum(v, 1 - v) * y)
        return 0.0095 * smooth(edge, 0.0, 0.05) * (0.85 + 0.15 * np.sin(u * 7) * np.cos(v * 6)) + 0.0003

    front = sheet(x, y, "EnvelopeFront", 32, 24, pillow, unit=True)
    back = sheet(x, y, "PaperBrown", 1, 1).flipped()
    button = cylinder(0.0065, 0.0012, "PaperRed", bevel=0.0003, sides=24).move(0.0, 0.082, 0.009) + cylinder(0.0022, 0.0016, "Brass", bevel=0.0004, sides=14).move(0.0, 0.082, 0.0094)
    string = tube([(0.0, 0.0862, 0.0104), (-0.0045, 0.08, 0.0104), (0.0035, 0.077, 0.0104), (0.02, 0.066, 0.0108), (0.045, 0.071, 0.0104), (0.066, 0.058, 0.0102)], 0.0007, "ClothRed", 6)
    return Prop(join([front, back, button, string]), ((-0.05, -0.02, 0.01), (0, 0, 1)))


@model
def card():
    plate = picture(0.0856, 0.054, "AccessCard", 0.0009, "PlasticWhite", 0.0032)
    ribbon = sweep(rectangle(0.014, 0.0007), curve([(-0.018, 0.024, 0.0006), (-0.022, 0.05, 0.0012), (0.004, 0.083, 0.0014), (0.052, 0.082, 0.001), (0.07, 0.05, 0.0024), (0.058, 0.02, 0.0012), (0.075, -0.012, 0.0008)], 8), "ClothNavy", up=(0, 0, 1))
    clip = box(0.012, 0.009, 0.0022, "SteelScratched", 0.0008).move(-0.0185, 0.0255, 0.0004)
    return Prop(join([plate, ribbon, clip]), ((0, 0, 0.001), (0, 0, 1)))


def _picture_frame():
    """The frame without its foot, face up."""
    w, h, border = 0.23, 0.18, 0.021
    profile = rounded([(0, 0), (border, 0), (border, 0.009), (border * 0.75, 0.014), (border * 0.35, 0.018), (0.002, 0.012)], 0.002, 3)
    rails = []
    for length, turn, offset in ((w, 0, h / 2), (w, 180, h / 2), (h, 90, w / 2), (h, 270, w / 2)):
        rings = []
        for end in (-1, 1):
            ring = [(end * (length / 2 - q[0]), offset - q[0], q[1]) for q in profile]
            rings.append(ring)
        rails.append(loft(rings, "WoodWalnut").turn(z=turn))
    photo = picture(w - 2 * border + 0.004, h - 2 * border + 0.004, "PhotoPair").move(z=0.005)
    glass = sheet(w - 2 * border + 0.004, h - 2 * border + 0.004, "Glass").move(z=0.0075)
    crack = [tube([(0.02, 0.01, 0.0078), (0.04, 0.028, 0.0078), (0.052, 0.05, 0.0078), (0.09, 0.066, 0.0078)], 0.0002, "Chrome", 4, smooth=False),
             tube([(0.02, 0.01, 0.0078), (-0.012, 0.024, 0.0078), (-0.04, 0.066, 0.0078)], 0.0002, "Chrome", 4, smooth=False),
             tube([(0.02, 0.01, 0.0078), (0.03, -0.02, 0.0078), (0.022, -0.066, 0.0078)], 0.0002, "Chrome", 4, smooth=False)]
    back = box(w - 0.012, h - 0.012, 0.003, "PaperBrown", 0.0005).move(z=0.0005)
    return join(rails + [photo, glass, back] + crack)


@model
def photo_frame():
    """Standing on its own foot. The glass has a crack."""
    foot = box(0.05, 0.0035, 0.135, "PaperBrown", 0.0008).turn(x=-20).move(0, 0.074, 0.0)
    return Prop((_picture_frame().turn(x=78).grounded() + foot).grounded(), ((0, -0.02, 0.09), (0, -1, 0.2)))


@lying_at("Drawer")
def photo_frame_in_drawer():
    """On its back, with the foot folded in."""
    return Prop(_picture_frame().grounded(), ((0, 0, 0.02), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# Small containers and goods
# ---------------------------------------------------------------------------------------------------------------------

@model
def pill_bottle():
    shell = lathe(rounded([(0, 0.0015), (0.0135, 0.0015), (0.0155, 0.0, 0.0015), (0.0175, 0.002, 0.001), (0.0175, 0.058, 0.004), (0.0145, 0.063, 0.002), (0.0145, 0.07), (0.0135, 0.07), (0.0135, 0.062), (0.0163, 0.057, 0.004), (0.0163, 0.003), (0, 0.003)], 0.0004, 3, closed=False), "GlassAmber", 48)
    label = sheet(0.09, 0.037, "PillLabel", 40, 1, lambda u, v: np.stack([0.01765 * np.cos((u - 0.5) * 5.1 - np.pi / 2), 0.01765 * np.sin((u - 0.5) * 5.1 - np.pi / 2), 0.011 + v * 0.037], axis=1), unit=True).turn(z=-58)
    cap = cylinder(0.0172, 0.0165, "PlasticWhite", bevel=0.0012, sides=48) + join([box(0.0011, 0.0008, 0.012, "PlasticWhite", 0.0003).move(0, 0.0174, 0.002).turn(z=i * 9) for i in range(40)])
    rng = _rng(21)
    pill = cylinder(0.0042, 0.0032, "PlasticWhite", bevel=0.001, sides=18)
    inside = [pill.turn(*rng.uniform(0, 360, 3)).move(*(rng.uniform(-0.0085, 0.0085, 2)), 0.006 + i * 0.0014) for i in range(15)]
    spilled = [pill.move(x, y) for x, y in ((0.035, -0.022), (0.048, 0.004), (0.031, 0.026), (-0.034, -0.03))] + [pill.turn(x=90).grounded().turn(z=30).move(0.043, -0.031)]
    return Prop(join([shell, label, cap.move(z=0.0585)] + inside + spilled), ((0, -0.02, 0.03), (0, -1, 0.1)))


@model
def vial():
    glass = lathe(rounded([(0, 0.0012), (0.0085, 0.0012), (0.0095, 0.0, 0.001), (0.011, 0.002, 0.0015), (0.011, 0.03, 0.004), (0.0065, 0.036, 0.002), (0.0065, 0.0415), (0.0052, 0.0415), (0.0052, 0.035, 0.002), (0.0098, 0.0292, 0.004), (0.0098, 0.0028, 0.001), (0, 0.0028)], 0.0003, 4, closed=False), "Glass", 40)
    stopper = cylinder(0.0052, 0.008, "Rubber", bevel=0.0005, sides=24).move(z=0.0365)
    crimp = pipe(0.0072, 0.003, 0.0062, "Aluminium", 0.0005, 32).move(z=0.0385) + cylinder(0.0055, 0.0011, "PlasticBlue", bevel=0.0004, sides=24).turn(x=24).move(0.0045, 0.0, 0.0462)
    rng = _rng(9)
    # The vial lies on its side, so the powder lies along the wall that is below.
    powder = ball(1.0, "Wax", 40, 24).move(z=-1).scale(0.0062, 0.0021, 0.0115).move(0, 0.0074, 0.0145)
    powder = displaced(powder, lambda p: 0.0003 * _field(p, 3, 0.03, 0.5, 2, 60))
    powder.points[:, 1] = np.minimum(powder.points[:, 1], np.sqrt(np.maximum(0.0097 ** 2 - powder.points[:, 0] ** 2, 0)))
    standing = join([glass, stopper, crimp, powder])
    grains = [ball(0.0004, "Wax", 6, 4).move(*(rng.normal(0, 0.006, 2) + (0.0, -0.034)), 0) for _ in range(26)]
    return Prop(standing.turn(x=-90).turn(z=180).grounded().move(0, 0.02).turn(z=40) + join(grains).turn(z=40), ((0, 0, 0.02), (0, 0, 1)))


def _bag(x, y, seed, fill):
    """A closed plastic bag with powder in it."""
    noise = spectral(128, _rng(seed), 1, 18, 1.1)

    def face(sign):
        def shape(u, v):
            edge = np.minimum(np.minimum(u, 1 - u) * x, np.minimum(v, 1 - v) * y)
            body = smooth(edge, 0, 0.02) * (1 - 0.75 * smooth(v, 0.55, 0.86))
            wrinkle = noise[(v * 127).astype(int), (u * 127).astype(int)] * 0.0007 * smooth(edge, 0.001, 0.012)
            return sign * (fill * body + 0.0003) + wrinkle

        return sheet(x, y, "PlasticClear", 26, 34, shape)

    skin = face(1) + face(-1).flipped()
    lump = ball(1.0, "Plaster", 40, 24).move(z=-1).scale(x * 0.41, y * 0.33, fill * 0.88)
    lump = displaced(lump, lambda p: 0.0006 * _field(p, seed + 5, 0.06, 0.7, 2, 60)).move(0, -y * 0.13, 0)
    strip = [box(x * 0.98, 0.0022, 0.0016, "PlasticRed", 0.0005).move(0, y * 0.42 - k * 0.0042, -0.0008) for k in range(2)]
    return join([skin, lump] + strip)


@model
def powder_bag():
    bags = [_bag(0.075, 0.105, 3, 0.0085).grounded().turn(z=14).move(-0.028, 0.004), _bag(0.075, 0.105, 8, 0.0078).grounded().turn(z=-23).move(0.036, -0.01, 0.002),
            _bag(0.075, 0.105, 13, 0.008).turn(x=9, y=5).grounded().turn(z=68).move(0.0, 0.006, 0.0135)]
    return Prop(join(bags), ((0, 0, 0.025), (0, 0, 1)))


@model
def cargo_crate():
    w, d, h = 0.92, 0.66, 0.6
    t = 0.018
    rng = _rng(5)
    parts = [box(w - 0.03, d - 0.03, h - 0.03, "WoodBlack", 0).move(z=0.012)]

    def wall(length, turn, offset):
        boards = []
        count = 5
        board = (h - 0.01) / count
        for i in range(count):
            boards.append(box(length, t, board - 0.006, "WoodPine", 0.0018, grain="x").turn(z=rng.normal(0, 0.12)).move(rng.normal(0, 0.0012), -offset - t / 2 + rng.normal(0, 0.0008), 0.008 + i * board))
        for x in (-length / 2 + 0.045, length / 2 - 0.045):
            boards.append(box(0.088, t, h, "WoodPine", 0.002, grain="z").move(x, -offset - 1.5 * t))
            for i in range(count):
                for k in (-0.022, 0.022):
                    boards.append(cylinder(0.0038, 0.0014, "SteelDark", bevel=0.0005, sides=10).turn(x=90).move(x + k, -offset - 2 * t + 0.0002, 0.06 + i * board + rng.normal(0, 0.004)))
        return join(boards).turn(z=turn)

    parts += [wall(w, 0, d / 2), wall(w, 180, d / 2), wall(d, 90, w / 2), wall(d, 270, w / 2)]
    lid = (d + 4 * t) / 5
    for i in range(5):
        parts.append(box(w + 4 * t, lid - 0.005, t, "WoodPine", 0.0018, grain="x").move(rng.normal(0, 0.0015), -d / 2 - 2 * t + lid * (i + 0.5), h + 0.001))
    for x in (-w / 2 + 0.08, w / 2 - 0.08):
        parts.append(box(0.085, d + 4 * t, t, "WoodPine", 0.002, grain="y").move(x, 0, h + 0.001 + t))
    label = picture(0.3, 0.2067, "CrateLabel").turn(x=90).move(0.02, -d / 2 - t - 0.0012, 0.33)
    stencil = picture(0.26, 0.26, "CartonPrint").turn(x=90, z=90).move(w / 2 + t + 0.0012, 0.0, 0.3)
    ropes = [tube([(side * (w / 2 + 2 * t), -0.09, 0.44), (side * (w / 2 + 2 * t + 0.03), -0.07, 0.39), (side * (w / 2 + 2 * t + 0.034), 0, 0.365), (side * (w / 2 + 2 * t + 0.03), 0.07, 0.39), (side * (w / 2 + 2 * t), 0.09, 0.44)], 0.0085, "FabricLinen", 10) for side in (-1, 1)]
    return Prop(join(parts + [label, stencil] + ropes), ((0.02, -d / 2 - 0.03, 0.33), (0, -1, 0)))


@model
def cash_bundle():
    x, y, z = 0.156, 0.067, 0.0125

    def bundle(seed):
        rng = _rng(seed)
        core = box(x, y, z, "CashSide", 0.0006)
        # The side picture runs along every edge.
        core.uv = np.stack([core.uv[:, 0] / 0.156, core.points[core.loops][:, 2] / z], axis=1)
        loose = [picture(x, y, "CashNote").turn(z=rng.normal(0, 0.5)).move(rng.normal(0, 0.0008), rng.normal(0, 0.0008), z + 0.0002 + i * 0.00025) for i in range(2)]
        under = picture(x, y, "CashNote").turn(x=180).move(z=-0.0002)
        band = box(0.03, y + 0.0012, z + 0.0014, "PaperYellow", 0.0004).move(z=-0.0005)
        return join([core, under, band] + loose)

    stack = [bundle(1).turn(z=3).move(-0.004, 0.038, 0), bundle(2).turn(z=-5).move(0.006, -0.036, 0), bundle(3).turn(z=17).move(0.0, 0.002, z + 0.0016)]
    return Prop(join(stack).grounded(), ((0, 0, 0.03), (0, 0, 1)))


def _case(x, y, z, lid, angle, outside, inside):
    """A hinged box, lined with velvet, whose lid stands open."""
    wall = 0.0055
    shell = cut(prism(rectangle(x, y, 0.006, 4), z, outside, 0.002, 3), box(x - 2 * wall, y - 2 * wall, z, outside, 0.001).move(z=wall))
    bed = box(x - 2 * wall, y - 2 * wall, z * 0.55, inside, 0.004, 3).move(z=wall)
    cover = cut(prism(rectangle(x, y, 0.006, 4), lid, outside, 0.002, 3), box(x - 2 * wall, y - 2 * wall, lid, outside, 0.001).move(z=-wall))
    pad = box(x - 2 * wall, y - 2 * wall, lid * 0.45, inside, 0.004, 3).move(z=lid * 0.42)
    trim = box(0.016, 0.003, 0.009, "Gold", 0.001).move(0, -y / 2 - 0.001, -0.002)
    top = join([cover, pad, trim]).move(0, -y / 2, 0).turn(x=-angle).move(0, y / 2, z + 0.0004)
    hinges = [cylinder(0.0022, 0.02, "Gold", bevel=0.0004, sides=12).turn(y=90).move(s * x * 0.3 - 0.01, y / 2 + 0.0008, z) for s in (-1, 1)]
    return join([shell, bed, top] + hinges), wall + z * 0.55


@model
def jewelry_case():
    case, floor = _case(0.17, 0.15, 0.036, 0.026, 104, "LeatherBlack", "VelvetBlue")
    beads = []
    path = curve([(0, 0.048, 0), (-0.045, 0.036, 0), (-0.06, 0.0, 0), (-0.038, -0.034, 0), (0, -0.05, 0), (0.038, -0.034, 0), (0.06, 0.0, 0), (0.045, 0.036, 0)], 30, True)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    count = 46
    for i in range(count):
        s = length[-1] * i / count
        x, y = np.interp(s, length, path[:, 0]), np.interp(s, length, path[:, 1])
        # A gap remains where some pearls are missing.
        if 30 <= i <= 33:
            continue
        r = 0.0026 + 0.0014 * (1 - abs(i / count * 2 - 1))
        beads.append(ball(r, "Porcelain", 16, 10).move(x, y, floor))
    drop = join([lathe([(0, 0), (0.0062, 0.003), (0.0072, 0.005), (0.0045, 0.0078), (0, 0.0078)], "GlassGreen", 8), torus(0.0074, 0.0008, "Gold", 32, 8).move(z=0.0045)]).move(0, -0.061, floor)
    slots = [box(0.03, 0.0035, 0.0012, "Rubber", 0.0003).move(x, 0.0, floor - 0.0008) for x in (-0.018, 0.018)]
    return Prop(join([case, drop] + beads + slots), ((0, -0.03, 0.03), (0, -0.4, 0.9)))


@model
def watch_box():
    case, floor = _case(0.115, 0.115, 0.052, 0.034, 98, "LacquerRed", "FabricLinen")
    cushion = subdivided(box(0.052, 0.074, 0.036, "FabricVelvet", 0.008, 3), 1).move(z=floor - 0.012)
    watch = wristwatch().shape.turn(z=-27)
    # The bracelet goes around the cushion.
    bent = watch.copy()
    radius = 0.021
    y, z = bent.points[:, 1], bent.points[:, 2]
    a = np.clip(np.abs(y) - 0.012, 0, None) / radius
    outer = radius + z
    bent.points[:, 1] = np.sign(y) * (np.minimum(np.abs(y), 0.012) + np.sin(np.minimum(a, 1.9)) * outer)
    bent.points[:, 2] = np.cos(np.minimum(a, 1.9)) * outer - radius
    return Prop(join([case, cushion, bent.move(0, 0, floor + 0.0255)]), ((0, 0, 0.06), (0, -0.3, 0.9)))


@model
def tape_roll():
    roll = pipe(0.055, 0.0415, 0.048, "PlasticGray", 0.0004, 72)
    core = pipe(0.0415, 0.0385, 0.0485, "Cardboard", 0.0004, 64)
    rings = [torus(r, 0.00025, "SteelScratched", 72, 6).move(z=0.0478) for r in (0.0445, 0.047, 0.0492, 0.0518, 0.0538)]
    angles = np.linspace(-1.3, -2.0, 10)
    path = [(0.0552 * math.cos(a), 0.0552 * math.sin(a)) for a in angles]
    end = np.array(path[-1])
    path += [tuple(end + (-0.012, 0.0065)), tuple(end + (-0.026, 0.0085)), tuple(end + (-0.04, 0.004))]
    ragged = _rng(4).normal(0, 0.0022, 5)
    rows = []
    for i, (px, py) in enumerate(path):
        column = [(px, py, z) for z in np.linspace(0.0005, 0.0475, 5)]
        if i == len(path) - 1:
            column = [(px + ragged[k], py, column[k][2]) for k in range(5)]
        rows.append(column)
    loose = loft(rows, "PlasticGray", closed=False)
    loose = loose + loose.copy().flipped().paint("Silver").move(0.0001, 0.0002, 0)
    return Prop(join([roll, core, loose] + rings), ((0, -0.05, 0.03), (0, -1, 0.3)))


def _loops():
    rng = _rng(33)
    points = []
    for i in range(46):
        a = i / 46 * 2 * np.pi * 4.3
        r = 0.082 + 0.012 * np.sin(a * 0.37) + rng.normal(0, 0.002)
        points.append((math.cos(a) * r + 0.006 * math.sin(a * 0.23), math.sin(a) * r * 0.86, 0.0036 + 0.0062 * int(a / (2 * np.pi)) + 0.0025 * abs(math.sin(a * 1.7))))
    return points


@lying_at("TrashBin")
def cord_in_bin():
    """Only the loops. The loose end is somewhere below."""
    points = _loops()
    end = np.array(points[-1])
    return Prop(tube(points + [tuple(end + (-0.012, 0.022, -0.008)), tuple(end + (-0.03, 0.03, -0.022))], 0.0034, "Rubber", 10, detail=5), ((0.0, -0.07, 0.02), (0, 0, 1)))


@model
def cord():
    """A piece of cable in loose loops with its plug still on it."""
    points = _loops()
    tail = np.array(points[-1])
    points += [tuple(tail + (0.02, 0.03, -0.012)), tuple(tail + (0.075, 0.05, -0.0215)), (tail[0] + 0.13, tail[1] + 0.035, 0.0036)]
    cable = tube(points, 0.0034, "Rubber", 10, detail=5)
    end = np.array(points[-1])
    plug = join([box(0.036, 0.022, 0.018, "PlasticBlack", 0.004, 3).move(0.02, 0, -0.009), tube([(0.0, 0, 0), (0.006, 0, 0)], 0.0055, "PlasticBlack", 12, smooth=False)]
                + [cylinder(0.0022, 0.019, "Brass", bevel=0.0006, sides=14).turn(y=90).move(0.036, y, 0) for y in (-0.0055, 0.0055)])
    start = np.array(points[0])
    bare = [tube([tuple(start + (0, 0, 0)), tuple(start + (0.004, -0.012, 0.001)), tuple(start + (0.004 + k, -0.026, 0.0))], 0.0011, colour, 8) for k, colour in ((0.006, "Copper"), (-0.005, "Copper"))]
    return Prop(join([cable, plug.turn(z=-14).move(*end[:2], 0.0088)] + bare), ((0.0, -0.07, 0.02), (0, 0, 1)))


@model
def engraved_pen():
    mm = 0.001
    barrel = lathe([(r * mm, z * mm) for r, z in rounded([(0, 0), (3.2, 0.2), (5.0, 3), (5.9, 30), (6.1, 62), (0, 62)], 0.8, 4, closed=False)], "LacquerBlack", 36)
    band = lathe([(r * mm, z * mm) for r, z in rounded([(6.0, 60), (6.6, 60.4), (6.6, 65.6), (6.0, 66)], 0.2, 3, closed=False)], "Gold", 36)
    grip = lathe([(r * mm, z * mm) for r, z in rounded([(5.0, 65.5), (4.8, 78), (4.2, 84), (0, 84)], 0.6, 3, closed=False)], "LacquerBlack", 32)
    nib = loft([np.array([(-w * mm, h * mm, z * mm), (0, (h + 0.6) * mm, z * mm), (w * mm, h * mm, z * mm), (0, (h - 0.3) * mm, z * mm)]) for w, h, z in ((3.4, 1.6, 83), (3.8, 1.9, 89), (2.2, 2.0, 98), (0.25, 1.8, 104))], "Gold")
    pen = join([barrel, band, grip, nib])
    cap = lathe([(r * mm, z * mm) for r, z in rounded([(0, 0), (3.6, 0.2), (6.2, 3.5), (6.9, 20), (7.1, 56), (6.0, 56.4), (5.8, 20), (0, 18)], 0.6, 3, closed=False)], "LacquerBlack", 36)
    rings = [lathe([(7.0 * mm, (z) * mm), (7.45 * mm, (z + 0.3) * mm), (7.45 * mm, (z + 1.7) * mm), (7.0 * mm, (z + 2) * mm)], "Gold", 36) for z in (48, 52.5)]
    clip = tube([(0, 6.2 * mm, 4 * mm), (0, 9.2 * mm, 8 * mm), (0, 8.4 * mm, 26 * mm), (0, 7.5 * mm, 40 * mm)], 1.1 * mm, "Gold", 10, scales=(1.2, 1.1, 0.9, 1.4)).scale(1.5, 1, 1)
    # The engraving: a row of fine strokes on the barrel.
    rng = _rng(6)
    letters = [box(0.35 * mm, 0.3 * mm, rng.uniform(1.0, 2.6) * mm, "Gold", 0).turn(y=rng.uniform(-30, 30)).move(rng.uniform(-1.0, 1.0) * mm, 5.82 * mm, (24 + i * 1.15) * mm) for i in range(20)]
    lying = (pen + join(letters)).turn(x=-90).grounded().move(0, -0.05).turn(z=-34)
    beside = join([cap, clip] + rings).turn(x=-90).turn(y=55).grounded().move(0, -0.03).turn(z=-58).move(0.034, 0.012, 0)
    return Prop(lying + beside, ((0, 0, 0.012), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# Cloth, leather and the body
# ---------------------------------------------------------------------------------------------------------------------

@model
def glove():
    """A leather glove, empty and flat, with folds across the fingers."""
    fingers = ((-0.034, 0.03, 0.052, 0.062, 0.0095, 12), (-0.013, 0.043, 0.0, 0.082, 0.0102, 3), (0.0095, 0.044, 0.0, 0.078, 0.0102, -4), (0.031, 0.034, 0.0, 0.062, 0.0092, -11))
    parts = [ball(1.0, "LeatherBlack", 32, 20).move(z=-1).scale(0.0455, 0.054, 0.014), box(0.082, 0.05, 0.022, "LeatherBlack", 0.01, 4).move(0, -0.055, -0.011)]
    for x, y, _, length, r, lean in fingers:
        a = math.radians(lean)
        parts.append(tube([(x * 0.95, y - 0.03, 0), (x - math.sin(a) * length * 0.35, y + length * 0.35, 0.003), (x - math.sin(a) * length, y + math.cos(a) * length, 0.0)], r, "LeatherBlack", 14, scales=(1.05, 1.0, 0.86)))
        parts.append(ball(r * 0.86, "LeatherBlack", 16, 10).move(x - math.sin(a) * length, y + math.cos(a) * length, -r * 0.86))
    parts.append(ball(0.021, "LeatherBlack", 20, 12).scale(1, 1.2, 0.75).move(0.03, -0.024, -0.016))
    parts.append(tube([(0.026, -0.034, 0), (0.054, -0.004, 0.003), (0.07, 0.03, 0.002)], 0.0125, "LeatherBlack", 14, scales=(1.3, 1.05, 0.78)))
    parts.append(ball(0.0098, "LeatherBlack", 16, 10).move(0.07, 0.03, -0.0078))
    body = remeshed(join(parts), 0.0013, 5)

    def folds(p):
        x, y, z = p.T
        across = np.sin(y * 620 + 4 * _field(p, 3, 0.2, 1.4, 1, 6)) * smooth(_field(p, 6, 0.16, 1.2, 1, 8), -0.2, 1.4)
        return 0.0005 * across + 0.0015 * _field(p, 11, 0.13, 1.4, 1, 22)

    body = displaced(body, folds)
    body.points[:, 2] *= 0.6
    body.points[:, 2] += 0.006 * np.sin(body.points[:, 1] * 28 + 1)
    stitches = [((-0.02, -0.03), (-0.0215, 0.035)), ((0.0, -0.03), (0.0, 0.038)), ((0.02, -0.03), (0.021, 0.034))]
    game = sculpt_to_game("Glove", body.grounded(), 3000, 1024, smooth=(0.0, 0.78))
    seams = []
    for (x0, y0), (x1, y1) in stitches:
        t = np.linspace(0, 1, 14)
        pts = [(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s, _height(game, x0 + (x1 - x0) * s, y0 + (y1 - y0) * s) + 0.0002) for s in t]
        seams.append(tube(pts, 0.0007, "Rubber", 6, detail=2))
    return Prop(join([game] + seams).turn(z=-24), ((0, 0.04, 0.015), (0, 0, 1)))


def _height(shape, x, y):
    """The highest point of a shape near a place on the ground."""
    near = np.argsort((shape.points[:, 0] - x) ** 2 + (shape.points[:, 1] - y) ** 2)[:14]
    return shape.points[near, 2].max()


def _fallen_cloth():
    rng = _rng(8)
    stones = [ball(float(r), "Rubber", 14, 8).move(float(x), float(y), 0) for x, y, r in ((-0.06, 0.02, 0.028), (0.05, -0.05, 0.022), (0.03, 0.07, 0.03), (-0.03, -0.08, 0.018))]
    noise = spectral(128, rng, 1, 6, 1.4)

    def start(u, v):
        x, y = (u - 0.5) * 0.4, (v - 0.5) * 0.4
        r = np.hypot(x, y)
        squeeze = 0.72 + 0.1 * np.sin(np.arctan2(y, x) * 5)
        return np.stack([x * squeeze, y * squeeze, 0.13 - 0.25 * r + 0.012 * noise[(v * 127).astype(int), (u * 127).astype(int)]], axis=1)

    floor = box(2, 2, 0.1, "Rubber", 0).move(z=-0.1)
    fallen = cloth.simulate(sheet(0.4, 0.4, "ClothRed", 48, 48, start), [floor] + stones, 40, bending=0.12, mass=0.18, stiffness=9, distance=0.0025, self_distance=0.0035)
    fine = subdivided(thickened(fallen, 0.0014, 0), 2)
    game = sculpt_to_game("Cloth", fine, 5200, 1024, 0.006, angle=50, double=True)
    return Prop(game.grounded(), ((0, 0, 0.04), (0, 0, 1)))


MODELS["cloth"] = _fallen_cloth


@model
def jacket():
    """A jacket, folded, with its front on top."""
    def layer(x, y, z, seed):
        slab = modified(prism(rectangle(x, y, 0.03, 5), z, "ClothNavy", z * 0.45, 4), ("REMESH", {"mode": "VOXEL", "voxel_size": 0.0052}), ("SMOOTH", {"factor": 0.5, "iterations": 4}))
        return displaced(slab, lambda p: 0.0032 * _field(p, seed, 0.5, 1.6, 1, 9) + 0.0012 * _field(p, seed + 3, 0.3, 1.0, 3, 30))

    body = join([layer(0.35, 0.43, 0.022, 31), layer(0.342, 0.42, 0.02, 47).move(0.004, 0.004, 0.018), layer(0.348, 0.425, 0.022, 58).move(-0.002, -0.002, 0.034)])
    above = body.points[body.points[:, 2] > 0.046]
    ground = cKDTree(above[:, :2])

    def panel(outline, height, mat, lift):
        """A flat piece of cloth that lies on the jacket."""
        flat = modified(prism(outline, height, mat, height * 0.4, 2), ("TRIANGULATE", {}), ("SUBSURF", {"levels": 4, "subdivision_type": "SIMPLE"}))
        distance, near = ground.query(flat.points[:, :2], 6)
        weight = 1 / (distance + 0.002)
        flat.points[:, 2] += (above[near, 2] * weight).sum(1) / weight.sum(1) + lift
        return flat

    # Between the lapels the lining shows.
    parts = [body, panel([(-0.062, 0.198), (0.0, 0.205), (0.062, 0.198), (0.004, 0.0), (-0.004, 0.0)], 0.0028, "ClothBlack", 0.0)]
    for side in (-1, 1):
        lapel = [(side * 0.03, 0.203), (side * 0.074, 0.194), (side * 0.112, 0.158), (side * 0.083, 0.147), (side * 0.108, 0.13), (side * 0.06, 0.045), (side * 0.002, -0.012), (side * 0.022, 0.09)]
        parts.append(panel(lapel[::side], 0.0036, "ClothNavy", 0.0018))
    arc = np.radians(np.linspace(0, 180, 17))
    collar = [(math.cos(a) * 0.098, 0.148 + math.sin(a) * 0.058) for a in arc] + [(math.cos(a) * 0.066, 0.15 + math.sin(a) * 0.029) for a in arc[::-1]]
    parts.append(panel(collar, 0.0062, "ClothNavy", 0.0036))
    parts.append(panel([(0.001, -0.205), (0.0032, -0.205), (0.0032, -0.008), (0.001, -0.008)], 0.0014, "ClothBlack", 0.0))
    parts.append(panel([(0.062, 0.06), (0.154, 0.068), (0.152, 0.088), (0.06, 0.08)], 0.003, "ClothNavy", 0.0004))
    parts.append(panel([(0.075, 0.08), (0.098, 0.112), (0.112, 0.093), (0.124, 0.115), (0.143, 0.086)], 0.0018, "ClothWhite", 0.0))
    for side in (-1, 1):
        flap = [(side * 0.044, -0.144), (side * 0.162, -0.15), (side * 0.164, -0.106), (side * 0.046, -0.1)]
        parts.append(panel(flap[::side], 0.0032, "ClothNavy", 0.0004))
    game = sculpt_to_game("Jacket", join(parts), 5200, 1024, 0.006, smooth=(0.0, 0.9))
    buttons = [cylinder(0.0095, 0.0034, "PlasticBlack", bevel=0.0011, sides=22).move(0.011, y, _height(game, 0.011, y) - 0.0006) for y in (-0.035, -0.105)]
    holes = [cylinder(0.0011, 0.0004, "Rubber", bevel=0, sides=8).move(0.011 + dx, y + dy, _height(game, 0.011, y) + 0.0027) for y in (-0.035, -0.105) for dx in (-0.0022, 0.0022) for dy in (-0.0022, 0.0022)]
    # It lies across, as cupboards are wider than deep.
    return Prop(join([game] + buttons + holes).grounded().turn(z=83), ((-0.08, 0.0, 0.06), (0, 0, 1)))


@model
def shoe():
    """A leather shoe, worn, with laces and a separate sole."""
    n = 56
    t = (1 - np.cos(np.linspace(0, np.pi, n))) / 2

    def outer(offset):
        rings = []
        for s in t:
            half = 0.0315 + 0.0125 * smooth(s, 0.35, 0.72) - 0.004 * smooth(s, 0.2, 0.0) - 0.006 * smooth(s, 0.7, 1.0)
            half *= np.sqrt(np.clip(1 - (np.clip(s - 0.8, 0, None) / 0.2005) ** 2, 0.002, 1)) * np.sqrt(np.clip(1 - (np.clip(0.12 - s, 0, None) / 0.1205) ** 2, 0.002, 1))
            top = 0.09 - 0.014 * smooth(-s, -0.09, 0.0) - 0.032 * smooth(s, 0.18, 0.62) - 0.022 * smooth(s, 0.58, 0.84) - 0.012 * smooth(s, 0.88, 1.0)
            low = 0.027 * (1 - smooth(s, 0.28, 0.62)) + 0.0105 + 0.006 * smooth(s, 0.82, 1.0)
            shift = 0.007 * math.sin(s * 2.6) - 0.009 * smooth(s, 0.55, 1.0)
            a = np.linspace(-np.pi / 2, 1.5 * np.pi, 41)[:-1]
            c, k = np.cos(a), np.sin(a)
            power = 0.72
            x = np.sign(c) * np.abs(c) ** power * (half - offset)
            narrow = 1 - 0.42 * smooth(k, 0.0, 1.0) * (1 - smooth(s, 0.62, 0.9))
            z = (low + top) / 2 + np.sign(k) * np.abs(k) ** 0.8 * ((top - low) / 2 - offset)
            rings.append(np.stack([x * narrow + shift, np.full(40, -0.145 + s * 0.29 * (1 - offset * 6) + offset), z], axis=1))
        return np.array(rings)

    body = subdivided(loft(outer(0.0), "LeatherBrown"), 1)
    inside = loft(outer(0.0035)[5:34], "FabricLinen")
    mouth = [(p[0], p[1]) for p in curve([(0.0, -0.137), (0.021, -0.125), (0.025, -0.09), (0.021, -0.045), (0.011, -0.004), (0.004, 0.004), (-0.006, -0.004), (-0.014, -0.045), (-0.018, -0.09), (-0.015, -0.125)], 5, True)]
    opening = prism(mouth, 0.08, "FabricLinen", 0).move(0.0035, 0, 0.058)
    upper = cut(cut(body, inside), opening)
    creases = lambda p: -0.0011 * np.exp(-np.abs(np.sin((p[:, 1] - 0.045 + 0.1 * p[:, 0]) * 230)) * 4) * smooth(p[:, 1], 0.03, 0.045) * (1 - smooth(p[:, 1], 0.075, 0.09)) * smooth(p[:, 2], 0.03, 0.045)
    upper = displaced(upper, creases)
    ring = outer(-0.0035)
    left = [(r[:, 0].max(), r[0, 1]) for r in ring]
    right = [(r[:, 0].min(), r[0, 1]) for r in ring]
    outline = rounded(left[1:-1] + right[1:-1][::-1], 0)

    def lift(p):
        """The sole rises over the heel and at the toe."""
        s = (p[:, 1] + 0.145) / 0.29
        p[:, 2] += 0.021 * (1 - smooth(s, 0.28, 0.62)) + 0.006 * smooth(s, 0.82, 1.0)
        return p

    dense = modified(prism(outline, 0.0075, "Rubber", 0.0012), ("SUBSURF", {"levels": 2, "subdivision_type": "SIMPLE"}))
    sole = dense.move(z=0.004).deform(lift)
    welt = modified(prism([(x * 0.985, y * 0.99) for x, y in outline], 0.003, "LeatherTan", 0.0008), ("SUBSURF", {"levels": 2, "subdivision_type": "SIMPLE"})).move(z=0.0112).deform(lift)
    heel_line = [(x, y) for x, y in outline if y < -0.062]
    heel = prism([(x * 0.97, y * 0.985) for x, y in heel_line], 0.026, "Rubber", 0.0015)
    laces = []
    for i in range(4):
        y = -0.004 + i * 0.0145 + 0.012
        z = 0.0735 - i * 0.0052 - 0.004
        laces.append(tube([(-0.0155 + 0.0035, y, z - 0.0055), (0.0035, y + 0.0035 * (-1) ** i, z + 0.0035), (0.0155 + 0.0035, y + 0.006 * (-1) ** i, z - 0.0055)], 0.0015, "ClothBlack", 8))
        for side in (-1, 1):
            laces.append(torus(0.0021, 0.0006, "Brass", 14, 6).turn(y=side * 32).move(0.0035 + side * 0.0165, y, z - 0.008))
    bow = tube([(0.0035, 0.004, 0.0765), (0.024, -0.006, 0.079), (0.037, 0.004, 0.066), (0.02, 0.01, 0.072), (0.0035, 0.004, 0.0775), (-0.018, -0.006, 0.079), (-0.03, 0.006, 0.066), (-0.014, 0.012, 0.0735), (0.0035, 0.005, 0.0765)], 0.0014, "ClothBlack", 8)
    game = sculpt_to_game("Shoe", join([upper, sole, welt, heel]), 7000, 1024, 0.004)
    shape = join([game, bow] + laces).grounded()
    return Prop(shape.turn(z=152), ((0, 0, 0.05), (0.7, 0.2, 0.7)))


def _lying_person(x, y):
    """Height of a lying person above every place of the floor, from ellipsoids. Only the sheet is ever shown."""
    height = np.zeros_like(x)

    def body(cx, cy, rx, ry, top, power=1.0):
        inside = np.clip(1 - np.hypot((x - cx) / rx, (y - cy) / ry) ** 2, 0, 1)
        np.maximum(height, top * inside ** (0.5 * power), out=height)

    body(0, 0.84, 0.095, 0.125, 0.225)
    body(0, 0.45, 0.25, 0.36, 0.265)
    body(0, 0.08, 0.19, 0.28, 0.205)
    for side in (-1, 1):
        body(side * 0.27, 0.32, 0.06, 0.4, 0.1)
        body(side * 0.095, -0.36, 0.085, 0.46, 0.155)
        body(side * 0.1, -0.84, 0.075, 0.12, 0.225)
    return height


@model
def body_sheet():
    """A white sheet over a person. Nothing else is shown."""
    rng = _rng(28)
    width, length = 1.22, 2.16
    columns, rows = 256, 453
    step = width / columns
    x, y = np.meshgrid((np.arange(columns + 1) / columns - 0.5) * width, (np.arange(rows + 1) / rows - 0.5) * length)
    person = _lying_person(x, y)
    # The cloth bridges the gaps between the limbs and leaves the body in a slope.
    tent = gaussian_filter(grey_closing(person, size=(41, 41)), 7)
    slope = np.zeros_like(tent)
    for turn in np.linspace(0, 2 * np.pi, 17)[:-1]:
        for k in range(1, 16):
            shift = 0.018 * k
            dx, dy = int(round(math.cos(turn) * shift / step)), int(round(math.sin(turn) * shift / step))
            moved = np.roll(tent, (dy, dx), (0, 1)) - shift * 1.15
            np.maximum(slope, moved, out=slope)
    surface = gaussian_filter(np.maximum(tent, slope), 3.5)
    gy, gx = np.gradient(surface, step)
    steep = np.clip(np.hypot(gx, gy), 0, 1.4)
    # Folds run down the slopes: along the sides they follow each other from head to foot, at the ends from side to side.
    sideways = gx ** 2 / (gx ** 2 + gy ** 2 + 1e-6)
    sideways = gaussian_filter(sideways, 5)
    wander = gaussian_filter(rng.normal(size=x.shape), 22) * 3.2
    folds = np.zeros_like(x)
    for wave, amount, phase in ((0.19, 0.024, 0.4), (0.105, 0.012, 2.1), (0.06, 0.005, 4.0)):
        lean = 0.35 * surface / wave
        along = np.abs(np.sin(np.pi * y / wave + wander * 0.09 / wave + lean + phase)) ** 1.5
        across = np.abs(np.sin(np.pi * x / wave + wander * 0.09 / wave + phase * 1.7)) ** 1.5
        folds += amount * (sideways * along + (1 - sideways) * across)
    broad = gaussian_filter(rng.normal(size=x.shape), 16) * 0.055
    fine = gaussian_filter(rng.normal(size=x.shape), (2.2, 9)) * 0.004 + gaussian_filter(rng.normal(size=x.shape), (8, 2.4)) * 0.004
    on_floor = np.exp(-surface / 0.03)
    z = surface + folds * smooth(steep, 0.1, 0.6) + (1.9 * np.abs(broad) + 0.45 * folds * smooth(-surface, -0.05, 0.0)) * (0.35 + 0.65 * on_floor) + fine + 0.003
    # Long creases show that the sheet was folded when it was brought.
    for at in (-0.26, 0.24):
        z += 0.0035 * np.exp(-np.abs(x - at) / 0.006)
    for at in (-0.62, 0.02, 0.66):
        z += 0.0035 * np.exp(-np.abs(y - at) / 0.006)
    drawn = 0.045 * steep
    points = np.stack([x + gaussian_filter(rng.normal(size=x.shape), 30) * 0.8 - np.sign(gx) * drawn * 0.2, y + gaussian_filter(rng.normal(size=x.shape), 30) * 0.8, np.maximum(z, 0.002)], axis=-1)
    fine_sheet = sheet(width, length, "ClothWhite", columns, rows, lambda u, v: points[np.rint(v * rows).astype(int), np.rint(u * columns).astype(int)])
    game = sculpt_to_game("BodySheet", fine_sheet, 8000, 2048, 0.016, angle=80, double=True)
    return Prop(game, ((0, 0.0, 0.2), (0, 0, 1)))


@model
def body_outline():
    """Tape on the floor in the outline of a person who has already been taken away."""
    line = [(0.02, 0.93), (0.1, 0.9), (0.135, 0.8), (0.1, 0.7), (0.09, 0.64), (0.2, 0.6), (0.27, 0.5), (0.42, 0.36), (0.6, 0.4), (0.66, 0.36), (0.62, 0.29), (0.42, 0.24), (0.27, 0.32), (0.22, 0.16), (0.24, 0.0), (0.27, -0.3),
            (0.3, -0.62), (0.42, -0.7), (0.4, -0.77), (0.22, -0.78), (0.17, -0.5), (0.08, -0.12), (0.0, -0.08), (-0.1, -0.34), (-0.3, -0.52), (-0.24, -0.72), (-0.3, -0.84), (-0.42, -0.72), (-0.47, -0.48), (-0.3, -0.22), (-0.24, 0.02), (-0.23, 0.2),
            (-0.36, 0.1), (-0.42, -0.08), (-0.52, -0.12), (-0.54, -0.02), (-0.46, 0.2), (-0.32, 0.4), (-0.25, 0.55), (-0.13, 0.63), (-0.09, 0.7), (-0.13, 0.82), (-0.08, 0.91)]
    path = curve([(x, y, 0) for x, y in line], 5, True)
    rng = _rng(6)
    strips = []
    step = 0.17
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([path, path[:1]]), axis=0), axis=1))])
    whole = np.vstack([path, path[:1]])
    count = int(length[-1] / step)
    for i in range(count):
        s0, s1 = length[-1] * i / count - 0.012, length[-1] * (i + 1) / count + 0.012
        s = np.linspace(s0, s1, 5) % length[-1]
        pts = np.stack([np.interp(s, length, whole[:, k]) for k in range(3)], axis=1)
        a, b = pts[0], pts[-1]
        direction = (b - a) / max(np.linalg.norm(b - a), 1e-6)
        side = np.array((-direction[1], direction[0], 0)) * 0.0125
        z = 0.0006 + 0.0004 * (i % 2)
        tear = rng.uniform(-0.003, 0.003, 4)
        corners = [a - side + direction * tear[0], b - side + direction * tear[1], b + side + direction * tear[2], a + side + direction * tear[3]]
        strips.append(Shape([(p[0], p[1], z) for p in corners], [0, 1, 2, 3], [4], [(0, 0), (step, 0), (step, 0.025), (0, 0.025)], [0], ["ClothWhite"]))
    return Prop(join(strips), ((0, 0.3, 0.01), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# Traces
# ---------------------------------------------------------------------------------------------------------------------

def _trace(x, y, mat, height=0.0012):
    return Prop(sheet(x, y, mat, unit=True).move(z=height), ((0, 0, height), (0, 0, 1)))


@model
def fingerprint():
    return _trace(0.052, 0.052, "Fingerprint", 0.0008)


@model
def shoeprint():
    return _trace(0.115, 0.28, "Shoeprint")


@model
def toolmark():
    return _trace(0.05, 0.03125, "Toolmark", 0.0008)


@model
def wipe_marks():
    return _trace(0.62, 0.62, "WipeMarks")


@model
def trace_drops():
    return _trace(0.5, 0.5, "TraceDrops")


@model
def residue():
    return _trace(0.42, 0.42, "Residue")


@model
def hair():
    rng = _rng(14)
    strands = []
    for i in range(5):
        a = rng.uniform(0, 2 * np.pi)
        p = rng.uniform(-0.012, 0.012, 2)
        points = []
        for k in range(9):
            points.append((p[0], p[1], 0.0006 + 0.0008 * rng.random() + 0.0002 * i))
            a += rng.normal(0.18, 0.3)
            p = p + np.array((math.cos(a), math.sin(a))) * 0.0105
        strands.append(tube(points, 0.00016, "Coffee", 5, detail=5, scales=(1.2, 1, 1, 0.5)))
    return Prop(join(strands), ((0, 0, 0.002), (0, 0, 1)))


@model
def fiber():
    rng = _rng(15)
    threads = []
    for i in range(16):
        p = rng.normal(0, 0.004, 3)
        a = rng.uniform(0, 2 * np.pi)
        points = []
        for k in range(8):
            points.append((p[0], p[1], abs(p[2]) + 0.0004))
            a += rng.normal(0, 0.9)
            p = p + (math.cos(a) * 0.0034, math.sin(a) * 0.0034, rng.normal(0, 0.0014))
        threads.append(tube(points, 0.00017, "ClothRed", 5, detail=4))
    return Prop(join(threads), ((0, 0, 0.003), (0, 0, 1)))


# ---------------------------------------------------------------------------------------------------------------------
# What the detective brings along
# ---------------------------------------------------------------------------------------------------------------------

def marker():
    """A folded tent of yellow plastic. Its number is a cut-out of the sheet of numbers."""
    size = 0.085
    lean = 68
    front = sheet(size, size, "MarkerSheet", unit=True)
    parts = []
    for turn in (0, 180):
        plate = box(size + 0.004, size + 0.004, 0.0016, "PlasticYellow", 0.0004).move(0, size / 2, -0.0017)
        parts.append((plate + front.move(0, size / 2, 0.0001)).move(0, -size / 2, 0).move(0, size / 2, 0).turn(x=lean).move(0, -size * math.cos(math.radians(lean)) - 0.0008, 0).turn(z=turn))
    return join(parts).grounded()
