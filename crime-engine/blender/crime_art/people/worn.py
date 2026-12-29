"""Pieces that hang on the skeleton: a shape, its weights, and how its points follow the expressions of the face."""

from dataclasses import dataclass, field

import bpy
import numpy as np
from scipy.spatial import cKDTree

from ..mesh import Shape, join
from . import atlas, human


@dataclass
class Worn:
    shape: Shape                                      # Metres
    weights: np.ndarray                               # Points by bones, in the order of human.bone_names()
    moves: dict = field(default_factory=dict)         # Expression: movement of every point in metres
    normals: np.ndarray = None                        # Own normals per point, for hair

    def __add__(self, other):
        sizes = len(self.shape.points), len(other.shape.points)
        moves = {}
        for name in {**self.moves, **other.moves}:
            moves[name] = np.concatenate([piece.moves.get(name, np.zeros((size, 3))) for piece, size in zip((self, other), sizes)])
        normals = None
        if self.normals is not None or other.normals is not None:
            normals = np.concatenate([np.zeros((size, 3)) if piece.normals is None else piece.normals for piece, size in zip((self, other), sizes)])
        return Worn(join([self.shape, other.shape]), np.concatenate([self.weights, other.weights]), moves, normals)

    def __radd__(self, other):
        return self if other == 0 else other + self

    def to_object(self, name, armature=None):
        """A mesh with vertex groups and shape keys, bound to the skeleton."""
        thing = self.shape.to_object(name)
        assert len(thing.data.vertices) == len(self.weights), f"{name}: Blender dropped points"
        thing.data.shade_smooth()
        if self.normals is not None:
            # A zero means: as the surface says.
            thing.data.normals_split_custom_set_from_vertices(self.normals.tolist())
        bones = human.bone_names()
        table = _limited(self.weights)
        for index in np.flatnonzero(table.max(0) > 0):
            group = thing.vertex_groups.new(name=bones[index])
            column = table[:, index]
            steps = np.round(column * 255).astype(int)
            for step in np.unique(steps[steps > 0]):
                group.add(np.flatnonzero(steps == step).tolist(), step / 255, "REPLACE")
        if self.moves:
            thing.shape_key_add(name="Basis", from_mix=False)
            for expression, moved in self.moves.items():
                key = thing.shape_key_add(name=expression, from_mix=False)
                key.points.foreach_set("co", (self.shape.points + moved).ravel())
                key.value = 0.0
        if armature is not None:
            thing.parent = armature
            thing.modifiers.new("skeleton", "ARMATURE").object = armature
        return thing


def _limited(weights, count=4):
    """The game follows four bones per point."""
    table = weights.copy()
    if table.shape[1] > count:
        smallest = np.partition(table, -count, axis=1)[:, -count][:, None]
        table[table < smallest] = 0
    return table / np.maximum(table.sum(1, keepdims=True), 1e-9)


def only(bone, count):
    """Weights of a rigid piece."""
    table = np.zeros((count, len(human.bone_names())))
    table[:, human.bone_names().index(bone)] = 1
    return table


def shape_of(points, faces, uv, mat, counts=None):
    """faces: number of the point for each corner, uv: a coordinate for each corner."""
    faces = np.asarray(faces)
    counts = np.full(len(faces), faces.shape[1]) if counts is None else np.asarray(counts)
    return Shape(points, faces.ravel(), counts, np.asarray(uv).reshape(-1, 2), np.zeros(len(counts)), [mat])


def compact(points, faces, *more):
    """Leaves out points that no face uses. Returns the points, the faces and every further table with fewer rows."""
    used, index = np.unique(faces, return_inverse=True)
    return (points[used], index.reshape(np.shape(faces)), *[table[used] for table in more])


def from_library(piece, body, mat, floor, moves=None, bone=None, keep=None):
    """A thing of the library on a body. moves are movements of the base mesh in decimetres."""
    points = piece.on(body)
    corners = np.concatenate([c for c, _ in piece.mesh.groups.values()])
    counts = np.concatenate([n for _, n in piece.mesh.groups.values()])
    if keep is not None:
        # keep(points in decimetres) tells which points stay. A face stays with all its corners.
        starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
        stays = np.logical_and.reduceat(keep(points)[corners[:, 0]], starts)
        corners, counts = corners[np.repeat(stays, counts)], counts[stays]
    used, loops = np.unique(corners[:, 0], return_inverse=True)
    size = np.array([abs(body[a, axis] - body[b, axis]) / d if d else 1.0 for axis, (a, b, d) in enumerate(piece.scales)])
    shape = Shape(human.metres(points[used], floor), loops, counts, piece.mesh.uv[corners[:, 1]], np.zeros(len(counts)), [mat])
    weights = only(bone, len(used)) if bone else piece.carried(human.weights())[used]
    del size
    return Worn(shape, weights, {name: human.metres(piece.carried(moved))[used] for name, moved in (moves or {}).items()})


class Skin:
    """Finds the place on the body that lies next to a point and lends its weights and movements."""

    def __init__(self, points, faces):
        self.points = points
        self.triangles = atlas.triangles(faces)
        self.corners = points[self.triangles]
        self.tree = cKDTree(self.corners.mean(1))

    def anchors(self, places, candidates=12):
        """For each place: three points of the base mesh, their shares, and the distance."""
        _, near = self.tree.query(places, k=candidates, workers=-1)
        best, shares, chosen = np.full(len(places), np.inf), np.zeros((len(places), 3)), np.zeros(len(places), dtype=int)
        for column in near.T:
            weight = _closest(places, self.corners[column])
            spot = np.einsum("nk,nkc->nc", weight, self.corners[column])
            distance = np.linalg.norm(places - spot, axis=1)
            better = distance < best
            best[better], shares[better], chosen[better] = distance[better], weight[better], column[better]
        return self.triangles[chosen], shares, best

    def carried(self, places, *tables):
        """Tables with a row per point of the base mesh, read at the places."""
        anchors, shares, _ = self.anchors(places)
        return [np.einsum("nk,nkc->nc", shares, table[anchors]) for table in tables]


def _closest(p, triangle):
    """Shares of the corners at the point of a triangle that is closest to p."""
    a, b, c = triangle[:, 0], triangle[:, 1], triangle[:, 2]
    ab, ac, ap = b - a, c - a, p - a
    d1, d2 = (ab * ap).sum(1), (ac * ap).sum(1)
    d00, d01, d11 = (ab * ab).sum(1), (ab * ac).sum(1), (ac * ac).sum(1)
    det = np.maximum(d00 * d11 - d01 * d01, 1e-18)
    v, w = (d11 * d1 - d01 * d2) / det, (d00 * d2 - d01 * d1) / det
    shares = np.stack([1 - v - w, v, w], axis=1)
    outside = (shares < 0).any(1)
    if outside.any():
        best = np.full(outside.sum(), np.inf)
        result = np.zeros((outside.sum(), 3))
        q, corners = p[outside], triangle[outside]
        for i, j in ((0, 1), (1, 2), (2, 0)):
            edge = corners[:, j] - corners[:, i]
            t = np.clip(((q - corners[:, i]) * edge).sum(1) / np.maximum((edge ** 2).sum(1), 1e-18), 0, 1)
            distance = np.linalg.norm(corners[:, i] + edge * t[:, None] - q, axis=1)
            better = distance < best
            best[better] = distance[better]
            line = np.zeros((better.sum(), 3))
            line[:, i], line[:, j] = 1 - t[better], t[better]
            result[better] = line
        shares[outside] = result
    return shares


def skeleton(points, floor, name="Armature"):
    """The bones of a body as a Blender armature."""
    data = bpy.data.armatures.new(name)
    thing = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(thing)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.mode_set(mode="EDIT")
    places = human.joints(points)
    for bone in human.bone_names():
        edit = data.edit_bones.new(bone)
        edit.head, edit.tail = (human.metres(p, floor) for p in places[bone])
        if human.parent(bone):
            edit.parent = data.edit_bones[human.parent(bone)]
    bpy.ops.object.mode_set(mode="OBJECT")
    return thing
