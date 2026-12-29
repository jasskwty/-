"""python -m crime_art.people.build [male] [female] [clips] [--new] : assembles the people for the game.

Male.fbx and Female.fbx hold one skeleton with every head, hair style and outfit of a gender. The game shows what one
person wears. Male_Clips.fbx and Female_Clips.fbx hold the base movements. Robes and head covers are simulated and baked,
which takes minutes, so they are kept in the folder `cache` until --new asks for fresh ones.
"""

import math
import pickle
import sys

import bpy
import numpy as np
from mathutils import Matrix

from .. import look, paths, tools
from ..export import empty, export_fbx
from . import clips, clothes, faces, hair, human, parts, robes
from .pose import Pose, Skeleton, unit
from .worn import Worn, skeleton

OUTFITS = {"male": ("Suit", "ShirtAndTrousers", "Dishdasha", "Workwear"), "female": ("Suit", "ShirtAndTrousers", "Abaya", "Workwear")}
COVERS = {"male": "Ghutra", "female": "Hijab"}

# Movements of the face below this length in metres are left out.
STILL = 2e-5


# ---------------------------------------------------------------------------------------------------------------------
# Pieces
# ---------------------------------------------------------------------------------------------------------------------

def _kept(name, make, new):
    """The result of a long simulation, from the last run if there is one."""
    file = paths.ROOT / "blender" / "cache" / f"{name}.pkl"
    if new or not file.exists():
        worn = make()
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(pickle.dumps((worn.shape, worn.weights, worn.moves, worn.normals)))
    return Worn(*pickle.loads(file.read_bytes()))


def garments(gender, new=False):
    """Everything a gender can wear, in the size of the library."""
    robe = _kept("Dishdasha", robes.dishdasha, new) if gender == "male" else _kept("Abaya", robes.abaya, new)
    cover = _kept("Ghutra", lambda: robes.ghutra(robe.shape), new) if gender == "male" else _kept("Hijab", lambda: robes.hijab(robe.shape), new)
    shoes = clothes.piece("shoes03").worn(faces.body(gender), ("ShoesDress",), 0.0)
    result = {f"Outfit_{kind}": robe + shoes if kind in ("Dishdasha", "Abaya") else clothes.outfit(kind, gender, 0.0) for kind in OUTFITS[gender]}
    result[f"Headwear_{COVERS[gender]}"] = cover
    result["Body_Hands"] = parts.hands(gender, 0.0)
    return result


def heads(gender, variants=range(4)):
    """Faces with everything that moves with them, and the hair on its own because head covers hide it."""
    result = {}
    for variant in variants:
        head, rng = hair.Head(gender, variant), np.random.default_rng(variant)
        face = parts.skin_of_head(gender, variant, 0.0) + parts.on_face(gender, variant, 0.0)
        top = hair.scalp_hair(head, rng, "HairLocks", 0.0) if head.spec.style else hair.long_hair(head, rng, 0.0)
        if head.spec.beard:
            face = face + hair.beard(head, rng, "HairLocks", 0.0)
        result[f"Head_{variant}"] = face
        if top:
            result[f"Hair_{(head.spec.style or head.spec.hair).title()}_{variant}"] = top
    return result


def placed(worn, size):
    """The same piece in the size of the game, standing on the floor."""
    moves = {}
    for name, moved in worn.moves.items():
        moved = moved * size.scale
        moved[np.linalg.norm(moved, axis=1) < STILL] = 0.0
        moves[name] = moved
    shape = worn.shape.copy()
    shape.points = size.placed(shape.points)
    return Worn(shape, worn.weights, moves, worn.normals)


# ---------------------------------------------------------------------------------------------------------------------
# On the skeleton
# ---------------------------------------------------------------------------------------------------------------------

def hang(thing, armature, bone, matrix):
    """Fixes a thing to a bone. matrix is its place in the room while the body is at rest."""
    thing.parent, thing.parent_type, thing.parent_bone = armature, "BONE", bone
    bpy.context.view_layer.update()
    thing.matrix_world = matrix


def pen_in_hand(body):
    """The place of the pen at rest: found where its tip touches the paper while the body writes."""
    pose = clips.pose("SitWrite", body, 0.9)
    thumb, index, middle = (pose.at(f"{finger}_03_r", end=True) for finger in ("thumb", "index", "middle"))
    grip = (thumb + index) / 2
    web = (pose.at("index_01_r") + pose.at("thumb_02_r")) / 2 + np.array([0.0, 0.0, 0.028])
    along = unit(web - grip)
    paper = clips.TABLE + 0.0012
    tip = grip - along * (grip[2] - paper) / along[2]
    turn = pose.turn[body.index["hand_r"]]
    rest = turn.T @ (tip - pose.at("hand_r")) + body.place("hand_r")
    axis = turn.T @ along
    side = unit(np.cross(axis, turn.T @ unit(middle - web)))
    frame = np.eye(4)
    frame[:3, :3] = np.stack([side, np.cross(axis, side), axis], axis=1)
    frame[:3, 3] = rest
    return Matrix(frame.tolist()), float(np.linalg.norm(grip - tip))


def assemble(gender, pieces, variants=range(4), body=None):
    """The armature and everything on it."""
    body = body or Skeleton(gender)
    armature = skeleton(faces.body(gender), 0.0)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="EDIT")
    for bone in armature.data.edit_bones:
        i = body.index[bone.name]
        bone.head, bone.tail = body.head[i], body.tail[i]
    bpy.ops.object.mode_set(mode="OBJECT")
    things = [placed(worn, body.size).to_object(name, armature) for name, worn in pieces.items()]
    for variant in variants:
        iris = faces.HEADS[gender][variant].iris
        for side, eye in faces.eyes(faces.head(gender, variant)).items():
            ball = parts.eyeball(eye.radius * 0.1, iris).scale(body.size.scale).to_object(f"Eye{side.upper()}_{variant}")
            ball.data.shade_smooth()
            hang(ball, armature, "head", Matrix.Translation(body.size.placed(human.metres(eye.centre)).tolist()))
            things.append(ball)
    for name, at in (("Face_Origin", (0, 0, 0)), ("Face_Forward", (0, -0.1, 0)), ("Face_Up", (0, 0, 0.1))):
        mark = empty(name, (0, 0, 0))
        hang(mark, armature, "head", Matrix.Translation((body.eyes + np.array(at)).tolist()))
        things.append(mark)
    pen = tools.pen().shape.to_object("Prop_Pen")
    pen.data.shade_smooth()
    hang(pen, armature, "hand_r", pen_in_hand(body)[0])
    things.append(pen)
    return armature, things


# ---------------------------------------------------------------------------------------------------------------------
# Movement
# ---------------------------------------------------------------------------------------------------------------------

def _quaternions(matrices):
    """Turns as w, x, y, z without jumps from one moment to the next."""
    result = np.array([tuple(Matrix(m.tolist()).to_quaternion()) for m in matrices])
    for i in range(1, len(result)):
        if result[i] @ result[i - 1] < 0:
            result[i] = -result[i]
    return result


def local(armature, pose):
    """Turns of the bones relative to their parents and to the pose at rest, as Blender stores them."""
    s = pose.skeleton
    rest = np.array([np.array(armature.data.bones[name].matrix_local)[:3, :3] for name in s.names])
    above = np.array([pose.turn[p] if p >= 0 else np.eye(3) for p in s.parents])
    turns = np.einsum("nji,nkj,nkl,nlm->nim", rest, above, pose.turn, rest)
    return turns, rest[s.index["pelvis"]].T @ pose.shift


def strike(armature, pose):
    """Puts the skeleton into a pose, for pictures."""
    turns, shift = local(armature, pose)
    for i, name in enumerate(pose.skeleton.names):
        armature.pose.bones[name].rotation_quaternion = Matrix(turns[i].tolist()).to_quaternion()
    armature.pose.bones["pelvis"].location = shift
    bpy.context.view_layer.update()


def movement(armature, body, clip):
    """One clip as an action with a key on every frame. The last frame is the first one again."""
    _, seconds = clips.CLIPS[clip]
    count = round(seconds * clips.FPS)
    moments = [local(armature, clips.pose(clip, body, seconds * frame / count)) for frame in range(count)]
    moments.append(moments[0])
    turns, shifts = np.array([m[0] for m in moments]), np.array([m[1] for m in moments])
    action = bpy.data.actions.new(clip)
    slot = action.slots.new("OBJECT", armature.name)
    bag = action.layers.new("Base").strips.new(type="KEYFRAME").channelbag(slot, ensure=True)
    frames = np.arange(count + 1)

    def curve(bone, channel, index, values):
        line = bag.fcurves.new(f'pose.bones["{bone}"].{channel}', index=index)
        line.keyframe_points.add(len(frames))
        line.keyframe_points.foreach_set("co", np.stack([frames, values], axis=1).ravel())
        line.update()

    for i, bone in enumerate(body.names):
        if bone != "Root":
            values = _quaternions(turns[:, i])
            for channel in range(4):
                curve(bone, "rotation_quaternion", channel, values[:, channel])
    for channel in range(3):
        curve("pelvis", "location", channel, shifts[:, channel])
    return action, slot


# ---------------------------------------------------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------------------------------------------------

def build_person(gender, new):
    look.reset()
    pieces = {**garments(gender, new), **heads(gender)}
    armature, things = assemble(gender, pieces)
    export_fbx(paths.folder("Characters") / f"{gender.title()}.fbx", [armature, *things], bake_space_transform=False)
    for thing in things:
        if thing.type == "MESH":
            print(f"{gender:7}{thing.name:26}{sum(len(p.vertices) - 2 for p in thing.data.polygons):7} triangles {len(thing.data.vertices):7} points", flush=True)


def build_clips(gender):
    look.reset()
    bpy.context.scene.render.fps = clips.FPS
    body = Skeleton(gender)
    armature, _ = assemble(gender, {}, (), body)
    armature.animation_data_create()
    for clip in clips.CLIPS:
        action, slot = movement(armature, body, clip)
        armature.animation_data.action, armature.animation_data.action_slot = action, slot
    export_fbx(paths.folder("Characters") / f"{gender.title()}_Clips.fbx", [armature], animated=True, bake_anim_use_nla_strips=False, bake_anim_use_all_actions=True,
               bake_anim_force_startend_keying=True, bake_anim_step=1.0, bake_anim_simplify_factor=0.05)
    print(f"{gender:7}{len(clips.CLIPS)} clips, {math.fsum(s for _, s in clips.CLIPS.values()):.0f} seconds", flush=True)


def main():
    words = sys.argv[1:]
    genders = [g for g in ("male", "female") if g in words] or ["male", "female"]
    for gender in genders:
        if "clips" not in words:
            build_person(gender, "--new" in words)
        build_clips(gender)


if __name__ == "__main__":
    main()
