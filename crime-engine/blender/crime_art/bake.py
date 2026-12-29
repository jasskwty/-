"""From many polygons to few: the detailed sculpture is baked into the maps of a light model."""

import math

import bpy
import numpy as np
from scipy import ndimage

from . import paths
from .look import cycles, dress_all
from .materials import baked
from .mesh import baked_mesh, drop, from_mesh, material_slot
from .textures.write import mask_map, picture


def reduced(shape, faces, name="low"):
    """Collapses edges until about that many triangles are left."""
    thing = shape.to_object(name)
    count = sum(len(p.vertices) - 2 for p in thing.data.polygons)
    if count > faces:
        modifier = thing.modifiers.new("less", "DECIMATE")
        modifier.ratio = faces / count
        modifier.use_collapse_triangulate = False
    result = baked_mesh(thing)
    low = from_mesh(result)
    drop(thing)
    bpy.data.meshes.remove(result)
    return low


def unwrap(shape, angle=62.0, margin=0.006):
    """Lays the surface flat, once and without overlaps."""
    thing = shape.to_object("unwrap")
    _only(thing)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    result = from_mesh(thing.data)
    drop(thing)
    return result


def _only(thing, *others):
    bpy.context.view_layer.update()
    for other in bpy.context.view_layer.objects:
        other.select_set(False)
    for selected in (thing, *others):
        selected.select_set(True)
    bpy.context.view_layer.objects.active = thing


def bake(name, high, low, size=1024, reach=0.004, occlusion_distance=0.08, samples=32, **settings):
    """Projects colour, normals, occlusion, smoothness and metal of the high shape onto the low one.

    Returns the low shape with its new material. Its texture coordinates must already lie flat.
    """
    hidden = [t for t in bpy.context.scene.objects if not t.hide_render]
    for thing in hidden:
        thing.hide_render = True
    source = high.to_object("high")
    source.data.shade_smooth()
    target = low.paint("bake target").to_object("low")
    target.data.shade_smooth()
    dress_all()
    material = material_slot("bake target")
    material.use_nodes = True
    node = material.node_tree.nodes.new("ShaderNodeTexImage")
    material.node_tree.nodes.active = node
    scene = cycles(64, 64, samples)
    world = scene.world or bpy.data.worlds.new("world")
    scene.world = world
    world.light_settings.distance = occlusion_distance
    settings_ = scene.render.bake
    settings_.use_selected_to_active = True
    settings_.cage_extrusion = reach
    settings_.max_ray_distance = reach * 2.5
    settings_.margin = max(4, size // 96)
    _only(target, source)

    def run(kind, float_buffer=True, count=1, **options):
        image = bpy.data.images.new("bake", size, size, alpha=False, float_buffer=float_buffer)
        image.colorspace_settings.name = "Non-Color" if float_buffer else "sRGB"
        node.image = image
        scene.cycles.samples = count
        bpy.ops.object.bake(type=kind, **options)
        data = np.empty(size * size * 4, dtype=np.float32)
        image.pixels.foreach_get(data)
        bpy.data.images.remove(image)
        return data.reshape(size, size, 4)[::-1, :, :3].astype(float)

    base = _through(source, run, "Base Color", float_buffer=False)
    normal = run("NORMAL", normal_space="TANGENT")
    occlusion = run("AO", count=samples)[..., 0]
    rough = run("ROUGHNESS")[..., 0]
    metal = _through(source, run, "Metallic")[..., 0]

    # In deep folds a ray misses the high shape or meets the wrong side of it: the normal points sideways or the place
    # is inside another fold. Such places take over what lies next to them.
    missed = (_through(source, run, None)[..., 0] < 0.98) | (normal[..., 2] < 0.67) | (occlusion < 0.04)
    missed = ndimage.binary_dilation(missed)
    nearest = tuple(ndimage.distance_transform_edt(missed, return_distances=False, return_indices=True))
    base, normal, occlusion, rough, metal = (data[nearest] for data in (base, normal, occlusion, rough, metal))
    folder = paths.folder("Textures", "Baked")
    picture(folder / f"{name}_Base.jpg", base)
    picture(folder / f"{name}_Normal.png", normal)
    picture(folder / f"{name}_Mask.png", mask_map(metal, np.clip(occlusion, 0, 1), 1 - rough))
    drop(source)
    drop(target)
    for thing in hidden:
        thing.hide_render = False
    return low.paint(baked(name, **settings))


def _through(source, run, name, **options):
    """Bakes one input of the surface shader. Blender has no pass for metal, and its colour pass leaves metals black.

    Without a name everything that is hit becomes white."""
    changed = []
    for slot in source.data.materials:
        tree = slot.node_tree
        output = next(n for n in tree.nodes if n.bl_idname == "ShaderNodeOutputMaterial")
        shader = next(n for n in tree.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled")
        before = output.inputs[0].links[0].from_socket
        light = tree.nodes.new("ShaderNodeEmission")
        entry = shader.inputs[name] if name else None
        if entry is None:
            light.inputs[0].default_value = (1, 1, 1, 1)
        elif entry.links:
            tree.links.new(entry.links[0].from_socket, light.inputs[0])
        elif entry.type == "RGBA":
            light.inputs[0].default_value = entry.default_value
        else:
            light.inputs[0].default_value = (entry.default_value,) * 3 + (1,)
        tree.links.new(light.outputs[0], output.inputs[0])
        changed.append((tree, output, before, light))
    result = run("EMIT", **options)
    for tree, output, before, light in changed:
        tree.links.new(before, output.inputs[0])
        tree.nodes.remove(light)
    return result


def sculpt_to_game(name, high, faces, size=1024, reach=None, angle=62.0, **settings):
    """The whole way in one step: reduce, unwrap, bake."""
    extent = float(np.linalg.norm(high.high - high.low))
    low = unwrap(reduced(high, faces), angle)
    return bake(name, high, low, size, reach or extent * 0.02, extent * 0.35, **settings)
