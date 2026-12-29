"""Shows models in Blender: material nodes from the shared table, a photo studio, and Cycles settings."""

import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

from . import paths
from .materials import MATERIALS
from .textures.surfaces import REGISTRY


def linear(value):
    def channel(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return tuple(channel((value >> shift) & 255) for shift in (16, 8, 0)) + (1.0,)


def _image(path, data=False):
    image = bpy.data.images.get(path.name) or bpy.data.images.load(str(path))
    image.name = path.name
    if data:
        image.colorspace_settings.name = "Non-Color"
    return image


def _find(folder, stem):
    for ending in (".png", ".jpg"):
        path = folder / (stem + ending)
        if path.exists():
            return path
    return None


def dress(material):
    """Builds the nodes of one material from the table."""
    spec = MATERIALS[material.name]
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    node = tree.nodes.new
    link = tree.links.new
    output = node("ShaderNodeOutputMaterial")
    shader = node("ShaderNodeBsdfPrincipled")
    link(shader.outputs[0], output.inputs[0])
    if spec.surface:
        folder, stem, tile = paths.TEXTURES / "Surfaces", spec.surface, spec.tile or REGISTRY[spec.surface][1]
    else:
        folder, stem, tile = paths.TEXTURES / spec.folder, spec.picture, 1.0
    coordinates = node("ShaderNodeUVMap")
    mapping = node("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1)
    link(coordinates.outputs[0], mapping.inputs[0])

    def texture(path, data, where=mapping):
        image = node("ShaderNodeTexImage")
        image.image = _image(path, data)
        link(where.outputs[0], image.inputs[0])
        return image

    base = texture(_find(folder, stem + "_Base"), False)
    tint = node("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 1.0
    link(base.outputs["Color"], tint.inputs[6])
    tint.inputs[7].default_value = linear(spec.tint)
    link(tint.outputs[2], shader.inputs["Base Color"])

    mask_path = _find(folder, stem + "_Mask")
    low, high = spec.smooth
    if mask_path:
        mask = texture(mask_path, True)
        split = node("ShaderNodeSeparateColor")
        link(mask.outputs["Color"], split.inputs[0])
        remap = node("ShaderNodeMapRange")
        remap.inputs["To Min"].default_value = 1 - low
        remap.inputs["To Max"].default_value = 1 - high
        link(mask.outputs["Alpha"], remap.inputs[0])
        link(remap.outputs[0], shader.inputs["Roughness"])
        if spec.metal is None:
            link(split.outputs[0], shader.inputs["Metallic"])
        else:
            shader.inputs["Metallic"].default_value = spec.metal
    else:
        shader.inputs["Roughness"].default_value = 1 - high
        shader.inputs["Metallic"].default_value = spec.metal or 0.0

    normal_path = _find(folder, stem + "_Normal")
    if normal_path:
        bump = node("ShaderNodeNormalMap")
        bump.inputs["Strength"].default_value = spec.normal
        link(texture(normal_path, True).outputs["Color"], bump.inputs["Color"])
        link(bump.outputs[0], shader.inputs["Normal"])

    if spec.kind == "glass":
        shader.inputs["Transmission Weight"].default_value = 1.0
        shader.inputs["IOR"].default_value = 1.45
        shader.inputs["Thin Wall"].default_value = spec.thin
        fade = node("ShaderNodeMix")
        fade.data_type = "RGBA"
        fade.inputs["Factor"].default_value = min(1.0, spec.alpha * 1.4)
        fade.inputs[6].default_value = (1, 1, 1, 1)
        link(tint.outputs[2], fade.inputs[7])
        link(fade.outputs[2], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = 0.02
        for connection in list(shader.inputs["Roughness"].links):
            tree.links.remove(connection)
        # Light gets through glass, otherwise everything behind it would lie in the dark.
        path, clear, either = node("ShaderNodeLightPath"), node("ShaderNodeBsdfTransparent"), node("ShaderNodeMixShader")
        link(fade.outputs[2], clear.inputs[0])
        link(path.outputs["Is Shadow Ray"], either.inputs[0])
        link(shader.outputs[0], either.inputs[1])
        link(clear.outputs[0], either.inputs[2])
        link(either.outputs[0], output.inputs[0])
    elif spec.kind in ("fade", "cutout"):
        strength = node("ShaderNodeMath")
        strength.operation = "MULTIPLY"
        strength.inputs[1].default_value = spec.alpha
        if spec.surface:
            strength.inputs[0].default_value = 1.0
        else:
            link(base.outputs["Alpha"], strength.inputs[0])
        link(strength.outputs[0], shader.inputs["Alpha"])
    if spec.subsurface:
        # Light wanders a few millimetres under the skin, the red part farthest.
        spread, reach = {"Skin": ((1.0, 0.42, 0.26), 0.0018), "Eye": ((1.0, 0.62, 0.5), 0.0012)}[spec.subsurface]
        shader.inputs["Subsurface Weight"].default_value = 1.0
        shader.inputs["Subsurface Radius"].default_value = spread
        shader.inputs["Subsurface Scale"].default_value = reach
        shader.inputs["IOR"].default_value = 1.4
    if spec.coat:
        shader.inputs["Coat Weight"].default_value = spec.coat
        shader.inputs["Coat Roughness"].default_value = 0.04
    if spec.glow:
        # Nits of the game are far brighter than a preview needs.
        shader.inputs["Emission Strength"].default_value = spec.glow / 900
        glow = _find(folder, stem + "_Glow")
        if glow:
            link(texture(glow, False).outputs["Color"], shader.inputs["Emission Color"])
        elif spec.picture and spec.glow_color is None:
            link(base.outputs["Color"], shader.inputs["Emission Color"])
        else:
            shader.inputs["Emission Color"].default_value = linear(spec.glow_color or spec.tint)


def dress_all():
    for material in bpy.data.materials:
        if material.name in MATERIALS and (material.node_tree is None or "ShaderNodeOutputMaterial" not in {n.bl_idname for n in material.node_tree.nodes} or not material.get("dressed")):
            dress(material)
            material["dressed"] = True


def recolor(name, value):
    """Gives a dressed material another tint, as the wardrobe of the game does."""
    material = bpy.data.materials.get(name)
    if material and material.node_tree:
        mix = next(n for n in material.node_tree.nodes if n.bl_idname == "ShaderNodeMix" and n.blend_type == "MULTIPLY")
        mix.inputs[7].default_value = linear(value)


def reset():
    """An empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def cycles(width, height, samples=64, transparent=False, exposure=0.0):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    threads = os.environ.get("CRIME_ART_THREADS")
    if threads:
        scene.render.threads_mode = "FIXED"
        scene.render.threads = int(threads)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.transparent_max_bounces = 16
    scene.cycles.sample_clamp_indirect = 6
    scene.cycles.caustics_refractive = False
    scene.cycles.caustics_reflective = False
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = exposure
    return scene


def world(color=(0.05, 0.055, 0.06), strength=1.0):
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.get("world") or bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background") or scene.world.node_tree.nodes.new("ShaderNodeBackground")
    if not background.outputs[0].links:
        output = scene.world.node_tree.nodes.get("World Output") or scene.world.node_tree.nodes.new("ShaderNodeOutputWorld")
        scene.world.node_tree.links.new(background.outputs[0], output.inputs[0])
    background.inputs[0].default_value = (*color, 1)
    background.inputs[1].default_value = strength


def area_light(at, target, size, power, color=(1, 1, 1)):
    data = bpy.data.lights.new("studio", "AREA")
    data.size = size
    data.energy = power
    data.color = color
    thing = bpy.data.objects.new("studio", data)
    thing.location = at
    thing.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(thing)
    return thing


def camera(at, target, lens=60, up="Y"):
    data = bpy.data.cameras.new("camera")
    data.lens = lens
    data.clip_start = 0.005
    thing = bpy.data.objects.new("camera", data)
    thing.location = at
    thing.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", up).to_euler()
    bpy.context.scene.collection.objects.link(thing)
    bpy.context.scene.camera = thing
    return thing


def bounds(objects):
    corners = np.array([thing.matrix_world @ Vector(c) for thing in objects if thing.type == "MESH" for c in thing.bound_box])
    return corners.min(0), corners.max(0)


def portrait(objects, path, size=512, azimuth=-35.0, elevation=32.0, samples=48, transparent=True, lens=70, margin=1.12, floor=False, rim=True):
    """A studio picture of an object, framed to fill the image."""
    bpy.context.view_layer.update()
    low, high = bounds(objects)
    middle = (low + high) / 2
    radius = float(np.linalg.norm(high - low) / 2)
    direction = Vector((math.sin(math.radians(azimuth)) * math.cos(math.radians(elevation)),
                        -math.cos(math.radians(azimuth)) * math.cos(math.radians(elevation)), math.sin(math.radians(elevation))))
    scene = cycles(size, size, samples, transparent)
    world((0.35, 0.38, 0.42), 0.55)
    distance = radius * margin / math.sin(math.atan(18 / lens))
    eye = Vector(middle) + direction * distance
    cam = camera(eye, middle, lens)
    # Move closer until the corners of the object touch the frame.
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    corners = [inverse @ (thing.matrix_world @ v.co) for thing in objects if thing.type == "MESH" for v in thing.data.vertices]
    c = np.array(corners)
    tan = 18 / lens / margin
    # The camera looks along -z: |x - cx| <= tan * (depth - shift) for all points.
    cx = _balance(c[:, 0], c[:, 2], tan)
    cy = _balance(c[:, 1], c[:, 2], tan)
    shift = min(np.min(-c[:, 2] - np.abs(c[:, 0] - cx) / tan), np.min(-c[:, 2] - np.abs(c[:, 1] - cy) / tan))
    cam.location = cam.matrix_world @ Vector((cx, cy, -shift))
    cam.data.clip_start = max(0.001, radius * 0.02)
    cam.data.clip_end = distance * 10
    s = radius
    m = Vector(middle)
    lights = [area_light(m + Vector((-2.2 * s, -1.6 * s, 3.2 * s)), m, 2.2 * s, 95 * s * s, (1, 0.95, 0.88)),
              area_light(m + Vector((3.0 * s, -0.6 * s, 1.4 * s)), m, 1.6 * s, 30 * s * s, (0.8, 0.9, 1)),
              area_light(m + Vector((0.8 * s, 3.0 * s, 2.4 * s) if rim else (3.4 * s, 1.8 * s, 1.2 * s)), m, 1.4 * s, 90 * s * s, (0.85, 0.92, 1))]
    ground = None
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=60 * s, location=(m.x, m.y, low[2]))
        ground = bpy.context.object
        material = bpy.data.materials.new("studio floor")
        material.use_nodes = True
        material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.16, 0.17, 1)
        ground.data.materials.append(material)
    dress_all()
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for thing in lights + [cam] + ([ground] if ground else []):
        bpy.data.objects.remove(thing, do_unlink=True)


def _balance(side, depth, tan):
    """The centre from which both sides of the object reach equally far into the frame."""
    low, high = side.min(), side.max()
    for _ in range(40):
        middle = (low + high) / 2
        need = -depth - np.abs(side - middle) / tan
        tightest = side[np.argmin(need)]
        if tightest > middle:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def evidence_photo(thing, path, name, size=512):
    """Traces are photographed from above on the surface they were found on."""
    bpy.context.view_layer.update()
    low, high = bounds([thing])
    middle = Vector((low + high) / 2)
    reach = max(high[0] - low[0], high[1] - low[1]) * (0.56 if name in ("fingerprint", "wipe_marks", "residue", "trace_drops") else 0.64)
    scene = cycles(size, size, 48, False)
    is_lamp = name in ("wipe_marks", "trace_drops", "residue")
    world((0.3, 0.33, 0.38), 0.1 if is_lamp else 0.6)
    surface = {"fingerprint": "SteelBrushed", "toolmark": "WoodOak", "hair": "ClothWhite", "fiber": "CarpetPlain", "body_outline": "TileFloor"}.get(name, "FloorHerringbone" if is_lamp else "WoodWalnut")
    from .mesh import sheet

    ground = sheet(reach * 8, reach * 8, surface).move(middle.x, middle.y, low[2] - 0.0006).to_object("ground")
    dress_all()
    if is_lamp:
        for slot in thing.data.materials:
            shader = next(n for n in slot.node_tree.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled")
            shader.inputs["Emission Color"].default_value = (0.2, 0.62, 1.0, 1)
            shader.inputs["Emission Strength"].default_value = 1.6
    lights = [area_light(middle + Vector((-3.2 * reach, -0.6 * reach, (0.8 if name == "shoeprint" else 2.4) * reach)), middle, 0.8 * reach, (22 if is_lamp else 260 if name == "shoeprint" else 110) * reach * reach, (0.45, 0.3, 1.0) if is_lamp else (1, 0.96, 0.9))]
    cam = camera(middle + Vector((0, -0.001, 5 * reach)), middle, 18 / (reach / (5 * reach)) , "Y")
    cam.data.clip_start = reach * 0.1
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for other in lights + [cam, ground]:
        bpy.data.objects.remove(other, do_unlink=True)
