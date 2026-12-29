"""Pictures that follow a surface: lays the head and the hands out anew and carries values from triangles to texels."""

from dataclasses import dataclass
from functools import lru_cache

import numpy as np
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

from . import faces, human


# ---------------------------------------------------------------------------------------------------------------------
# Triangles to texels
# ---------------------------------------------------------------------------------------------------------------------

class Raster:
    """Which triangle covers a texel, and where in it the texel lies. Texels outside look at their nearest neighbour."""

    def __init__(self, uv, size):
        """uv: triangles by 3 corners by 2, from 0 to 1 with v up."""
        self.size = size
        corners = np.asarray(uv, dtype=np.float64) * size
        corners[..., 1] = size - corners[..., 1]
        index = np.full(size * size, -1, dtype=np.int32)
        shares = np.zeros((size * size, 3), dtype=np.float32)
        low = np.floor(corners.min(1)).astype(int)
        span = np.ceil(corners.max(1)).astype(int) - low
        width = 2 ** np.ceil(np.log2(np.maximum(span.max(1), 2))).astype(int)
        edge_a, edge_b = corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]
        area = edge_a[:, 0] * edge_b[:, 1] - edge_a[:, 1] * edge_b[:, 0]
        for w in np.unique(width):
            chosen = np.flatnonzero((width == w) & (np.abs(area) > 1e-9))
            ys, xs = np.mgrid[0:w + 1, 0:w + 1]
            cell = np.stack([xs.ravel(), ys.ravel()], axis=1)
            for part in np.array_split(chosen, max(1, len(chosen) * len(cell) // 4_000_000)):
                if not len(part):
                    continue
                place = low[part][:, None] + cell[None]
                offset = place + 0.5 - corners[part, 0][:, None]
                b = (offset[..., 0] * edge_b[part, 1][:, None] - offset[..., 1] * edge_b[part, 0][:, None]) / area[part][:, None]
                c = (edge_a[part, 0][:, None] * offset[..., 1] - edge_a[part, 1][:, None] * offset[..., 0]) / area[part][:, None]
                inside = (b >= -1e-4) & (c >= -1e-4) & (b + c <= 1.0001) & (place >= 0).all(-1) & (place < size).all(-1)
                triangle, which = np.nonzero(inside)
                spot = place[triangle, which]
                where = spot[:, 1] * size + spot[:, 0]
                index[where] = part[triangle]
                b, c = b[triangle, which], c[triangle, which]
                shares[where] = np.stack([1 - b - c, b, c], axis=1)
        self.covered = (index >= 0).reshape(size, size)
        nearest = ndimage.distance_transform_edt(~self.covered, return_distances=False, return_indices=True)
        flat = nearest[0].ravel() * size + nearest[1].ravel()
        self.index, self.shares = index[flat], shares[flat]

    def spread(self, values):
        """values: triangles by 3 corners by anything. Returns a picture."""
        values = np.asarray(values)
        one = values.ndim == 2
        values = values[..., None] if one else values
        result = np.einsum("nk,nkc->nc", self.shares, values[self.index].astype(np.float32)).reshape(self.size, self.size, -1)
        return result[..., 0] if one else result


def triangles(quads):
    """Two triangles for each quad. Works for point numbers and for any value per corner."""
    quads = np.asarray(quads)
    return np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])


def sample(image, u, v):
    """Reads a picture (rows by columns by channels) at coordinates from 0 to 1 with v up."""
    height, width = image.shape[:2]
    rows, columns = (1 - v) * height - 0.5, u * width - 0.5
    return np.stack([ndimage.map_coordinates(image[..., c], [rows, columns], order=3, mode="nearest", prefilter=True) for c in range(image.shape[2])], axis=-1)


# ---------------------------------------------------------------------------------------------------------------------
# The head
# ---------------------------------------------------------------------------------------------------------------------

@dataclass
class Layout:
    faces: np.ndarray        # Quads as numbers of points of the base mesh
    source: np.ndarray       # Quads by 4 corners by 2: where they lie in the pictures of the library
    uv: np.ndarray           # The same in our picture
    part: np.ndarray         # Per quad: 0 face and skull, 1 inside of the mouth, 2 neck and chest

    def raster(self, size):
        return Raster(triangles(self.uv), size)

    def corners(self, values):
        """Values per point of the base mesh as values per corner of a triangle."""
        return np.asarray(values)[triangles(self.faces)]


# The face lies on its side in the library. These curves give it more room and take it from the back of the skull.
_ACROSS = PchipInterpolator([0.636, 0.660, 0.745, 0.965, 0.999], [0.004, 0.030, 0.170, 0.930, 0.996])
_ALONG = PchipInterpolator([0.144, 0.300, 0.4832, 0.6664, 0.8225], [0.150, 0.222, 0.573, 0.924, 0.996])
_STRIP = 0.140


def islands(corners):
    """The number of the connected piece for each face, from the texture coordinates its corners use."""
    parent = {}

    def find(a):
        root = a
        while parent.setdefault(root, root) != root:
            root = parent[root]
        while parent[a] != root:
            parent[a], a = root, parent[a]
        return root

    for face in corners:
        first = find(int(face[0]))
        for corner in face[1:]:
            parent[find(int(corner))] = first
    return np.array([find(int(face[0])) for face in corners])


@lru_cache(None)
def head(gender):
    """The faces of the head down to where every collar hides them."""
    base = human.base()
    quads, corners = base.faces("body")
    points = faces.body(gender)
    neck = human.joints(points)["neck_01"][0]
    middle = points[quads].mean(1)
    # In front it reaches farther down, because collars stand open there.
    chosen = ((middle[:, 1] > neck[1] - 0.62) & (np.abs(middle[:, 0]) < 0.92)) | ((middle[:, 1] > neck[1] - 1.75) & (np.abs(middle[:, 0]) < 0.72) & (middle[:, 2] > neck[2]))
    quads, corners = quads[chosen], corners[chosen]
    source = base.uv[corners]
    piece = islands(corners)
    part = np.full(len(quads), 2)
    keep = np.ones(len(quads), dtype=bool)
    uv = np.zeros_like(source)
    for number in np.unique(piece):
        mine = piece == number
        centre = source[mine].reshape(-1, 2).mean(0)
        if centre[0] < 0.16 and 0.54 < centre[1] < 0.64:
            keep[mine] = False                                  # The library's own eyeballs. Ours are better.
        elif centre[0] > 0.63 and centre[1] > 0.14:
            part[mine] = 0
            uv[mine] = np.stack([_ACROSS(source[mine][..., 0]), _ALONG(source[mine][..., 1])], axis=-1)
        elif centre[0] > 0.75 and centre[1] < 0.14:
            part[mine] = 1
            low, high = source[mine].reshape(-1, 2).min(0), source[mine].reshape(-1, 2).max(0)
            uv[mine] = 0.006 + (source[mine] - low) / (high - low) * np.array([0.19, _STRIP - 0.012])
    rest = part == 2
    at = points[quads[rest]]
    axis = neck[2] + (at[..., 1] - neck[1]) * 0.25
    angle = np.arctan2(at[..., 0], at[..., 2] - axis)
    turn = angle - angle.mean(1, keepdims=True)
    behind = np.abs(turn).max(1) > np.pi / 2
    angle[behind] = np.where(angle[behind] < 0, angle[behind] + 2 * np.pi, angle[behind])
    slope = at[..., 1] - 0.8 * np.hypot(at[..., 0], at[..., 2] - axis)
    slope = (slope - slope.min()) / (slope.max() - slope.min())
    low, high = angle.min(), angle.max()
    uv[rest] = np.stack([0.206 + (angle - low) / (high - low) * 0.788, 0.006 + slope * (_STRIP - 0.012)], axis=-1)
    return Layout(quads[keep], source[keep], uv[keep], part[keep])


# ---------------------------------------------------------------------------------------------------------------------
# The hands
# ---------------------------------------------------------------------------------------------------------------------

@lru_cache(None)
def mirrored():
    """For every point of the body the number of its twin on the other side."""
    points = human.base().points[:13380]
    distance, twin = cKDTree(points).query(points * [-1, 1, 1])
    assert distance.max() < 1e-4
    return twin


@lru_cache(None)
def hands(gender):
    """Both hands up to eight centimetres above the wrist. The right one uses the picture of the left one."""
    base = human.base()
    quads, corners = base.faces("body")
    points, names, weights = faces.body(gender), human.bone_names(), human.weights()
    places = human.joints(points)
    wrist, elbow = places["hand_l"][0], places["lowerarm_l"][0]
    way = (elbow - wrist) / np.linalg.norm(elbow - wrist)
    along = (points - wrist) @ way
    held = weights[:, [i for i, name in enumerate(names) if name.endswith("_l") and name.startswith(("hand", "thumb", "index", "middle", "ring", "pinky"))]].sum(1)
    near = np.linalg.norm(points - wrist - along[:, None] * way, axis=1) < 0.9
    inside = (points[:, 0] > 0) & ((held > 0.5) | (near & (along < 0.85) & (along > -3) & (weights[:, names.index("lowerarm_l")] > 0.01)))
    chosen = inside[quads].all(1)
    quads, corners = quads[chosen], corners[chosen]
    source = base.uv[corners]
    piece = islands(corners)
    uv = np.zeros_like(source)
    part = np.zeros(len(quads), dtype=int)
    for number in np.unique(piece):
        mine = piece == number
        low, high = source[mine].reshape(-1, 2).min(0), source[mine].reshape(-1, 2).max(0)
        if mine.sum() > 500:
            uv[mine] = 0.008 + (source[mine] - low) / (high - low).max() * 0.984
        else:
            # The inner side of the wrist fits into the free corner above the palm.
            part[mine] = 1
            uv[mine] = np.array([0.02, 0.78]) + (source[mine] - low) / (high - low).max() * 0.20
    twin = mirrored()
    return Layout(np.concatenate([quads, twin[quads][:, ::-1]]), np.concatenate([source, source[:, ::-1]]), np.concatenate([uv, uv[:, ::-1]]), np.concatenate([part, part]))
