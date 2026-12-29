"""A small language for models.

A Shape is a handful of arrays: points, faces, texture coordinates in metres and a material name per face. Parts are
made by functions such as box, lathe and tube, stand on the ground (z = 0) around the origin, and are moved and added
together. Blender does the parts that need real geometry: bevels, booleans, subdivision, cloth.
"""

import math

import bpy  # Comes first, because it brings bmesh and mathutils with it.
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

_offsets = np.random.default_rng(7)


class Shape:
    def __init__(self, points, loops, counts, uv, mats, names):
        self.points = np.asarray(points, dtype=float).reshape(-1, 3)
        self.loops = np.asarray(loops, dtype=np.int64)
        self.counts = np.asarray(counts, dtype=np.int64)
        self.uv = np.asarray(uv, dtype=float).reshape(-1, 2)
        self.mats = np.asarray(mats, dtype=np.int64)
        self.names = list(names)

    # -- putting together ---------------------------------------------------------------------------------------------

    def __add__(self, other):
        return join([self, other])

    def __radd__(self, other):
        return self if other == 0 else other + self

    def copy(self):
        return Shape(self.points.copy(), self.loops.copy(), self.counts.copy(), self.uv.copy(), self.mats.copy(), self.names)

    # -- moving -------------------------------------------------------------------------------------------------------

    def transformed(self, matrix):
        matrix = np.array(matrix)
        result = self.copy()
        result.points = self.points @ matrix[:3, :3].T + matrix[:3, 3]
        return result.flipped() if np.linalg.det(matrix[:3, :3]) < 0 else result

    def move(self, x=0.0, y=0.0, z=0.0):
        return self.transformed(Matrix.Translation((x, y, z)))

    def turn(self, x=0.0, y=0.0, z=0.0):
        """Degrees around x, then y, then z."""
        return self.transformed(
            Matrix.Rotation(math.radians(z), 4, "Z") @ Matrix.Rotation(math.radians(y), 4, "Y") @ Matrix.Rotation(math.radians(x), 4, "X"))

    def scale(self, x, y=None, z=None):
        return self.transformed(Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1)))

    def mirror(self, axis="x"):
        return self.scale(*[-1 if a == axis else 1 for a in "xyz"])

    def flipped(self):
        """Every face looks the other way, which a mirror needs."""
        starts = np.concatenate([[0], np.cumsum(self.counts)[:-1]])
        first = np.repeat(starts, self.counts)
        size = np.repeat(self.counts, self.counts)
        order = 2 * first + size - 1 - np.arange(len(self.loops))
        result = self.copy()
        result.loops = self.loops[order]
        result.uv = self.uv[order]
        return result

    def deform(self, function):
        """function takes and returns an array of points."""
        result = self.copy()
        result.points = np.asarray(function(self.points.copy()), dtype=float)
        return result

    # -- surface ------------------------------------------------------------------------------------------------------

    def paint(self, name):
        result = self.copy()
        result.mats = np.zeros(len(self.counts), dtype=np.int64)
        result.names = [name]
        return result

    def fit_uv(self, axes=(0, 1)):
        """Spreads the picture once over the whole shape, seen along the remaining axis."""
        result = self.copy()
        p = self.points[:, list(axes)]
        low, high = p.min(0), p.max(0)
        result.uv = ((p - low) / np.maximum(high - low, 1e-9))[self.loops]
        return result

    def scale_uv(self, u, v=None):
        result = self.copy()
        result.uv = self.uv * (u, u if v is None else v)
        return result

    @property
    def low(self):
        return self.points.min(0)

    @property
    def high(self):
        return self.points.max(0)

    def grounded(self):
        """Moved up or down so that it stands on the ground."""
        return self.move(z=-self.low[2])

    # -- to and from Blender ------------------------------------------------------------------------------------------

    def to_mesh(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(self.points))
        mesh.vertices.foreach_set("co", self.points.ravel())
        mesh.loops.add(len(self.loops))
        mesh.loops.foreach_set("vertex_index", self.loops)
        mesh.polygons.add(len(self.counts))
        mesh.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(self.counts)[:-1]]))
        used = np.unique(self.mats)
        mesh.polygons.foreach_set("material_index", np.searchsorted(used, self.mats))
        layer = mesh.uv_layers.new(name="UVMap")
        layer.uv.foreach_set("vector", self.uv.ravel())
        for index in used:
            mesh.materials.append(material_slot(self.names[index]))
        mesh.update(calc_edges=True)
        mesh.validate()
        return mesh

    def to_object(self, name):
        thing = bpy.data.objects.new(name, self.to_mesh(name))
        bpy.context.scene.collection.objects.link(thing)
        return thing


def material_slot(name):
    """The Blender material of that name. Its nodes are made later, when something is rendered."""
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def join(shapes):
    shapes = list(shapes)
    names = []
    for shape in shapes:
        for name in shape.names:
            if name not in names:
                names.append(name)
    starts = np.cumsum([0] + [len(s.points) for s in shapes])
    return Shape(
        np.concatenate([s.points for s in shapes]),
        np.concatenate([s.loops + start for s, start in zip(shapes, starts)]),
        np.concatenate([s.counts for s in shapes]),
        np.concatenate([s.uv for s in shapes]),
        np.concatenate([np.array([names.index(n) for n in s.names])[s.mats] for s in shapes]),
        names)


def from_mesh(mesh, fallback="WoodWalnut"):
    points = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", points)
    loops = np.empty(len(mesh.loops), dtype=np.int64)
    mesh.loops.foreach_get("vertex_index", loops)
    counts = np.empty(len(mesh.polygons), dtype=np.int64)
    mesh.polygons.foreach_get("loop_total", counts)
    mats = np.empty(len(mesh.polygons), dtype=np.int64)
    mesh.polygons.foreach_get("material_index", mats)
    uv = np.zeros(len(mesh.loops) * 2)
    if mesh.uv_layers:
        mesh.uv_layers.active.uv.foreach_get("vector", uv)
    names = [m.name if m else fallback for m in mesh.materials] or [fallback]
    return Shape(points, loops, counts, uv, np.minimum(mats, len(names) - 1), names)


# ---------------------------------------------------------------------------------------------------------------------
# Texture coordinates
# ---------------------------------------------------------------------------------------------------------------------

def face_normals(points, loops, counts):
    starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
    p = points[loops]
    face = np.repeat(np.arange(len(counts)), counts)
    after = np.arange(len(loops)) + 1
    ends = starts + counts - 1
    after[ends] = starts
    cross = np.cross(p, p[after])
    normal = np.stack([np.bincount(face, cross[:, i], len(counts)) for i in range(3)], axis=1)
    return normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-12)


def box_uv(points, loops, counts, grain=None, offset=True):
    """Projects from the six sides. The first texture axis follows the grain: the longest side unless it is given."""
    size = np.ptp(points, axis=0)
    grain = int(np.argmax(size)) if grain is None else "xyz".index(grain)
    side = np.argmax(np.abs(face_normals(points, loops, counts)) + np.array([0.0, 1e-4, 2e-4]), axis=1)
    side = np.repeat(side, counts)
    p = points[loops]
    others = [a for a in range(3) if a != grain]
    uv = np.empty((len(loops), 2))
    for axis in range(3):
        chosen = side == axis
        if axis == grain:
            u, v = others
        else:
            u, v = grain, [a for a in others if a != axis][0]
        uv[chosen, 0] = p[chosen, u]
        uv[chosen, 1] = p[chosen, v]
    return uv + (_offsets.random(2) * 3 if offset else 0)


def _from_bmesh(bm, mat, grain=None):
    bm.verts.index_update()
    points = np.array([v.co[:] for v in bm.verts])
    loops = np.array([v.index for f in bm.faces for v in f.verts])
    counts = np.array([len(f.verts) for f in bm.faces])
    bm.free()
    return Shape(points, loops, counts, box_uv(points, loops, counts, grain), np.zeros(len(counts)), [mat])


# ---------------------------------------------------------------------------------------------------------------------
# Parts
# ---------------------------------------------------------------------------------------------------------------------

def box(x, y, z, mat, bevel=0.002, segments=2, grain=None):
    """A block that stands on the ground. Its edges are always broken a little, as in a workshop."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, z / 2)) @ Matrix.Diagonal((x, y, z, 1)))
    bevel = min(bevel, 0.49 * min(x, y, z))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True)
    return _from_bmesh(bm, mat, grain)


def rounded(corners, radius=0.0, segments=4, closed=True):
    """A line of points whose corners are rounded. A corner may carry its own radius as a third number."""
    result = []
    count = len(corners)
    for i, corner in enumerate(corners):
        p = np.array(corner[:2], dtype=float)
        r = corner[2] if len(corner) > 2 else radius
        if r <= 0 or (not closed and i in (0, count - 1)):
            result.append(tuple(p))
            continue
        a = np.array(corners[i - 1][:2], dtype=float) - p
        b = np.array(corners[(i + 1) % count][:2], dtype=float) - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = math.acos(np.clip(a @ b, -1, 1)) / 2
        if half > math.pi / 2 - 1e-3:
            result.append(tuple(p))
            continue
        reach = min(r / math.tan(half), 0.49 * la, 0.49 * lb)
        r = reach * math.tan(half)
        middle = p + (a + b) / np.linalg.norm(a + b) * (r / math.sin(half))
        start, end = p + a * reach - middle, p + b * reach - middle
        angle = math.atan2(start[0] * end[1] - start[1] * end[0], start @ end)
        for step in range(segments + 1):
            t = angle * step / segments
            c, s = math.cos(t), math.sin(t)
            result.append((middle[0] + start[0] * c - start[1] * s, middle[1] + start[0] * s + start[1] * c))
    return result


def lathe(profile, mat, sides=48, sweep=360.0):
    """Turns a line of (radius, height) points around the z axis. It runs from the bottom outside to the top."""
    profile = np.array(profile, dtype=float)
    whole = sweep >= 360
    steps = sides if whole else sides + 1
    angles = np.radians(sweep) * np.arange(steps) / sides
    rows = len(profile)
    points = np.stack([
        np.outer(profile[:, 0], np.cos(angles)), np.outer(profile[:, 0], np.sin(angles)),
        np.repeat(profile[:, 1:2], steps, axis=1)], axis=-1).reshape(-1, 3)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(profile, axis=0), axis=1))])
    around = max(profile[:, 0].max(), 1e-6) * np.radians(sweep)
    loops, counts, uv = [], [], []
    for row in range(rows - 1):
        low_pole, high_pole = profile[row, 0] < 1e-7, profile[row + 1, 0] < 1e-7
        if low_pole and high_pole:
            continue
        for side in range(sides):
            after = (side + 1) % steps
            quad = [(row, side, side), (row, after, side + 1), (row + 1, after, side + 1), (row + 1, side, side)]
            if low_pole:
                quad.pop(0)
            elif high_pole:
                quad.pop(2)
            loops += [r * steps + s for r, s, _ in quad]
            uv += [(u / sides * around, length[r]) for r, _, u in quad]
            counts.append(len(quad))
    shape = Shape(points, loops, counts, uv, np.zeros(len(counts)), [mat])
    return _merge_poles(shape, profile, steps)


def _merge_poles(shape, profile, steps):
    index = np.arange(len(shape.points))
    for row in np.flatnonzero(profile[:, 0] < 1e-7):
        index[row * steps:(row + 1) * steps] = row * steps
    shape.loops = index[shape.loops]
    return _compact(shape)


def _compact(shape):
    used, inverse = np.unique(shape.loops, return_inverse=True)
    shape.points = shape.points[used]
    shape.loops = inverse
    return shape


def cylinder(radius, height, mat, top=None, bevel=0.001, sides=32, segments=2):
    top = radius if top is None else top
    line = rounded([(0, 0), (radius, 0, bevel), (top, height, bevel), (0, height)], 0, segments, closed=False)
    return lathe(line, mat, sides)


def pipe(outer, inner, height, mat, bevel=0.001, sides=32):
    line = rounded([(inner, 0), (outer, 0), (outer, height), (inner, height)], bevel, 2)
    return lathe(line + [line[0]], mat, sides)


def ball(radius, mat, sides=32, rings=16):
    angles = np.linspace(-np.pi / 2, np.pi / 2, rings + 1)
    line = np.stack([np.cos(angles) * radius, np.sin(angles) * radius + radius], axis=1)
    line[[0, -1], 0] = 0
    return lathe(line, mat, sides)


def torus(radius, thickness, mat, sides=48, ring=12):
    angles = np.linspace(-np.pi, np.pi, ring + 1)
    return lathe(np.stack([radius + np.cos(angles) * thickness, np.sin(angles) * thickness + thickness], axis=1), mat, sides)


def curve(points, detail=6, closed=False):
    """A smooth line through the given points."""
    p = np.array(points, dtype=float)
    if len(p) < 3 and not closed:
        return p
    count = len(p)
    result = []
    for i in range(count if closed else count - 1):
        if closed:
            a, b, c, d = p[i - 1], p[i], p[(i + 1) % count], p[(i + 2) % count]
        else:
            b, c = p[i], p[i + 1]
            a = p[i - 1] if i > 0 else 2 * b - c
            d = p[i + 2] if i + 2 < count else 2 * c - b
        for step in range(detail):
            t = step / detail
            result.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed:
        result.append(p[-1])
    return np.array(result)


def sweep(section, path, mat, closed=False, scales=None, up=None, caps=True):
    """Pulls a closed outline (x to the side, y up) along a line in space."""
    path = np.array(path, dtype=float)
    section = np.array(section, dtype=float)
    count, sides = len(path), len(section)
    tangent = np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0)
    tangent /= np.maximum(np.linalg.norm(tangent, axis=1, keepdims=True), 1e-12)
    normal = np.empty_like(path)
    start = np.array(up if up is not None else ((0, 0, 1) if abs(tangent[0][2]) < 0.9 else (0, 1, 0)), dtype=float)
    for i in range(count):
        n = start - tangent[i] * (start @ tangent[i])
        normal[i] = n / max(np.linalg.norm(n), 1e-9)
        if up is None:
            start = normal[i]
    side = np.cross(tangent, normal)
    if closed and up is None:
        # The frame comes back turned. The difference is spread over the whole ring.
        n = normal[-1] - tangent[0] * (normal[-1] @ tangent[0])
        angle = math.atan2(n @ side[0], n @ normal[0])
        for i in range(count):
            a = -angle * i / count
            normal[i], side[i] = normal[i] * math.cos(a) + side[i] * math.sin(a), side[i] * math.cos(a) - normal[i] * math.sin(a)
    scales = np.ones(count) if scales is None else np.interp(np.linspace(0, 1, count), np.linspace(0, 1, len(scales)), scales)
    ring = path[:, None] + (side[:, None] * section[None, :, :1] + normal[:, None] * section[None, :, 1:]) * scales[:, None, None]
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    if closed:
        along = np.append(along, along[-1] + np.linalg.norm(path[0] - path[-1]))
    across = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([section, section[:1]]), axis=0), axis=1))])
    loops, counts, uv = [], [], []
    for i in range(count if closed else count - 1):
        j = (i + 1) % count
        for s in range(sides):
            t = (s + 1) % sides
            loops += [i * sides + s, i * sides + t, j * sides + t, j * sides + s]
            uv += [(along[i], across[s]), (along[i], across[s + 1]), (along[i + 1], across[s + 1]), (along[i + 1], across[s])]
            counts.append(4)
    if not closed and caps:
        for i, order in ((0, range(sides - 1, -1, -1)), (count - 1, range(sides))):
            loops += [i * sides + s for s in order]
            uv += [tuple(section[s]) for s in order]
            counts.append(sides)
    return Shape(ring.reshape(-1, 3), loops, counts, uv, np.zeros(len(counts)), [mat])


def circle(radius, sides=12):
    angles = 2 * np.pi * np.arange(sides) / sides
    return np.stack([np.cos(angles) * radius, np.sin(angles) * radius], axis=1)


def tube(points, radius, mat, sides=10, closed=False, detail=6, scales=None, smooth=True):
    path = curve(points, detail, closed) if smooth else np.array(points, dtype=float)
    return sweep(circle(radius, sides), path, mat, closed, scales)


def _tidy(ring, gap):
    """Drops points that lie almost on top of the one before."""
    result = [ring[0]]
    for point in ring[1:]:
        if math.dist(point[:2], result[-1][:2]) > gap:
            result.append(point)
    if len(result) > 3 and math.dist(result[0][:2], result[-1][:2]) <= gap:
        result.pop()
    return np.array([p[:2] for p in result], dtype=float)


def _area(ring):
    after = np.roll(ring, -1, 0)
    return 0.5 * np.sum(ring[:, 0] * after[:, 1] - after[:, 0] * ring[:, 1])


def _inset(ring, amount):
    """Moves a ring to its left by the given distance. Corners keep their shape."""
    before, after = ring - np.roll(ring, 1, 0), np.roll(ring, -1, 0) - ring
    before /= np.linalg.norm(before, axis=1, keepdims=True)
    after /= np.linalg.norm(after, axis=1, keepdims=True)
    left = np.stack([-(before[:, 1] + after[:, 1]), before[:, 0] + after[:, 0]], axis=1)
    length = np.linalg.norm(left, axis=1, keepdims=True)
    left /= np.maximum(length, 1e-9)
    return ring + left * amount * np.minimum(2.0 / np.maximum(length, 1e-9), 2.0)


def prism(outline, height, mat, bevel=0.0, segments=2, holes=(), grain=None):
    """A flat outline with a height. Holes go right through, and all rims are rounded by the bevel."""
    bevel = min(bevel, height * 0.49)
    gap = max(1e-5, bevel * 0.3)
    rings = []
    for index, ring in enumerate([outline, *holes]):
        ring = _tidy(ring, gap)
        # The material lies to the left of every ring.
        rings.append(ring if (_area(ring) > 0) == (index == 0) else ring[::-1])
    steps = []
    if bevel > 0:
        angles = np.linspace(0, np.pi / 2, segments + 1)
        steps = [(bevel * (1 - math.sin(a)), bevel * (1 - math.cos(a))) for a in angles]
    levels = [(inset, z) for inset, z in steps] + [(inset, height - z) for inset, z in reversed(steps)] or [(0.0, 0.0), (0.0, height)]
    points, loops, counts = [], [], []
    start = 0
    tops, bottoms = [], []
    for ring in rings:
        n = len(ring)
        for inset, z in levels:
            points.append(np.column_stack([_inset(ring, inset) if inset else ring, np.full(n, z)]))
        a = np.arange(n)
        b = (a + 1) % n
        for level in range(len(levels) - 1):
            low, high = start + level * n, start + (level + 1) * n
            loops.append(np.stack([low + a, low + b, high + b, high + a], axis=1).ravel())
            counts.append(np.full(n, 4))
        bottoms.append((start, points[-len(levels)]))
        tops.append((start + (len(levels) - 1) * n, points[-1]))
        start += n * len(levels)
    for caps, turned in ((tops, False), (bottoms, True)):
        index = np.concatenate([first + np.arange(len(p)) for first, p in caps])
        flat = np.concatenate([p[:, :2] for _, p in caps])
        if len(caps) == 1 and len(flat) == 4:
            loops.append(index[::-1] if turned else index)
            counts.append([4])
            continue
        triangles = np.array(tessellate_polygon([[Vector((*q[:2], 0)) for q in p] for _, p in caps]))
        p0, p1, p2 = (flat[triangles[:, i]] for i in range(3))
        cross = (p1[:, 0] - p0[:, 0]) * (p2[:, 1] - p0[:, 1]) - (p1[:, 1] - p0[:, 1]) * (p2[:, 0] - p0[:, 0])
        wrong = (cross < 0) != turned
        triangles[wrong] = triangles[wrong][:, ::-1]
        triangles = triangles[np.abs(cross) > 1e-14]
        loops.append(index[triangles].ravel())
        counts.append(np.full(len(triangles), 3))
    points, loops, counts = np.concatenate(points), np.concatenate(loops), np.concatenate(counts)
    return Shape(points, loops, counts, box_uv(points, loops, counts, grain), np.zeros(len(counts)), [mat])


def loft(rings, mat, closed=True, caps=(True, True)):
    """A skin over a row of outlines with equally many points. rings has the shape (rings, points, 3)."""
    rings = np.asarray(rings, dtype=float)
    count, sides = rings.shape[:2]
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rings, axis=0), axis=2).mean(axis=1))])
    wrap = np.concatenate([rings, rings[:, :1]], axis=1) if closed else rings
    around = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(wrap, axis=1), axis=2).mean(axis=0))])
    loops, counts, uv = [], [], []
    for i in range(count - 1):
        for s in range(sides if closed else sides - 1):
            t = (s + 1) % sides
            loops += [i * sides + s, i * sides + t, (i + 1) * sides + t, (i + 1) * sides + s]
            uv += [(along[i], around[s]), (along[i], around[s + 1]), (along[i + 1], around[s + 1]), (along[i + 1], around[s])]
            counts.append(4)
    if closed:
        for wanted, i, order in ((caps[0], 0, range(sides - 1, -1, -1)), (caps[1], count - 1, range(sides))):
            if wanted:
                loops += [i * sides + s for s in order]
                uv += [(along[i], around[s]) for s in order]
                counts.append(sides)
    return Shape(rings.reshape(-1, 3), loops, counts, uv, np.zeros(len(counts)), [mat])


def rectangle(x, y, radius=0.0, segments=4):
    return rounded([(-x / 2, -y / 2), (x / 2, -y / 2), (x / 2, y / 2), (-x / 2, y / 2)], radius, segments)


def sheet(x, y, mat, columns=1, rows=1, shape=None, unit=False):
    """A flat piece facing up. shape(u, v) from 0 to 1 may give every point a height or a whole new place."""
    u, v = np.meshgrid(np.linspace(0, 1, columns + 1), np.linspace(0, 1, rows + 1))
    u, v = u.ravel(), v.ravel()
    points = np.stack([(u - 0.5) * x, (v - 0.5) * y, np.zeros_like(u)], axis=1)
    if shape is not None:
        result = np.asarray(shape(u, v), dtype=float)
        if result.ndim == 1:
            points[:, 2] = result
        else:
            points = result
    c, r = np.meshgrid(np.arange(columns), np.arange(rows))
    a = (r * (columns + 1) + c).ravel()
    loops = np.stack([a, a + 1, a + columns + 2, a + columns + 1], axis=1).ravel()
    uv = np.stack([u, v], axis=1)[loops]
    if not unit:
        uv = uv * (x, y)
    return Shape(points, loops, np.full(columns * rows, 4), uv, np.zeros(columns * rows), [mat])


def picture(x, y, mat, thickness=0.0, back=None, radius=0.0):
    """A picture facing up with its upper edge towards +y. With a thickness it becomes a plate."""
    if radius > 0:
        corners = np.array(rectangle(x, y, radius))
        points = np.column_stack([corners, np.zeros(len(corners))])
        face = Shape(points, np.arange(len(points)), [len(points)], corners / (x, y) + 0.5, [0], [mat])
    else:
        face = sheet(x, y, mat, unit=True)
    if thickness <= 0:
        return face
    plate = prism(rectangle(x, y, radius), thickness, back or mat, bevel=min(thickness * 0.3, 0.0012))
    return plate + face.move(z=thickness + 0.00015)


# ---------------------------------------------------------------------------------------------------------------------
# Blender operations on shapes
# ---------------------------------------------------------------------------------------------------------------------

def modified(shape, *modifiers):
    """Runs Blender modifiers over a shape. Each one is a type and its settings."""
    thing = shape.to_object("temporary")
    for kind, settings in modifiers:
        modifier = thing.modifiers.new(kind, kind)
        for key, value in settings.items():
            setattr(modifier, key, value)
    result = baked_mesh(thing)
    converted = from_mesh(result)
    drop(thing)
    bpy.data.meshes.remove(result)
    return converted


def baked_mesh(thing):
    graph = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(thing.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)


def drop(thing):
    data = thing.data
    bpy.data.objects.remove(thing, do_unlink=True)
    if data is not None and data.users == 0:
        bpy.data.meshes.remove(data)


def subdivided(shape, levels=2, simple=False):
    return modified(shape, ("SUBSURF", {"levels": levels, "subdivision_type": "SIMPLE" if simple else "CATMULL_CLARK"}))


def thickened(shape, thickness, offset=-1.0):
    return modified(shape, ("SOLIDIFY", {"thickness": thickness, "offset": offset, "use_even_offset": False}))


def remeshed(shape, voxel, smooth=0):
    steps = [("REMESH", {"mode": "VOXEL", "voxel_size": voxel, "use_smooth_shade": True})]
    if smooth:
        steps.append(("SMOOTH", {"factor": 0.5, "iterations": smooth}))
    return modified(shape, *steps)


def cut(shape, other, operation="DIFFERENCE"):
    tool = other.to_object("tool")
    tool.hide_render = True
    result = modified(shape, ("BOOLEAN", {"operation": operation, "object": tool, "solver": "EXACT"}))
    drop(tool)
    return result


def displaced(shape, function):
    """Moves every point along its normal by function(points), in metres."""
    starts = np.repeat(np.arange(len(shape.counts)), shape.counts)
    faces = face_normals(shape.points, shape.loops, shape.counts)
    normal = np.zeros_like(shape.points)
    for axis in range(3):
        normal[:, axis] = np.bincount(shape.loops, faces[starts, axis], len(shape.points))
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-12)
    result = shape.copy()
    result.points = shape.points + normal * np.asarray(function(shape.points)).reshape(-1, 1)
    return result


def finish(objects, angle=48.0):
    """Gives all meshes smooth shading with sharp edges where they belong, and normals that favour the large faces.

    Meshes are shared between copies, so each one is treated once.
    """
    meshes = {}
    for thing in objects:
        if thing.type == "MESH" and thing.data.shape_keys is None:
            meshes.setdefault(thing.data.name, []).append(thing)
    helpers = []
    for things in meshes.values():
        mesh = things[0].data
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(angle))
        helper = bpy.data.objects.new("helper", mesh)
        bpy.context.scene.collection.objects.link(helper)
        # Unity gets triangles where a face has many corners, so nothing is left to its importer.
        triangles = helper.modifiers.new("triangles", "TRIANGULATE")
        triangles.min_vertices = 5
        modifier = helper.modifiers.new("normals", "WEIGHTED_NORMAL")
        modifier.keep_sharp = True
        modifier.weight = 50
        helpers.append((helper, things, mesh))
    graph = bpy.context.evaluated_depsgraph_get()
    for helper, things, mesh in helpers:
        better = bpy.data.meshes.new_from_object(helper.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)
        name = mesh.name
        for thing in things:
            thing.data = better
        bpy.data.objects.remove(helper, do_unlink=True)
        bpy.data.meshes.remove(mesh)
        better.name = name
