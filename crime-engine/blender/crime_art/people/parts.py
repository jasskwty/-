"""Eyes, lashes, brows, teeth and tongue."""

import math

import numpy as np
from PIL import Image
from scipy import ndimage

from .. import paths
from ..mesh import Shape
from ..textures.noise import mix, rgb, smooth, spectral
from ..textures.write import mask_map, picture
from . import atlas, faces, human
from .library import path
from .worn import Skin, Worn, from_library, shape_of

IRIS = 0.0063            # Radius in metres
IRIS_SHARE = 0.24        # Radius of the iris in the picture of the eye

# Colours of the iris: beside the pupil, in the middle, at the rim.
IRISES = {"Dark": (0x4A2A17, 0x34200F, 0x140C08), "Brown": (0x7E4E27, 0x563419, 0x1E120B), "Hazel": (0x8E6632, 0x6E6038, 0x2A281C), "Green": (0x8C7646, 0x707A5C, 0x2C322C)}


# ---------------------------------------------------------------------------------------------------------------------
# Eyes
# ---------------------------------------------------------------------------------------------------------------------

def _bowl(rings, mat, sides=48):
    """A round shape around the y axis from rings (radius, depth, share of the picture). The first ring is the centre."""
    points, uv = [], []
    angles = np.arange(sides) * 2 * math.pi / sides
    for radius, depth, share in rings:
        count = 1 if radius == 0 else sides
        a = angles[:count]
        points.append(np.stack([np.cos(a) * radius, np.full(count, depth), np.sin(a) * radius], axis=1))
        uv.append(np.stack([0.5 + np.cos(a) * share, 0.5 + np.sin(a) * share], axis=1) if radius else np.array([[0.5, 0.5]]))
    starts = np.cumsum([0] + [len(p) for p in points])
    loops, counts = [], []
    for ring in range(len(rings) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            if len(points[ring]) == 1:
                loops += [starts[ring], starts[ring + 1] + i, starts[ring + 1] + j]
                counts.append(3)
            else:
                loops += [starts[ring] + i, starts[ring + 1] + i, starts[ring + 1] + j, starts[ring] + j]
                counts.append(4)
    loops = np.array(loops)
    points, uv = np.concatenate(points), np.concatenate(uv)
    return Shape(points, loops, counts, uv[loops], np.zeros(len(counts)), [mat])


def eyeball(radius, iris):
    """An eye that looks along -y: a white ball with a sunken iris, under a clear and wet skin with the bulge of the cornea."""
    rim = math.asin(IRIS / radius)
    front = -radius * math.cos(rim)
    rings = [(0, front + 0.0012, 0.0)]
    # The pupil is a hole, the iris rises towards it.
    for r, depth in ((0.0019, 0.0012), (0.0021, 0.00025), (0.0030, 0.00035), (0.0045, 0.00055), (IRIS * 0.93, 0.00062), (IRIS * 0.985, 0.0004)):
        rings.append((r, front + depth, IRIS_SHARE * r / IRIS))
    for angle in np.concatenate([np.linspace(rim, rim + 0.5, 6), np.linspace(rim + 0.7, math.radians(118), 7)]):
        rings.append((radius * math.sin(angle), -radius * math.cos(angle), IRIS_SHARE + (0.49 - IRIS_SHARE) * ((angle - rim) / (math.radians(118) - rim)) ** 0.8))
    ball = _bowl(rings, "Eye" + iris)
    clear = [(0, None, 0.0)]
    edge = rim + 0.16
    clear = []
    for angle in np.concatenate([np.linspace(0, edge, 9), np.linspace(edge + 0.15, math.radians(100), 7)]):
        bulge = 0.0009 * (1 - min(1.0, angle / edge) ** 2) ** 1.5
        r = radius + 0.00008 + bulge
        clear.append((r * math.sin(angle), -r * math.cos(angle), 0.45 * angle / math.radians(100)))
    return ball + _bowl(clear, "Cornea")


def draw_eye(name, size=1024):
    """The picture of an eye, seen from the front and spread out: iris in the middle, white around it."""
    inner, middle, outer = (rgb(c) for c in IRISES[name])
    rng = np.random.default_rng(sum(map(ord, name)))
    big = size * 2
    ys, xs = np.mgrid[0:big, 0:big]
    x, y = (xs + 0.5) / big - 0.5, 0.5 - (ys + 0.5) / big
    r = np.hypot(x, y) / IRIS_SHARE
    angle = np.arctan2(y, x)

    def fibres(count, twist, seed):
        """Threads from the pupil to the rim: noise that changes quickly around and slowly outwards."""
        table = spectral(1024, np.random.default_rng(seed), count * 0.3, count, 0.4, (1.0, 14.0))
        u = (angle + twist * np.sin(r * 5 + angle * 3)) / (2 * math.pi) % 1
        return ndimage.map_coordinates(table, [np.clip(r, 0, 1.2) / 1.2 * 1000, u * 1024], order=1, mode="wrap")

    threads = 0.6 * fibres(110, 0.012, int(rng.integers(1e6))) + 0.5 * fibres(230, 0.006, int(rng.integers(1e6))) + 0.35 * fibres(60, 0.02, int(rng.integers(1e6)))
    ruffle = 0.05 * ndimage.map_coordinates(spectral(1024, rng, 4, 24, 0.7), [np.full_like(r, 9.0), (angle / (2 * math.pi) % 1) * 1024], order=1, mode="wrap")
    ring = 0.52 + ruffle * 0.7
    colour = mix(inner, middle, smooth(r, ring - 0.10, ring + 0.12))
    colour = mix(colour, outer, smooth(r, 0.72, 1.0) * 0.86)
    colour = colour * (1 + 0.30 * np.clip(threads, -1.8, 2.2) * smooth(r, 0.30, 0.5))[..., None]
    colour = colour * (1 + 0.22 * np.exp(-((r - ring) / 0.05) ** 2))[..., None]
    hollow = ndimage.gaussian_filter(np.clip(fibres(26, 0.05, int(rng.integers(1e6))) - 1.0, 0, 1.5), 3) * smooth(r, 0.45, 0.6) * smooth(1 - r, 0.05, 0.2)
    colour = colour * (1 - 0.45 * hollow)[..., None]
    pupil = smooth(r, 0.315 + ruffle * 0.12, 0.345 + ruffle * 0.12)
    colour = np.array([0.012, 0.011, 0.011]) * (1 - pupil[..., None]) + np.clip(colour, 0, 1) * pupil[..., None]

    white = np.array([0.79, 0.752, 0.722]) * (1 + 0.02 * np.resize(spectral(1024, rng, 3, 60, 1.0), (big, big)))[..., None]
    white = mix(white, np.array([0.70, 0.545, 0.49]), smooth(r, 1.35, 2.04) * 0.75)
    veins = np.zeros((big, big))
    import skia

    surface = skia.Surface(big, big)
    canvas = surface.getCanvas()
    canvas.clear(skia.ColorBLACK)
    for _ in range(150):
        a, distance = rng.uniform(0, 2 * math.pi), rng.uniform(1.75, 2.06)
        # Vessels come mostly from the corners.
        if rng.random() > 0.35 + 0.65 * abs(math.cos(a)) ** 1.5:
            continue
        drift, line = rng.normal(0, 0.012), skia.Path()
        point = np.array([math.cos(a), math.sin(a)]) * distance
        line.moveTo(*((point * IRIS_SHARE * (1, -1) + 0.5) * big).tolist())
        reach = rng.uniform(1.08, 1.7)
        while np.hypot(*point) > reach:
            drift = 0.86 * drift + rng.normal(0, 0.02)
            a += drift
            distance -= rng.uniform(0.012, 0.03)
            point = np.array([math.cos(a), math.sin(a)]) * distance
            line.lineTo(*((point * IRIS_SHARE * (1, -1) + 0.5) * big).tolist())
        paint = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE, Style=skia.Paint.kStroke_Style, StrokeWidth=float(rng.uniform(1.0, 3.2)), StrokeCap=skia.Paint.kRound_Cap)
        paint.setAlphaf(float(rng.uniform(0.12, 0.5)))
        canvas.drawPath(line, paint)
    veins = ndimage.gaussian_filter(surface.toarray(colorType=skia.kRGBA_8888_ColorType)[..., 0] / 255.0, 0.8) * smooth(r, 1.05, 1.7)
    white = mix(white, np.array([0.62, 0.20, 0.17]), veins)
    # The rim is a soft dark band.
    edge = smooth(r, 0.955, 1.09)
    colour = mix(colour, white, edge)
    colour = colour * (1 - 0.30 * np.exp(-((r - 1.02) / 0.055) ** 2))[..., None]
    colour = colour.reshape(size, 2, size, 2, 3).mean((1, 3))
    small = r.reshape(size, 2, size, 2).mean((1, 3))
    folder = paths.folder("Textures", "People")
    picture(folder / f"Eye_{name}_Base.jpg", colour, 93)
    picture(folder / f"Eye_{name}_Mask.png", mask_map(0.0, 1.0, np.where(small < 1, 0.35, 0.45))[::4, ::4])


# ---------------------------------------------------------------------------------------------------------------------
# What sits on the face and in the mouth
# ---------------------------------------------------------------------------------------------------------------------

def _calm(gender, variant):
    """Bends brows to a relaxed curve. Those of the library partly frown, and a face at rest must not look angry."""
    body = faces.head(gender, variant)
    eyes = faces.eyes(body)
    quads, _ = human.base().faces("body")
    skin = Skin(body, quads[(body[quads][:, :, 1].min(1) > eyes["l"].centre[1] - 0.5) & (body[quads][:, :, 2].min(1) > eyes["l"].centre[2] - 0.6)])
    # Heights above the eyes in decimetres at the inner end, in the middle and at the outer end.
    goal = np.array([0.100, 0.128, 0.080] if gender == "male" else [0.108, 0.156, 0.076])

    def height(places):
        anchors, shares, _ = skin.anchors(places)
        a, b, c = (body[anchors[:, i]] for i in range(3))
        normal = np.cross(b - a, c - a)
        normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
        return ((places - np.einsum("nk,nkc->nc", shares, body[anchors])) * normal).sum(1), normal

    def bend(points):
        points = points.copy()
        before, _ = height(points)
        for side, eye in eyes.items():
            mine = points[:, 0] > 0 if side == "l" else points[:, 0] < 0
            across = np.abs(points[mine, 0])
            t = (across - across.min()) / np.ptp(across)
            curve = np.polyfit(t, points[mine, 1] - eye.centre[1], 2)
            wanted = np.polyfit([0.12, 0.6, 0.95], goal, 2)
            points[mine, 1] += 0.85 * (np.polyval(wanted, t) - np.polyval(curve, t))
        for _ in range(3):
            now, normal = height(points)
            points += normal * (before - now)[:, None]
        return points

    return bend


def on_face(gender, variant, floor):
    """Lashes, brows, teeth and tongue of one head with their movements."""
    spec = faces.HEADS[gender][variant]
    body, moves = faces.head(gender, variant), faces.expressions(gender, variant)
    lash = "eyelashes01" if gender == "male" else "eyelashes03"
    pieces = [
        from_library(human.fitted("system", "eyelashes", lash, lash + ".mhclo"), body, "Lash" + gender.title(), floor, moves, "head"),
        from_library(human.fitted("system", "eyebrows", spec.brows, spec.brows + ".mhclo"), body, "HairBrow" + spec.brows[-3:], floor, moves, "head", shaped=_calm(gender, variant)),
        from_library(human.fitted("mind", "teeth", "mind_teeth_02", "mind_teeth_02.mhclo"), body, "Teeth", floor, moves, "head", keep=lambda p: p[:, 2] > faces.head(gender, variant)[faces.UPPER_TEETH][:, 2].min() + 0.10),
        from_library(human.fitted("system", "tongue", "tongue01", "tongue01.mhclo"), body, "Tongue", floor, moves, "head"),
    ]
    return sum(pieces)


def skin_of_head(gender, variant, floor):
    """Face, skull, neck and the inside of the mouth with the 52 expressions."""
    layout = atlas.head(gender)
    used, quads = np.unique(layout.faces, return_inverse=True)
    shape = shape_of(human.metres(faces.head(gender, variant)[used], floor), quads.reshape(-1, 4), layout.uv, f"Skin{gender.title()}{variant}")
    return Worn(shape, human.weights()[used], {name: human.metres(moved[used]) for name, moved in faces.expressions(gender, variant).items()})


def hands(gender, floor):
    """Both hands. Everything between them and the neck is always covered."""
    layout = atlas.hands(gender)
    used, quads = np.unique(layout.faces, return_inverse=True)
    return Worn(shape_of(human.metres(faces.body(gender)[used], floor), quads.reshape(-1, 4), layout.uv, f"SkinHands{gender.title()}"), human.weights()[used])


def draw_small_parts():
    """Pictures of brows, lashes, teeth and tongue: from the library, in sizes and colours for the game."""
    folder = paths.folder("Textures", "People")

    def hair(source, name, colour, size=1024, strength=1.25):
        # Colours are light where the game dyes the hair.
        image = Image.open(source).convert("RGBA").resize((size, size), Image.LANCZOS)
        data = np.asarray(image).astype(float) / 255
        light = ndimage.gaussian_filter(data[..., :3].mean(-1), 0.6)
        light = np.clip(0.8 + (light - light[data[..., 3] > 0.5].mean()) * 1.2, 0.5, 1.2)
        alpha = np.clip(data[..., 3] * strength, 0, 1)
        picture(folder / f"{name}_Base.png", np.concatenate([light[..., None] * rgb(colour), alpha[..., None]], axis=-1))

    for number in sorted({spec.brows for heads in faces.HEADS.values() for spec in heads}):
        hair(path("system", "eyebrows", number, number + ".png"), "Brow_" + number[-3:], 0xE6E6E6)
    hair(path("system", "eyelashes", "eyelashes01", "eyelashes01.png"), "Lash_Male", 0x120D0B)
    hair(path("system", "eyelashes", "eyelashes03", "eyelashes03.png"), "Lash_Female", 0x0C0908)
    teeth = np.asarray(Image.open(path("mind", "teeth", "mind_teeth_02", "Mind_Teeth_02.png")).convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
    shade = np.asarray(Image.open(path("mind", "teeth", "mind_teeth_02", "Mind_Teeth_02_AO.png")).convert("L").resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
    normal = np.asarray(Image.open(path("mind", "teeth", "mind_teeth_02", "Mind_Teeth_02_NRM.png")).convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
    gum = smooth(teeth[..., 0] - teeth[..., 1], 0.12, 0.3)
    teeth = mix(teeth * np.array([0.86, 0.83, 0.80]), teeth * np.array([0.72, 0.62, 0.62]), gum)
    picture(folder / "Teeth_Base.jpg", teeth)
    picture(folder / "Teeth_Normal.jpg", normal, 93)
    picture(folder / "Teeth_Mask.png", mask_map(0.0, np.clip(shade * 1.1, 0.25, 1), np.where(gum > 0.5, 0.72, 0.82))[::2, ::2])
    tongue = np.asarray(Image.open(path("system", "tongue", "tongue01", "tongue01_diffuse.png")).convert("RGB")).astype(float) / 255
    picture(folder / "Tongue_Base.jpg", (tongue * np.array([0.78, 0.66, 0.66]))[::2, ::2])
