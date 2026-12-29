"""Cloth that really falls. Blender's simulation runs once, here, and the game gets the result."""

import bpy

from .mesh import baked_mesh, drop, from_mesh


def simulate(shape, obstacles=(), frames=60, pins=None, stiffness=12.0, bending=0.4, mass=0.3, friction=12.0, distance=0.004,
             self_distance=0.003, pressure=0.0, quality=5, gravity=1.0, shrink=0.0, wind=None, on_frame=None):
    """Drops a sheet over obstacles and returns its shape after the last frame.

    obstacles are shapes, or pairs of a shape and a function that moves its object at a frame. pins(points) gives a weight
    from 0 to 1 per point, 1 stays where it is.
    """
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    scene.gravity = (0, 0, -9.81 * gravity)
    helpers = []
    movers = []
    for obstacle in obstacles:
        solid, mover = obstacle if isinstance(obstacle, tuple) else (obstacle, None)
        thing = solid.to_object("obstacle")
        modifier = thing.modifiers.new("collision", "COLLISION")
        modifier.settings.thickness_outer = distance
        modifier.settings.cloth_friction = friction
        helpers.append(thing)
        if mover:
            movers.append((thing, mover))
            for frame in range(1, frames + 1):
                mover(thing, frame)
                thing.keyframe_insert("location", frame=frame)
                thing.keyframe_insert("rotation_euler", frame=frame)
                thing.keyframe_insert("scale", frame=frame)
    if wind:
        field = bpy.data.objects.new("wind", None)
        scene.collection.objects.link(field)
        bpy.context.view_layer.objects.active = field
        field.select_set(True)
        bpy.ops.object.forcefield_toggle()
        field.field.type = "WIND"
        field.field.strength = wind[0]
        field.field.noise = wind[1]
        field.rotation_euler = wind[2]
        helpers.append(field)
    cloth = shape.to_object("cloth")
    if pins is not None:
        group = cloth.vertex_groups.new(name="pin")
        for index, weight in enumerate(pins(shape.points)):
            if weight > 0:
                group.add([index], float(weight), "REPLACE")
    modifier = cloth.modifiers.new("cloth", "CLOTH")
    settings = modifier.settings
    settings.quality = quality
    settings.mass = mass
    settings.tension_stiffness = settings.compression_stiffness = settings.shear_stiffness = stiffness
    settings.bending_stiffness = bending
    settings.air_damping = 1.0
    settings.shrink_min = shrink
    if pins is not None:
        settings.vertex_group_mass = "pin"
    if pressure:
        settings.use_pressure = True
        settings.uniform_pressure_force = pressure
    collision = modifier.collision_settings
    collision.distance_min = distance
    collision.collision_quality = 2
    collision.use_self_collision = self_distance > 0
    if self_distance > 0:
        collision.self_distance_min = self_distance
    modifier.point_cache.frame_start = 1
    modifier.point_cache.frame_end = frames
    results = []
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
        if on_frame and on_frame(frame):
            results.append(from_mesh(baked_mesh(cloth)))
    mesh = baked_mesh(cloth)
    result = from_mesh(mesh)
    drop(cloth)
    for thing in helpers:
        if thing.data is None:
            bpy.data.objects.remove(thing, do_unlink=True)
        else:
            drop(thing)
    scene.frame_set(1)
    return (result, results) if on_frame else result
