"""python room.py <place> [size] [samples] : one place for the browser.

The light of a place is traced here, once, and stored in a picture (a lightmap), so the browser only has to show it.
Writes site/rooms/<place>.glb, .light.webp, .env.webp and .json. Run it with the Python that has bpy.
"""

import json
import math
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender"))

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

from crime_art import environments, look, preview_environment as preview
from crime_art.materials import MATERIALS
from crime_art.mesh import finish

OUT = ROOT / "web" / "site" / "rooms"
WORK = ROOT / "web" / "work"
LUMA = np.array((0.2126, 0.7152, 0.0722))


def is_clear(thing):
    return any(m and MATERIALS[m.name].kind != "lit" for m in thing.data.materials)


def is_far(name):
    return name.startswith(("House", "Street"))


def drop_backs(things, probes):
    """Removes the outer faces of the walls. Nobody ever sees them, and they would take half of the lightmap."""
    import bmesh

    boxes = [(preview.blender(p["at"]), Vector((p["size"][0], p["size"][2], p["size"][1])) / 2) for p in probes]
    low = Vector([min(m[i] - h[i] for m, h in boxes) for i in range(3)])
    high = Vector([max(m[i] + h[i] for m, h in boxes) for i in range(3)])
    for thing in things:
        if is_far(thing.name):
            continue
        mesh = bmesh.new()
        mesh.from_mesh(thing.data)
        turn = thing.matrix_world.to_3x3()
        gone = []
        for face in mesh.faces:
            at, n = thing.matrix_world @ face.calc_center_median(), (turn @ face.normal).normalized()
            if any((at[i] < low[i] - 0.004 and n[i] < -0.7) or (at[i] > high[i] + 0.004 and n[i] > 0.7) for i in range(3)):
                gone.append(face)
        if gone and len(gone) < len(mesh.faces):
            bmesh.ops.delete(mesh, geom=gone, context="FACES")
            mesh.to_mesh(thing.data)
        mesh.free()


def unwrap(things, size):
    for thing in bpy.context.view_layer.objects:
        thing.select_set(False)
    for thing in things:
        mesh = thing.data
        layer = mesh.uv_layers.get("Light") or mesh.uv_layers.new(name="Light")
        mesh.uv_layers.active = layer
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    # Houses across the street need only a few points each.
    for thing in things:
        if is_far(thing.name):
            layer = thing.data.uv_layers["Light"].uv
            uv = np.empty(len(layer) * 2, dtype=np.float32)
            layer.foreach_get("vector", uv)
            layer.foreach_set("vector", uv * 0.06)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=2.0 / size, margin_method="FRACTION", rotate=True, rotate_method="CARDINAL", shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(things, size, samples):
    image = bpy.data.images.new("light", size, size, alpha=True, float_buffer=True)
    image.generated_color = (0, 0, 0, 0)
    for material in {m for t in things for m in t.data.materials}:
        node = material.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        material.node_tree.nodes.active = node
    scene = look.cycles(64, 64, samples)
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.sample_clamp_indirect = 4
    for thing in bpy.context.view_layer.objects:
        thing.select_set(False)
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    # Pure metal scatters no light, so nothing would be measured on it. For this step it counts as dull.
    metals = []
    for material in {m for t in things for m in t.data.materials}:
        for node in material.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                socket = node.inputs["Metallic"]
                metals.append((material.node_tree, socket, socket.default_value, socket.links[0].from_socket if socket.is_linked else None))
                if socket.is_linked:
                    material.node_tree.links.remove(socket.links[0])
                socket.default_value = 0
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True, margin=3, margin_type="EXTEND", target="IMAGE_TEXTURES")
    for tree, socket, value, source in metals:
        socket.default_value = value
        if source:
            tree.links.new(source, socket)
    return np.array(image.pixels[:], dtype=np.float32).reshape(size, size, 4)


def denoised(pixels):
    """Runs the noise filter of the compositor over a picture."""
    size = pixels.shape[0]
    scene = bpy.data.scenes.new("filter")
    source = bpy.data.images.new("noisy", size, size, alpha=True, float_buffer=True)
    full = pixels.copy()
    full[..., 3] = 1
    source.pixels.foreach_set(full.ravel())
    WORK.mkdir(exist_ok=True)
    path = WORK / f"noisy{time.time_ns()}.exr"
    source.filepath_raw, source.file_format = str(path), "OPEN_EXR"
    source.save()
    group = bpy.data.node_groups.new("filter", "CompositorNodeTree")
    group.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    picture = group.nodes.new("CompositorNodeImage")
    picture.image = bpy.data.images.load(str(path))
    clean = group.nodes.new("CompositorNodeDenoise")
    out = group.nodes.new("NodeGroupOutput")
    group.links.new(picture.outputs[0], clean.inputs[0])
    group.links.new(clean.outputs[0], out.inputs[0])
    scene.compositing_node_group = group
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.use_compositing = True
    scene.camera = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    scene.collection.objects.link(scene.camera)
    scene.render.image_settings.file_format = "OPEN_EXR"
    target = path.with_suffix(".out.exr")
    scene.render.filepath = str(target)
    with bpy.context.temp_override(scene=scene):
        bpy.ops.render.render(write_still=True, scene=scene.name)
    done = bpy.data.images.load(str(target))
    result = np.array(done.pixels[:], dtype=np.float32).reshape(size, size, done.channels)[..., :3]
    path.unlink()
    target.unlink()
    return result


def spread(pixels, known, rounds=6):
    """Fills the gaps between islands, so nothing dark bleeds over their edges."""
    color, mask = pixels * known[..., None], known.astype(np.float32)
    for _ in range(rounds):
        total, count = np.zeros_like(color), np.zeros_like(mask)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                total += np.roll(color, (dy, dx), (0, 1))
                count += np.roll(mask, (dy, dx), (0, 1))
        new = (mask == 0) & (count > 0)
        color[new] = total[new] / count[new][:, None]
        mask[new] = 1
    return color


def encoded(pixels, top):
    """Light as the square root of its share of the brightest light."""
    return Image.fromarray((np.sqrt(np.clip(pixels / top, 0, 1)) * 255 + 0.5).astype(np.uint8)[::-1])


def surroundings(kind, at, samples=72):
    """The whole view from the middle of the room, for reflections and for lighting people and things."""
    data = bpy.data.cameras.new("around")
    data.type = "PANO"
    data.panorama_type = "EQUIRECTANGULAR"
    data.clip_start = 0.02
    camera = bpy.data.objects.new("around", data)
    camera.location = at
    camera.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.scene.collection.objects.link(camera)
    scene = look.cycles(768, 384, samples)
    scene.camera = camera
    scene.render.image_settings.file_format = "OPEN_EXR"
    path = WORK / f"{kind}.env.exr"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path))
    return np.array(image.pixels[:], dtype=np.float32).reshape(384, 768, image.channels)[..., :3]


def floor_plan(things, skip, low, high, step=0.05):
    """Where a person can stand: a row of letters per 5 cm, 1 is blocked."""
    points, faces = [], []
    for thing in things:
        if thing.name in skip or is_far(thing.name):
            continue
        base = len(points)
        points += [thing.matrix_world @ v.co for v in thing.data.vertices]
        faces += [[base + i for i in p.vertices] for p in thing.data.polygons]
    tree = BVHTree.FromPolygons(points, faces)
    nx, ny = int((high[0] - low[0]) / step) + 1, int((high[1] - low[1]) / step) + 1
    rows = []
    for j in range(ny):
        row = ""
        for i in range(nx):
            x, y = low[0] + (i + 0.5) * step, low[1] + (j + 0.5) * step
            hit = tree.ray_cast(Vector((x, y, 1.75)), Vector((0, 0, -1)), 2.2)
            # Anything between ankle and head stands in the way.
            row += "1" if hit[0] is None or hit[0].z > 0.16 or hit[0].z < -0.15 else "0"
        rows.append(row)
    return {"x": low[0], "y": low[1], "step": step, "rows": rows}


def main():
    kind = sys.argv[1]
    size = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
    samples = int(sys.argv[3]) if len(sys.argv) > 3 else 128
    start = time.time()
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(exist_ok=True)
    look.reset()
    stage = environments.build(kind)
    data = stage.data
    spare = {name for group in stage._groups.values() for option in sorted(group)[1:] for name in group[option]}
    data["spare"] = sorted(spare)
    meshes = [t for t in stage.objects if t.type == "MESH"]
    finish(meshes)
    for thing in meshes:
        if thing.data.users > 1:
            thing.data = thing.data.copy()
        if thing.name in spare:
            thing.hide_render = True
    preview.dress()
    preview.through_lampshades()
    preview.lamps(data, True)
    color, nits = preview.SKIES["dusk"]
    look.world(color, nits * 0.35 / preview.LUMENS)
    bpy.context.view_layer.update()

    drop_backs([t for t in meshes if t.data.shape_keys is None and t.name not in data["moving"]], data["probes"])
    lit = [t for t in meshes if not is_clear(t) and t.name not in spare]
    unwrap(lit, size)
    print(f"{kind}: {len(lit)} of {len(meshes)} lit, {sum(len(p.vertices) - 2 for t in meshes for p in t.data.polygons)} triangles, unwrapped {time.time() - start:.0f} s", flush=True)

    probe = data["probes"][0]
    for other in data["probes"]:
        if np.prod(other["size"]) > np.prod(probe["size"]):
            probe = other
    middle = preview.blender(probe["at"])
    around = surroundings(kind, middle)
    print(f"around {time.time() - start:.0f} s", flush=True)
    pixels = bake(lit, size, samples)
    known = pixels[..., 3] > 0
    light = spread(pixels[..., :3], known, 4)
    light = np.maximum(denoised(np.dstack([light, np.ones((size, size), np.float32)])), 0)
    light = spread(light, known | (light.sum(2) > 0), 6)
    print(f"baked {time.time() - start:.0f} s, {known.mean():.0%} used", flush=True)
    top = float(np.percentile((light @ LUMA)[known], 99.8)) * 1.3
    encoded(light, top).save(OUT / f"{kind}.light.webp", quality=92, method=6)
    bright = around @ LUMA
    meter = np.sort(bright[68:315].ravel())
    meter = meter[int(len(meter) * 0.3):int(len(meter) * 0.95)]
    mean = float(np.exp(np.log(np.maximum(meter, 1e-5)).mean()))
    above = float(np.percentile(bright, 99.9)) * 1.5
    encoded(around, above).save(OUT / f"{kind}.env.webp", quality=92, method=6)

    low, high = np.array(stage_bounds(meshes))
    skip = set(data["noCollider"]) | {"Rain", "Rain_2"}
    data["plan"] = floor_plan([t for t in meshes if t.name not in spare], skip, low, high)
    data["light"] = {"top": top, "envTop": above, "exposure": 0.17 / mean * 2 ** data.get("exposure", 0.0), "probe": probe, "white": preview.kelvin(stage.balance()), "lit": [t.name for t in lit]}
    (OUT / f"{kind}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    for thing in bpy.context.view_layer.objects:
        thing.select_set(False)
    for material in bpy.data.materials:
        material.use_nodes = False
    for thing in stage.objects:
        thing.hide_render = False
        thing.select_set(True)
        if thing.type == "MESH" and thing.data.uv_layers.get("UVMap"):
            thing.data.uv_layers.active = thing.data.uv_layers["UVMap"]
            thing.data.uv_layers["UVMap"].active_render = True
    bpy.ops.export_scene.gltf(filepath=str(WORK / f"{kind}.glb"), use_selection=True, export_materials="EXPORT", export_image_format="NONE", export_animations=False,
                              export_morph=True, export_morph_normal=True, export_yup=True, export_lights=False, export_cameras=False)
    print(f"{kind} done {time.time() - start:.0f} s, {(WORK / (kind + '.glb')).stat().st_size / 1e6:.1f} MB", flush=True)


def stage_bounds(meshes):
    corners = np.array([t.matrix_world @ Vector(c) for t in meshes if not is_far(t.name) for c in t.bound_box])
    return corners.min(0).tolist(), corners.max(0).tolist()


if __name__ == "__main__":
    main()
