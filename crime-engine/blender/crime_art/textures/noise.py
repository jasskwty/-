"""Building blocks for surfaces. Every function returns pictures that repeat without a seam."""

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree


def spectral(size, rng, low=1, high=512, slope=1.0, stretch=(1.0, 1.0)):
    """Noise with a chosen range of detail, about -2.5 to 2.5.

    low and high are waves per tile, slope how quickly small detail gets weaker, and stretch pulls the pattern along
    x or y, which turns noise into grain.
    """
    fx = np.fft.rfftfreq(size) * size * stretch[0]
    fy = np.fft.fftfreq(size) * size * stretch[1]
    radius = np.hypot(fx[None, :], fy[:, None])
    with np.errstate(divide="ignore"):
        gain = np.where(radius > 0, radius ** -slope, 0.0)
    gain *= 1 / (1 + (low / np.maximum(radius, 1e-6)) ** 8)
    gain *= 1 / (1 + (radius / high) ** 8)
    field = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((size, size))) * gain, s=(size, size))
    return field / field.std()


def cells(size, count, rng, stretch=(1.0, 1.0)):
    """Voronoi cells: distance to the nearest and to the second nearest centre in pixels, and the number of the cell."""
    points = rng.random((count, 2)) * size
    ys, xs = np.mgrid[0:size, 0:size]
    pixels = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], axis=1) % size
    scale = np.array(stretch)
    tree = cKDTree(points * scale, boxsize=size * scale)
    distance, index = tree.query(pixels * scale, k=2, workers=-1)
    shape = (size, size)
    return distance[:, 0].reshape(shape), distance[:, 1].reshape(shape), index[:, 0].reshape(shape)


def grid(size, columns, rows, shift=None):
    """A grid of tiles. Returns the number of the tile, the place inside it from 0 to 1, and the row."""
    ys, xs = np.mgrid[0:size, 0:size]
    v = (ys + 0.5) / size * rows
    row = v.astype(int)
    offset = np.zeros(rows) if shift is None else np.asarray(shift, dtype=float)
    u = ((xs + 0.5) / size * columns + offset[row]) % columns
    column = u.astype(int)
    return row * columns + column, u - column, v - row, row


def edge(u, v, width_u, width_v):
    """1 in the middle of a tile and 0 at its border, with a ramp of the given width as a share of the tile."""
    return smooth(np.minimum(np.minimum(u, 1 - u) / width_u, np.minimum(v, 1 - v) / width_v))


def smooth(t, low=0.0, high=1.0):
    t = np.clip((t - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def blur(field, sigma):
    return gaussian_filter(field, sigma, mode="wrap")


def warp(field, dx, dy):
    """Moves every pixel by the given offsets in pixels."""
    size = field.shape[0]
    ys, xs = np.mgrid[0:size, 0:size]
    x = (xs + dx) % size
    y = (ys + dy) % size
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    if field.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    x0, y0 = x0 % size, y0 % size
    x1, y1 = (x0 + 1) % size, (y0 + 1) % size
    return (field[y0, x0] * (1 - fx) + field[y0, x1] * fx) * (1 - fy) + (field[y1, x0] * (1 - fx) + field[y1, x1] * fx) * fy


def ramp(t, *stops):
    """A gradient through colours given as 0xRRGGBB, evenly spaced."""
    colors = np.array([[(c >> 16) & 255, (c >> 8) & 255, c & 255] for c in stops], dtype=float) / 255
    x = np.clip(t, 0, 1) * (len(stops) - 1)
    i = np.minimum(x.astype(int), len(stops) - 2)
    f = (x - i)[..., None]
    return colors[i] * (1 - f) + colors[i + 1] * f


def mix(a, b, t):
    t = np.asarray(t)
    if np.ndim(a) == 3 or np.ndim(b) == 3 or np.shape(a) == (3,) or np.shape(b) == (3,):
        t = t[..., None] if t.ndim == 2 else t
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def rgb(value):
    return np.array([(value >> 16) & 255, (value >> 8) & 255, value & 255], dtype=float) / 255


def scratches(size, rng, count, length, width=0.8, angle=None):
    """Thin straight lines, 0 to 1."""
    import skia

    surface = skia.Surface(size, size)
    canvas = surface.getCanvas()
    canvas.clear(skia.ColorBLACK)
    for _ in range(count):
        x, y = rng.random(2) * size
        a = rng.random() * np.pi if angle is None else angle + rng.normal() * 0.12
        reach = length * size * rng.uniform(0.2, 1.0) / 2
        dx, dy = np.cos(a) * reach, np.sin(a) * reach
        paint = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE, StrokeWidth=width * rng.uniform(0.5, 1.6))
        paint.setAlphaf(float(rng.uniform(0.2, 1.0)))
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                canvas.drawLine(x - dx + ox, y - dy + oy, x + dx + ox, y + dy + oy, paint)
    return surface.toarray(colorType=skia.kRGBA_8888_ColorType)[..., 0] / 255.0
