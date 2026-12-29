"""Writes FBX files the way Unity reads them without any correction: metres, y up, looking along +z."""

import contextlib
import io
import types
import zlib

import bpy
import numpy as np

# Steps of the numbers in a file. They are powers of two, so most digits become zero and the files shrink to less than half.
STEPS = {b"Vertices": 2.0 ** -17, b"Normals": 2.0 ** -10, b"UV": 2.0 ** -15, b"Weights": 2.0 ** -12}


@contextlib.contextmanager
def _compact():
    from io_scene_fbx import encode_bin

    element, plain, packer = encode_bin.FBXElem, encode_bin.FBXElem.add_float64_array, encode_bin.zlib

    def rounded(self, data):
        step = STEPS.get(self.id)
        plain(self, data if step is None else np.round(np.asarray(data, dtype=np.float64) / step) * step + 0.0)

    element.add_float64_array = rounded
    encode_bin.zlib = types.SimpleNamespace(compress=lambda data, level: zlib.compress(data, 9))
    try:
        yield
    finally:
        element.add_float64_array = plain
        encode_bin.zlib = packer


def empty(name, at, parent=None):
    """A marker. Only its place counts, never its rotation."""
    thing = bpy.data.objects.new(name, None)
    thing.empty_display_size = 0.05
    thing.location = at
    bpy.context.scene.collection.objects.link(thing)
    if parent is not None:
        thing.parent = parent
    return thing


def export_fbx(path, objects, animated=False, **options):
    bpy.context.view_layer.update()
    for other in bpy.context.view_layer.objects:
        other.select_set(False)
    for thing in objects:
        thing.hide_set(False)
        thing.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    settings = dict(
        filepath=str(path), use_selection=True, object_types={"MESH", "EMPTY", "ARMATURE"}, apply_unit_scale=True, apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Z", axis_up="Y", bake_space_transform=not animated, use_mesh_modifiers=False, mesh_smooth_type="OFF", use_tspace=False,
        use_custom_props=False, add_leaf_bones=False, bake_anim=animated, path_mode="STRIP", embed_textures=False)
    settings.update(options)
    # The exporter warns about every mesh that two objects share, although it writes them correctly.
    with contextlib.redirect_stdout(io.StringIO()), _compact():
        bpy.ops.export_scene.fbx(**settings)
