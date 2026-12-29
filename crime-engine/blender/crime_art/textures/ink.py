"""Draws pictures with Arabic text. HarfBuzz joins the letters, Skia puts them on the paper."""

import math
import random
import re

import numpy as np
import skia
import uharfbuzz as hb

from .. import paths

FONT_FILES = {
    "plain": paths.FONTS / "IBMPlexSansArabic-Regular.ttf",
    "bold": paths.FONTS / "IBMPlexSansArabic-SemiBold.ttf",
    "book": paths.FONTS / "NotoNaskhArabic-Regular.ttf",
    "hand": paths.ROOT / "blender" / "fonts" / "ArefRuqaa-Regular.ttf",
}

_loaded = {}

# Letters of the Arabic script run to the left. Digits and Latin letters run to the right, also inside Arabic text.
_LEFTWARD = re.compile(r"[\u0600-\u065f\u066d-\u06ef\u06fa-\u06ff\ufb50-\ufeff]")
_RIGHTWARD = re.compile(r"[0-9A-Za-z\u0660-\u066c\u06f0-\u06f9]")


def _font(name):
    if name not in _loaded:
        data = FONT_FILES[name].read_bytes()
        face = hb.Face(data)
        _loaded[name] = (hb.Font(face), face.upem, skia.Typeface.MakeFromData(skia.Data.MakeWithCopy(data)))
    return _loaded[name]


def _runs(text):
    """Splits a line into pieces of one direction, in the order in which they stand on the paper."""
    kinds = []
    for char in text:
        kinds.append("L" if _RIGHTWARD.match(char) else "R" if _LEFTWARD.match(char) else None)
    is_arabic = "R" in kinds or "L" not in kinds
    base = "R" if is_arabic else "L"
    count = len(text)
    for i in range(count):
        if kinds[i] is None:
            before = next((k for k in reversed(kinds[:i]) if k), base)
            after = next((k for k in kinds[i + 1:] if k), base)
            kinds[i] = before if before == after else base
    pieces = []
    for char, kind in zip(text, kinds):
        if pieces and pieces[-1][1] == kind:
            pieces[-1][0] += char
        else:
            pieces.append([char, kind])
    return pieces[::-1] if is_arabic else pieces


def color(value, alpha=1.0):
    return skia.Color4f(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, alpha)


class Ink:
    """A picture in pixels. x runs to the right and y down."""

    def __init__(self, width, height, background=None):
        self.width, self.height = width, height
        self.surface = skia.Surface(width, height)
        self.canvas = self.surface.getCanvas()
        self.canvas.clear(skia.ColorTRANSPARENT if background is None else color(background))
        self.random = random.Random(width * 7919 + height)

    # -- text ---------------------------------------------------------------------------------------------------------

    def _shape(self, text, size, font):
        shaper, upem, typeface = _font(font)
        scale = size / upem
        pieces, x = [], 0.0
        for piece, direction in _runs(text):
            buffer = hb.Buffer()
            buffer.add_str(piece)
            buffer.guess_segment_properties()
            buffer.direction = "rtl" if direction == "R" else "ltr"
            hb.shape(shaper, buffer)
            glyphs, places = [], []
            for info, place in zip(buffer.glyph_infos, buffer.glyph_positions):
                glyphs.append(info.codepoint)
                places.append(skia.Point(x + place.x_offset * scale, -place.y_offset * scale))
                x += place.x_advance * scale
            pieces.append((glyphs, places))
        return pieces, x, typeface

    def measure(self, text, size, font="plain"):
        return self._shape(text, size, font)[1]

    def text(self, text, x, y, size, font="plain", ink=0x1C1B1A, align="right", alpha=1.0, width=None, turn=0.0, outline=0.0):
        """Writes a line whose baseline is y. x is the right end, the left end or the middle of the line."""
        pieces, length, typeface = self._shape(text, size, font)
        if width is not None and length > width:
            return self.text(text, x, y, size * width / length, font, ink, align, alpha, None, turn, outline)
        face = skia.Font(typeface, size)
        face.setEdging(skia.Font.Edging.kAntiAlias)
        paint = skia.Paint(AntiAlias=True)
        paint.setColor4f(color(ink, alpha))
        if outline:
            paint.setStyle(skia.Paint.kStrokeAndFill_Style)
            paint.setStrokeWidth(outline)
        left = x - length if align == "right" else x - length / 2 if align == "center" else x
        self.canvas.save()
        self.canvas.rotate(turn, x, y)
        for glyphs, places in pieces:
            if glyphs:
                builder = skia.TextBlobBuilder()
                builder.allocRunPos(face, glyphs, places)
                self.canvas.drawTextBlob(builder.make(), left, y, paint)
        self.canvas.restore()
        return length

    def paragraph(self, text, right, y, size, width, leading=1.75, font="book", ink=0x26241F, alpha=0.92, limit=None):
        """Fills lines from the right. Returns the baseline below the last one."""
        line, lines = "", []
        for word in text.split():
            longer = (line + " " + word).strip()
            if self.measure(longer, size, font) > width and line:
                lines.append(line)
                line = word
            else:
                line = longer
        lines.append(line)
        for line in lines[:limit]:
            self.text(line, right, y, size, font, ink, alpha=alpha)
            y += size * leading
        return y

    def handwriting(self, text, x, y, size, ink=0x1E2F6B, align="right", alpha=0.88, width=None, slope=-1.2):
        """A line written with a pen. Every word sits a little differently."""
        words = text.split()
        gap = size * 0.28
        lengths = [self.measure(w, size, "hand") for w in words]
        total = sum(lengths) + gap * (len(words) - 1)
        if width is not None and total > width:
            return self.handwriting(text, x, y, size * width / total, ink, align, alpha, None, slope)
        cursor = x if align == "right" else x + total / 2 if align == "center" else x + total
        for word, length in zip(words, lengths):
            r = self.random
            self.text(word, cursor, y + (x - cursor) * math.tan(math.radians(-slope)) + r.uniform(-0.05, 0.05) * size,
                      size * r.uniform(0.95, 1.06), "hand", ink, alpha=alpha * r.uniform(0.85, 1.0), turn=slope + r.uniform(-1.6, 1.6), outline=size * 0.008)
            cursor -= length + gap * r.uniform(0.8, 1.25)

    # -- shapes -------------------------------------------------------------------------------------------------------

    def paint(self, ink, alpha=1.0, stroke=0.0, blur=0.0):
        paint = skia.Paint(AntiAlias=True)
        paint.setColor4f(color(ink, alpha))
        if stroke:
            paint.setStyle(skia.Paint.kStroke_Style)
            paint.setStrokeWidth(stroke)
        if blur:
            paint.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
        return paint

    def rect(self, x, y, width, height, ink, alpha=1.0, radius=0.0, stroke=0.0, blur=0.0):
        self.canvas.drawRoundRect(skia.Rect.MakeXYWH(x, y, width, height), radius, radius, self.paint(ink, alpha, stroke, blur))

    def gradient(self, x, y, width, height, top, bottom, radius=0.0, alpha=1.0, across=False):
        paint = skia.Paint(AntiAlias=True)
        end = skia.Point(x + width, y) if across else skia.Point(x, y + height)
        paint.setShader(skia.GradientShader.MakeLinear([skia.Point(x, y), end], [color(top, alpha).toColor(), color(bottom, alpha).toColor()]))
        self.canvas.drawRoundRect(skia.Rect.MakeXYWH(x, y, width, height), radius, radius, paint)

    def circle(self, x, y, radius, ink, alpha=1.0, stroke=0.0, blur=0.0):
        self.canvas.drawCircle(x, y, radius, self.paint(ink, alpha, stroke, blur))

    def oval(self, x, y, width, height, ink, alpha=1.0, stroke=0.0, blur=0.0, turn=0.0):
        self.canvas.save()
        self.canvas.rotate(turn, x + width / 2, y + height / 2)
        self.canvas.drawOval(skia.Rect.MakeXYWH(x, y, width, height), self.paint(ink, alpha, stroke, blur))
        self.canvas.restore()

    def line(self, points, ink, width=2.0, alpha=1.0, closed=False, fill=False, smooth=False, blur=0.0):
        path = skia.Path()
        path.moveTo(*points[0])
        if smooth and len(points) > 2:
            for a, b in zip(points[1:-1], points[2:]):
                path.quadTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            path.lineTo(*points[-1])
        else:
            for point in points[1:]:
                path.lineTo(*point)
        if closed:
            path.close()
        paint = self.paint(ink, alpha, 0 if fill else width, blur)
        paint.setStrokeCap(skia.Paint.kRound_Cap)
        paint.setStrokeJoin(skia.Paint.kRound_Join)
        self.canvas.drawPath(path, paint)

    def signature(self, x, y, size, ink=0x1B2A66, seed=0, alpha=0.9):
        """A quick pen stroke with loops and a tail."""
        r = random.Random(seed)
        points = []
        for i in range(60):
            t = i / 59
            points.append((x - size * 2.2 * t + math.sin(t * (13 + seed % 5)) * size * 0.28 * (1 - 0.4 * t),
                           y + math.cos(t * (17 + seed % 7)) * size * 0.42 * (1 - t) + size * 0.25 * t + r.uniform(-0.02, 0.02) * size))
        self.line(points, ink, size * 0.055, alpha, smooth=True)
        self.line([(x + size * 0.1, y + size * 0.55), (x - size * 1.9, y + size * 0.38)], ink, size * 0.04, alpha * 0.9)

    def stamp(self, x, y, radius, ring, middle, ink=0x25408F, turn=-12.0, alpha=0.72):
        """A round rubber stamp with uneven ink."""
        self.canvas.saveLayerAlpha(None, 255)
        self.canvas.save()
        self.canvas.rotate(turn, x, y)
        self.circle(x, y, radius, ink, alpha, stroke=radius * 0.05)
        self.circle(x, y, radius * 0.66, ink, alpha, stroke=radius * 0.025)
        self.text(ring, x, y - radius * 0.74, radius * 0.19, "bold", ink, "center", alpha, width=radius * 1.1)
        for angle in range(0, 360, 20):
            a = math.radians(angle)
            if not 205 < angle < 335:
                self.circle(x + math.cos(a) * radius * 0.83, y + math.sin(a) * radius * 0.83, radius * 0.028, ink, alpha)
        rows = middle if isinstance(middle, (list, tuple)) else [middle]
        for i, row in enumerate(rows):
            self.text(row, x, y + radius * (0.1 + 0.3 * (i - (len(rows) - 1) / 2)), radius * 0.24, "bold", ink, "center", alpha, width=radius * 1.15)
        self.canvas.restore()
        gap = skia.Paint(AntiAlias=True, BlendMode=skia.BlendMode.kDstOut)
        gap.setColor4f(color(0, 0.55))
        r = random.Random(int(x + y))
        for _ in range(260):
            self.canvas.drawCircle(x + r.uniform(-1.1, 1.1) * radius, y + r.uniform(-1.1, 1.1) * radius, r.uniform(0.3, 1.6) * radius * 0.018, gap)
        self.canvas.restore()

    def barcode(self, x, y, width, height, ink=0x111111, seed=3):
        r = random.Random(seed)
        cursor = x
        while cursor < x + width:
            bar = r.choice((1, 1, 2, 3)) * width / 160
            self.rect(cursor, y, bar, height, ink)
            cursor += bar + r.choice((1, 2, 2, 3)) * width / 160

    def squares(self, x, y, size, ink=0x111111, seed=5, cells=25):
        """A square code. It is only drawn, it says nothing."""
        r = random.Random(seed)
        step = size / cells
        for row in range(cells):
            for column in range(cells):
                corner = any(row in span and column in other for span, other in (
                    (range(8), range(8)), (range(8), range(cells - 8, cells)), (range(cells - 8, cells), range(8))))
                if not corner and r.random() < 0.48:
                    self.rect(x + column * step, y + row * step, step * 1.04, step * 1.04, ink)
        for row, column in ((0, 0), (0, cells - 7), (cells - 7, 0)):
            self.rect(x + (column + 0.5) * step, y + (row + 0.5) * step, 6 * step, 6 * step, ink, stroke=step)
            self.rect(x + (column + 2) * step, y + (row + 2) * step, 3 * step, 3 * step, ink)

    # -- result -------------------------------------------------------------------------------------------------------

    def pixels(self):
        """Colour from 0 to 1 with transparency, not multiplied by it."""
        data = self.surface.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)
        return data.astype(float) / 255
