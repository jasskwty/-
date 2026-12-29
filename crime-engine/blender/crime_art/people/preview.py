"""python -m crime_art.people.preview <Male|Female> <0-3> [out.png] [Expression=0.8 ...] : a studio portrait of one head."""

import math
import sys

import bpy
import numpy as np

from .. import look, paths
from . import faces, hair, human, parts


def build(gender, variant, pose=None, at=(0.0, 0.0, 0.0)):
    """The head with everything on it as objects. pose gives strengths of expressions."""
    objects = [parts.skin_of_head(gender, variant, 0.0).to_object(f"Head_{variant}"), parts.on_face(gender, variant, 0.0).to_object(f"Face_{variant}")]
    head, rng = hair.Head(gender, variant), np.random.default_rng(variant)
    for name, piece in (("Hair", hair.scalp_hair(head, rng, "HairLocks", 0.0) if head.spec.style else hair.long_hair(head, rng, 0.0)),
                        ("Beard", hair.beard(head, rng, "HairLocks", 0.0) if head.spec.beard else None)):
        if piece:
            print(name, len(piece.shape.counts), "quads")
            objects.append(piece.to_object(f"{name}_{variant}"))
    for side, eye in faces.eyes(faces.head(gender, variant)).items():
        ball = parts.eyeball(eye.radius * 0.1, faces.HEADS[gender][variant].iris).to_object(f"Eye{side.upper()}_{variant}")
        ball.data.shade_smooth()
        ball.location = human.metres(eye.centre)
        objects.append(ball)
    for thing in objects:
        thing.location = np.array(thing.location) + np.array(at)
        if thing.data.shape_keys:
            for name, value in (pose or {}).items():
                thing.data.shape_keys.key_blocks[name].value = value
    return objects


def middle(gender):
    """Between the eyes."""
    eyes = faces.eyes(faces.body(gender))
    return human.metres((eyes["l"].centre + eyes["r"].centre) / 2)


def light(target, warm=1.0):
    """A key lamp from one side, a cool fill, and a rim behind the head."""
    x, y, z = target
    look.area_light((x - 0.75, y - 0.95, z + 0.75), target, 0.35, 11 * warm, (1.0, 0.93, 0.84))
    look.area_light((x + 1.3, y - 0.8, z + 0.1), target, 0.9, 5, (0.78, 0.88, 1.0))
    look.area_light((x + 0.5, y + 1.1, z + 0.75), target, 0.5, 14, (0.9, 0.95, 1.0))
    look.world((0.035, 0.04, 0.045), 1.0)


def shoot(path, target, turn=0.0, width=700, height=860, distance=1.15, lens=85, samples=48, exposure=0.0):
    x, y, z = target
    a = math.radians(turn)
    look.camera((x + math.sin(a) * distance, y - math.cos(a) * distance, z), target, lens)
    look.dress_all()
    scene = look.cycles(width, height, samples, exposure=exposure)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def main():
    words = [a for a in sys.argv[1:] if "=" not in a]
    pose = {name: float(value) for name, _, value in (a.partition("=") for a in sys.argv[1:] if "=" in a)}
    gender, variant = words[0].lower(), int(words[1])
    look.reset()
    turn = pose.pop("turn", 18.0)
    close = pose.pop("close", 1.0)
    build(gender, variant, pose)
    target = middle(gender) + np.array([0.0, 0.0, -0.035])
    light(target)
    paths.PREVIEWS.mkdir(exist_ok=True)
    shoot(words[2] if len(words) > 2 else paths.PREVIEWS / f"Head_{gender.title()}_{variant}.png", target, turn, lens=85 * close)


if __name__ == "__main__":
    main()
