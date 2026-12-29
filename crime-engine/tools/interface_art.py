"""Draws every picture of the interface that is not a render: panels, icons, the city map and the board.

    pip install skia-python numpy scipy
    python tools/interface_art.py unity/Assets/CrimeEngine/UI/Sprites

Sizes and 9-slice borders are read back by the Unity project builder from sprites.json.
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
import skia
from scipy.spatial import cKDTree

WHITE = skia.ColorWHITE


def canvas(width, height):
    surface = skia.Surface(width, height)
    surface.getCanvas().clear(skia.ColorTRANSPARENT)
    return surface


def fill(color=WHITE, alpha=1.0, blur=0.0):
    paint = skia.Paint(AntiAlias=True, Color=color)
    paint.setAlphaf(alpha)
    if blur:
        paint.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
    return paint


def stroke(width, color=WHITE, alpha=1.0):
    paint = fill(color, alpha)
    paint.setStyle(skia.Paint.kStroke_Style)
    paint.setStrokeWidth(width)
    paint.setStrokeCap(skia.Paint.kRound_Cap)
    paint.setStrokeJoin(skia.Paint.kRound_Join)
    return paint


def from_array(rgba):
    data = np.ascontiguousarray(np.clip(rgba, 0, 255).astype(np.uint8))
    return skia.Image.fromarray(data, colorType=skia.kRGBA_8888_ColorType)


# ---------------------------------------------------------------------------------------------------------------------
# Panels
# ---------------------------------------------------------------------------------------------------------------------

def panel():
    surface = canvas(48, 48)
    surface.getCanvas().drawRoundRect(skia.Rect(0, 0, 48, 48), 9, 9, fill())
    return surface


def frame():
    surface = canvas(64, 64)
    surface.getCanvas().drawRoundRect(skia.Rect(4, 4, 60, 60), 8, 8, stroke(4))
    return surface


def sheet(radius, shadow):
    """A white card with a soft shadow that stays inside the picture."""
    size = 96
    surface = canvas(size, size)
    c = surface.getCanvas()
    rect = skia.Rect(shadow, shadow * 0.6, size - shadow, size - shadow * 1.4)
    c.drawRoundRect(rect.makeOffset(0, shadow * 0.45), radius, radius, fill(skia.ColorBLACK, 0.5, shadow * 0.42))
    c.drawRoundRect(rect, radius, radius, fill())
    return surface


def viewfinder():
    surface = canvas(128, 128)
    c = surface.getCanvas()
    for x in (4, 124):
        for y in (4, 124):
            path = skia.Path()
            path.moveTo(x, y + (34 if y < 64 else -34))
            path.lineTo(x, y)
            path.lineTo(x + (34 if x < 64 else -34), y)
            c.drawPath(path, stroke(4))
    return surface


def dot():
    surface = canvas(64, 64)
    surface.getCanvas().drawCircle(32, 32, 30, fill())
    return surface


def ring():
    surface = canvas(128, 128)
    surface.getCanvas().drawCircle(64, 64, 57, stroke(7))
    return surface


def pin():
    surface = canvas(96, 96)
    c = surface.getCanvas()
    c.drawCircle(54, 60, 27, fill(skia.ColorBLACK, 0.5, 6))
    shader = skia.GradientShader.MakeRadial(
        skia.Point(37, 33), 42, [0xFFFF8A76, 0xFFC9251C, 0xFF7A100C], [0.0, 0.45, 1.0])
    c.drawCircle(46, 44, 28, skia.Paint(AntiAlias=True, Shader=shader))
    c.drawOval(skia.Rect(30, 22, 48, 34), fill(WHITE, 0.55, 3))
    return surface


def fade(horizontal):
    ramp = np.linspace(0, 1, 256) ** 1.5
    if horizontal:
        alpha = np.tile(ramp, (8, 1))
    else:
        alpha = np.tile(ramp[:, None], (1, 8))
    rgba = np.full(alpha.shape + (4,), 255.0)
    rgba[..., 3] = alpha * 255
    return from_array(rgba)


# ---------------------------------------------------------------------------------------------------------------------
# Icons on a grid of 96
# ---------------------------------------------------------------------------------------------------------------------

class Icon:
    def __init__(self):
        self.surface = canvas(192, 192)
        self.c = self.surface.getCanvas()
        self.c.scale(2, 2)
        self.pen = stroke(5)

    def line(self, *points, closed=False, paint=None):
        path = skia.Path()
        path.moveTo(*points[0])
        for point in points[1:]:
            path.lineTo(*point)
        if closed:
            path.close()
        self.c.drawPath(path, paint or self.pen)
        return self

    def rect(self, x, y, w, h, radius=3, paint=None):
        self.c.drawRoundRect(skia.Rect(x, y, x + w, y + h), radius, radius, paint or self.pen)
        return self

    def solid(self, x, y, w, h, radius=1.5):
        return self.rect(x, y, w, h, radius, fill())

    def circle(self, x, y, r, paint=None):
        self.c.drawCircle(x, y, r, paint or self.pen)
        return self

    def curve(self, start, *cubics):
        path = skia.Path()
        path.moveTo(*start)
        for a in cubics:
            path.cubicTo(*a)
        self.c.drawPath(path, self.pen)
        return self


def place_villa():
    i = Icon().line((10, 42), (48, 16), (86, 42)).line((16, 42), (16, 80), (80, 80), (80, 42))
    for x in (30, 48, 66):
        i.line((x, 50), (x, 80))
    return i.line((14, 46), (82, 46))


def place_apartment():
    i = Icon().rect(22, 12, 52, 72)
    for y in (24, 40, 56):
        for x in (33, 54):
            i.solid(x, y, 9, 9)
    return i.solid(43, 70, 10, 14)


def place_jewelry():
    return (Icon().line((26, 20), (70, 20), (86, 40), (48, 82), (10, 40), closed=True)
            .line((10, 40), (86, 40)).line((36, 40), (48, 82), (60, 40), (48, 20), (36, 40)))


def place_warehouse():
    i = Icon().line((10, 82), (10, 36), (48, 16), (86, 36), (86, 82), closed=True).line((26, 82), (26, 48), (70, 48), (70, 82))
    for y in (58, 69):
        i.line((26, y), (70, y))
    return i


def place_office():
    i = Icon().line((30, 84), (30, 10), (66, 22), (66, 84)).line((14, 84), (82, 84))
    for y in (30, 44, 58):
        i.line((40, y), (56, y + 3))
    return i.solid(43, 70, 10, 14)


def place_home():
    return (Icon().line((12, 46), (48, 14), (84, 46)).line((20, 42), (20, 82), (76, 82), (76, 42))
            .line((40, 82), (40, 58), (56, 58), (56, 82)))


def place_storage():
    return Icon().rect(20, 42, 56, 42, 5).curve((32, 42), (32, 4, 64, 4, 64, 42)).circle(48, 60, 5, fill()).line((48, 62), (48, 71))


def place_headquarters():
    i = Icon().curve((48, 10), (58, 18, 70, 20, 80, 20), (82, 52, 72, 74, 48, 86), (24, 74, 14, 52, 16, 20), (26, 20, 38, 18, 48, 10))
    star = []
    for k in range(10):
        r = 17 if k % 2 == 0 else 7.2
        a = -math.pi / 2 + k * math.pi / 5
        star.append((48 + r * math.cos(a), 46 + r * math.sin(a)))
    return i.line(*star, closed=True, paint=fill())


def place_interview():
    return (Icon().line((12, 16), (62, 16), (62, 48), (34, 48), (22, 60), (22, 48), (12, 48), closed=True)
            .line((72, 34), (86, 34), (86, 66), (76, 66), (76, 78), (64, 66), (42, 66), (42, 58)))


def place_laboratory():
    return (Icon().line((36, 12), (60, 12)).line((41, 12), (41, 38), (16, 80), (80, 80), (55, 38), (55, 12))
            .line((29, 58), (67, 58)).circle(42, 69, 3.4, fill()).circle(55, 66, 2.6, fill()))


def place_prosecutor():
    i = Icon().line((48, 12), (48, 82)).line((30, 82), (66, 82)).line((16, 26), (80, 26))
    for x in (20, 76):
        i.line((x - 12, 54), (x, 26), (x + 12, 54)).curve((x - 12, 54), (x - 10, 68, x + 10, 68, x + 12, 54))
    return i


def tool_flashlight():
    i = Icon().line((12, 62), (44, 40), (58, 58), (26, 82), closed=True).line((44, 40), (48, 24), (72, 54), (58, 58))
    for a, b in (((62, 22), (70, 12)), ((74, 32), (86, 26)), ((78, 46), (90, 46))):
        i.line(a, b)
    return i


def tool_uv():
    i = Icon().rect(14, 14, 68, 24, 8).line((26, 26), (70, 26))
    for x in (24, 40, 56, 72):
        i.curve((x, 50), (x - 8, 58, x + 8, 66, x, 74), (x - 4, 78, x - 2, 82, x, 84))
    return i


def tool_magnifier():
    return Icon().circle(40, 40, 25).line((59, 59), (82, 82), paint=stroke(10)).curve((25, 40), (25, 30, 32, 25, 40, 25))


def tool_brush():
    i = Icon().line((82, 12), (54, 42), paint=stroke(8)).line((46, 34), (62, 50), (54, 58), (38, 42), closed=True)
    for a, b in (((40, 46), (14, 62)), ((46, 50), (20, 78)), ((50, 56), (36, 84))):
        i.line(a, b)
    return i.curve((14, 62), (16, 72, 24, 82, 36, 84))


def tool_bag():
    return (Icon().line((20, 14), (76, 14), (76, 84), (20, 84), closed=True).line((20, 26), (76, 26))
            .rect(32, 40, 32, 22, 2).line((38, 48), (58, 48), paint=stroke(3)).line((38, 55), (52, 55), paint=stroke(3)))


def tool_camera():
    return (Icon().line((10, 28), (30, 28), (36, 16), (60, 16), (66, 28), (86, 28), (86, 78), (10, 78), closed=True)
            .circle(48, 52, 16).circle(48, 52, 6, fill()).solid(72, 35, 7, 6))


# ---------------------------------------------------------------------------------------------------------------------
# Surfaces
# ---------------------------------------------------------------------------------------------------------------------

def tileable_noise(size, cells, rng):
    """Smooth value noise that repeats at the edges."""
    grid = rng.random((cells, cells))
    t = np.arange(size) * cells / size
    i = t.astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    a = grid[np.ix_(i, i)]
    b = grid[np.ix_(i, (i + 1) % cells)]
    c = grid[np.ix_((i + 1) % cells, i)]
    d = grid[np.ix_((i + 1) % cells, (i + 1) % cells)]
    fx = f[None, :]
    fy = f[:, None]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def board_wall():
    """Dark cork: pressed granules of slightly different browns, with small dark gaps between them."""
    size = 1024
    rng = np.random.default_rng(7)
    points = rng.random((9000, 2)) * size
    grain = rng.random(len(points))
    ys, xs = np.mgrid[0:size, 0:size]
    pixels = np.stack([xs.ravel(), ys.ravel()], axis=1)
    distance, index = cKDTree(points, boxsize=size).query(pixels, k=2)
    gap = np.clip((distance[:, 1] - distance[:, 0]) / 2.6, 0, 1).reshape(size, size)
    shade = grain[index[:, 0]].reshape(size, size)
    broad = tileable_noise(size, 6, rng) * 0.6 + tileable_noise(size, 19, rng) * 0.4
    fine = tileable_noise(size, 256, rng) - 0.5
    tone = 0.80 + 0.20 * shade + 0.14 * (broad - 0.5) + 0.10 * fine
    tone *= 0.82 + 0.18 * gap
    dark = shade > 0.965
    tone = np.where(dark, tone * 0.72, tone)
    rgba = np.empty((size, size, 4))
    for k, value in enumerate((104, 78, 54)):
        rgba[..., k] = value * tone
    rgba[..., 3] = 255
    return from_array(rgba)


def city_map():
    """A city by a bay: roads that bend a little, blocks between them, a park and the water."""
    width, height = 1600, 1290
    surface = canvas(width, height)
    c = surface.getCanvas()
    c.clear(0xFF161B22)
    rng = np.random.default_rng(21)

    def bend(x, y):
        return (x + 34 * math.sin(y / 260 + 0.6) + 14 * math.sin(y / 97), y + 40 * math.sin(x / 330 + 1.7) + 12 * math.sin(x / 120))

    columns = [-60]
    while columns[-1] < width + 120:
        columns.append(columns[-1] + rng.integers(54, 118))
    rows = [-60]
    while rows[-1] < height + 120:
        rows.append(rows[-1] + rng.integers(46, 96))

    for a, b in zip(columns, columns[1:]):
        for top, bottom in zip(rows, rows[1:]):
            gap = 7
            corners = [bend(a + gap, top + gap), bend(b - gap, top + gap), bend(b - gap, bottom - gap), bend(a + gap, bottom - gap)]
            path = skia.Path()
            path.addPoly([skia.Point(*p) for p in corners], True)
            is_park = (a - 1120) ** 2 + ((top - 880) * 1.4) ** 2 < 150 ** 2
            shade = int(rng.integers(30, 44))
            color = skia.Color(26, 46, 38) if is_park else skia.Color(shade, shade + 6, shade + 16)
            c.drawPath(path, fill(color))
            if not is_park and rng.random() < 0.75:
                for _ in range(int(rng.integers(1, 4))):
                    x = rng.uniform(a + 14, max(a + 15, b - 34))
                    y = rng.uniform(top + 12, max(top + 13, bottom - 30))
                    p = bend(x, y)
                    c.drawRect(skia.Rect(p[0], p[1], p[0] + rng.uniform(10, 26), p[1] + rng.uniform(8, 20)),
                               fill(skia.Color(shade + 14, shade + 20, shade + 32)))

    def road(points, thickness, color):
        path = skia.Path()
        path.moveTo(*bend(*points[0]))
        for k in range(1, len(points)):
            x0, y0 = points[k - 1]
            x1, y1 = points[k]
            for s in range(1, 25):
                path.lineTo(*bend(x0 + (x1 - x0) * s / 24, y0 + (y1 - y0) * s / 24))
        c.drawPath(path, stroke(thickness + 6, skia.Color(16, 20, 26)))
        c.drawPath(path, stroke(thickness, color))

    main = skia.Color(94, 84, 62)
    small = skia.Color(62, 70, 84)
    for x in columns[3::4]:
        road([(x, -80), (x, height + 80)], 5, small)
    for y in rows[2::4]:
        road([(-80, y), (width + 80, y)], 5, small)
    road([(-80, 690), (520, 560), (980, 640), (width + 80, 420)], 13, main)
    road([(420, -80), (700, 420), (760, 800), (640, height + 80)], 13, main)
    road([(width + 80, 980), (1080, 760), (700, 700), (220, 980), (-80, 1010)], 9, main)

    bay = skia.Path()
    bay.moveTo(width + 10, 760)
    bay.cubicTo(1450, 820, 1420, 930, 1330, 1010)
    bay.cubicTo(1210, 1110, 1010, 1090, 860, 1160)
    bay.cubicTo(730, 1210, 560, 1190, 470, height + 10)
    bay.lineTo(width + 10, height + 10)
    bay.close()
    c.drawPath(bay, stroke(26, skia.Color(44, 52, 60)))
    c.drawPath(bay, fill(skia.Color(17, 34, 50)))
    c.save()
    c.clipPath(bay, skia.ClipOp.kIntersect, True)
    for k in range(1, 6):
        c.drawPath(bay, stroke(26 + k * 36, skia.Color(60, 104, 136), 0.05))
    c.restore()

    edge = skia.GradientShader.MakeRadial(
        skia.Point(width / 2, height / 2), width * 0.62, [0x00000000, 0x00000000, 0xB0000000], [0.0, 0.55, 1.0])
    c.drawRect(skia.Rect(0, 0, width, height), skia.Paint(Shader=edge))
    return surface


SPRITES = {
    "panel": (panel, 16),
    "frame": (frame, 18),
    "paper": (lambda: sheet(3, 10), 26),
    "photo": (lambda: sheet(2, 7), 20),
    "note": (lambda: sheet(1.5, 8), 22),
    "viewfinder": (viewfinder, 44),
    "dot": (dot, 0),
    "ring": (ring, 0),
    "pin": (pin, 0),
    "fade_right": (lambda: fade(True), 0),
    "fade_bottom": (lambda: fade(False), 0),
    "board_wall": (board_wall, 0),
    "city_map": (city_map, 0),
    "place_VillaStudy": (place_villa, 0),
    "place_Apartment": (place_apartment, 0),
    "place_JewelryStore": (place_jewelry, 0),
    "place_Warehouse": (place_warehouse, 0),
    "place_CorporateOffice": (place_office, 0),
    "place_SuspectResidence": (place_home, 0),
    "place_StorageUnit": (place_storage, 0),
    "place_Headquarters": (place_headquarters, 0),
    "place_InterrogationRoom": (place_interview, 0),
    "place_ForensicsLab": (place_laboratory, 0),
    "place_ProsecutorOffice": (place_prosecutor, 0),
    "tool_Flashlight": (tool_flashlight, 0),
    "tool_UvLight": (tool_uv, 0),
    "tool_Magnifier": (tool_magnifier, 0),
    "tool_FingerprintPowder": (tool_brush, 0),
    "tool_EvidenceBag": (tool_bag, 0),
    "tool_Camera": (tool_camera, 0),
}


def main():
    target = Path(sys.argv[1])
    target.mkdir(parents=True, exist_ok=True)
    borders = {}
    for name, (draw, border) in SPRITES.items():
        result = draw()
        if isinstance(result, Icon):
            result = result.surface
        image = result if isinstance(result, skia.Image) else result.makeImageSnapshot()
        image.save(str(target / f"{name}.png"), skia.kPNG)
        if border:
            borders[name] = border
    (target / "sprites.json").write_text(json.dumps({"borders": borders}, indent=2) + "\n", encoding="utf-8")
    print(f"{len(SPRITES)} pictures written to {target}")


if __name__ == "__main__":
    main()
