"""Writes FBX files the way Unity reads them without any correction: metres, y up, looking along +z."""

import bpy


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
    bpy.ops.export_scene.fbx(**settings)
