"""python -m crime_art.preview_environment <place> [view] [day|dusk|night] [width] [samples] : a picture of a place with the lamps the game will use.

Lamps are given in lumens and screens in nits, exactly as in Unity. One watt of Blender stands for 683 lumens here, and
the exposure follows the brightness of the picture, as the camera of the game does.
"""

import math
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

from . import environments, look, paths
from .mesh import finish

LUMENS = 683.0
SKIES = {"day": ((0.55, 0.72, 1.0), 2600.0), "dusk": ((0.3, 0.42, 0.75), 55.0), "night": ((0.16, 0.2, 0.32), 1.6)}


def blender(vector):
    x, y, z = vector
    return Vector((-x, -z, y))


def warmth(kelvin):
    """The colour of a glowing body, as linear light."""
    t = kelvin / 100
    red = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    green = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -0.0755
    blue = 255 if t >= 66 else 0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04
    color = np.array([min(255, max(0, c)) / 255 for c in (red, green, blue)]) ** 2.2
    return color / (color @ (0.2126, 0.7152, 0.0722))


def kelvin(balance):
    """The light that Unity's White Balance turns into white at this temperature setting."""
    x = 0.31271 - balance / 65 * (0.1 if balance < 0 else 0.05)
    y = 2.87 * x - 3 * x * x - 0.27509507
    n = (x - 0.332) / (0.1858 - y)
    return 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33


def lamps(data, evening):
    for i, lamp in enumerate(data["lamps"]):
        if lamp["evening"] and not evening:
            continue
        kind = {"Point": "POINT", "Spot": "SPOT"}.get(lamp["kind"], "AREA")
        light = bpy.data.lights.new(f"Lamp{i}", kind)
        color = np.array(look.linear(lamp["color"])[:3]) if "color" in lamp else warmth(lamp["kelvin"])
        light.color = color / color.max()
        watts = lamp["lumen"] / LUMENS / float(light.color[0] * 0.2126 + light.color[1] * 0.7152 + light.color[2] * 0.0722)
        to, along = blender(lamp["to"]).normalized(), blender(lamp["along"]).normalized()
        if kind == "SPOT":
            light.spot_size = math.radians(lamp["angle"])
            light.spot_blend = 1 - lamp["inner"] / 100
            light.energy = watts * 2 / (1 - math.cos(math.radians(lamp["angle"]) / 2))
            light.shadow_soft_size = max(0.02, lamp["size"][0])
        elif kind == "POINT":
            light.energy = watts
            light.shadow_soft_size = max(0.02, lamp["size"][0])
        else:
            light.shape = "RECTANGLE"
            light.size, light.size_y = lamp["size"][0], max(0.03, lamp["size"][1])
            light.energy = watts
        thing = bpy.data.objects.new(f"Lamp{i}", light)
        side = (along - to * along.dot(to)).normalized() if abs(along.dot(to)) < 0.99 else to.orthogonal().normalized()
        basis = Matrix((side, (-to).cross(side), -to)).transposed().to_4x4()
        # Lamps sit inside their own glass, so they start where the game starts to draw shadows.
        thing.matrix_world = Matrix.Translation(blender(lamp["at"]) + (to * min(lamp["near"], 0.1) if kind == "SPOT" else Vector())) @ basis
        bpy.context.scene.collection.objects.link(thing)


def dress():
    look.dress_all()
    for material in bpy.data.materials:
        if not material.node_tree:
            continue
        nodes = material.node_tree.nodes
        shader = next((n for n in nodes if n.bl_idname == "ShaderNodeBsdfPrincipled"), None)
        spec = look.MATERIALS.get(material.name)
        if spec and shader and spec.glow:
            shader.inputs["Emission Strength"].default_value = spec.glow / LUMENS
        if material.name == "RainGlass":
            # One of the 64 pictures.
            mapping = next(n for n in nodes if n.bl_idname == "ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (1 / 8, 1 / 8, 1)
            mapping.inputs["Location"].default_value = (3 / 8, 4 / 8, 0)


def through_lampshades():
    """Glowing glass and shades must not keep in the light of the lamp behind them."""
    for thing in bpy.data.objects:
        if thing.type == "MESH" and any(m and look.MATERIALS.get(m.name) and look.MATERIALS[m.name].glow for m in thing.data.materials):
            thing.visible_shadow = not thing.name.startswith(("Panel", "Downlight", "Neon", "HighBay", "WallLamp"))


def sun(height=28.0, towards=(-1.0, 0.25)):
    light = bpy.data.lights.new("Sun", "SUN")
    light.energy = 62000 / LUMENS
    light.angle = math.radians(0.6)
    light.color = (1.0, 0.86, 0.68)
    thing = bpy.data.objects.new("Sun", light)
    flat = Vector((towards[0], towards[1], 0)).normalized()
    direction = flat * math.cos(math.radians(height)) - Vector((0, 0, math.sin(math.radians(height))))
    thing.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(thing)


def picture(kind, view=0, hour="dusk", width=960, samples=64, target=None, haze=0.0, stage=None):
    start = time.time()
    if stage is None:
        look.reset()
        stage = environments.build(kind)
    data = stage.data
    # Only one of the things that take turns.
    for group in stage._groups.values():
        for option in sorted(group)[1:]:
            for name in group[option]:
                bpy.data.objects[name].hide_render = True
    finish([t for t in stage.objects if t.type == "MESH"])
    dress()
    through_lampshades()
    lamps(data, hour != "day")
    color, nits = SKIES[hour]
    look.world(color, nits / LUMENS)
    if hour == "day":
        sun()
    if haze:
        air = bpy.context.scene.world.node_tree.nodes.new("ShaderNodeVolumeScatter")
        air.inputs["Density"].default_value = haze
        air.inputs["Anisotropy"].default_value = 0.35
        bpy.context.scene.world.node_tree.links.new(air.outputs[0], bpy.context.scene.world.node_tree.nodes["World Output"].inputs["Volume"])
    v = data["views"][view]
    at = blender(v["at"])
    look.camera(at, at + blender(v["to"]), v["lens"])
    height = round(width * 9 / 16)

    # A first small picture tells how bright it is.
    scene = look.cycles(192, 108, 24)
    scene.render.image_settings.file_format = "OPEN_EXR"
    probe = paths.PREVIEWS / f"_{kind}_{view}.exr"
    paths.PREVIEWS.mkdir(exist_ok=True)
    scene.render.filepath = str(probe)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(probe))
    pixels = np.array(image.pixels[:]).reshape(-1, image.channels)[:, :3] @ (0.2126, 0.7152, 0.0722)
    probe.unlink()
    pixels = np.sort(pixels)[int(len(pixels) * 0.3):int(len(pixels) * 0.95)]
    mean = float(np.exp(np.log(np.maximum(pixels, 1e-5)).mean()))
    scene = look.cycles(width, height, samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.film_exposure = 0.17 / mean * 2 ** data.get("exposure", 0.0)
    scene.view_settings.use_white_balance = True
    scene.view_settings.white_balance_temperature = 5900 if hour == "day" else kelvin(stage.balance())
    target = target or paths.PREVIEWS / f"{kind}_{view}_{hour}.png"
    scene.render.filepath = str(target)
    bpy.ops.render.render(write_still=True)
    ev = math.log2(mean * LUMENS / 0.17 / 0.18 / 5.5 + 1e-6)
    print(f"{kind} view {view} {hour}: mean {mean * LUMENS:.1f} nits, about EV {ev:.1f}, {time.time() - start:.0f} s -> {target}", flush=True)


def main():
    arguments = sys.argv[1:]
    kind = arguments[0]
    view = int(arguments[1]) if len(arguments) > 1 else 0
    hour = arguments[2] if len(arguments) > 2 else "dusk"
    width = int(arguments[3]) if len(arguments) > 3 else 960
    samples = int(arguments[4]) if len(arguments) > 4 else 64
    picture(kind, view, hour, width, samples)


if __name__ == "__main__":
    main()
