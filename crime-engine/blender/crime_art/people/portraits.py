"""python -m crime_art.people.portraits [male] [female] [0-3 ...] : the photographs of the case file.

One picture for every head, skin tone and with or without a head cover, named as the interface looks for them:
pp_<gender>_<head>_<skin tone>_<cover>.jpg. The colours are those of the wardrobe in CharacterWardrobe.cs.
"""

import io
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

from .. import look, paths
from ..materials import MATERIALS
from . import build, clips, faces
from .pose import Skeleton

SIZE = 448
SKIN = ((1.0, 0.94, 0.89), (0.93, 0.82, 0.73), (0.79, 0.66, 0.56), (0.53, 0.43, 0.37))
GRAY = (0.62, 0.60, 0.58)

# What the person wears on the photograph: outfit and its colour, without and with a head cover.
CLOTHES = {"male": (("ShirtAndTrousers", 0xC9D2DC), ("Dishdasha", 0xE9E6DE)), "female": (("ShirtAndTrousers", 0xE3DED4), ("Abaya", 0x1A1C26))}


def _hex(color):
    return sum(round(255 * min(max(c, 0), 1)) << shift for c, shift in zip(color, (16, 8, 0)))


def _rgb(value):
    return [((value >> shift) & 255) / 255 for shift in (16, 8, 0)]


def _dye(variant, gender, tone, fabric):
    """The colours of one person."""
    years = faces.HEADS[gender][variant].years
    gray = min(max((years - 42) / 30, 0), 1) ** 2
    for material in list(bpy.data.materials):
        name = material.name
        if name not in MATERIALS:
            continue
        if "Skin" in name:
            look.recolor(name, _hex(SKIN[tone]))
        elif "FabricTint" in name:
            look.recolor(name, fabric)
        elif "Hair" in name:
            look.recolor(name, _hex([a + (b - a) * gray for a, b in zip(_rgb(MATERIALS[name].tint), GRAY)]))


def _studio(target):
    """The room where people are photographed: a grey wall that gets darker towards its edges, a large lamp, a weak one,
    and a light on the shoulders."""
    x, y, z = target
    across, up = np.meshgrid(np.linspace(-1, 1, 96), np.linspace(-1, 1, 96))
    fade = np.exp(-1.5 * (across ** 2 + (up - 0.1) ** 2))[..., None]
    shade = np.array([0.045, 0.054, 0.062]) + np.array([0.135, 0.155, 0.17]) * fade
    picture = bpy.data.images.new("studio wall", 96, 96, float_buffer=True)
    picture.pixels.foreach_set(np.concatenate([shade, np.ones_like(fade)], axis=-1).astype(np.float32).ravel())
    paint = bpy.data.materials.new("studio wall")
    paint.use_nodes = True
    tree = paint.node_tree
    tree.nodes.clear()
    image, glow, output = (tree.nodes.new(f"ShaderNode{kind}") for kind in ("TexImage", "Emission", "OutputMaterial"))
    image.image = picture
    tree.links.new(image.outputs[0], glow.inputs[0])
    tree.links.new(glow.outputs[0], output.inputs[0])
    wall = bpy.data.meshes.new("wall")
    wall.from_pydata([(x + 0.237 + side * 0.8, 1.6, z - 0.03 + high * 0.8) for side, high in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)])
    wall.uv_layers.new(name="UVMap").data.foreach_set("uv", (0, 0, 1, 0, 1, 1, 0, 1))
    wall.materials.append(paint)
    thing = bpy.data.objects.new("wall", wall)
    thing.visible_diffuse = thing.visible_glossy = thing.visible_shadow = False
    bpy.context.scene.collection.objects.link(thing)
    look.area_light((x - 0.85, y - 1.15, z + 0.55), target, 0.7, 24, (1.0, 0.95, 0.89))
    look.area_light((x + 1.2, y - 0.9, z + 0.05), target, 1.0, 8, (0.80, 0.89, 1.0))
    look.area_light((x + 0.75, y + 0.75, z + 0.45), target, 0.5, 7, (0.90, 0.95, 1.0))
    look.world((0.05, 0.055, 0.06), 1.0)


def shoot(gender, variants=range(4), tones=range(4), covers=(0, 1), samples=40):
    look.reset()
    body = Skeleton(gender)
    outfits = {f"Outfit_{kind}" for kind, _ in CLOTHES[gender]}
    pieces = {name: worn for name, worn in build.garments(gender).items() if name in outfits or name.startswith("Headwear")}
    pieces.update(build.heads(gender, variants))
    armature, things = build.assemble(gender, pieces, variants, body)
    pose = clips.pose("StandIdle", body, 0.0)
    build.strike(armature, pose)
    face = pose.carried("head", body.eyes)
    target = face + np.array([0.0, 0.0, -0.038])
    _studio(target)
    look.camera(target + np.array([-0.24, -1.62, 0.03]), target, 142)
    look.dress_all()
    scene = look.cycles(SIZE, SIZE, samples, exposure=0.15)
    scene.render.use_persistent_data = True
    shot = Path(tempfile.mkdtemp()) / "shot.png"
    scene.render.filepath = str(shot)
    for variant in variants:
        for cover in covers:
            kind, fabric = CLOTHES[gender][cover]
            for thing in things:
                if thing.type == "MESH":
                    name = thing.name
                    is_worn = name == f"Outfit_{kind}" or cover and name.startswith("Headwear") or name.endswith(f"_{variant}") and not (cover and name.startswith("Hair"))
                    thing.hide_render = not is_worn or name == "Prop_Pen"
            for tone in tones:
                _dye(variant, gender, tone, fabric)
                bpy.ops.render.render(write_still=True)
                name = f"pp_{gender.title()}_{variant}_{tone}_{cover}.jpg"
                Image.open(io.BytesIO(shot.read_bytes())).convert("RGB").save(paths.SPRITES / name, quality=91, subsampling=0)
                print(name, flush=True)


def main():
    words = sys.argv[1:]
    variants = [int(w) for w in words if w.isdigit()] or range(4)
    for gender in [g for g in ("male", "female") if g in words] or ["male", "female"]:
        shoot(gender, variants)


if __name__ == "__main__":
    main()
