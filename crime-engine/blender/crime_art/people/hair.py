"""Hair and beards.

Short hair and beards are grown here: thousands of small cards, each with a lock of painted hairs, stand on the skin and
follow a direction. Longer hair comes from the library and gets loose strands on top.

All lengths are millimetres unless a name says otherwise. Colours are light in the pictures, because the game dyes them.
"""

import math

import numpy as np
import skia
from PIL import Image
from scipy import ndimage

from .. import paths
from ..mesh import Shape
from ..textures.noise import smooth, spectral
from ..textures.write import mask_map, picture
from . import atlas, faces, human, skin
from .library import path
from .worn import Skin, Worn, from_library, only

COLUMNS, ROWS = 8, 2
STRAIGHT, CURLED = 0, 1             # Rows of the picture of locks


# ---------------------------------------------------------------------------------------------------------------------
# The picture of locks
# ---------------------------------------------------------------------------------------------------------------------

def draw_locks(size=1024, seed=3):
    """Eight locks from dense to single hairs, straight in the upper row and curled in the lower one. Roots are at the top."""
    rng = np.random.default_rng(seed)
    big = size * 2
    layers = []
    for _ in range(2):
        surface = skia.Surface(big, big)
        surface.getCanvas().clear(skia.ColorTRANSPARENT)
        layers.append(surface)
    width, height = big / COLUMNS, big / ROWS
    counts = (74, 66, 58, 46, 34, 22, 13, 6)
    for row in range(ROWS):
        for column in range(COLUMNS):
            left, top = column * width, row * height
            for canvas in (s.getCanvas() for s in layers):
                canvas.save()
                canvas.clipRect(skia.Rect.MakeXYWH(left + 1, top + 1, width - 2, height - 2))
            clumps = np.sort(rng.uniform(0.18, 0.82, 4))
            total = counts[column]
            for i in range(total):
                depth = i / max(1, total - 1)
                x0 = rng.uniform(0.07, 0.93)
                goal = clumps[np.argmin(np.abs(clumps - x0))] * 0.7 + x0 * 0.3
                pull = rng.uniform(0.15, 0.6)
                reach = rng.uniform(0.62, 0.985) if rng.random() < 0.8 else rng.uniform(0.35, 0.7)
                t = np.linspace(0, 1, 30)
                waves = rng.uniform(1.2, 2.6) if row == CURLED else rng.uniform(0.4, 0.9)
                sway = (0.050 if row == CURLED else 0.016) * np.sin(2 * math.pi * waves * t + rng.uniform(0, 6.3)) * t ** 0.5
                x = x0 + (goal - x0) * pull * t ** 1.6 + sway + rng.normal(0, 0.02) * t ** 2
                y = 0.004 + reach * t
                thick = rng.uniform(1.6, 2.9) * (1.15 if row == CURLED else 1.0)
                half = thick / 2 * (1 - 0.72 * t ** 2.2)
                px, py = left + x * width, top + y * height
                line = skia.Path()
                line.moveTo(float(px[0] - half[0]), float(py[0]))
                for a, b in zip(px[1:] - half[1:], py[1:]):
                    line.lineTo(float(a), float(b))
                for a, b in zip((px + half)[::-1], py[::-1]):
                    line.lineTo(float(a), float(b))
                line.close()
                light = float(np.clip((0.56 + 0.14 * depth if row == CURLED else 0.52 + 0.40 * depth) + rng.normal(0, 0.07), 0.3, 1.0))
                tilt = float(np.clip(0.5 + rng.normal(0, 0.16) + (x0 - 0.5) * 0.35, 0.05, 0.95))
                for surface, value in zip(layers, (light, tilt)):
                    paint = skia.Paint(AntiAlias=True)
                    paint.setColor4f(skia.Color4f(value, value, value, 1.0), None)
                    surface.getCanvas().drawPath(line, paint)
            for canvas in (s.getCanvas() for s in layers):
                canvas.restore()

    def smaller(surface):
        data = surface.toarray(colorType=skia.kRGBA_8888_ColorType).astype(float) / 255
        value, alpha = data[..., 0], data[..., 3]                       # toarray gives plain, not premultiplied, colours
        value = (value * alpha).reshape(size, 2, size, 2).mean((1, 3))
        alpha = alpha.reshape(size, 2, size, 2).mean((1, 3))
        return np.where(alpha > 1e-3, value / np.maximum(alpha, 1e-3), 0.0), alpha

    light, alpha = smaller(layers[0])
    tilt, _ = smaller(layers[1])
    solid = alpha > 0.35
    nearest = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    light, tilt = light[tuple(nearest)], tilt[tuple(nearest)]
    down = (np.mgrid[0:size, 0:size][0] % (size / ROWS)) / (size / ROWS)
    # The roots of long hair lie in the shade, short curls do not.
    curled = np.mgrid[0:size, 0:size][0] >= size / ROWS
    light = light * np.where(curled, 0.86 + 0.14 * smooth(down, 0.0, 0.35), 0.62 + 0.38 * smooth(down, 0.0, 0.45))
    x = (tilt - 0.5) * 1.5
    normal = np.stack([x, np.zeros_like(x), np.sqrt(np.clip(1 - x ** 2, 0.1, 1))], axis=-1)
    folder = paths.folder("Textures", "People")
    # Thin hairs vanish in smaller copies of the picture, so they are stored a little fuller than they are.
    picture(folder / "Locks_Base.png", np.concatenate([np.repeat(light[..., None], 3, axis=-1), np.clip(alpha * 1.3, 0, 1)[..., None]], axis=-1))
    picture(folder / "Locks_Normal.jpg", normal * 0.5 + 0.5, 92)
    picture(folder / "Locks_Mask.png", mask_map(0.0, 0.45 + 0.55 * smooth(down, 0.0, 0.5), 0.45 + 0.4 * light))


# ---------------------------------------------------------------------------------------------------------------------
# Growing
# ---------------------------------------------------------------------------------------------------------------------

class Head:
    """The skin of one head as a place where hair can grow. Lengths in millimetres, y up, the face looks along +z."""

    def __init__(self, gender, variant):
        self.gender, self.variant = gender, variant
        self.spec = faces.HEADS[gender][variant]
        self.points = faces.head(gender, variant) * 100
        self.layout = atlas.head(gender)
        front = self.layout.part == 0
        self.quads, self.uv = self.layout.faces[front], self.layout.uv[front]
        self.triangles, self.triangle_uv = atlas.triangles(self.quads), atlas.triangles(self.uv)
        corners = self.points[self.triangles]
        cross = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
        self.areas = np.linalg.norm(cross, axis=1) / 2
        self.normals = np.zeros_like(self.points)
        for i in range(3):
            np.add.at(self.normals, self.triangles[:, i], cross)
        self.normals /= np.maximum(np.linalg.norm(self.normals, axis=1, keepdims=True), 1e-9)
        self.moves = faces.expressions(gender, variant)
        eyes = faces.eyes(self.points / 100)
        self.eye = (eyes["l"].centre + eyes["r"].centre) * 50
        self.top = self.points[np.unique(self.quads)][:, 1].max()

    def roots(self, mask, per_square_centimetre, rng):
        """Random places inside a mask (a picture of the layout)."""
        expected = self.areas * per_square_centimetre / 100
        counts = np.floor(expected + rng.random(len(expected))).astype(int)
        which = np.repeat(np.arange(len(counts)), counts)
        r, s = np.sqrt(rng.random(len(which))), rng.random(len(which))
        shares = np.stack([1 - r, r * (1 - s), r * s], axis=1)
        uv = np.einsum("nk,nkc->nc", shares, self.triangle_uv[which])
        found = Roots(self, self.triangles[which], shares, uv)
        stays = rng.random(len(which)) < found.on(mask)
        return Roots(self, found.anchors[stays], shares[stays], uv[stays])


class Roots:
    """Places on a head and what they stand on."""

    def __init__(self, head, anchors, shares, uv):
        self.head, self.anchors, self.shares, self.uv = head, anchors, shares, uv
        self.places = self.read(head.points)
        self.normals = _unit(self.read(head.normals))

    def __len__(self):
        return len(self.places)

    def read(self, table):
        return np.einsum("nk,nkc->nc", self.shares, table[self.anchors])

    def on(self, mask):
        """The value of a picture of the layout at every place."""
        size = mask.shape[0]
        return mask[np.clip(((1 - self.uv[:, 1]) * size).astype(int), 0, size - 1), np.clip((self.uv[:, 0] * size).astype(int), 0, size - 1)]


def _unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def _flat(directions, normals):
    """Directions without the part that points out of the skin."""
    return _unit(directions - (directions * normals).sum(1, keepdims=True) * normals)


def grow(roots, directions, length, lift, width, rng, mat, columns=(0, 4), row=STRAIGHT, segments=2, bend=0.9, roll=22.0, sink=0.4, gravity=0.0, follow=True, floor=0.0,
         moving=True, clearance=0.6):
    """One card for each root.

    lift is the angle in degrees between hair and skin at the root, bend says how far the hair turns back to the skin
    until its tip. columns is the range of locks to choose from: 0 is dense, 7 is a few single hairs.
    """
    count = len(roots)
    length, lift, width, gravity = (np.broadcast_to(np.asarray(v, dtype=float), (count,)) for v in (length, lift, width, gravity))
    normals = roots.normals
    direction = _flat(directions, normals)
    rise = np.radians(lift)
    points = [roots.places - normals * sink]
    heading = direction * np.cos(rise)[:, None] + normals * np.sin(rise)[:, None]
    step = length / segments
    body = roots.head
    for k in range(segments):
        points.append(points[-1] + heading * step[:, None])
        turned = rise * (1 - bend * (k + 1) / segments)
        heading = direction * np.cos(turned)[:, None] + normals * np.sin(turned)[:, None] + np.array([0, -1.0, 0]) * (gravity * (k + 1) / segments)[:, None]
        heading = _unit(heading)
    line = np.stack(points, axis=1)                                      # Cards by points by 3
    outward = np.repeat(normals[:, None], segments + 1, axis=1)
    if follow:
        # Longer hair lies on the curved head instead of leaving it or sinking into it.
        surface = _surface(body)
        for k in range(1, segments + 1):
            anchors, shares, _ = surface.anchors(line[:, k])
            foot, normal = np.einsum("nk,nkc->nc", shares, body.points[anchors]), _unit(np.einsum("nk,nkc->nc", shares, body.normals[anchors]))
            height = ((line[:, k] - foot) * normal).sum(1)
            wanted = clearance + length * (k / segments) * np.sin(rise) * (1 - 0.5 * bend * k / segments) * 0.9
            line[:, k] += normal * (np.maximum(wanted, 0.35) - height)[:, None] * np.where(height < wanted, 1.0, 0.75)[:, None]
            outward[:, k] = normal
    tangent = _unit(np.gradient(line, axis=1))
    side = _unit(np.cross(tangent, outward))
    angle = np.radians(rng.normal(0, roll, count))[:, None, None]
    side = side * np.cos(angle) + outward * np.sin(angle)
    taper = np.linspace(1.0, 0.82, segments + 1)[None, :, None]
    half = (width / 2)[:, None, None] * taper
    left, right = line - side * half, line + side * half
    vertices = np.stack([left, right], axis=2).reshape(-1, 3)            # card, point along it, side
    column = rng.integers(columns[0], columns[1], count)
    flip = rng.random(count) < 0.5
    u0, u1 = (column + 0.03) / COLUMNS, (column + 0.97) / COLUMNS
    u0, u1 = np.where(flip, u1, u0), np.where(flip, u0, u1)
    start = np.arange(count)[:, None] * (segments + 1) * 2 + np.arange(segments)[None] * 2
    loops = np.stack([start, start + 1, start + 3, start + 2], axis=-1).reshape(-1)      # The front looks away from the head
    t = np.arange(segments + 1) / segments
    v = 1 - (row + 0.005 + t * 0.985) / ROWS
    k = np.arange(segments)
    uv = np.empty((count, segments, 4, 2))
    uv[..., 0, 0] = uv[..., 3, 0] = u0[:, None]
    uv[..., 1, 0] = uv[..., 2, 0] = u1[:, None]
    uv[..., 0, 1] = uv[..., 1, 1] = v[k]
    uv[..., 2, 1] = uv[..., 3, 1] = v[k + 1]
    shape = Shape(human.metres(vertices / 100, floor), loops, np.full(count * segments, 4), uv.reshape(-1, 2), np.zeros(count * segments), [mat])
    # Hair is lit like the head below it, not like a heap of small mirrors.
    soft = _unit(outward + tangent * 0.18)
    each = (segments + 1) * 2
    weights = np.repeat(roots.read(human.weights()), each, axis=0)
    moves = {}
    if moving:
        for name, moved in roots.head.moves.items():
            shift = roots.read(moved)
            if np.abs(shift).max() > 2e-3:
                moves[name] = np.repeat(human.metres(shift), each, axis=0)
    return Worn(shape, weights, moves, normals=_turned(np.repeat(soft[:, :, None], 2, axis=2).reshape(-1, 3)))


def _turned(vectors):
    """Directions of the library in Blender's space."""
    return np.stack([vectors[:, 0], -vectors[:, 2], vectors[:, 1]], axis=1)


_surfaces = {}


def _surface(head):
    from .worn import Skin

    key = head.gender, head.variant
    if key not in _surfaces:
        _surfaces[key] = Skin(head.points, head.quads)
    return _surfaces[key]


# ---------------------------------------------------------------------------------------------------------------------
# Styles
# ---------------------------------------------------------------------------------------------------------------------

def _mix_directions(*pairs):
    return _unit(sum(np.asarray(d) * np.asarray(w)[..., None] for d, w in pairs))


def _sides(roots):
    """0 on top of the head, 1 at the ears and at the nape."""
    head = roots.head
    height = (roots.places[:, 1] - head.eye[1]) / (head.top - head.eye[1])
    return 1 - smooth(height, 0.42, 0.80)


def _away_from_crown(roots, back=-32.0, side=8.0):
    """Hair grows away from the crown: forward on top, down at the sides and behind."""
    head = roots.head
    crown = np.array([side, head.top - 4.0, head.eye[2] + back - 70.0])
    return roots.places - crown


def scalp_hair(head, rng, mat, floor):
    style = head.spec.style
    size = 1024
    mask = skin.area(skin.HORSESHOE, 0.012, size) if style == "bald" else skin.area(skin.SCALP, 0.0045, size)
    edge = np.clip(mask * 1.15, 0, 1)
    pieces = []

    def layer(density, length, lift, width, columns, direction, **more):
        roots = head.roots(edge, density, rng)
        sides = _sides(roots)
        # Close to the ears and the nape hair is cut shorter and shorter.
        cut = length(roots, sides) * rng.uniform(0.78, 1.12, len(roots))
        cut = cut * (0.55 + 0.45 * smooth(roots.on(mask), 0.35, 0.95))
        aim = direction(roots, sides)
        aim = _unit(aim) + rng.normal(0, 0.16, (len(roots), 3))
        pieces.append(grow(roots, aim, cut, lift(roots, sides) + rng.normal(0, 4, len(roots)), width, rng, mat, columns, floor=floor, moving=False, **more))

    eye, top = head.eye, head.top
    if style == "swept":
        def flow(r, s):
            back = np.stack([r.places[:, 0] * 0.004, np.full(len(r), 0.10), np.full(len(r), -1.0)], axis=1)
            down = np.stack([np.zeros(len(r)), np.full(len(r), -0.75), np.full(len(r), -0.65)], axis=1)
            return _mix_directions((back, 1 - s), (down, s))

        front = lambda r: smooth(r.places[:, 2], eye[2] - 55, eye[2] - 5)
        length = lambda r, s: (34 + 14 * front(r)) * (1 - s) + (4.5 + 7.5 * smooth(r.places[:, 1], eye[1] - 10, eye[1] + 55)) * s
        layer(3.4, length, lambda r, s: (26 + 20 * front(r)) * (1 - s) + 17 * s, 14.0, (0, 3), flow, segments=3, bend=0.95)
        layer(2.6, length, lambda r, s: (34 + 24 * front(r)) * (1 - s) + 22 * s, 12.0, (2, 6), flow, segments=4, bend=1.05, clearance=1.4)
        layer(1.2, length, lambda r, s: (42 + 22 * front(r)) * (1 - s) + 28 * s, 11.0, (5, 8), flow, segments=4, bend=0.9, clearance=2.2)
        layer(6.0, lambda r, s: 6.5 + 0 * s, lambda r, s: 24 + 0 * s, 10.0, (1, 5), flow, segments=1)
    elif style == "crop":
        flow = lambda r, s: _away_from_crown(r)
        length = lambda r, s: 15 * (1 - s) + (3.6 + 5.0 * smooth(r.places[:, 1], eye[1] - 10, eye[1] + 55)) * s
        layer(9.0, length, lambda r, s: 34 * (1 - s) + 20 * s, 10.0, (0, 4), flow, segments=2)
        layer(5.0, length, lambda r, s: 44 * (1 - s) + 26 * s, 9.0, (2, 7), flow, segments=2, clearance=1.0)
    elif style == "parted":
        part = 26.0

        def flow(r, s):
            over = smooth(r.places[:, 0], part + 6, part - 6)
            across = np.stack([-1.0 * over + 0.75 * (1 - over), np.full(len(r), 0.02) - 0.55 * (1 - over), np.full(len(r), -0.38)], axis=1)
            down = np.stack([np.zeros(len(r)), np.full(len(r), -0.86), np.full(len(r), -0.42)], axis=1)
            return _mix_directions((across, 1 - s), (down, s))

        length = lambda r, s: 34 * (1 - s) + (7 + 8 * smooth(r.places[:, 1], eye[1] - 10, eye[1] + 55)) * s
        layer(3.6, length, lambda r, s: 22 * (1 - s) + 16 * s, 14.0, (0, 3), flow, segments=3, bend=1.0)
        layer(2.6, length, lambda r, s: 30 * (1 - s) + 20 * s, 12.0, (2, 6), flow, segments=4, bend=1.05, clearance=1.3)
        layer(1.1, length, lambda r, s: 38 * (1 - s) + 26 * s, 11.0, (5, 8), flow, segments=4, bend=0.95, clearance=2.0)
        layer(6.0, lambda r, s: 7.0 + 0 * s, lambda r, s: 20 + 0 * s, 10.0, (1, 5), flow, segments=1)
    elif style == "bald":
        flow = lambda r, s: np.stack([np.zeros(len(r)), np.full(len(r), -0.82), np.full(len(r), -0.5)], axis=1)
        length = lambda r, s: 6 + 8 * smooth(r.places[:, 1], eye[1] - 20, eye[1] + 40)
        layer(9.0, length, lambda r, s: 18 + 0 * s, 10.0, (0, 5), flow, segments=2)
        layer(5.0, length, lambda r, s: 27 + 0 * s, 9.0, (3, 8), flow, segments=2, clearance=1.0)
    return sum(pieces)


# Longer hair of the library: folder, mesh, picture, normals, material.
LIBRARY = {
    "ponytail": (("system", "hair", "ponytail01"), "ponytail01.mhclo", "ponytail01_diffuse.png", None, "HairTail"),
    "bun": (("system", "hair", "ponytail01"), "ponytail01.mhclo", "ponytail01_diffuse.png", None, "HairTail"),
    "bob": (("hair", "inverted_bob"), "bob_inverted.mhclo", "GoldenBlondHair.png", "BakedHairNORMAL.png", "HairBob"),
    "curled": (("hair", "curled_under_bob"), "bob_curled_under.mhclo", "GingerHair.png", "BakedHairNORMAL.png", "HairCurl"),
}


def _coil(centre, axis, mat, floor, turns=2.35, wide=20.0, thick=10.5, sides=14, steps=96):
    """A knot of hair at the back of the head: a strand that winds inwards around an axis."""
    axis = _unit(np.asarray(axis, dtype=float))
    first = _unit(np.cross(axis, [0.0, 1.0, 0.0]))
    second = np.cross(first, axis)
    t = np.linspace(0, 1, steps)
    angle = t * turns * 2 * math.pi
    radius = wide * (1 - t) ** 0.75 + 1.5
    line = centre + (first * np.cos(angle)[:, None] + second * np.sin(angle)[:, None]) * radius[:, None] + axis * (t * 15.0)[:, None]
    size = thick * (0.72 + 0.28 * np.sin(np.pi * np.clip(t * 1.1, 0, 1)) ** 0.5) * np.where(t > 0.94, np.sqrt(np.clip((1 - t) / 0.06, 0, 1)), 1)
    tangent = _unit(np.gradient(line, axis=0))
    out = _unit(line - centre - axis * ((line - centre) @ axis)[:, None])
    up = _unit(np.cross(tangent, out))
    around = np.linspace(0, 2 * math.pi, sides + 1)
    twist = t[:, None] * 5.0 + around[None]
    # Strands lie in ridges around the coil.
    ridge = 1 + 0.045 * np.sin(5 * twist) + 0.03 * np.sin(9 * twist + 1.0)
    points = line[:, None] + (out[:, None] * np.cos(around)[None, :, None] + up[:, None] * np.sin(around)[None, :, None] * 1.12) * (size[:, None] * ridge)[..., None]
    grid = np.arange(steps * (sides + 1)).reshape(steps, sides + 1)
    loops = np.stack([grid[:-1, :-1], grid[:-1, 1:], grid[1:, 1:], grid[1:, :-1]], axis=-1).reshape(-1)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    uv = np.stack(np.broadcast_arrays(twist / (2 * math.pi) * 0.5, length[:, None] / 160.0), axis=-1).reshape(-1, 2)
    shape = Shape(human.metres(points.reshape(-1, 3) / 100, floor), loops, np.full(len(loops) // 4, 4), uv[loops], np.zeros(len(loops) // 4), [mat])
    return Worn(shape, only("head", len(shape.points)))


def draw_strands(size=512, seed=5):
    """Combed hair that fills a surface and repeats."""
    rng = np.random.default_rng(seed)
    value = 0.5 * spectral(size, rng, 20, 200, 0.4, (1.0, 26.0)) + 0.5 * spectral(size, rng, 5, 40, 0.8, (1.0, 18.0))
    folder = paths.folder("Textures", "People")
    light = np.clip(0.60 + 0.13 * value, 0.15, 1)
    picture(folder / "HairStrands_Base.jpg", np.repeat(light[..., None], 3, axis=-1), 92)
    slope = np.stack([-0.22 * (np.roll(value, -1, 1) - np.roll(value, 1, 1)), np.zeros_like(value), np.ones_like(value)], axis=-1)
    picture(folder / "HairStrands_Normal.jpg", slope / np.linalg.norm(slope, axis=-1, keepdims=True) * 0.5 + 0.5, 92)
    picture(folder / "HairStrands_Mask.png", mask_map(0.0, 1.0, np.clip(0.62 + 0.1 * value, 0.2, 1))[::2, ::2])


def _closer(head, room, share):
    """Lays the hair on top of the head down: what stands higher than `room` millimetres sinks to a share of the rest."""
    quads, _ = human.base().faces("body")
    body = head.points / 100
    skull = Skin(body, quads[(body[quads][:, :, 1].min(1) * 100 > head.eye[1] - 60)])

    def lay(places):
        anchors, shares, distance = skull.anchors(places)
        foot = np.einsum("nk,nkc->nc", shares, body[anchors])
        height = distance * 100
        wanted = np.where(height > room, room + (height - room) * share, height)
        top = smooth(places[:, 1] * 100, head.eye[1] + 5, head.eye[1] + 75)
        return places + (foot - places) * ((1 - wanted / np.maximum(height, 1e-3)) * top)[:, None]

    return lay


def long_hair(head, rng, floor):
    """Hair of the library on this head, with fine short hairs along the forehead that hide where it begins."""
    where, mesh, _, _, mat = LIBRARY[head.spec.hair]
    keep, shaped = None, None
    if head.spec.hair == "bun":
        # The ponytail starts behind this plane. A coil takes its place.
        def keep(p):
            up, back = p[:, 1] * 100 - head.eye[1], head.eye[2] - p[:, 2] * 100
            return (back < 172) & ((up > -40) | (back < 120)) & ((up > 12) | (back < 156))

    if head.spec.hair == "bob":
        shaped = _closer(head, 13.0, 0.34)
    piece = from_library(human.fitted(*where, mesh), head.points / 100, mat, floor, None, "head", keep, shaped)
    if head.spec.hair == "bun":
        piece = piece + _coil(np.array([0.0, head.eye[1] + 40, head.eye[2] - 172.0]), (0.0, -0.10, -1.0), "HairStrands", floor)
    size = 1024
    border = skin.area(skin.SCALP, 0.006, size)
    border = np.clip(border * (1 - border) * 4, 0, 1) * (np.mgrid[0:size, 0:size][1] < 0.50 * size)
    roots = head.roots(border, 9.0, rng)
    aim = _unit(np.stack([roots.places[:, 0] * 0.01, np.full(len(roots), 0.35), np.full(len(roots), -1.0)], axis=1)) + rng.normal(0, 0.2, (len(roots), 3))
    return piece + grow(roots, aim, rng.uniform(9, 20, len(roots)), 20, 8.0, rng, "HairLocks", (4, 8), floor=floor, segments=2, moving=False)


def draw_long_hair(size=1024):
    """The pictures of the library without their colour, so that the game can dye them."""
    folder = paths.folder("Textures", "People")
    for where, _, colours, normals, mat in (value for name, value in LIBRARY.items() if name != "bun"):
        image = np.asarray(Image.open(path(*where, colours)).convert("RGBA").resize((size, size), Image.LANCZOS)).astype(float) / 255
        light, alpha = image[..., :3].mean(-1), image[..., 3]
        solid = alpha > 0.5
        broad = ndimage.gaussian_filter(light * solid, 40) / np.maximum(ndimage.gaussian_filter(solid.astype(float), 40), 1e-3)
        strands = light / np.maximum(broad, 0.02)
        value = np.clip(0.62 * strands ** 1.15 * (0.75 + 0.25 * np.clip(broad / max(broad[solid].mean(), 1e-3), 0.3, 1.6)), 0.12, 1.0)
        nearest = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        value = value[tuple(nearest)]
        name = mat
        picture(folder / f"{name}_Base.png", np.concatenate([np.repeat(value[..., None], 3, axis=-1), alpha[..., None]], axis=-1))
        if normals:
            data = np.asarray(Image.open(path(*where, normals)).convert("RGB").resize((size, size), Image.LANCZOS)).astype(float) / 255
        else:
            fine = ndimage.gaussian_filter(value, 0.7)
            slope = np.stack([-ndimage.sobel(fine, 1) * 0.6, ndimage.sobel(fine, 0) * 0.6, np.ones_like(fine)], axis=-1)
            data = slope / np.linalg.norm(slope, axis=-1, keepdims=True) * 0.5 + 0.5
        picture(folder / f"{name}_Normal.jpg", data, 92)
        picture(folder / f"{name}_Mask.png", mask_map(0.0, 1.0, 0.45 + 0.4 * value)[::2, ::2])


def beard(head, rng, mat, floor):
    """The beards: short, full, or a moustache alone."""
    kind = head.spec.beard
    size = 1024
    cheeks = skin.area(skin.BEARD, 0.010, size) * (1 - skin.area(skin.LIPS, 0.003, size, both=False))
    lip = skin.area(skin.MOUSTACHE, 0.0024, size)
    middle = head.points[human.base().groups["helper-lower-teeth"][0][:, 0]].mean(0)
    pieces = []

    def flow(r):
        x = r.places[:, 0]
        below = smooth(r.places[:, 1], middle[1] - 10, middle[1] - 40)
        return np.stack([-0.25 * np.tanh(x / 25), np.full(len(r), -1.0), 0.15 + 0.35 * below], axis=1)

    def over_lip(r):
        x = r.places[:, 0]
        return np.stack([np.tanh(x / 7) * 0.75, np.full(len(r), -0.85), np.full(len(r), 0.12)], axis=1)

    def layer(mask, density, length, lift, width, columns, direction, **more):
        roots = head.roots(np.clip(mask, 0, 1), density, rng)
        cut = length * (0.45 + 0.55 * smooth(roots.on(mask), 0.2, 0.95)) * rng.uniform(0.75, 1.15, len(roots))
        aim = _unit(direction(roots)) + rng.normal(0, 0.24, (len(roots), 3))
        pieces.append(grow(roots, aim, cut, lift + rng.normal(0, 6, len(roots)), width, rng, mat, columns, CURLED, floor=floor, follow=False, sink=0.5, **more))

    if kind == "short":
        layer(cheeks, 19.0, 6.0, 24, 7.5, (4, 8), flow, segments=1)
        layer(cheeks, 9.0, 7.0, 34, 7.0, (5, 8), flow, segments=2)
        layer(lip, 32.0, 6.0, 20, 6.0, (4, 8), over_lip, segments=1)
    elif kind == "full":
        layer(cheeks, 11.0, 11.0, 22, 9.0, (0, 5), flow, segments=2)
        layer(cheeks, 7.0, 14.0, 34, 9.0, (3, 8), flow, segments=2)
        layer(lip, 30.0, 9.0, 24, 6.5, (1, 7), over_lip, segments=2)
    elif kind == "moustache":
        layer(lip, 40.0, 9.5, 22, 6.5, (1, 6), over_lip, segments=2)
        layer(lip, 20.0, 10.0, 34, 6.0, (3, 8), over_lip, segments=2)
        layer(cheeks, 16.0, 2.6, 24, 6.0, (4, 8), flow, segments=1)
    elif kind == "stubble":
        layer(cheeks, 18.0, 2.8, 24, 6.0, (4, 8), flow, segments=1)
        layer(lip, 24.0, 3.0, 22, 5.0, (4, 8), over_lip, segments=1)
    return sum(pieces) if pieces else None
