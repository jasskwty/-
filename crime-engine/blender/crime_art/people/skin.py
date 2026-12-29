"""Skin. The colours come from the photographs of the library; pores, wrinkles, stubble and gloss are added in real sizes.

Places on the face are given upright: `a` runs across it from its right ear to its left one with the middle at MIDDLE, and
`b` runs down from the crown to the throat. Both go from 0 to 1.
"""

from functools import lru_cache

import bpy
import numpy as np
import skia
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

from .. import paths
from ..look import cycles
from ..mesh import curve, drop
from ..textures.noise import mix, smooth, spectral
from ..textures.write import mask_map, picture
from . import atlas, faces, human
from .library import path

SIZE = 2048
MIDDLE = 0.573

# Photographs differ in tone. All of them are brought to this one, so the same tint gives the same skin on every head and hand.
TONE = np.array([208.0, 171.0, 153.0]) / 255


# ---------------------------------------------------------------------------------------------------------------------
# Areas of the face
# ---------------------------------------------------------------------------------------------------------------------

def area(points, soft=0.004, size=SIZE, both=True, sharp=False):
    """A smooth outline through points (a, b) filled with 1. `both` repeats it on the other half of the face."""
    surface = skia.Surface(size, size)
    canvas = surface.getCanvas()
    canvas.clear(skia.ColorBLACK)
    paint = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE)
    line = np.array(points, dtype=float)
    halves = [line, np.stack([2 * MIDDLE - line[:, 0], line[:, 1]], axis=1)] if both else [line]
    for half in halves:
        rounded = half if sharp else curve([(a, b, 0) for a, b in half], 8, True)[:, :2]
        outline = skia.Path()
        for i, (a, b) in enumerate(rounded):
            (outline.moveTo if i == 0 else outline.lineTo)(float(b * size), float((1 - a) * size))
        outline.close()
        canvas.drawPath(outline, paint)
    mask = surface.toarray(colorType=skia.kRGBA_8888_ColorType)[..., 0] / 255.0
    return ndimage.gaussian_filter(mask, soft * size)


LIPS = [(0.531, 0.755), (0.541, 0.727), (0.556, 0.709), (0.573, 0.713), (0.590, 0.709), (0.605, 0.727), (0.615, 0.755), (0.602, 0.779), (0.573, 0.792), (0.544, 0.779)]
BEARD = [(0.300, 0.440), (0.326, 0.440), (0.330, 0.520), (0.350, 0.600), (0.392, 0.668), (0.448, 0.708), (0.502, 0.716), (0.528, 0.690), (0.548, 0.664),
         (0.580, 0.662), (0.580, 0.955), (0.500, 0.945), (0.420, 0.915), (0.350, 0.860), (0.302, 0.780), (0.280, 0.700), (0.277, 0.630), (0.290, 0.560)]
MOUSTACHE = [(0.580, 0.664), (0.549, 0.664), (0.531, 0.690), (0.521, 0.735), (0.523, 0.765), (0.533, 0.752), (0.543, 0.722), (0.557, 0.705), (0.573, 0.709), (0.580, 0.709)]
CHIN = [(0.580, 0.800), (0.556, 0.800), (0.540, 0.815), (0.524, 0.780), (0.514, 0.790), (0.508, 0.830), (0.520, 0.880), (0.545, 0.905), (0.580, 0.910)]
SCALP = [(0.580, -0.05), (0.580, 0.215), (0.530, 0.217), (0.470, 0.222), (0.420, 0.224), (0.385, 0.250), (0.362, 0.295), (0.348, 0.350), (0.334, 0.395), (0.326, 0.440),
         (0.324, 0.485), (0.300, 0.485), (0.298, 0.430), (0.270, 0.395), (0.243, 0.420), (0.232, 0.500), (0.228, 0.590), (0.200, 0.690), (0.170, 0.760), (0.100, 0.800), (0.100, -0.05)]
HORSESHOE = [(0.300, 0.485), (0.324, 0.485), (0.326, 0.440), (0.330, 0.395), (0.322, 0.340), (0.300, 0.290), (0.262, 0.262), (0.215, 0.250), (0.100, 0.215), (0.100, 0.800),
             (0.170, 0.760), (0.200, 0.690), (0.228, 0.590), (0.232, 0.500), (0.243, 0.420), (0.270, 0.395), (0.298, 0.430)]      # What is left around a bald head
NOSE = [(0.580, 0.490), (0.555, 0.495), (0.545, 0.560), (0.528, 0.610), (0.530, 0.650), (0.550, 0.665), (0.580, 0.668)]
BROWS = [(0.553, 0.405), (0.525, 0.385), (0.490, 0.375), (0.455, 0.395), (0.440, 0.425), (0.470, 0.415), (0.510, 0.425), (0.548, 0.440)]
UNDER_EYES = [(0.545, 0.490), (0.525, 0.500), (0.500, 0.505), (0.470, 0.495), (0.460, 0.515), (0.490, 0.545), (0.525, 0.545), (0.548, 0.520)]
CHEEKS = [(0.520, 0.560), (0.470, 0.545), (0.410, 0.560), (0.390, 0.610), (0.430, 0.660), (0.490, 0.670), (0.520, 0.640)]
EARS = [(0.300, 0.430), (0.270, 0.400), (0.240, 0.430), (0.236, 0.540), (0.252, 0.630), (0.285, 0.630), (0.297, 0.540)]


# ---------------------------------------------------------------------------------------------------------------------
# A surface to paint on
# ---------------------------------------------------------------------------------------------------------------------

class Canvas:
    """The laid out skin of one person: where every texel lies on the body, in millimetres."""

    def __init__(self, layout, points, size=SIZE):
        self.layout, self.size = layout, size
        self.raster = layout.raster(size)
        self.covered = self.raster.covered
        self.points = points * 100
        corners = layout.corners(self.points)
        self.place = self.raster.spread(corners)
        uv = atlas.triangles(layout.uv) * size
        a, b = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
        p, q = corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]
        det = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
        det = np.where(np.abs(det) < 1e-9, 1e-9, det)[:, None]
        across, up = (p * b[:, 1:] - q * a[:, 1:]) / det, (q * a[:, :1] - p * b[:, :1]) / det

        def field(values):
            picture_ = values.astype(np.float32)[self.raster.index].reshape(size, size)
            return ndimage.gaussian_filter(picture_, 3)

        e, f, g = field((across ** 2).sum(1)), field((across * up).sum(1)), field((up ** 2).sum(1))
        self.along = np.sqrt(np.maximum(e, 1e-6))
        self.skew = f / np.maximum(e, 1e-6)
        self.over = np.sqrt(np.maximum(g - f ** 2 / np.maximum(e, 1e-6), 1e-6))
        self.triangle_area = np.linalg.norm(np.cross(p, q), axis=1) / 2
        self.corners = corners

    def normals(self, height):
        """Tangent space normals of a height in millimetres."""
        dx = ndimage.convolve1d(height, [0.5, 0, -0.5], axis=1)
        dy = ndimage.convolve1d(height, [-0.5, 0, 0.5], axis=0)
        s, t = dx / self.along, (dy - self.skew * dx) / self.over
        # Steeper than this looks like a cut.
        steep = np.sqrt(s ** 2 + t ** 2)
        calm = np.where(steep > 1e-6, np.tanh(steep / 1.1) * 1.1 / np.maximum(steep, 1e-6), 1.0)
        normal = np.stack([-s * calm, -t * calm, np.ones_like(s)], axis=-1)
        return normal / np.linalg.norm(normal, axis=-1, keepdims=True)

    def scatter(self, per_square_millimetre, rng, inside=None):
        """Random places on the skin. inside is a picture with the share of places that stay."""
        expected = self.triangle_area * per_square_millimetre
        counts = np.floor(expected + rng.random(len(expected))).astype(int)
        which = np.repeat(np.arange(len(counts)), counts)
        r, s = np.sqrt(rng.random(len(which))), rng.random(len(which))
        shares = np.stack([1 - r, r * (1 - s), r * s], axis=1)
        places = np.einsum("nk,nkc->nc", shares, self.corners[which])
        uv = np.einsum("nk,nkc->nc", shares, atlas.triangles(self.layout.uv)[which])
        if inside is not None:
            stays = rng.random(len(which)) < self.read(inside, uv)
            places, uv = places[stays], uv[stays]
        return places, uv

    def read(self, field, uv):
        rows = np.clip(((1 - uv[:, 1]) * self.size).astype(int), 0, self.size - 1)
        columns = np.clip((uv[:, 0] * self.size).astype(int), 0, self.size - 1)
        return field[rows, columns]

    def nearest(self, places, where, count=1, reach=4.0):
        """For the texels in a mask: distance to the nearest places in millimetres and their numbers."""
        rows, columns = np.nonzero(where)
        distance, index = cKDTree(places).query(self.place[rows, columns], k=count, distance_upper_bound=reach, workers=-1)
        return rows, columns, distance.astype(np.float32), index

    def dots(self, places, radius, where, reach=None):
        """Soft round dots with a radius for each, 0 to 1."""
        result = np.zeros((self.size, self.size), dtype=np.float32)
        if not len(places):
            return result
        radius = np.broadcast_to(np.asarray(radius, dtype=np.float32), (len(places),))
        rows, columns, distance, index = self.nearest(places, where, 1, reach or float(radius.max()) * 2.5)
        found = np.isfinite(distance)
        result[rows[found], columns[found]] = np.exp(-(distance[found] / radius[index[found]]) ** 2)
        return result


# ---------------------------------------------------------------------------------------------------------------------
# Colour
# ---------------------------------------------------------------------------------------------------------------------

def _to_lab(c):
    c = np.where(c > 0.04045, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]]) / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(np.maximum(xyz, 1e-9)), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def _from_lab(lab):
    y = (lab[..., 0] + 16) / 116
    f = np.stack([y + lab[..., 1] / 500, y, y - lab[..., 2] / 200], axis=-1)
    xyz = np.where(f > 0.206893, f ** 3, (f - 16 / 116) / 7.787) * np.array([0.9505, 1.0, 1.089])
    c = xyz @ np.array([[3.2406, -0.9689, 0.0557], [-1.5372, 1.8758, -0.2040], [-0.4986, 0.0415, 1.0570]])
    return np.where(c > 0.0031308, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055, 12.92 * c)


def _toned(photo, patch):
    """Brings the mean colour of the cheeks to the common tone, and most of the redness that the photographs exaggerate."""
    lab = _to_lab(photo)
    mean = (lab * patch[..., None]).sum((0, 1)) / patch.sum()
    goal = _to_lab(TONE[None])[0]
    return (lab - mean) * np.array([1.0, 0.92, 0.92]) + goal


@lru_cache(2)
def _photo(*parts):
    return np.asarray(Image.open(path(*parts)).convert("RGB")).astype(np.float32) / 255


def _sharpened(lab, amount=0.9):
    """The photographs are enlarged three times. This brings back the edges."""
    light = lab[..., 0]
    result = lab.copy()
    result[..., 0] = light + amount * (light - ndimage.gaussian_filter(light, 2.2)) + 0.35 * (light - ndimage.gaussian_filter(light, 6.0))
    return result


# ---------------------------------------------------------------------------------------------------------------------
# The head
# ---------------------------------------------------------------------------------------------------------------------

def masks(spec):
    """The areas that depend on hair and beard, 0 to 1."""
    lips = area(LIPS, 0.0022, both=False)
    beard = np.clip(area(BEARD, 0.006), 0, 1) * (1 - area(LIPS, 0.003, both=False))
    return {"lips": lips, "beard": beard, "moustache": area(MOUSTACHE, 0.0028) * (1 - lips), "chin": area(CHIN, 0.006),
            "scalp": area(SCALP, 0.007) * (0.05 + 0.95 * area(HORSESHOE, 0.02)) if spec.style == "bald" else area(SCALP, 0.007), "nose": area(NOSE, 0.008),
            "brows": area(BROWS, 0.005), "under_eyes": area(UNDER_EYES, 0.007), "cheeks": area(CHEEKS, 0.014), "ears": area(EARS, 0.012)}


def paint_head(gender, variant):
    """Colour, height in millimetres and smoothness of one head, and the areas for its hair."""
    spec = faces.HEADS[gender][variant]
    rng = np.random.default_rng(100 * (gender == "male") + variant + 7)
    layout = atlas.head(gender)
    canvas = Canvas(layout, faces.head(gender, variant))
    where = masks(spec)
    source = canvas.raster.spread(atlas.triangles(layout.source))
    part = canvas.raster.spread(atlas.triangles(np.repeat(layout.part[:, None], 4, axis=1).astype(float)))
    face, mouth = part < 0.5, np.abs(part - 1) < 0.5
    where = {name: mask * face for name, mask in where.items()}
    lab = _toned(atlas.sample(_photo(*faces.SKINS[gender][variant]), source[..., 0], source[..., 1]), where["cheeks"])
    lab = _sharpened(lab)
    # Shadows in the photographs lose their colour. Living skin stays warm.
    for channel, least in ((1, 9.0), (2, 11.0)):
        value = lab[..., channel]
        lab[..., channel] = np.where(face, least + 3.0 * np.logaddexp(0, (value - least) / 3.0), value)
    light = lab[..., 0].copy()
    old = float(np.clip((spec.years - 32) / 32, 0, 1))
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    across = 1 - (ys + 0.5) / SIZE

    # Wrinkles: what is darker than its surroundings in the photograph lies deeper.
    calm = (1 - where["scalp"]) * (1 - where["lips"] * 0.7) * (1 - where["brows"] * 0.6) * face
    fine = ndimage.gaussian_filter(light, 1.6) - ndimage.gaussian_filter(light, 7.0)
    broad = ndimage.gaussian_filter(light, 4.0) - ndimage.gaussian_filter(light, 18.0)
    height = np.clip(fine, -5, 3) * (0.016 + 0.020 * old) * calm + np.clip(broad, -7, 4) * (0.014 + 0.040 * old) * calm

    # Pores, larger on the nose and beside it, and the fine net of lines between them.
    size = 0.55 + 0.75 * where["nose"] + 0.45 * where["cheeks"] - 0.25 * where["under_eyes"]
    places, uv = canvas.scatter(0.55, rng, np.clip(face * (1 - where["lips"]) * (0.45 + 0.4 * size), 0, 1))
    strength = canvas.read(size, uv) * rng.uniform(0.6, 1.25, len(uv))
    rows, columns, distance, index = canvas.nearest(places, face, 1, 1.2)
    found = np.isfinite(distance)
    pores = np.zeros((SIZE, SIZE), dtype=np.float32)
    s = strength[index[found]]
    pores[rows[found], columns[found]] = s * np.exp(-(distance[found] / (0.17 + 0.09 * s)) ** 2)
    net, _ = canvas.scatter(2.4, rng, face * 0.95 + 0.05)
    rows, columns, distance, index = canvas.nearest(net, canvas.covered, 2, 4.0)
    lines = np.zeros((SIZE, SIZE), dtype=np.float32)
    distance = np.minimum(distance, 4.0)
    lines[rows, columns] = np.clip((distance[:, 1] - distance[:, 0]) / 0.28, 0, 1)
    height += -0.085 * pores * (1 - where["lips"]) + 0.016 * lines * (1 - 0.5 * where["lips"])

    # Creases of the lips run from the skin to the mouth.
    wave = spectral(SIZE, rng, 30, 170, 0.6, (0.12, 1.0))
    height += where["lips"] * (-0.07 * np.clip(wave, 0.1, 2.2))
    uneven = spectral(SIZE, rng, 3, 26, 1.2)

    # Colour.
    red = where["cheeks"] * 1.6 + where["nose"] * 2.2 + where["ears"] * 2.0
    lab[..., 1] += red * 0.55 + uneven * 0.55 - pores * 0.4
    lab[..., 0] += -2.6 * pores + 0.9 * lines - 0.4 + uneven * 0.5
    lab[..., 2] += spectral(SIZE, rng, 4, 40, 1.2) * 0.45
    # The library paints a line of lashes. Ours are real.
    painted = np.clip((52 - light) / 30, 0, 1) * (1 - where["ears"]) * (1 - where["nose"]) * (xs / SIZE < 0.55) * (xs / SIZE > 0.38) * face
    lab[..., 0] += painted * (16 if gender == "male" else 9)
    # Lips: closer to the skin on men.
    lips = where["lips"]
    goal = np.array([56.0, 19.0, 15.0]) if gender == "male" else np.array([54.0, 25.0, 15.0])
    share = lips * (0.62 if gender == "male" else 0.5)
    lab = lab * (1 - share[..., None]) + (goal + np.stack([(light - light[lips > 0.5].mean()) * 0.7, uneven, uneven * 0.5], axis=-1)) * share[..., None]
    lab[..., 0] -= lips * np.clip(wave, 0, 2) * 1.1

    # Marks: a few moles, and spots of age.
    for count, low, high, dark, alpha in ((int(rng.integers(3, 8)), 0.45, 1.3, 26, 0.75), (int(26 * old), 1.6, 4.2, 9, 0.5), (int(60 * (1 - old)), 0.3, 0.6, 7, 0.5)):
        if count:
            spots, uv = canvas.scatter(0.02, rng, face * (1 - where["scalp"]) * (1 - lips))
            chosen = rng.choice(len(spots), min(count, len(spots)), replace=False)
            dots = canvas.dots(spots[chosen], rng.uniform(low, high, len(chosen)), face)
            lab += dots[..., None] * alpha * np.array([-dark, dark * 0.12, dark * 0.2])

    # Stubble and the roots of the hair: every hair is a dark dot, and the skin between them looks grey.
    grey = float(np.clip((spec.years - 45) / 22, 0, 1))
    tone = np.array([24.0, 4.0, 7.0]) * (1 - grey) + np.array([58.0, 2.0, 4.0]) * grey
    ragged = spectral(SIZE, rng, 14, 90, 0.8)
    roots = np.zeros((SIZE, SIZE), dtype=np.float32)
    layers = [(where["scalp"], 1.45, 0.17, spec.scalp)]
    if gender == "male":
        layers.append((where["beard"], 0.95, 0.15, spec.shadow))
    for mask, density, radius, amount in layers:
        if amount <= 0:
            continue
        # Hair thins out towards an uneven border.
        mask = face * np.minimum(smooth(ndimage.gaussian_filter(mask, 0.006 * SIZE) + 0.13 * ragged * mask * (1.15 - mask) * 4, 0.12, 0.95), 1.6 * mask + 0.05)
        places, uv = canvas.scatter(density, rng, mask)
        dots = canvas.dots(places, rng.uniform(0.75, 1.3, len(places)) * radius, mask > 0.02)
        share = np.clip(dots * 0.75 + 0.30 * mask, 0, 1) * amount * np.clip(mask * 1.2, 0, 1)
        lab = lab * (1 - share[..., None]) + tone * share[..., None]
        height += dots * 0.02 * amount
        roots = np.maximum(roots, share)

    # The inside of the mouth is dark and wet.
    lab[mouth] = lab[mouth] * np.array([0.5, 0.8, 0.8])

    gloss = 0.50 + 0.10 * where["nose"] - 0.05 * where["cheeks"] + 0.16 * lips - 0.10 * where["ears"] - 0.06 * where["under_eyes"]
    down = xs / SIZE
    gloss += 0.07 * np.exp(-((across - MIDDLE) / 0.07) ** 2) * smooth(down, 0.20, 0.27) * (1 - smooth(down, 0.33, 0.43))
    gloss += -0.16 * pores - 0.10 * roots + uneven * 0.018 + 0.03 * lines - 0.04 * (~face)
    gloss = np.where(mouth, 0.86, gloss)
    height = np.where(mouth, 0, height) * (1 - 0.55 * area(SCALP, 0.01) * face)
    return canvas, np.clip(_from_lab(lab), 0, 1), height, np.clip(gloss, 0.05, 0.95), where


def occlusion(layout, points, extras=(), size=1024, samples=48, distance=0.06):
    """How much of the surroundings each texel sees. extras are objects that throw shade, such as the eyes."""
    name = "occlusion"
    mesh = bpy.data.meshes.new(name)
    used, index = np.unique(layout.faces, return_inverse=True)
    index = index.reshape(-1, 4)
    # A triangle is a quad that names its last corner twice.
    solid = np.ones(index.shape, dtype=bool)
    solid[:, 3] = index[:, 3] != index[:, 2]
    mesh.from_pydata(human.metres(points[used]).tolist(), [], [face[keep].tolist() for face, keep in zip(index, solid)])
    mesh.uv_layers.new().uv.foreach_set("vector", layout.uv[solid].reshape(-1).astype(np.float32))
    mesh.shade_smooth()
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = material.node_tree.nodes.new("ShaderNodeTexImage")
    material.node_tree.nodes.active = node
    node.image = image = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    mesh.materials.append(material)
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    scene = cycles(64, 64, samples)
    scene.world = scene.world or bpy.data.worlds.new("world")
    scene.world.light_settings.distance = distance
    scene.render.bake.use_selected_to_active = False
    scene.render.bake.margin = 8
    bpy.context.view_layer.update()
    for other in bpy.context.view_layer.objects:
        other.select_set(False)
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.bake(type="AO")
    data = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    result = data.reshape(size, size, 4)[::-1, :, 0].astype(float)
    bpy.data.images.remove(image)
    drop(thing)
    bpy.data.materials.remove(material)
    for extra in extras:
        drop(extra)
    return np.clip(ndimage.gaussian_filter(result, 0.8), 0, 1)


def write_head(gender, variant):
    canvas, base, height, gloss, where = paint_head(gender, variant)
    shade = occlusion(canvas.layout, faces.head(gender, variant))
    half = gloss.reshape(SIZE // 2, 2, SIZE // 2, 2).mean((1, 3))
    folder = paths.folder("Textures", "People")
    name = f"Head_{gender.title()}_{variant}"
    picture(folder / f"{name}_Base.jpg", base, 93)
    picture(folder / f"{name}_Normal.jpg", canvas.normals(height) * 0.5 + 0.5, 94)
    picture(folder / f"{name}_Mask.png", mask_map(0.0, shade, half))
    return name


# ---------------------------------------------------------------------------------------------------------------------
# The hands
# ---------------------------------------------------------------------------------------------------------------------

FINGERS = ("thumb", "index", "middle", "ring", "pinky")


def write_hands(gender, size=1024):
    """One picture for both hands, in the common tone. Nails are found from the last bone of each finger."""
    rng = np.random.default_rng(55 + (gender == "male"))
    layout = atlas.hands(gender)
    half = len(layout.faces) // 2
    left = atlas.Layout(layout.faces[:half], layout.source[:half], layout.uv[:half], layout.part[:half])
    points = faces.body(gender)
    canvas = Canvas(left, points, size)
    source = canvas.raster.spread(atlas.triangles(left.source))
    lab = _to_lab(atlas.sample(_photo(*faces.SKINS[gender][1 if gender == "male" else 0]), source[..., 0], source[..., 1]))
    covered = canvas.covered
    lab = (lab - lab[covered].mean(0)) * np.array([0.9, 0.8, 0.8]) + _to_lab(TONE[None])[0] + np.array([-1.5, 1.5, 0.5])
    lab = _sharpened(lab, 1.1)
    light = lab[..., 0]
    fine = ndimage.gaussian_filter(light, 1.0) - ndimage.gaussian_filter(light, 5.0)
    height = np.clip(fine, -6, 4) * 0.030

    # The normals of the body tell the back of the hand from the palm.
    place = canvas.place
    joints = human.joints(points)
    normals = np.zeros_like(points)
    corners = points[atlas.triangles(human.base().faces("body")[0])]
    cross = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    for i in range(3):
        np.add.at(normals, atlas.triangles(human.base().faces("body")[0])[:, i], cross)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    normal = canvas.raster.spread(left.corners(normals))
    knuckles, wrist = np.array([joints[f"{f}_01_l"][0] for f in ("index", "pinky")]), joints["hand_l"][0]
    back = np.cross(knuckles[0] - wrist, knuckles[1] - wrist)
    back /= np.linalg.norm(back)
    nails = np.zeros((size, size), dtype=np.float32)
    lunula = np.zeros_like(nails)
    for finger in FINGERS:
        a, b = (joints[f"{finger}_03_l"][i] * 100 for i in (0, 1))
        way = b - a
        length = np.linalg.norm(way)
        way /= length
        before = joints[f"{finger}_02_l"][0] * 100
        # The nail faces away from the side to which the finger bends.
        bend = np.cross(way, np.cross((a - before) / np.linalg.norm(a - before), way))
        up = -bend / np.linalg.norm(bend) if np.linalg.norm(bend) > 0.05 and finger != "thumb" else back
        up = up - way * (up @ way)
        up /= np.linalg.norm(up)
        if up @ back < 0:
            up = -up
        side = np.cross(way, up)
        offset = place - a
        s, h, w = (offset @ way) / length, offset @ up, offset @ side
        wide = {"thumb": 6.6, "index": 5.0, "middle": 5.3, "ring": 5.0, "pinky": 4.1}[finger] * (1.0 if gender == "male" else 0.88)
        near = (np.abs(w) < wide * 1.5) & (h > 0.5) & (s > 0.2) & (s < 1.4)
        shape = np.maximum(np.abs(w) / wide, np.abs((s - 0.76) / 0.36)) ** 1.0
        round_ = (np.abs(w / wide) ** 3.2 + np.abs((s - 0.76) / 0.36) ** 3.2) ** (1 / 3.2)
        nails = np.maximum(nails, near * smooth(-round_, -1.04, -0.92) * smooth(normal @ up, 0.15, 0.4))
        lunula = np.maximum(lunula, near * smooth(-np.hypot(w / wide / 0.75, (s - 0.40) / 0.17), -1.0, -0.7) * (shape < 1))
    rim = np.clip(ndimage.gaussian_filter(nails, 1.6) * (1 - nails) * 4, 0, 1)

    # Pores, a net of lines, veins on the back.
    net, _ = canvas.scatter(1.5, rng)
    rows, columns, distance, _ = canvas.nearest(net, covered, 2, 4.0)
    lines = np.zeros((size, size), dtype=np.float32)
    distance = np.minimum(distance, 4.0)
    lines[rows, columns] = np.clip((distance[:, 1] - distance[:, 0]) / 0.30, 0, 1)
    uneven = spectral(size, rng, 3, 24, 1.2)
    plain = 1 - nails
    height = (height + 0.022 * lines) * plain + 0.16 * smooth(nails, 0.2, 0.9) - 0.10 * rim
    lab[..., 0] += (0.7 * lines + 0.8 * uneven) * plain
    lab[..., 1] += 0.8 * uneven
    # Knuckles and finger tips are redder.
    red = np.zeros_like(nails)
    for finger in FINGERS:
        for joint, amount in ((1, 1.0), (2, 0.8), (3, 0.6)):
            centre = joints[f"{finger}_0{joint}_l"][0] * 100
            red = np.maximum(red, amount * np.exp(-(((place - centre) ** 2).sum(-1)) / (2 * 8.5 ** 2)))
        tip = joints[f"{finger}_03_l"][1] * 100
        red = np.maximum(red, 0.7 * np.exp(-(((place - tip) ** 2).sum(-1)) / (2 * 8.0 ** 2)))
    lab += (red * plain)[..., None] * np.array([-1.6, 3.4, 1.6])
    nail = np.array([72.0, 15.0, 12.0]) + lunula[..., None] * np.array([7.0, -5.0, -2.0]) + uneven[..., None] * np.array([0.8, 0.4, 0.2])
    lab = lab * (1 - nails[..., None]) + nail * nails[..., None]
    lab[..., 0] -= 7 * rim
    gloss = np.clip(0.42 + 0.22 * nails - 0.05 * red + 0.02 * uneven, 0.05, 0.95)
    shade = occlusion(left, points, size=size // 2, distance=0.03)
    folder = paths.folder("Textures", "People")
    name = f"Hands_{gender.title()}"
    picture(folder / f"{name}_Base.jpg", np.clip(_from_lab(lab), 0, 1), 92)
    picture(folder / f"{name}_Normal.jpg", canvas.normals(height) * 0.5 + 0.5, 93)
    picture(folder / f"{name}_Mask.png", mask_map(0.0, shade, gloss.reshape(size // 2, 2, size // 2, 2).mean((1, 3))))
    return name
