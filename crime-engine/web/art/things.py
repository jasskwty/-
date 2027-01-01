"""python things.py : evidence, tools and people for the browser. Writes work/things/*.glb. Evidence that is
already there is kept; delete a file to build it again."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))

import bpy

from crime_art import evidence, look, tools
from crime_art.mesh import finish

WORK = ROOT / "web" / "work" / "things"


def write(path, things, **more):
    bpy.context.view_layer.update()
    for thing in bpy.context.view_layer.objects:
        if thing:
            thing.select_set(False)
    for thing in things:
        thing.select_set(True)
    for material in bpy.data.materials:
        material.use_nodes = False
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_image_format="NONE", export_yup=True, export_cameras=False, export_lights=False,
                              **{"export_animations": False, **more})


def evidence_models():
    for name in evidence.MODELS:
        if (WORK / f"ev_{name}.glb").exists():
            continue
        look.reset()
        prop = evidence.MODELS[name]()
        thing = prop.shape.to_object(name)
        finish([thing])
        write(WORK / f"ev_{name}.glb", [thing])


def tool_models():
    for name, make in {**tools.TOOLS, "MarkerTent": tools.tent}.items():
        look.reset()
        prop = make()
        thing = prop.shape.to_object(name)
        finish([thing])
        write(WORK / f"tool_{name}.glb", [thing])


def people():
    from crime_art.people import build, clips
    from crime_art.people.pose import Skeleton

    for gender in ("male", "female"):
        look.reset()
        bpy.context.scene.render.fps = clips.FPS
        body = Skeleton(gender)
        armature, things = build.assemble(gender, {**build.garments(gender), **build.heads(gender)}, body=body)
        armature.animation_data_create()
        for clip in clips.CLIPS:
            if not clip.startswith(("Sit", "Stand", "Idle")):
                continue
            action, slot = build.movement(armature, body, clip)
            track = armature.animation_data.nla_tracks.new()
            track.name = clip
            strip = track.strips.new(clip, 0, action)
            strip.action_slot = slot
        armature.animation_data.action = None
        write(WORK / f"{gender}.glb", [armature, *things], export_animations=True, export_animation_mode="NLA_TRACKS", export_skins=True, export_morph=True, export_morph_normal=False,
              export_influence_nb=4, export_force_sampling=True, export_optimize_animation_size=True)


if __name__ == "__main__":
    WORK.mkdir(parents=True, exist_ok=True)
    wanted = sys.argv[1:] or ["evidence", "tools", "people"]
    for word, make in (("evidence", evidence_models), ("tools", tool_models), ("people", people)):
        if word in wanted:
            make()
