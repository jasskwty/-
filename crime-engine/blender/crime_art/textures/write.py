"""Turns colour, height and roughness into the maps HDRP reads."""

import numpy as np
from PIL import Image, ImageFile

from .noise import blur

# Pillow compresses a picture in one piece. Large pictures full of grain need more room than it reserves.
ImageFile.MAXBLOCK = 1 << 26


def normal_from_height(height, tile, strength=1.0):
    """Tangent space normals, green up. height is in millimetres, tile the width of the picture in metres."""
    size = height.shape[1]
    step = tile * 1000 / size
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * step) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * step) * strength
    normal = np.stack([-dx, dy, np.ones_like(height)], axis=-1)
    return normal / np.linalg.norm(normal, axis=-1, keepdims=True)


def occlusion_from_height(height, tile):
    """How much deeper a point lies than its surroundings, at three distances."""
    size = height.shape[1]
    step = tile * 1000 / size
    result = np.zeros_like(height)
    for radius in (1.5, 4.0, 11.0):
        result += np.clip((blur(height, radius) - height) / (radius * step), 0, 1)
    return np.clip(1 - 1.1 * result, 0.25, 1)


def picture(path, data, quality=90):
    """Stores 0 to 1 data. The ending of the path decides the format."""
    pixels = np.clip(np.round(np.asarray(data) * 255), 0, 255).astype(np.uint8)
    image = Image.fromarray(pixels)
    if path.suffix == ".jpg":
        image.save(path, quality=quality, subsampling=0, optimize=True)
    else:
        image.save(path, optimize=True)


def mask_map(metal, occlusion, smoothness, detail=1.0):
    """HDRP reads metal from red, occlusion from green, the detail mask from blue and smoothness from alpha."""
    shape = np.broadcast_shapes(np.shape(metal), np.shape(occlusion), np.shape(smoothness), np.shape(detail))
    channels = [np.broadcast_to(np.asarray(c, dtype=float), shape) for c in (metal, occlusion, detail, smoothness)]

    # Steps of 4 are invisible after compression and make the file a third smaller.
    return np.round(np.stack(channels, axis=-1) * 255 / 4) * 4 / 255


def write_surface(folder, name, maps, tile):
    height = np.asarray(maps.height, dtype=float)
    picture(folder / f"{name}_Base.jpg", maps.base)
    is_glossy = float(np.mean(maps.rough)) < 0.5
    normal = normal_from_height(height, tile) * 0.5 + 0.5
    if np.ptp(height) > 0:
        picture(folder / f"{name}_Normal.{'png' if is_glossy else 'jpg'}", normal, 94)
    picture(folder / f"{name}_Mask.png", mask_map(maps.metal, occlusion_from_height(height, tile), 1 - np.asarray(maps.rough)))
    depth = float(np.ptp(height))
    if depth >= 1.0:
        picture(folder / f"{name}_Height.jpg", (height - height.min()) / depth, 85)
    return depth
