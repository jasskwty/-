"""A skeleton that can be bent without Blender: turns around axes of the room, limbs that reach a point, relaxed hands."""

import math

import numpy as np

from . import clothes, faces, human

# The people of the library are taller than their furniture expects.
HEIGHTS = {"male": 1.775, "female": 1.650}

# Degrees of the three joints of a finger and of the thumb in a fist, as in the game.
FIST = (62.0, 78.0, 48.0)
THUMB = (26.0, 52.0, 62.0)
FINGERS = ("thumb", "index", "middle", "ring", "pinky")

FRONT, UP, LEFT = np.array([0.0, -1.0, 0.0]), np.array([0.0, 0.0, 1.0]), np.array([1.0, 0.0, 0.0])


def around(axis, degrees):
    """The matrix of a turn."""
    axis = np.asarray(axis, dtype=float)
    x, y, z = axis / np.linalg.norm(axis)
    a = math.radians(degrees)
    c, s, t = math.cos(a), math.sin(a), 1 - math.cos(a)
    return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])


def unit(v):
    return v / np.linalg.norm(v)


def frame(along, beside):
    """Three axes: the first exactly along, the second as close to `beside` as possible."""
    a = unit(np.asarray(along, dtype=float))
    b = np.asarray(beside, dtype=float)
    b = unit(b - a * (a @ b))
    return np.stack([a, b, np.cross(a, b)], axis=1)


class Size:
    """How the body of the library is placed in the room: smaller, with the soles of its shoes on the floor."""

    def __init__(self, gender):
        body = faces.body(gender)
        points = human.metres(body)
        top = points[:13380, 2].max()
        self.floor = min(human.metres(clothes.piece(name).fitted.on(body))[:, 2].min() for name in ("shoes02", "shoes03"))
        self.scale = HEIGHTS[gender] / (top - self.floor)

    def placed(self, points):
        return (np.asarray(points) - [0.0, 0.0, self.floor]) * self.scale


class Skeleton:
    """The bones of one body at rest, in metres."""

    def __init__(self, gender):
        self.gender = gender
        self.size = Size(gender)
        body = faces.body(gender)
        places = human.joints(body)
        self.names = human.bone_names()
        self.index = {name: i for i, name in enumerate(self.names)}
        self.parents = [self.index[human.parent(name)] if human.parent(name) else -1 for name in self.names]
        self.head = self.size.placed(human.metres(np.array([places[name][0] for name in self.names])))
        self.tail = self.size.placed(human.metres(np.array([places[name][1] for name in self.names])))
        self.below = {}
        for i, name in enumerate(self.names):
            self.below[name] = [j for j in range(len(self.names)) if i in self._line(j)]
        # The middle between the eyes.
        eyes = faces.eyes(body)
        self.eyes = self.size.placed(human.metres((eyes["l"].centre + eyes["r"].centre) / 2))
        trunk = body[:13380][(np.abs(body[:13380, 0]) < 1.4)]
        self.trunk = self.size.placed(human.metres(trunk))

    def _line(self, i):
        line = []
        while i >= 0:
            line.append(i)
            i = self.parents[i]
        return line

    def place(self, name):
        return self.head[self.index[name]]

    def palm(self, side):
        """The direction of the palm and of the fingers at rest."""
        wrist, index, pinky = (self.place(f"{bone}_{side}") for bone in ("hand", "index_01", "pinky_01"))
        palm = np.cross(index - wrist, pinky - wrist) * (-1 if side == "l" else 1)
        return unit(palm), unit((index + pinky) / 2 - wrist)


class Pose:
    """One moment of a movement. Every bone knows its whole turn since the rest pose, as a matrix in the space of the room."""

    def __init__(self, skeleton):
        self.skeleton = skeleton
        self.turn = np.repeat(np.eye(3)[None], len(skeleton.names), axis=0)
        self.shift = np.zeros(3)

    def at(self, name, end=False):
        """The place of a joint, or of the far end of its bone."""
        s = self.skeleton
        i = s.index[name]
        line = s._line(i)[::-1]
        place = s.head[line[0]].copy()
        for above, bone in zip(line, line[1:]):
            place = place + self.turn[above] @ (s.head[bone] - s.head[above])
            if s.names[bone] == "pelvis":
                place = place + self.shift
        if end:
            place = place + self.turn[i] @ (s.tail[i] - s.head[i])
        return place

    def carried(self, name, place):
        """Where a point goes that is fixed to a bone."""
        s = self.skeleton
        return self.at(name) + self.turn[s.index[name]] @ (np.asarray(place) - s.place(name))

    def rotate(self, name, matrix):
        """Turns a bone with everything that hangs on it."""
        below = self.skeleton.below[name]
        self.turn[below] = matrix @ self.turn[below]

    def bend(self, name, axis, degrees):
        self.rotate(name, around(axis, degrees))

    def _aim(self, name, along, beside, rest_along, rest_beside):
        """Turns a bone completely: its direction and the axis of the next joint."""
        wanted = frame(along, beside) @ frame(rest_along, rest_beside).T
        self.rotate(name, wanted @ self.turn[self.skeleton.index[name]].T)

    def _solve(self, start, target, first, second, toward):
        """The place of the middle joint of two bones and the point that they reach."""
        way = target - start
        distance = np.clip(np.linalg.norm(way), abs(first - second) + 1e-3, (first + second) * 0.998)
        way = unit(way)
        toward = np.asarray(toward, dtype=float)
        toward = unit(toward - way * (way @ toward))
        along = (first ** 2 + distance ** 2 - second ** 2) / (2 * distance)
        return start + way * along + toward * math.sqrt(max(first ** 2 - along ** 2, 0)), start + way * distance

    def arm(self, side, wrist, toward, fingers=None, back=None, twist=0.55):
        """Brings a wrist to a point. The elbow points towards `toward`, the hand along `fingers` with its back along `back`."""
        s = self.skeleton
        upper, lower, hand = (f"{bone}_{side}" for bone in ("upperarm", "lowerarm", "hand"))
        a, b, c = s.place(upper), s.place(lower), s.place(hand)
        start = self.at(upper)
        elbow, end = self._solve(start, np.asarray(wrist, dtype=float), np.linalg.norm(b - a), np.linalg.norm(c - b), toward)
        hinge, rest = np.cross(elbow - start, end - elbow), np.cross(b - a, c - b)
        self._aim(upper, elbow - start, hinge, b - a, rest)
        self._aim(lower, end - elbow, hinge, c - b, rest)
        if fingers is not None:
            self.hand(side, fingers, back, twist)

    def hand(self, side, fingers, back, twist=0.55):
        """Turns a hand. The forearm takes over a share of its twist, otherwise the wrist would look wrung."""
        s = self.skeleton
        palm, straight = s.palm(side)
        self._aim(f"hand_{side}", fingers, back, straight, -palm)
        hand, lower = s.index[f"hand_{side}"], s.index[f"lowerarm_{side}"]
        axis = unit(self.turn[lower] @ (s.place(f"hand_{side}") - s.place(f"lowerarm_{side}")))
        rest = self.turn[hand] @ self.turn[lower].T
        vector = np.array([rest[2, 1] - rest[1, 2], rest[0, 2] - rest[2, 0], rest[1, 0] - rest[0, 1]])
        angle = 2 * math.atan2(vector @ axis, 1 + np.trace(rest))
        self.turn[lower] = around(axis, math.degrees(angle) * twist) @ self.turn[lower]

    def leg(self, side, ankle, toward=FRONT, foot=None):
        """Brings an ankle to a point. foot is the whole turn of the foot, flat by default."""
        s = self.skeleton
        upper, lower, end_ = (f"{bone}_{side}" for bone in ("thigh", "calf", "foot"))
        a, b, c = s.place(upper), s.place(lower), s.place(end_)
        start = self.at(upper)
        knee, end = self._solve(start, np.asarray(ankle, dtype=float), np.linalg.norm(b - a), np.linalg.norm(c - b), toward)
        # Knees bend around the axis that points sideways.
        hinge = np.cross(unit(toward), unit(end - start)) if knee is not None else LEFT
        self._aim(upper, knee - start, hinge, b - a, np.cross(FRONT, c - a))
        self._aim(lower, end - knee, hinge, c - b, np.cross(FRONT, c - a))
        i = s.index[end_]
        self.rotate(end_, (np.eye(3) if foot is None else foot) @ self.turn[i].T)

    def fingers(self, side, curl, thumb=0.3, together=0.7):
        """Closes the fingers, 0 flat to 1 a fist. curl is one number or one for each finger from index to little finger.
        together lays the spread fingers of the pose at rest side by side."""
        s = self.skeleton
        palm, straight = s.palm(side)
        curls = dict(zip(FINGERS[1:], np.broadcast_to(curl, 4)), thumb=thumb)
        # Fingers close towards the palm, the thumb across it.
        across = unit(unit(s.place(f"pinky_01_{side}") - s.place(f"index_01_{side}")) + palm * 0.25)
        middle = self._way(f"middle_01_{side}")
        for finger in FINGERS:
            for joint in (1, 2, 3):
                name = f"{finger}_0{joint}_{side}"
                i = s.index[name]
                way = unit(s.tail[i] - s.head[i])
                axis = np.cross(way, across if finger == "thumb" else palm)
                if np.linalg.norm(axis) < 1e-3:
                    continue
                degrees = (THUMB if finger == "thumb" else FIST)[joint - 1] * curls[finger]
                if joint == 1 and finger not in ("thumb", "middle"):
                    flat, goal = (v - palm * (v @ palm) for v in (way, middle))
                    angle = math.degrees(math.atan2(np.cross(flat, goal) @ palm, flat @ goal))
                    self.bend(name, self.turn[i] @ palm, angle * together)
                self.bend(name, self.turn[i] @ unit(axis), degrees)

    def _way(self, name):
        """The direction of a bone at rest."""
        i = self.skeleton.index[name]
        return unit(self.skeleton.tail[i] - self.skeleton.head[i])

    def spine(self, forward=0.0, side=0.0, twist=0.0, shares=(0.25, 0.25, 0.5)):
        """Bends the back over its three bones. Positive: forward, to the left, to the left."""
        for name, share in zip(("spine_01", "spine_02", "spine_03"), shares):
            self.rotate(name, around(UP, twist * share) @ around(FRONT, -side * share) @ around(LEFT, forward * share))

    def neck(self, forward=0.0, side=0.0, twist=0.0):
        for name, share in (("neck_01", 0.45), ("head", 0.55)):
            self.rotate(name, around(UP, twist * share) @ around(FRONT, -side * share) @ around(LEFT, forward * share))

    def shoulders(self, raised=0.0, forward=0.0):
        """Raises both shoulders and pulls them forward, in degrees."""
        for side, sign in (("l", 1), ("r", -1)):
            self.rotate(f"clavicle_{side}", around(FRONT, raised * sign) @ around(UP, -forward * sign))
