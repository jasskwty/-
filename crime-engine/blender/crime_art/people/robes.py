"""Dishdasha, abaya, ghutra and hijab. They are sewn from simple volumes, fall on the body in a cloth simulation, and are baked to light models."""

import math

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy import ndimage
from scipy.sparse import coo_matrix

from ..bake import bake, reduced, unwrap
from ..cloth import simulate
from ..mesh import Shape, cylinder, displaced, from_mesh, join, loft, remeshed, subdivided
from ..textures.noise import smooth, spectral
from . import clothes, faces, human
from .worn import Skin, Worn

HANDS = ("hand", "thumb", "index", "middle", "ring", "pinky")


def decimetres(points):
    """From Blender's metres back to the space of the library, for a body whose floor is 0."""
    return np.stack([points[:, 0], points[:, 2], -points[:, 1]], axis=1) * 10


# ---------------------------------------------------------------------------------------------------------------------
# The body as an obstacle
# ---------------------------------------------------------------------------------------------------------------------

def _share(prefixes):
    names = human.bone_names()
    return human.weights()[:, [i for i, name in enumerate(names) if name.startswith(prefixes)]].sum(1)


def solid(points, chosen=None):
    """The skin of a body, or a part of it, as a shape."""
    quads, _ = human.base().faces("body")
    if chosen is not None:
        quads = quads[chosen[quads].all(1)]
    used, index = np.unique(quads, return_inverse=True)
    return Shape(human.metres(points[used]), index.ravel(), np.full(len(quads), 4), np.zeros((index.size, 2)), np.zeros(len(quads)), ["body"])


def sliced(shape, at, normal):
    """Cuts away everything on the side the normal points to."""
    mesh = shape.to_mesh("slice")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=1e-5, plane_co=at, plane_no=normal, clear_outer=True)
    bm.to_mesh(mesh)
    bm.free()
    result = from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return result


def _neighbours(shape):
    starts = np.concatenate([[0], np.cumsum(shape.counts)[:-1]])
    after = np.arange(len(shape.loops)) + 1
    after[starts + shape.counts - 1] = starts
    a, b = shape.loops, shape.loops[after]
    n = len(shape.points)
    table = coo_matrix((np.ones(2 * len(a)), (np.concatenate([a, b]), np.concatenate([b, a]))), shape=(n, n)).tocsr()
    table.data[:] = 1
    return table, np.asarray(table.sum(1)).ravel()


def bound(shape, body, rounds, skirt=0, waist=None, chosen=None):
    """Weights of cloth: those of the nearest skin, smoothed over the cloth. Below the waist both legs share it."""
    quads, _ = human.base().faces("body")
    if chosen is None:
        chosen = _share(HANDS) < 0.5
    skin = Skin(body, quads[chosen[quads].all(1)])
    places = decimetres(shape.points)
    weights, = skin.carried(places, human.weights())
    table, count = _neighbours(shape)
    count = np.maximum(count, 1)[:, None]
    low = np.zeros((len(places), 1))
    if skirt:
        low = (1 - smooth(places[:, 1], waist - 1.5, waist))[:, None]
    for step in range(max(rounds, skirt)):
        blended = 0.5 * weights + 0.5 * (table @ weights) / count
        share = (step < rounds) * (1 - low) + (step < skirt) * low
        weights = weights * (1 - share) + blended * share
    return Worn(shape, weights / weights.sum(1, keepdims=True))


# ---------------------------------------------------------------------------------------------------------------------
# Robes
# ---------------------------------------------------------------------------------------------------------------------

def _outline(half, front, back, middle, z, count=56, power=2.5):
    """An oval ring around the body."""
    angle = np.arange(count) * 2 * math.pi / count
    c, s = np.cos(angle), np.sin(angle)
    x = np.sign(s) * np.abs(s) ** (2 / power) * half
    y = -np.sign(c) * np.abs(c) ** (2 / power) * np.where(c > 0, front, back)
    return np.stack([x, middle + y, np.full(count, z)], axis=1)


def _arm(points, radii, side):
    """A sleeve as rings along the arm that stay upright."""
    rings = []
    line = np.array(points)
    tangent = np.gradient(line, axis=0)
    for at, way, radius in zip(line, tangent, radii):
        way = way / np.linalg.norm(way)
        out = np.cross(way, [0.0, 1.0, 0.0])
        out /= np.linalg.norm(out)
        up = np.cross(out, way)
        angle = np.arange(32) * 2 * math.pi / 32 * side
        rings.append(at + out * np.cos(angle)[:, None] * radius + up * np.sin(angle)[:, None] * radius)
    return np.array(rings)


def robe(gender, ease, sleeve, flare, hem, voxel=0.0115, frames=36):
    """A long garment. ease: room around chest and hips in metres, sleeve: room at shoulder, elbow and wrist."""
    body = faces.body(gender)
    points = human.metres(body)
    joints = {name: (human.metres(a), human.metres(b)) for name, (a, b) in human.joints(body).items()}
    arms = _share(("upperarm", "lowerarm") + HANDS) > 0.35
    trunk = points[:13380][~arms[:13380]]
    neck = joints["neck_01"][0]
    ankle = joints["foot_l"][0][2]
    middle = joints["spine_01"][0][1]
    top, bottom = neck[2] + (0.056 if gender == "male" else 0.046), ankle + hem
    levels = np.arange(top + 0.024, bottom - 0.03, -0.012)
    half, front, back = [], [], []
    for z in levels:
        distance = np.abs(trunk[:, 2] - z)
        near = trunk[distance < max(0.010, np.sort(distance)[40])]
        half.append(np.abs(near[:, 0]).max())
        front.append(middle - near[:, 1].min())
        back.append(near[:, 1].max() - middle)
    half, front, back = (np.array(v) for v in (half, front, back))
    chest = int(np.argmax(levels < joints["spine_03"][0][2]))
    # From the chest down cloth hangs from the widest place above it.
    for values in (half, front, back):
        values[chest:] = np.maximum.accumulate(values[chest:])
    down = np.clip(levels[chest] - levels, 0, None)
    room = smooth(-levels, -top + 0.02, -top + 0.16) * ease + down * flare
    width = ndimage.gaussian_filter1d(half + room, 2.5, mode="nearest")
    ahead, behind = (ndimage.gaussian_filter1d(v + room * 0.9, 2.5, mode="nearest") for v in (front, back))
    rings = np.array([_outline(w, f, b, middle, z) for w, f, b, z in zip(width, ahead, behind, levels)])
    parts = [loft(rings, "cloth")]
    for side in ("l", "r"):
        shoulder, elbow, wrist = joints[f"upperarm_{side}"][0], joints[f"lowerarm_{side}"][0], joints[f"hand_{side}"][0]
        inner = joints[f"clavicle_{side}"][0] * 0.35 + shoulder * 0.65
        beyond = wrist + (wrist - elbow) / np.linalg.norm(wrist - elbow) * 0.05
        t = np.linspace(0, 1, 9)[1:, None]
        line = np.concatenate([[inner], shoulder + (elbow - shoulder) * t * 1.0, elbow + (beyond - elbow) * t])
        arm = 0.066 if gender == "male" else 0.056
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]) / 0.60
        radius = np.interp(along, [0.0, 0.18, 0.55, 1.0], [arm + sleeve[0], arm + sleeve[0], arm * 0.78 + sleeve[1], arm * 0.52 + sleeve[2]])
        parts.append(loft(_arm(line, radius, 1 if side == "l" else -1), "cloth"))
    start = remeshed(join(parts), voxel, smooth=8)
    start = sliced(start, (0, 0, bottom), (0, 0, -1))
    # The opening at the neck leans forward.
    opening = np.array([0, neck[1], top - 0.012])
    start = sliced(start, opening, (0, -0.42, 0.91))
    for side in ("l", "r"):
        elbow, wrist = joints[f"lowerarm_{side}"][0], joints[f"hand_{side}"][0]
        way = (wrist - elbow) / np.linalg.norm(wrist - elbow)
        # Only the end of the sleeve lies beyond this plane, because the arms hang away from the body.
        start = _cut_sleeve(start, wrist + way * 0.004, way, 1 if side == "l" else -1)
    obstacle = solid(body)

    def pins(places):
        rise = ((places - opening) @ np.array([0, -0.42, 0.91]))
        return np.clip(smooth(rise, -0.035, -0.012) + 0.25 * smooth(places[:, 2], joints["upperarm_l"][0][2] + 0.02, top) * (np.abs(places[:, 0]) < 0.17), 0, 1)

    fallen = simulate(start, [obstacle], frames=frames, pins=pins, stiffness=18.0, bending=0.6, mass=0.35, friction=8.0, distance=0.005, self_distance=0.0, quality=5)
    return fallen, body


def _cut_sleeve(shape, at, way, side):
    """Cuts across one arm only: faces far from the wrist stay untouched."""
    mesh = shape.to_mesh("sleeve")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    near = [v for v in bm.verts if v.co.x * side > 0.30 and np.linalg.norm(np.array(v.co) - at) < 0.30]
    chosen = set(near)
    edges = [e for e in bm.edges if e.verts[0] in chosen and e.verts[1] in chosen]
    area = [f for f in bm.faces if all(v in chosen for v in f.verts)]
    bmesh.ops.bisect_plane(bm, geom=near + edges + area, dist=1e-5, plane_co=at, plane_no=way, clear_outer=True)
    bm.to_mesh(mesh)
    bm.free()
    result = from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return result


def _creased(shape, body, amount, seed, detail=1):
    """The fallen cloth with fine creases where the body bends."""
    fine = subdivided(shape, detail)
    rng = np.random.default_rng(seed)
    return displaced(fine, lambda places: clothes.folds(decimetres(places) * 100, body, rng, amount) / 1000)


def _on_front(surface, tree, x, z, lift):
    """Places on the front of a garment, seen from ahead."""
    result = []
    for a, b in zip(x, z):
        hit = tree.ray_cast((a, -1.0, b), (0, 1, 0))
        result.append(np.array(hit[0]) + np.array(hit[1]) * lift)
    return np.array(result)


def _tree(shape):
    starts = np.concatenate([[0], np.cumsum(shape.counts)[:-1]])
    return BVHTree.FromPolygons(shape.points.tolist(), [shape.loops[s:s + c].tolist() for s, c in zip(starts, shape.counts)])


def _band(shape, tree, x, top, bottom, width, mat, lift=0.0022, buttons=0, metal=None):
    """The strip with buttons on the chest."""
    rows = np.linspace(top, bottom, 22)
    columns = np.array([-1.0, -0.94, 0.0, 0.94, 1.0]) * width / 2
    raise_ = np.array([-0.0015, 1.0, 1.15, 1.0, -0.0015]) * lift
    grid = np.array([_on_front(shape, tree, x + columns, np.full(5, z), 0) for z in rows])
    grid[..., 1] -= raise_
    index = np.arange(grid[..., 0].size).reshape(grid.shape[:2])
    loops = np.stack([index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]], axis=-1).reshape(-1)
    uv = np.stack(np.broadcast_arrays((columns + 0.05)[None] * 4, rows[:, None] * 4), axis=-1).reshape(-1, 2)
    parts = [Shape(grid.reshape(-1, 3), loops, np.full(len(loops) // 4, 4), uv[loops], np.zeros(len(loops) // 4), [mat])]
    for z in np.linspace(top - 0.018, bottom + 0.02, buttons):
        place = _on_front(shape, tree, [x], [z], 0)[0]
        parts.append(cylinder(0.0055, 0.0022, metal, bevel=0.0007, sides=16).turn(x=90).move(place[0], place[1] - lift - 0.0004, place[2]))
    return join(parts)


def _collar(shape, opening, normal, height, mat, thick=0.0022):
    """A stand-up band along the border at the neck."""
    away = (shape.points - opening) @ normal
    rim = shape.points[np.abs(away) < 0.004]
    middle = rim.mean(0)
    angle = np.arctan2(rim[:, 0] - middle[0], -(rim[:, 1] - middle[1]))
    order = np.argsort(angle)
    turn = np.linspace(-math.pi, math.pi, 49)[:-1]
    ring = np.stack([np.interp(turn, angle[order], rim[order][:, i], period=2 * math.pi) for i in range(3)], axis=1)
    ring = ndimage.gaussian_filter1d(ring, 1.5, axis=0, mode="wrap")
    out = ring - middle
    out -= (out @ normal)[:, None] * normal
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    rings = [ring - normal * 0.006 + out * thick * 0.6, ring + normal * 0.002 + out * thick, ring + normal * height * 0.6 + out * (thick - 0.002), ring + normal * height - out * 0.003,
             ring + normal * height - out * (0.003 + thick), ring + normal * height * 0.5 - out * (0.001 + thick), ring - normal * 0.006 - out * thick]
    band = loft(np.array(rings), mat, closed=True, caps=(False, False))
    return band


def dishdasha():
    """The long white shirt of the men with a band collar and hidden buttons on the chest."""
    fallen, body = robe("male", ease=0.030, sleeve=(0.018, 0.022, 0.026), flare=0.045, hem=0.055)
    neck = human.metres(human.joints(body)["neck_01"][0])
    normal = np.array([0, -0.42, 0.91]) / np.linalg.norm([0, -0.42, 0.91])
    opening = np.array([0, neck[1], neck[2] + 0.044])
    tree = _tree(fallen)
    band = _band(fallen, tree, 0.0, neck[2] - 0.030, neck[2] - 0.30, 0.032, "FabricTintPlain", buttons=4, metal="ButtonPearl")
    collar = _collar(fallen, opening, normal, 0.026, "FabricTintPlain")
    return _game("FabricTintDishdasha", fallen, body, 7000, [band, collar], 0.55, 5)


def abaya():
    """A wide black gown with open sleeves."""
    fallen, body = robe("female", ease=0.060, sleeve=(0.030, 0.050, 0.085), flare=0.085, hem=0.035)
    neck = human.metres(human.joints(body)["neck_01"][0])
    normal = np.array([0, -0.42, 0.91]) / np.linalg.norm([0, -0.42, 0.91])
    opening = np.array([0, neck[1], neck[2] + 0.034])
    tree = _tree(fallen)
    ankle = human.metres(human.joints(body)["foot_l"][0])[2]
    trim = [_band(fallen, tree, 0.0, neck[2] - 0.035, ankle + 0.05, 0.030, "AbayaTrim", lift=0.0016)]
    trim.append(_collar(fallen, opening, normal, 0.012, "AbayaTrim"))
    return _game("FabricTintAbaya", fallen, body, 7000, trim, 0.45, 6)


def _game(name, fallen, body, faces_, extras, creases, seed, size=2048):
    high = _creased(fallen, body, creases, seed).paint("ClothWhite")
    low = unwrap(reduced(fallen, faces_), 66)
    low = bake(name, high, low, size, 0.012, 0.35, samples=24, double=True, smooth=(0.0, 0.62), detail="Weave", repeat=22.0)
    waist = human.joints(body)["thigh_l"][0][1]
    pieces = [bound(low, body, 4, skirt=70, waist=waist)]
    pieces += [bound(extra, body, 2, skirt=30, waist=waist) for extra in extras]
    return sum(pieces)


# ---------------------------------------------------------------------------------------------------------------------
# Head covers
# ---------------------------------------------------------------------------------------------------------------------

AROUND = 336


class Drape:
    """Cloth laid over head and shoulders: rings around a vertical axis, held out by whatever lies below.

    The rings above the eyes are cones around the middle of the head, those below are level. hem gives the height of
    the lower border for every direction, as a function of the angle from the front.
    """

    def __init__(self, body, heads, garments, hem, room, span, up=60, down=140, rows=250):
        self.joints = {name: (human.metres(a), human.metres(b)) for name, (a, b) in human.joints(body).items()}
        eyes = faces.eyes(body)
        self.eye = (human.metres(eyes["l"].centre) + human.metres(eyes["r"].centre)) / 2
        self.axis = self.joints["head"][0][1] - 0.006
        self.head, self.neck = self.joints["head"][0][2], self.joints["neck_01"][0][2]
        self.trees = [_tree(shape) for shape in garments]
        middle = np.array([0, self.axis, self.eye[2] + 0.005])
        turn = np.linspace(-math.pi, math.pi, AROUND, endpoint=False)
        out = np.stack([np.sin(turn), -np.cos(turn), np.zeros(AROUND)], axis=1)
        tree = _tree(join([*heads, *garments]))

        def distance(origin, way):
            hit = tree.ray_cast(tuple(origin + way * 0.9), tuple(-way), 0.9)
            return 0.9 - hit[3] if hit[0] is not None else 0.0

        polar = np.linspace(0, math.pi / 2, up + 1)[1:]
        rise = np.array([0, 0, 1.0])
        upper = np.array([[distance(middle, o * math.sin(a) + rise * math.cos(a)) for o in out] for a in polar])
        self.hem = hem(np.abs(turn))
        levels = np.linspace(middle[2], self.hem.min() - 0.03, down + 1)[1:]
        lower = np.array([[distance(np.array([0, self.axis, z]), o) for o in out] for z in levels])
        # Cloth spans from the head to the shoulders instead of following the neck.
        for i in range(AROUND):
            reached = levels > self.hem[i] - 0.03
            line = lower[reached, i]
            lower[reached, i] += (_above(levels[reached], line) - line) * span
            lower[~reached, i] = lower[reached, i][-1]
        wide = AROUND / 40
        upper = ndimage.gaussian_filter(upper, (2.0, wide), mode=("nearest", "wrap")) + room[0]
        lower = ndimage.gaussian_filter(lower, (4.0, wide), mode=("nearest", "wrap"))
        lower += room[0] + (room[1] - room[0]) * smooth(-levels, -self.head - 0.01, -self.neck)[:, None]
        cap = middle + (out[None] * np.sin(polar)[:, None, None] + rise * np.cos(polar)[:, None, None]) * upper[..., None]
        fall = np.stack([out[None, :, 0] * lower, self.axis + out[None, :, 1] * lower, np.repeat(levels[:, None], AROUND, axis=1)], axis=-1)
        points = ndimage.gaussian_filter1d(np.concatenate([cap, fall]), 1.2, axis=0, mode="nearest")
        # Equal steps along the cloth.
        self.points = np.zeros((rows, AROUND, 3))
        for i in range(AROUND):
            along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points[:, i], axis=0), axis=1))])
            for axis in range(3):
                self.points[:, i, axis] = np.interp(np.linspace(0, along[-1], rows), along, points[:, i, axis])
        self.points = ndimage.gaussian_filter1d(self.points, 1.5, axis=0, mode="nearest")
        self.turn, self.out = turn, out
        self.settle()

    def settle(self, gap=0.0045, rounds=4):
        """Nowhere may the cloth dive into the garment it lies on."""
        kind = ("nearest", "wrap")
        for _ in range(rounds):
            shift = np.zeros_like(self.points)
            for tree in self.trees:
                for index, place in enumerate(self.points.reshape(-1, 3)):
                    at, normal, _, distance = tree.find_nearest(place.tolist(), 0.04)
                    if at is None:
                        continue
                    height = (place[0] - at[0]) * normal[0] + (place[1] - at[1]) * normal[1] + (place[2] - at[2]) * normal[2]
                    if height < gap and (height > 0 or distance < 0.03):
                        push = np.array(normal) * (gap + 0.0005 - height)
                        row, column = divmod(index, AROUND)
                        if push @ push > shift[row, column] @ shift[row, column]:
                            shift[row, column] = push
            size = np.linalg.norm(shift, axis=-1)
            if size.max() < 1e-4:
                break
            # Neighbours follow, so that no spikes appear.
            way = ndimage.gaussian_filter(shift, (3, 3, 0), mode=(*kind, "nearest"))
            way /= np.maximum(np.linalg.norm(way, axis=-1, keepdims=True), 1e-12)
            size = ndimage.gaussian_filter(ndimage.maximum_filter(size, (7, 7), mode=kind), (2.2, 2.2), mode=kind)
            self.points = self.points + way * size[..., None]

    def pushed(self, height):
        """Moves the cloth along its normals. height has one value for every point, in metres."""
        normal = np.cross(np.roll(self.points, -1, axis=1) - np.roll(self.points, 1, axis=1), np.gradient(self.points, axis=0))
        normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-9)
        if (normal[len(normal) // 3] * self.out).sum(1).mean() < 0:
            normal = -normal
        self.points = self.points + normal * height[..., None]
        self.settle()

    def radius(self, levels):
        """How far the cloth lies from the axis at a height given for every direction."""
        ring = np.linalg.norm(self.points[..., :2] - [0, self.axis], axis=-1)
        return np.array([np.interp(z, self.points[::-1, i, 2], ring[::-1, i]) for i, z in enumerate(levels)])

    def cut(self, opening, wave=0.0):
        """Cuts out the face, where opening(points) is below 1, and everything below the hem."""
        rows = len(self.points)
        grid = np.arange(rows * AROUND).reshape(rows, AROUND)
        after = np.roll(grid, -1, axis=1)
        quads = np.stack([grid[:-1], grid[1:], after[1:], after[:-1]], axis=-1).reshape(-1, 4)
        flat = self.points.reshape(-1, 3)
        polygons = np.concatenate([quads, np.stack([np.full(AROUND, len(flat)), grid[0], after[0], after[0]], axis=1)])
        flat = np.append(flat, [[0, self.axis, self.points[0, :, 2].max() + 0.0006]], axis=0)
        polygons = [list(dict.fromkeys(row)) for row in polygons.tolist()]
        flat, polygons = _clipped(flat, polygons, np.where(flat[:, 1] < self.axis - 0.01, opening(flat) - 1, 1.0))
        bearing = np.arctan2(flat[:, 0], self.axis - flat[:, 1])
        flat, polygons = _clipped(flat, polygons, flat[:, 2] - np.interp(bearing, self.turn, self.hem + wave, period=2 * math.pi))
        counts = np.array([len(polygon) for polygon in polygons])
        loops = np.concatenate([np.array(polygon) for polygon in polygons])
        shape = Shape(flat, loops, counts, np.zeros((len(loops), 2)), np.zeros(len(counts)), ["ClothWhite"])
        return _hemmed(_tidied(shape), 0.007, 0.0025)


def _heads(gender, prefixes, open_mouth=0.0):
    """The skin of all four heads and of the shoulders below them, as shapes."""
    near = np.zeros(len(human.base().points), dtype=bool)
    near[:13380] = _share(prefixes)[:13380] > 0.4
    shapes = []
    for variant in range(4):
        points = faces.head(gender, variant)
        if open_mouth:
            points = points + faces.expressions(gender, variant)["jawOpen"] * open_mouth
        shapes.append(solid(points, near))
    return shapes


def _fixed(shape, body, stiff=0.0):
    """Weights of a head cover: the head above the jaw, the shoulders below, and a soft change along the neck."""
    names = human.bone_names()
    quads, _ = human.base().faces("body")
    chosen = _share(HANDS + ("lowerarm",)) < 0.5
    joints = human.joints(body)
    head, neck = joints["head"][0][1], joints["neck_01"][0][1]
    places = decimetres(shape.points)
    lower, = Skin(body, quads[chosen[quads].all(1)]).carried(places, human.weights())
    # What hangs far down follows the chest more than the arms.
    arms = [i for i, name in enumerate(names) if name.startswith("upperarm")]
    moved = lower[:, arms].sum(1) * 0.6
    lower[:, arms] *= 0.4
    lower[:, names.index("spine_03")] += moved
    upper = np.zeros_like(lower)
    upper[:, names.index("head")] = 1
    share = smooth(places[:, 1], neck + 0.1 + stiff, head + 0.35 + stiff)[:, None]
    weights = upper * share + lower * (1 - share)
    table, count = _neighbours(shape)
    for _ in range(14):
        weights = 0.5 * weights + 0.5 * (table @ weights) / np.maximum(count, 1)[:, None]
    return Worn(shape, weights / weights.sum(1, keepdims=True))


def ghutra(robe_shape):
    """A square cloth folded to a triangle. It frames the face, lies on the shoulders and falls to a point on the back."""
    body = faces.body("male")
    rng = np.random.default_rng(12)
    shoulder = human.metres(human.joints(body)["upperarm_l"][0])[2] + 0.045

    def hem(bearing):
        """Long corners in front, short on the shoulders, a point on the back."""
        low = np.interp(np.degrees(bearing), [0, 36, 52, 74, 92, 120, 150, 180], [-0.30, -0.33, -0.26, -0.115, -0.065, -0.10, -0.22, -0.34])
        return shoulder + ndimage.gaussian_filter1d(low, 2.5, mode="wrap")

    drape = Drape(body, _heads("male", ("head", "neck", "clavicle", "spine_03", "spine_02")), [robe_shape], hem, room=(0.008, 0.015), span=0.9)
    points, eye = drape.points, drape.eye[2]
    brow, corner, wide = eye + 0.054, eye - 0.015, 0.079
    band = eye + 0.066

    def half(z):
        """Half the width of the opening. It widens towards the chest."""
        return wide + 0.032 * smooth(-z, -drape.head, -shoulder + 0.10)

    def opening(p):
        return ((np.abs(p[:, 0]) / half(p[:, 2])) ** 5 + (np.clip(p[:, 2] - corner, 0, None) / (brow - corner)) ** 5) ** 0.2

    # Folds start at the cord and fall along the cloth: lines of equal share between the front edge and the back.
    field = np.where(points[..., 1] < drape.axis - 0.01, opening(points.reshape(-1, 3)).reshape(points.shape[:2]), 9.0)
    bearing = np.abs(drape.turn)
    ahead = AROUND // 2
    edge = np.zeros(len(points))
    for i, row in enumerate(field[:, ahead:]):
        inside = np.flatnonzero(row < 1)
        if len(inside):
            last = inside[-1]
            edge[i] = bearing[ahead + last] + (1 - row[last]) / max(row[last + 1] - row[last], 1e-6) * (2 * math.pi / AROUND)
    edge = ndimage.gaussian_filter1d(edge, 6)
    share = np.clip((bearing[None] - edge[:, None]) / (math.pi - edge[:, None]), 0, 1) * np.where(drape.turn < 0, -1, 1) * 0.5
    z = points[..., 2]
    first, second = (spectral(512, rng, low, high, 0.7, (1.0, 7.0)) for low, high in ((9, 22), (22, 64)))
    row = np.clip((shoulder + 0.35 - z) / 1.1, 0, 0.99) * 512

    def read(noise):
        return ndimage.map_coordinates(noise, [row, share * 512 % 512], order=1, mode="wrap")

    hanging = smooth(-z, -band, -drape.neck + 0.02)
    n, m = read(first), read(second)
    crease = (0.0004 + 0.0105 * hanging) * (0.75 * n + 0.7 * (0.8 - np.sqrt(n ** 2 + 0.03))) + (0.0003 + 0.0022 * hanging) * m
    # Beside the face the cloth falls in two deep folds.
    beside = np.where(field < 8, field - 1, 9.0)
    crease += 0.007 * hanging * np.cos(np.clip(beside, 0, 0.9) / 0.9 * 4 * math.pi) * (beside < 0.9) * (beside > 0)
    crease *= 0.35 + 0.65 * smooth(np.abs(beside), 0.0, 0.10)
    front = smooth(-points[..., 1], -drape.axis + 0.05, -drape.axis + 0.09)
    crease += 0.0035 * np.exp(-np.abs(points[..., 0]) / 0.009) * front * smooth(z, brow - 0.01, brow) * (1 - smooth(z, band - 0.01, band + 0.02))
    # The cord presses the cloth against the head.
    crease -= 0.0028 * np.exp(-((z - band - 0.006) / 0.011) ** 2)
    drape.pushed(crease)
    high = drape.cut(opening, 0.004 * np.sin(drape.turn * 17))
    game = unwrap(reduced(high, 6500), 66)
    game = bake("Ghutra", high, game, 1024, 0.010, 0.2, samples=24, double=True, smooth=(0.0, 0.6), detail="Weave", repeat=14.0)

    # The agal: two black cords around the head, a little higher in front.
    rings = []
    for lift in (0.0, 0.0125):
        height = band + lift + 0.010 * np.cos(drape.turn)
        reach = ndimage.gaussian_filter1d(drape.radius(height), 4, mode="wrap") + 0.0050
        line = np.stack([drape.out[:, 0] * reach, drape.axis + drape.out[:, 1] * reach, height], axis=1)[::3]
        out = drape.out[::3]
        count, sides = len(line), 10
        section = np.arange(sides) * 2 * math.pi / sides
        cord = line[:, None] + (out[:, None] * np.cos(section)[None, :, None] + np.array([0, 0, 1.0]) * np.sin(section)[None, :, None]) * 0.0066
        grid = np.arange(count * sides).reshape(count, sides)
        after = np.roll(grid, -1, axis=0)
        quads = np.stack([grid, after, np.roll(after, -1, axis=1), np.roll(grid, -1, axis=1)], axis=-1).reshape(-1, 4)
        u = np.arange(count + 1) * 0.0078
        u = np.repeat(np.stack([u[:-1], u[1:], u[1:], u[:-1]], axis=1), sides, axis=0)
        v = np.tile(np.stack([np.arange(sides), np.arange(sides), np.arange(sides) + 1, np.arange(sides) + 1], axis=1), (count, 1)) * 0.0042
        rings.append(Shape(cord.reshape(-1, 3), quads.ravel(), np.full(len(quads), 4), np.stack([u, v], axis=-1).reshape(-1, 2), np.zeros(len(quads)), ["Agal"]))
    cords = join(rings)
    weights = np.zeros((len(cords.points), len(human.bone_names())))
    weights[:, human.bone_names().index("head")] = 1
    return _fixed(game, body) + Worn(cords, weights)


def hijab(gown_shape):
    """A scarf around head and neck that fits over every outfit. Its folds run around the face and across the chest."""
    body = faces.body("female")
    rng = np.random.default_rng(31)
    parts = ("head", "neck", "clavicle", "upperarm", "spine_03", "spine_02")
    speaking = _heads("female", parts, 0.45)
    outfits = [clothes.outfit(kind, "female", 0.0).shape for kind in ("Suit", "ShirtAndTrousers", "Workwear")]
    chest = human.metres(human.joints(body)["spine_03"][1])[2]

    def hem(bearing):
        """Falls to a round point on the chest and is short on the shoulders."""
        low = np.interp(np.degrees(bearing), [0, 25, 50, 80, 110, 140, 180], [-0.05, -0.04, 0.0, 0.045, 0.045, 0.015, -0.01])
        return chest + ndimage.gaussian_filter1d(low, 6, mode="wrap")

    drape = Drape(body, [*speaking, *_heads("female", parts)], [gown_shape, *outfits], hem, room=(0.0085, 0.017), span=0.72)
    points, eye = drape.points, drape.eye
    jaw = min(shape.points[_chin(shape, eye)][2] for shape in speaking)
    brow = eye[2] + 0.062
    height, centre = (brow - jaw) / 2 + 0.002, (brow + jaw) / 2

    def opening(p):
        """An oval seen from the front, wider at the cheeks than at the chin."""
        rise = (p[..., 2] - centre) / height
        return np.sqrt((p[..., 0] / (0.0665 * (1.0 + 0.10 * np.clip(rise, -1, 1)))) ** 2 + rise ** 2)

    # Folds follow the opening: rings around it that fade into the hanging part.
    ring = (opening(points) + np.clip(points[..., 1] - drape.axis + 0.01, 0, None) * 12) * 0.085
    bearing = np.arctan2(points[..., 0], points[..., 2] - centre) / (2 * math.pi) % 1
    first, second = (spectral(512, rng, low, high, 0.8, (5.0, 1.0)) for low, high in ((10, 26), (24, 70)))

    def read(noise, twist):
        return ndimage.map_coordinates(noise, [(ring + twist * np.sin(bearing * 2 * math.pi)) / 0.36 * 512 % 512, bearing * 512], order=1, mode="wrap")

    n, m = read(first, 0.012), read(second, -0.008)
    hanging = smooth(-points[..., 2], -drape.head - 0.03, -drape.neck - 0.01)
    # On the back they fall straight down.
    third = spectral(512, rng, 5, 16, 0.8, (1.0, 6.0))
    k = ndimage.map_coordinates(third, [points[..., 2] / 0.7 * 512 % 512, np.broadcast_to((drape.turn / (2 * math.pi) + 0.5) * 512, points.shape[:2])], order=1, mode="wrap")
    behind = smooth(points[..., 1], drape.axis - 0.01, drape.axis + 0.055)
    n, m = n * (1 - behind) + k * behind, m * (1 - behind)
    crease = (0.0011 + (0.0042 + 0.0020 * behind) * hanging) * (0.7 * n + 0.6 * (0.8 - np.sqrt(n ** 2 + 0.03))) + (0.0004 + 0.0011 * hanging) * m
    drape.pushed(crease * np.where(points[..., 1] < drape.axis - 0.01, smooth(opening(points), 1.0, 1.25), 1.0))
    high = drape.cut(opening, 0.005 * np.sin(drape.turn * 7 + 0.6))
    game = unwrap(reduced(high, 6500), 66)
    game = bake("FabricTintHijab", high, game, 1024, 0.010, 0.2, samples=24, double=True, smooth=(0.0, 0.6), detail="Weave", repeat=12.0)
    return _fixed(game, body, stiff=-0.1)


def _chin(shape, eye):
    """The lowest point of the front of a face near the middle."""
    p = shape.points
    face = (np.abs(p[:, 0]) < 0.012) & (p[:, 2] < eye[2] - 0.07) & (p[:, 2] > eye[2] - 0.15)
    front = p[face][:, 1].min()
    under = face & (p[:, 1] < front + 0.022)
    return int(np.flatnonzero(under)[np.argmin(p[under][:, 2])])


def _above(z, value):
    """The upper hull of a profile."""
    order = np.argsort(z)
    x, y = z[order], value[order]
    hull = []
    for i in range(len(x)):
        while len(hull) >= 2 and (x[hull[-1]] - x[hull[-2]]) * (y[i] - y[hull[-2]]) - (y[hull[-1]] - y[hull[-2]]) * (x[i] - x[hull[-2]]) >= 0:
            hull.pop()
        hull.append(i)
    result = np.empty_like(value)
    result[order] = np.interp(x, x[hull], y[hull])
    return result


def _clipped(points, polygons, value):
    """Cuts polygons along the line where value is 0 and keeps the positive side."""
    points, made, result = list(points), {}, []

    def crossing(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            a, b = key
            made[key] = len(points)
            points.append(points[a] + (points[b] - points[a]) * value[a] / (value[a] - value[b]))
        return made[key]

    for polygon in polygons:
        inside = [value[i] > 0 for i in polygon]
        if all(inside):
            result.append(polygon)
        elif any(inside):
            kept = []
            for i, here in enumerate(polygon):
                after = polygon[(i + 1) % len(polygon)]
                if value[here] > 0:
                    kept.append(here)
                if (value[here] > 0) != (value[after] > 0):
                    kept.append(crossing(here, after))
            result.append(kept)
    return np.array(points), result


def _tidied(shape):
    """Drops points without faces and merges doubles."""
    mesh = shape.to_mesh("tidy")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    result = from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return result


def _hemmed(shape, depth, thick):
    """Turns the borders inwards, so that cloth has a thickness where one sees its edge."""
    mesh = shape.to_mesh("hem")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    normals = {v.index: v.normal.copy() for v in bm.verts}
    edges = [e for e in bm.edges if len(e.link_faces) == 1]
    inward = {}
    for e in edges:
        face = e.link_faces[0]
        for v in e.verts:
            inward.setdefault(v.index, []).append(face.calc_center_median() - v.co)
    made = bmesh.ops.extrude_edge_only(bm, edges=edges)["geom"]
    fresh = [g for g in made if isinstance(g, bmesh.types.BMVert)]
    old = {tuple(round(c, 7) for c in v.co): v.index for v in bm.verts if v.index in inward}
    for v in fresh:
        index = old.get(tuple(round(c, 7) for c in v.co))
        if index is None:
            continue
        way = sum(inward[index][1:], inward[index][0].copy())
        way.normalize()
        v.co += way * depth * 0.4 - normals[index] * (thick + depth * 0.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    result = from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return result
