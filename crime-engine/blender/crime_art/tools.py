"""What the detective carries: six tools, the numbered tent and a pen. A tool looks along -y, away from the eye.

The tools are written down as their holder sees them: x to the right, z up, y back to the eye. Blender's x runs the other
way for somebody who looks along -y, so `held` mirrors everything at the end.

Every tool brings the place of the right hand. Its forward direction is where the fingers would point, up is the back of
the hand. The place itself is the wrist. `tools.json` keeps where the tool hangs in front of the eye and how the hand
closes; the game reads both.
"""

import math
from dataclasses import dataclass, field, replace

import numpy as np

from .evidence import marker
from .mesh import Matrix, ball, box, circle, curve, cut, cylinder, join, lathe, loft, pipe, prism, rectangle, rounded, sheet, sweep, torus, tube


@dataclass
class Tool:
    shape: object
    grip: tuple = None                          # Place of the wrist, direction of the fingers, back of the hand.
    marks: dict = field(default_factory=dict)   # Other places by name.
    eye: tuple = None                           # Place of the tool seen from the eye: right, up, forward.
    curl: float = 0.5                           # How far the fingers close, 0 flat to 1 a fist.
    thumb: float = 0.5
    elbow: tuple = (0.6, -1.0, 0.0)             # Where the elbow points: right, up, forward.


def _axes(along, beside):
    along = np.asarray(along, dtype=float) / np.linalg.norm(along)
    beside = np.asarray(beside, dtype=float) - along * (along @ np.asarray(beside, dtype=float))
    beside = beside / np.linalg.norm(beside)
    return np.stack([along, beside, np.cross(along, beside)], axis=1)


def _hold(at, axis, fingers, inside, along):
    """The hand that holds a tool at a place.

    inside is the same place seen from the wrist, along the axis there: towards the fingertips, out of the back of the hand
    and towards the thumb. axis is that axis on the tool, fingers is roughly where the fingers shall point."""
    turn = _axes(axis, fingers) @ _axes(along, (1, 0, 0)).T
    return tuple(np.asarray(at) - turn @ np.asarray(inside)), tuple(turn[:, 0]), tuple(turn[:, 1])


def _fist(at, thumb, fingers, radius):
    """A hand closed around a tube. thumb is where the thumb side of the hand shows."""
    return _hold(at, thumb, fingers, (0.106, -0.015 - radius, -0.003), (0, 0, 1))


def _pen(at, tail, fingers):
    """A hand that holds something thin like a pen, close to its tip. tail is where the other end shows."""
    return _hold(at, tail, fingers, (0.102, -0.070, 0.036), (-0.258, 0.965, 0.046))


def _pinch(at, away, fingers):
    """A flat hand behind a sheet with the thumb in front of it. away is the direction from the thumb to the fingers."""
    return _hold(at, away, fingers, (0.098, -0.065, 0.043), (0, 1, 0))


def _forward(shape):
    """From standing upright to looking along -y."""
    return shape.turn(x=90)


def flashlight():
    line = rounded([(0, 0), (0.0115, 0.0), (0.0135, 0.002), (0.0135, 0.016), (0.0122, 0.018), (0.0122, 0.104), (0.0135, 0.108), (0.0135, 0.114), (0.0175, 0.128), (0.0195, 0.134), (0.0195, 0.158), (0.0178, 0.16), (0.0168, 0.156), (0, 0.156)], 0.0008, 3, closed=False)
    body = lathe(line, "SteelBlack", 56)
    knurls = [torus(0.0122, 0.0006, "GunMetal", 40, 6).move(z=0.024 + i * 0.0042 - 0.0006) for i in range(18)]
    fins = [torus(0.0193, 0.0007, "GunMetal", 48, 6).move(z=0.138 + i * 0.0045) for i in range(4)]
    mirror = lathe([(0.0035, 0.1405), (0.009, 0.143), (0.0135, 0.149), (0.0165, 0.1565)], "Chrome", 40)
    lamp = cylinder(0.0036, 0.003, "LampWhite", bevel=0.0006, sides=20).move(z=0.1405)
    glass = lathe([(0.0168, 0.1572), (0, 0.1576)], "Glass", 40)
    button = cylinder(0.0055, 0.0026, "Rubber", bevel=0.0009, sides=24).turn(x=-90).move(0, 0.0122, 0.095)
    clip = box(0.006, 0.0014, 0.05, "Chrome", 0.0004).move(0.0, -0.0148, 0.012)
    shape = _forward(join([body, mirror, lamp, glass, button, clip] + knurls + fins)).move(0, 0.1, 0)
    return Tool(shape, _fist((0, 0.045, 0), (0, 1, 0), (-0.9, 0, 0.42), 0.0125), {"Lamp": (0, -0.062, 0)}, (0.17, -0.15, 0.36), 0.52, 0.62, (1.0, -0.45, 0.2))


def uv_lamp():
    """A forensic lamp: a wide head with cooling fins and a violet lens."""
    line = rounded([(0, 0), (0.0145, 0.0), (0.0165, 0.003), (0.0165, 0.1), (0.022, 0.112), (0.0305, 0.122), (0.0305, 0.158), (0.028, 0.161), (0.0268, 0.157), (0, 0.157)], 0.001, 3, closed=False)
    body = lathe(line, "SteelBlack", 60)
    fins = [lathe([(0.0225, z), (0.0335, z + 0.0004), (0.0335, z + 0.0016), (0.0225, z + 0.002)], "Aluminium", 60) for z in np.arange(0.1225, 0.147, 0.0046)]
    rings = [torus(0.0165, 0.0008, "Rubber", 40, 6).move(z=0.012 + i * 0.0062) for i in range(13)]
    mirror = lathe([(0.004, 0.142), (0.014, 0.146), (0.0215, 0.151), (0.0265, 0.1575)], "Chrome", 48)
    spots = [cylinder(0.0034, 0.002, "LampUv", bevel=0.0005, sides=16).move(0.0105 * math.cos(a), 0.0105 * math.sin(a), 0.1455) for a in np.linspace(0, 2 * np.pi, 7)[:-1]] + [cylinder(0.0034, 0.002, "LampUv", bevel=0.0005, sides=16).move(z=0.143)]
    glass = lathe([(0.0268, 0.1582), (0, 0.1586)], "GlassUv", 48)
    stripe = lathe([(0.0168, 0.095), (0.01695, 0.0955), (0.01695, 0.0985), (0.0168, 0.099)], "LampUv", 48)
    button = box(0.012, 0.0032, 0.016, "Rubber", 0.0012).move(0, 0.0175, 0.076)
    shape = _forward(join([body, mirror, glass, stripe, button] + fins + rings + spots)).move(0, 0.095, 0)
    return Tool(shape, _fist((0, 0.04, 0), (0, 1, 0), (-0.9, 0, 0.42), 0.0165), {"Lamp": (0, -0.068, 0)}, (0.17, -0.15, 0.36), 0.46, 0.5, (1.0, -0.45, 0.2))


def magnifier():
    radius = 0.052
    ring = lathe(rounded([(radius - 0.003, -0.0052), (radius + 0.0036, -0.0052), (radius + 0.0046, 0), (radius + 0.0036, 0.0052), (radius - 0.003, 0.0052), (radius - 0.0024, 0)], 0.0016, 3), "Brass", 84)
    curve_ = [(radius * math.sin(a), 0.0042 * math.cos(a * 1.55)) for a in np.linspace(0, 1, 9) * math.pi / 2 * 0.98]
    lens = lathe([(r, -z) for r, z in curve_] + [(r, z) for r, z in curve_[::-1]], "Glass", 64)
    neck = tube([(0, -radius - 0.002, 0), (0, -radius - 0.02, 0)], 0.0042, "Brass", 16, scales=(1.4, 0.9), smooth=False)
    line = rounded([(0, 0), (0.0062, 0.0), (0.0072, 0.006), (0.0058, 0.03), (0.0082, 0.07), (0.0088, 0.095), (0.0065, 0.108), (0, 0.111)], 0.003, 4, closed=False)
    handle = lathe(line, "WoodBlack", 28) + lathe(rounded([(0.0056, -0.001), (0.0079, -0.0008), (0.0079, 0.008), (0.0063, 0.0095)], 0.0006, 3, closed=False), "Brass", 28)
    shape = join([ring, lens, neck, handle.turn(x=90).move(0, -radius - 0.018, 0)])
    # The lens stands across the view, the handle points down and to the right.
    shape = shape.turn(x=90).turn(y=-38)
    down = np.array((math.sin(math.radians(38)), 0, -math.cos(math.radians(38))))
    return Tool(shape, _fist(down * (radius + 0.075), -down, (-0.2, -0.9, 0.3), 0.0085), {}, (0.0, 0.0, 0.30), 0.62, 0.7)


def powder_brush():
    line = rounded([(0, 0), (0.0032, 0.0), (0.0046, 0.004), (0.0036, 0.05), (0.0052, 0.096), (0.0062, 0.112), (0.0058, 0.118)], 0.002, 4, closed=False)
    handle = lathe(line, "LacquerBlack", 28)
    ferrule = lathe(rounded([(0.0058, 0.116), (0.0072, 0.117), (0.0078, 0.128), (0.0072, 0.142), (0.0058, 0.142)], 0.0006, 3, closed=False), "Aluminium", 28)
    rng = np.random.default_rng(3)
    hairs = []
    for i in range(240):
        a, r = rng.uniform(0, 2 * np.pi), math.sqrt(rng.random())
        start = np.array((math.cos(a), math.sin(a), 0)) * r * 0.0062 + (0, 0, 0.14)
        reach = 0.034 * (1 - 0.35 * r * r) * rng.uniform(0.92, 1.03)
        end = start + np.array((math.cos(a) * r * 0.0125, math.sin(a) * r * 0.0125, reach))
        middle = (start + end) / 2 + (math.cos(a) * r * 0.0032, math.sin(a) * r * 0.0032, 0)
        hairs.append(tube([tuple(start), tuple(middle), tuple(end)], 0.00042, "Bristle", 3, detail=2, scales=(1.0, 1.0, 0.25)))
    core = lathe([(0, 0.14), (0.006, 0.14), (0.0115, 0.158), (0.0105, 0.166), (0, 0.17)], "Bristle", 24)
    # It points forward, a little up and to the left, so that its tip shows past the hand.
    shape = _forward(join([handle, ferrule, core] + hairs)).move(0, 0.12, 0).turn(x=-14).turn(z=-24)
    lean = np.array(Matrix.Rotation(math.radians(-24), 3, "Z") @ Matrix.Rotation(math.radians(-14), 3, "X"))
    return Tool(shape, _pen(lean @ (0, 0.02, 0), lean @ (0, 1, 0), (-0.7, -0.1, 0.7)), {"Tip": tuple(lean @ (0, -0.052, 0))}, (0.09, -0.07, 0.40), 0.5, 0.35)


def evidence_bag():
    x, z = 0.17, 0.235
    rng = np.random.default_rng(4)
    a, b = rng.uniform(0, 6, 2)

    def face(sign):
        def shape(u, v):
            edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v) * 1.4)
            bulge = 0.009 * np.clip(edge * 5, 0, 1) ** 0.7 * (1 - 0.6 * v)
            wave = 0.0035 * np.sin(u * 7 + a) * np.sin(v * 5 + b) + 0.002 * np.sin(u * 17 + v * 9 + a)
            return sign * bulge + wave * np.clip(edge * 8, 0, 1)
        return sheet(x, z, "PlasticClear", 22, 30, shape)

    flat = face(1) + face(-1).flipped()
    header = sheet(x, 0.034, "PaperRed").move(0, z / 2 - 0.018, 0.0016)
    label = sheet(x * 0.86, 0.082, "Paper").move(0, 0.028, 0.0098)
    lines = [box(x * 0.72, 0.0008, 0.0003, "SteelDark", 0).move(0, 0.052 - i * 0.012, 0.0099) for i in range(5)]
    seal = box(x, 0.0022, 0.0016, "PlasticRed", 0.0005).move(0, z / 2 - 0.041, 0)
    # The label faces the holder. The bag hangs, so its top is closer to somebody who looks down at it.
    shape = join([flat, header, label, seal] + lines).turn(x=90).turn(z=180).turn(x=-14)
    return Tool(shape, _pinch((0.066, 0.012, 0.096), (0, -0.93, -0.37), (-0.6, -0.3, 0.75)), {}, (0.10, -0.12, 0.36), 0.12, 0.3)


def camera():
    """A photographer's camera with a flash. Its back faces the eye."""
    w, h, d = 0.138, 0.096, 0.052
    outline = rounded([(-w / 2, -h / 2, 0.01), (w / 2, -h / 2, 0.01), (w / 2, h * 0.24, 0.012), (0.028, h * 0.3, 0.006), (0.02, h * 0.52, 0.006), (-0.02, h * 0.52, 0.006), (-0.028, h * 0.3, 0.006), (-w / 2, h * 0.24, 0.012)], 0.006, 5)
    body = prism(outline, d, "PlasticBlack", 0.005, 3).turn(x=90).move(0, d / 2, 0)
    grip = prism(rounded([(-0.012, -0.043), (0.013, -0.043), (0.013, 0.024), (-0.012, 0.024)], 0.008, 5), 0.026, "Rubber", 0.008, 4).turn(x=90).move(w / 2 - 0.016, -d / 2 + 0.004, 0)
    line = rounded([(0, 0.0), (0.0315, 0.0), (0.0315, 0.012), (0.0335, 0.014), (0.0335, 0.05), (0.0318, 0.052), (0.0318, 0.066), (0.0342, 0.068), (0.0342, 0.084), (0.031, 0.085), (0.0288, 0.076), (0.024, 0.072), (0, 0.072)], 0.0008, 3, closed=False)
    lens = lathe(line, "PlasticBlack", 60) + lathe([(0.0336, 0.0205), (0.0341, 0.021), (0.0341, 0.0225), (0.0336, 0.023)], "SteelRed", 60)
    ridges = [box(0.0016, 0.0012, 0.018, "Rubber", 0.0004).move(0, 0.0337, 0.028).turn(z=i * 7.5) for i in range(48)]
    front = ball(0.0235, "GlassSmoked", 40, 20).scale(1, 1, 0.42).move(z=0.06)
    lens = join([lens, front] + ridges).turn(x=90).move(-0.008, -d / 2 + 0.001, -0.006)
    flash = box(0.05, 0.036, 0.034, "PlasticBlack", 0.004, 3).move(0, 0.0, h * 0.52) + box(0.042, 0.003, 0.022, "LampOff", 0.001).move(0, -0.0188, h * 0.52 + 0.006)
    screen = box(0.078, 0.0022, 0.052, "LacquerBlack", 0.001).move(-0.012, d / 2 - 0.0004, -h / 2 + 0.012)
    finder = box(0.03, 0.012, 0.019, "Rubber", 0.004, 3).move(0, d / 2 + 0.002, h * 0.28)
    wheel = cylinder(0.0105, 0.0072, "Rubber", bevel=0.001, sides=36).move(-0.046, 0.004, h * 0.255)
    release = cylinder(0.0052, 0.0052, "SteelScratched", bevel=0.001, sides=24).move(w / 2 - 0.017, -d / 2 - 0.004, h * 0.25)
    keys = [cylinder(0.0042, 0.0016, "SteelDark", bevel=0.0005, sides=16).turn(x=-90).move(0.05, d / 2, 0.018 - i * 0.0155) for i in range(4)]
    strap = [sweep(rectangle(0.0115, 0.0016), curve([(side * (w / 2 - 0.002), 0.0, 0.016), (side * (w / 2 + 0.018), 0.008, 0.0), (side * (w / 2 + 0.016), 0.03, -0.05), (side * (w / 2 - 0.02), 0.05, -0.12)], 6), "Rubber", up=(0, 1, 0)) for side in (-1, 1)]
    shape = join([body, grip, lens, flash, screen, finder, wheel, release] + keys + strap)
    return Tool(shape, _fist((w / 2 - 0.013, -d / 2 + 0.002, -0.004), (0, 0, 1), (-0.25, -0.95, 0.2), 0.019), {"Flash": (0, -0.05, h * 0.52 + 0.017)}, (0.10, -0.16, 0.34), 0.42, 0.3)


def pen():
    """The pen of whoever writes. Its tip is the origin, it leans like a pen in a hand."""
    mm = 0.001
    line = [(0, 0), (0.5, 0.6), (1.4, 4), (3.2, 11), (4.4, 22), (4.6, 60), (4.7, 118), (3.6, 124), (3.4, 131), (0, 132)]
    body = lathe([(r * mm, z * mm) for r, z in line], "PlasticBlue", 20)
    tip = lathe([(0, 0), (0.6 * mm, 0.6 * mm), (1.6 * mm, 4.4 * mm), (3.3 * mm, 11.4 * mm)], "Brass", 20)
    clip = box(2.2 * mm, 1.0 * mm, 34 * mm, "Chrome", 0.3 * mm).move(0, 5.6 * mm, 86 * mm)
    return Tool(join([body, tip, clip]))


def held(make):
    """Turns a tool from the view of its holder into Blender's axes."""
    def build():
        tool = make()
        over = lambda p: (-p[0], p[1], p[2])
        return replace(tool, shape=tool.shape.mirror("x"), grip=tuple(over(v) for v in tool.grip), marks={name: over(at) for name, at in tool.marks.items()})
    return build


TOOLS = {name: held(make) for name, make in {
    "Flashlight": flashlight, "UvLight": uv_lamp, "Magnifier": magnifier, "FingerprintPowder": powder_brush, "EvidenceBag": evidence_bag, "Camera": camera}.items()}


def tent():
    return Tool(marker())
