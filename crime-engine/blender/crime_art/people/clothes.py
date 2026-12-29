"""Clothes of the library, prepared for the game: grey cloth that the game dyes, folds at the joints, and shoes.

A piece is a mesh of the library plus a rule that says which of its faces are cloth, shirt or metal.
"""

import math

import numpy as np
from PIL import Image
from scipy import ndimage

from .. import paths
from ..textures.noise import mix, rgb, smooth, spectral
from ..textures.write import mask_map, picture
from . import atlas, faces, human, skin
from .library import path
from .worn import Skin, Worn, shape_of

SIZE = 2048


# ---------------------------------------------------------------------------------------------------------------------
# Pieces
# ---------------------------------------------------------------------------------------------------------------------

class Piece:
    """Clothes of the library as quads. `kinds` gives a material number for every face from the middle of its texture coordinates."""

    def __init__(self, name, kinds, folder="clothes"):
        self.name = name
        self.fitted = human.fitted("system", folder, name, name + ".mhclo")
        corners = np.concatenate([c for c, _ in self.fitted.mesh.groups.values()])
        counts = np.concatenate([n for _, n in self.fitted.mesh.groups.values()])
        starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
        pick = np.minimum(np.arange(4)[None], counts[:, None] - 1) + starts[:, None]
        self.quads, self.uv = corners[pick, 0], self.fitted.mesh.uv[corners[pick, 1]]
        self.counts = counts
        middle = self.uv.mean(1)
        self.kind = kinds(middle[:, 0], 1 - middle[:, 1])
        self.keep = self.kind >= 0

    def layout(self):
        return atlas.Layout(self.quads[self.keep], self.uv[self.keep], self.uv[self.keep], self.kind[self.keep])

    def image(self, ending, size=SIZE):
        file = path("system", "clothes", self.name, f"{self.name}_{ending}.png")
        return np.asarray(Image.open(file).convert("RGB").resize((size, size), Image.LANCZOS)).astype(np.float32) / 255

    def worn(self, body, mats, floor, moved=None):
        """The piece on a body. mats are the names of the materials for kind 0, 1, ..."""
        points = self.fitted.on(body)
        if moved is not None:
            points = moved(points)
        weights = self.fitted.carried(human.weights())
        parts = []
        for kind, mat in enumerate(mats):
            chosen = self.kind == kind
            if not chosen.any():
                continue
            quads, uv, counts = self.quads[chosen], self.uv[chosen], self.counts[chosen]
            solid = np.arange(4)[None] < counts[:, None]
            used, index = np.unique(quads[solid], return_inverse=True)
            parts.append(Worn(shape_of(human.metres(points[used], floor), index[:, None], uv[solid], mat, counts), weights[used]))
        return sum(parts)


def _suit_kinds(u, v):
    # The shirt is the only bright part of the picture. The tie lies between the halves of its collar.
    file = path("system", "clothes", "male_elegantsuit01", "male_elegantsuit01_diffuse.png")
    light = np.asarray(Image.open(file).convert("L").resize((512, 512), Image.BOX))
    bright = light[(v * 512).astype(int).clip(0, 511), (u * 512).astype(int).clip(0, 511)] > 78
    return np.where(bright | ((u > 0.352) & (u < 0.415) & (v > 0.07) & (v < 0.185)), 1, 0)


def _casual_kinds(u, v):
    return np.where((u > 0.355) & (u < 0.715), 1, 0)


def _work_kinds(u, v):
    under = (u > 0.33) & (u < 0.68) & (v > 0.04) & (v < 0.34)
    metal = ((u < 0.28) & (v < 0.19)) | ((u > 0.40) & (u < 0.545) & (v > 0.82)) | ((u > 0.195) & (u < 0.24) & (v > 0.78) & (v < 0.86))
    return np.where(under, -1, np.where(metal, 1, 0))


def _shoe_kinds(u, v):
    return np.zeros(len(u), dtype=int)


_pieces = {}


def piece(name):
    if name not in _pieces:
        kinds = {"male_elegantsuit01": _suit_kinds, "male_casualsuit01": _casual_kinds, "male_worksuit01": _work_kinds}.get(name, _shoe_kinds)
        _pieces[name] = Piece(name, kinds)
    return _pieces[name]


# ---------------------------------------------------------------------------------------------------------------------
# Folds
# ---------------------------------------------------------------------------------------------------------------------

LIMBS = [("upperarm_l", "lowerarm_l"), ("lowerarm_l", "hand_l"), ("upperarm_r", "lowerarm_r"), ("lowerarm_r", "hand_r"),
         ("thigh_l", "calf_l"), ("calf_l", "foot_l"), ("thigh_r", "calf_r"), ("calf_r", "foot_r"), ("spine_01", "neck_01")]


def folds(places, body, rng, amount=1.0, broad=1.0):
    """Height in millimetres of the creases at places (millimetres, points by 3): around elbows, knees, hips and ankles.
    Heavy cloth has broad folds, thin cloth many small ones."""
    joints = human.joints(body)
    places = places.astype(np.float32)
    best = np.full(len(places), np.inf, dtype=np.float32)
    along, around, size = (np.zeros(len(places), dtype=np.float32) for _ in range(3))
    for number, (first, second) in enumerate(LIMBS):
        a, b = joints[first][0] * 100, joints[second][0] * 100
        way = b - a
        length = np.linalg.norm(way)
        way = way / length
        s = (places - a) @ way
        t = np.clip(s, 0, length)
        offset = places - a - t[:, None] * way
        distance = np.linalg.norm(offset, axis=1) - (75 if first == "spine_01" else 0)
        side = np.cross(way, [0.0, 0.0, 1.0])
        side /= np.linalg.norm(side)
        front = np.cross(side, way)
        angle = np.arctan2(offset @ side, offset @ front)
        if "arm" in first:
            swell = (1.9 * np.exp(-((s - length) / 75) ** 2) + 1.1 * np.exp(-(s / 85) ** 2) + 0.35) if "upper" in first else (2.0 * np.exp(-(s / 75) ** 2) + 1.3 * np.exp(-((s - length) / 55) ** 2) + 0.35)
        elif "spine" in first:
            swell = 0.18 + 0.45 * np.exp(-((s - 60) / 90) ** 2)
        else:
            swell = (1.7 * np.exp(-((s - length) / 85) ** 2) + 1.5 * np.exp(-(s / 120) ** 2) + 0.3) if "thigh" in first else (1.7 * np.exp(-(s / 85) ** 2) + 2.2 * np.exp(-((s - length) / 95) ** 2) + 0.3)
        nearer = distance < best
        best[nearer] = distance[nearer]
        along[nearer] = (s + number * 317.0)[nearer]
        around[nearer] = angle[nearer]
        size[nearer] = swell[nearer]
    first, second = (spectral(1024, rng, low, high, 1.0, (3.2, 1.0)) for low, high in ((9 / broad, 44 / broad), (22 / broad, 110 / broad)))

    def read(noise, twist, period):
        return ndimage.map_coordinates(noise, [along / period * 1024 % 1024, (around / (2 * math.pi) + along * twist) * 1024 % 1024], order=1, mode="wrap")

    n, m = read(first, 0.0011, 760.0), read(second, -0.0008, 760.0)
    crease = 0.62 * n + 0.55 * (0.75 - np.sqrt(n ** 2 + 0.04)) + 0.30 * m
    return amount * size * crease


# ---------------------------------------------------------------------------------------------------------------------
# Pictures
# ---------------------------------------------------------------------------------------------------------------------

def _height_from_normals(normal):
    """Only the slopes matter afterwards, so normals of the library are added as slopes."""
    n = normal * 2 - 1
    z = np.maximum(n[..., 2], 0.2)
    return n[..., 0] / z, n[..., 1] / z


def _joined(slope_x, slope_y):
    normal = np.stack([slope_x, slope_y, np.ones_like(slope_x)], axis=-1)
    return normal / np.linalg.norm(normal, axis=-1, keepdims=True) * 0.5 + 0.5


def _flat_light(image, covered, wide=48):
    """The light of a picture without its broad shades: 1 is the middle."""
    light = image.mean(-1)
    weight = ndimage.gaussian_filter(covered.astype(np.float32), wide)
    return light / np.maximum(ndimage.gaussian_filter(light * covered, wide) / np.maximum(weight, 1e-3), 0.02)


def draw(name, source, body, rng, base, gloss, amount=0.0, normals=None, strength=1.0, seams=0.0, broad=1.0, grime=0.16):
    """Pictures of a piece. base and gloss are functions of (light, kind picture, photograph). grime darkens the creases."""
    layout = source.layout()
    points = source.fitted.on(body)
    canvas = skin.Canvas(layout, points, SIZE)
    kinds = canvas.raster.spread(atlas.triangles(np.repeat(layout.part[:, None], 4, axis=1).astype(float)))
    photo = source.image("diffuse")
    light = _flat_light(photo, canvas.covered)
    slope_x, slope_y = np.zeros((SIZE, SIZE), np.float32), np.zeros((SIZE, SIZE), np.float32)
    shade = np.ones((SIZE, SIZE), np.float32)
    if amount:
        height = folds(canvas.place.reshape(-1, 3), body, rng, amount, broad).reshape(SIZE, SIZE) * (kinds < 0.5)
        n = canvas.normals(height)
        slope_x, slope_y = slope_x + n[..., 0] / n[..., 2], slope_y + n[..., 1] / n[..., 2]
        shade = np.clip(1 + (height - ndimage.gaussian_filter(height, 14 * broad)) * grime, 0.55, 1.08)
    if seams:
        # Seams are thin dark lines in the picture of the library.
        dark = np.clip(1 - light, 0, 0.6) * seams
        n = canvas.normals(-ndimage.gaussian_filter(dark, 1.0))
        slope_x, slope_y = slope_x + n[..., 0] / n[..., 2], slope_y + n[..., 1] / n[..., 2]
    if normals:
        x, y = _height_from_normals(source.image(normals))
        slope_x, slope_y = slope_x + x * strength, slope_y + y * strength
    fuzz = 1 + 0.035 * spectral(SIZE, rng, 60, 900, 0.3) + 0.02 * spectral(SIZE, rng, 3, 12, 1.0)
    colour = np.clip(base(light, kinds, photo) * (fuzz * (0.4 + 0.6 * shade))[..., None], 0, 1)
    occlusion = skin.occlusion(layout, points, size=1024, samples=32, distance=0.09)
    occlusion = ndimage.zoom(occlusion, SIZE / 1024, order=1) * np.clip(shade, 0, 1)
    # Outside the cloth there is only one calm colour.
    margin = ndimage.gaussian_filter(ndimage.binary_dilation(canvas.covered, iterations=10).astype(np.float32), 2)[..., None]
    colour = colour * margin + colour[canvas.covered].mean(0) * (1 - margin)
    slope_x, slope_y = slope_x * margin[..., 0], slope_y * margin[..., 0]
    folder = paths.folder("Textures", "People")
    picture(folder / f"{name}_Base.jpg", colour, 92)
    picture(folder / f"{name}_Normal.jpg", _joined(slope_x, slope_y), 93)
    half = lambda a: a.reshape(SIZE // 2, 2, SIZE // 2, 2).mean((1, 3))
    picture(folder / f"{name}_Mask.png", mask_map(0.0, half(occlusion), half(np.clip(gloss(light, kinds, photo), 0, 1))))


def draw_library_clothes():
    body = faces.body("male")
    rng = np.random.default_rng(21)

    def suit(light, kinds, photo):
        # The picture is almost black, so its noise would show as stains on a lighter cloth.
        cloth = np.repeat(np.clip(0.80 * (1 + 0.45 * (np.clip(light, 0.5, 1.25) - 1)), 0, 1)[..., None], 3, axis=-1)
        # The tie is dyed dark red. The shirt stays white.
        tie = smooth(photo[..., 2] - photo[..., 0], 0.03, 0.10)[..., None]
        white = np.clip(photo * 1.02, 0, 1) * np.array([0.93, 0.93, 0.92])
        stripes = mix(rgb(0x4A1C22), rgb(0xA79A8A), smooth(photo.mean(-1), 0.55, 0.8))
        return np.where((kinds > 0.5)[..., None], white * (1 - tie) + stripes * tie, cloth)

    draw("Suit", piece("male_elegantsuit01"), body, rng, suit, lambda l, k, p: np.where(k > 0.5, 0.36, 0.27), amount=1.25, seams=0.9, broad=2.7, grime=0.035)

    def casual(light, kinds, photo):
        cloth = np.repeat(np.clip(0.80 * np.clip(light, 0.45, 1.3), 0, 1)[..., None], 3, axis=-1)
        jeans = np.clip(photo * np.array([0.95, 0.98, 1.06]) * 0.92, 0, 1)
        return np.where((kinds > 0.5)[..., None], jeans, cloth)

    draw("Casual", piece("male_casualsuit01"), body, rng, casual, lambda l, k, p: np.where(k > 0.5, 0.22, 0.30), amount=0.30, normals="normal", strength=1.0, seams=0.5, broad=1.4, grime=0.08)

    def work(light, kinds, photo):
        cloth = np.repeat(np.clip(0.76 * np.clip(light, 0.4, 1.35), 0, 1)[..., None], 3, axis=-1)
        return np.where((kinds > 0.5)[..., None], np.clip(np.repeat(photo.mean(-1)[..., None], 3, axis=-1) * 0.8, 0, 1), cloth)

    draw("Work", piece("male_worksuit01"), body, rng, work, lambda l, k, p: np.where(k > 0.5, 0.55, 0.2), amount=0.6, normals="normal", strength=0.8, seams=0.4, broad=1.8, grime=0.08)

    folder = paths.folder("Textures", "People")
    for name, source, tint, level in (("ShoesDress", "shoes03", (1.0, 0.96, 0.92), 2.2), ("ShoesWork", "shoes02", (0.74, 0.64, 0.55), 1.0)):
        photo = np.asarray(Image.open(path("system", "clothes", source, source + "_diffuse.png")).convert("RGB")).astype(np.float32) / 255
        light = photo.mean(-1)
        fine = light - ndimage.gaussian_filter(light, 3)
        picture(folder / f"{name}_Base.jpg", np.clip(photo * np.array(tint) * level, 0, 1), 91)
        slope = np.stack([-ndimage.sobel(light, 1) * 0.5, ndimage.sobel(light, 0) * 0.5, np.ones_like(light)], axis=-1)
        picture(folder / f"{name}_Normal.jpg", slope / np.linalg.norm(slope, axis=-1, keepdims=True) * 0.5 + 0.5, 91)
        picture(folder / f"{name}_Mask.png", mask_map(0.0, 1.0, np.clip((0.62 if name == "ShoesDress" else 0.34) + fine * 1.5, 0.1, 0.9))[::2, ::2])


def draw_weave(size=512):
    """Threads for close views. The channels are those of a detail map: light, normal y, smoothness, normal x."""
    ys, xs = np.mgrid[0:size, 0:size] / size
    rng = np.random.default_rng(4)
    drift = 0.004 * spectral(size, rng, 2, 8, 1.0)
    # Twill: threads cross over two and under two, moved by one in every row.
    count = 48
    a, b = (xs + drift) * count, (ys + drift.T) * count
    over = ((np.floor(a) + np.floor(b)) % 4) < 2
    warp, weft = np.abs(np.sin(np.pi * a)), np.abs(np.sin(np.pi * b))
    height = np.where(over, 0.62 + 0.38 * warp, 0.25 + 0.38 * weft) + 0.05 * spectral(size, rng, 60, 250, 0.2)
    height = ndimage.gaussian_filter(height, 0.8, mode="wrap")
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 1.7
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 1.7
    length = np.sqrt(dx ** 2 + dy ** 2 + 1)
    light = np.clip(0.5 + (height - height.mean()) * 0.35, 0, 1)
    picture(paths.folder("Textures", "People") / "Weave_Detail.png", np.stack([light, dy / length * 0.5 + 0.5, np.full_like(light, 0.5), -dx / length * 0.5 + 0.5], axis=-1))


# ---------------------------------------------------------------------------------------------------------------------
# Outfits
# ---------------------------------------------------------------------------------------------------------------------

def under(cover, places, reach=0.45):
    """Which places lie below or just above another piece, and not beside it."""
    points, quads = cover
    surface = Skin(points, quads)
    anchors, shares, distance = surface.anchors(places)
    foot = np.einsum("nk,nkc->nc", shares, points[anchors])
    a, b, c = (points[anchors[:, i]] for i in range(3))
    normal = np.cross(b - a, c - a)
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
    height = ((places - foot) * normal).sum(1)
    return (distance < reach) & (np.linalg.norm(places - foot - normal * height[:, None], axis=1) < 0.06)


def below(cover, depth=0.03, reach=0.35):
    """Returns a function that pushes points under the surface of another piece. Decimetres."""
    points, quads = cover
    surface = Skin(points, quads)
    corners = points[surface.triangles]
    normals = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    smooth_normals = np.zeros_like(points)
    for i in range(3):
        np.add.at(smooth_normals, surface.triangles[:, i], normals)
    smooth_normals /= np.maximum(np.linalg.norm(smooth_normals, axis=1, keepdims=True), 1e-9)

    def push(places, beyond=0.65):
        anchors, shares, distance = surface.anchors(places)
        foot = np.einsum("nk,nkc->nc", shares, points[anchors])
        normal = np.einsum("nk,nkc->nc", shares, smooth_normals[anchors])
        normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
        height = ((places - foot) * normal).sum(1)
        beside = np.linalg.norm(places - foot - normal * height[:, None], axis=1)
        # Beside the cover the cloth is pressed down too, less and less.
        share = 1 - smooth(beside, 0.03, beyond)
        moved = np.where((height > -depth) & (height < reach + 0.2), (-depth - height) * share, 0.0)
        return places + normal * moved[:, None]

    return push


def outfit(kind, gender, floor):
    """Suit, ShirtAndTrousers or Workwear with shoes."""
    body = faces.body(gender)

    def shoes(name, mat, over):
        """Shoes whose upper ends stay inside the trousers."""
        points = over.fitted.on(body)
        legs = over.quads[points[over.quads][:, :, 1].max(1) < human.joints(body)["calf_l"][0][1]]
        push = below((points, legs), depth=0.05, reach=0.30)
        ankle = human.joints(body)["foot_l"][0][1]

        def inside(places):
            share = smooth(places[:, 1], ankle - 0.35, ankle + 0.15)[:, None]
            return places + (push(places) - places) * share

        return piece(name).worn(body, (mat,), floor, inside)

    if kind == "Suit":
        suit = piece("male_elegantsuit01")
        return suit.worn(body, ("FabricTintSuit", "SuitShirt"), floor) + shoes("shoes03", "ShoesDress", suit)
    if kind == "ShirtAndTrousers":
        casual = piece("male_casualsuit01")
        return casual.worn(body, ("FabricTintShirt", "Jeans"), floor) + shoes("shoes02", "ShoesWork", casual)
    if kind == "Workwear":
        overalls, shirt = piece("male_worksuit01"), piece("male_casualsuit01")
        cover = overalls.fitted.on(body), overalls.quads[overalls.kind == 0]
        # What lies under the overalls is left out, except for a border.
        covered = under(cover, shirt.fitted.on(body))
        for _ in range(2):
            bare = np.zeros(len(covered), dtype=bool)
            bare[shirt.quads[~covered[shirt.quads].all(1)]] = True
            covered &= ~bare
        hidden = covered[shirt.quads].all(1)
        top = Piece("male_casualsuit01", _casual_kinds)
        top.kind = np.where(hidden | (top.kind == 1), -1, top.kind)
        return overalls.worn(body, ("FabricTintWork", "WorkMetal"), floor) + top.worn(body, ("WorkShirt",), floor, below(cover)) + shoes("shoes02", "ShoesWork", overalls)
    raise KeyError(kind)
