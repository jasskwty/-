"""The base movements of the people: standing, walking, running, crouching, and six ways to sit at a table.

Everything is computed: feet stay where they touch the ground, hands reach real places, and every clip ends where it began.
"""

import math

import numpy as np
from scipy.interpolate import CubicSpline

from .pose import FRONT, LEFT, UP, Pose, around, unit

FPS = 30

# The furniture of the interrogation room: height of the seat, height of the table, and its edge in front of the seat.
SEAT, TABLE, EDGE = 0.487, 0.745, -0.46

WALK_SPEED, RUN_SPEED = 1.55, 3.9

# The player sees through the eyes of this body. They stay this far in front of the middle of the feet.
EYES = -0.135


def wave(t, seconds, times, phase=0.0):
    """A sine that fits `times` into the clip, so that its end meets its beginning."""
    return math.sin(2 * math.pi * (times * t / seconds + phase))


def drift(t, seconds, seed, amount=1.0):
    """Slow uneven movement of a body that is never quite still."""
    return amount * (0.6 * wave(t, seconds, 1, seed * 0.37) + 0.3 * wave(t, seconds, 2, seed * 0.71) + 0.18 * wave(t, seconds, 3, seed * 0.13))


def _sides():
    return (("l", 1), ("r", -1))


# ---------------------------------------------------------------------------------------------------------------------
# On the feet
# ---------------------------------------------------------------------------------------------------------------------

# The skeleton rests with half raised arms. Shoulders sink a little when the arms hang.
LOW = -5.0


def _hanging(pose, side, sign, swing=0.0, elbow=14.0, away=9.0):
    """An arm that hangs down with the palm to the thigh. swing moves it to the front, away to the side, in degrees."""
    s = pose.skeleton
    upper, lower = np.linalg.norm(s.place(f"lowerarm_{side}") - s.place(f"upperarm_{side}")), np.linalg.norm(s.place(f"hand_{side}") - s.place(f"lowerarm_{side}"))
    start = pose.at(f"upperarm_{side}")
    body = pose.turn[s.index["spine_03"]]
    # Shoulders lean with the back, but an arm hangs straight down.
    down = around(LEFT, -swing) @ around(FRONT, away * sign) @ (-UP)
    heading = unit(body @ FRONT * [1, 1, 0])
    level = np.stack([np.cross(UP, heading), -heading, UP], axis=1)
    down = level @ down
    fore = level @ (around(LEFT, -swing - elbow) @ around(FRONT, away * 0.3 * sign) @ (-UP))
    wrist = start + down * upper + fore * lower
    back = level @ np.array([sign * 0.90, -0.42, 0.0])
    # A relaxed wrist lets the hand fall a little out of the line of the forearm.
    fingers = level @ (around(LEFT, -swing - elbow * 0.7) @ around(FRONT, -away * 0.4 * sign) @ (-UP))
    pose.arm(side, wrist, start + down * upper - (start + wrist) / 2 + level @ np.array([sign * 0.02, 0.03, 0]), fingers, back)


def _on_thigh(pose, side, sign, along, height, inward=0.4):
    """A hand that lies on the thigh. along is the place of the wrist between hip and knee."""
    hip, knee = pose.at(f"thigh_{side}"), pose.at(f"calf_{side}")
    way = unit(knee - hip)
    normal = FRONT * 0.5 + UP
    normal = unit(normal - way * (normal @ way))
    wrist = hip + (knee - hip) * along + normal * height * pose.skeleton.size.scale + LEFT * sign * 0.01
    inside = -LEFT * sign * inward
    pose.arm(side, wrist, LEFT * sign * 0.8 + [0, 0.8, -0.5], way - normal * 0.16 + inside, normal + LEFT * sign * 0.14)


def stand(skeleton, t, seconds):
    """At rest, with the weight wandering from one leg to the other."""
    pose = Pose(skeleton)
    side = drift(t, seconds, 1.0, 0.014)
    pose.shift = np.array([side, drift(t, seconds, 2.0, 0.006), -0.010 - abs(side) * 0.25])
    pose.bend("pelvis", FRONT, -side * 130)
    pose.spine(forward=1.5 + drift(t, seconds, 3.0, 0.8), side=side * 120, twist=drift(t, seconds, 4.0, 1.6))
    pose.neck(forward=1.0 + drift(t, seconds, 5.0, 1.0), side=-side * 60, twist=drift(t, seconds, 6.0, 2.0))
    pose.shoulders(raised=LOW)
    for name, sign in _sides():
        ankle = skeleton.place(f"foot_{name}") * [0.72, 1, 1] + [0, -0.012 * sign, 0]
        pose.leg(name, ankle, FRONT + LEFT * 0.12 * sign, around(UP, 5 * sign))
        _hanging(pose, name, sign, swing=drift(t, seconds, 7.0 + sign, 1.2), elbow=15 + drift(t, seconds, 9.0 + sign, 1.5), away=8.5)
        pose.fingers(name, (0.24, 0.30, 0.34, 0.38), 0.35)
    return pose


class Gait:
    """Walking on the spot: the ground moves back under the body at a constant speed."""

    def __init__(self, skeleton, speed, seconds, stance, strike, push, width, drop, bounce, lift, middle, back=0.0):
        """stance is the share of a cycle that a foot spends on the ground, strike and push are the angles of the foot
        when it lands and when it leaves, lift is the way through the air. back moves the whole body to the back."""
        self.skeleton, self.seconds, self.stance = skeleton, seconds, stance
        self.drop, self.bounce, self.width, self.back = drop, bounce, width, back
        ankle, ball = skeleton.place("foot_l"), skeleton.place("ball_l")
        stride = speed * seconds
        hip = skeleton.place("thigh_l")[1] + back
        heel = np.array([0.050 * skeleton.size.scale, -ankle[2]])
        toe = np.array([ball[1] - ankle[1], ball[2] - ankle[2]])
        times, places, pitches = [], [], []
        for p in np.linspace(0, stance, 25):
            # Toes up is positive. First the heel rolls down, then the foot is flat, at last it rolls over the ball.
            down, up = 0.16 * stance, 0.60 * stance
            pitch = strike * (1 - self._ease(p / down)) if p < down else -push * self._ease((p - up) / (stance - up)) ** 1.25 if p > up else 0.0
            flat = np.array([hip + stride * (p - middle * stance), ankle[2]])
            pivot = heel if pitch > 0 else toe
            a = math.radians(pitch)
            c, s = math.cos(a), math.sin(a)
            # The ankle turns around the point that touches the ground.
            back = -pivot
            turned = np.array([c * back[0] + s * back[1], -s * back[0] + c * back[1]])
            times.append(p)
            places.append(flat + pivot + turned)
            pitches.append(pitch)
        start, end = places[-1], places[0]
        for q, forward, high, pitch in lift:
            times.append(stance + (1 - stance) * q)
            places.append(np.array([start[0] + (end[0] - start[0]) * forward, ankle[2] + high]))
            pitches.append(pitch)
        times.append(1.0)
        places.append(places[0])
        pitches.append(pitches[0])
        self.path = CubicSpline(times, np.array(places), bc_type="periodic")
        self.pitch = CubicSpline(times, np.array(pitches), bc_type="periodic")

    @staticmethod
    def _ease(x):
        x = min(max(x, 0.0), 1.0)
        return x * x * (3 - 2 * x)

    def foot(self, side, sign, phase):
        """Place of the ankle and turn of the foot. The right foot is half a cycle behind."""
        phase = (phase + (0 if sign > 0 else 0.5)) % 1
        y, z = self.path(phase)
        pitch = float(self.pitch(phase))
        return np.array([sign * self.width, y, z]), around(UP, 5 * sign) @ around(LEFT, -pitch), pitch


def _go(skeleton, phase, gait, lean, turn, arms, elbow, sink):
    """One moment of walking or running."""
    pose = Pose(skeleton)
    c, s = math.cos(2 * math.pi * phase), math.sin(2 * math.pi * phase)
    middle = gait.stance / 2
    height = -gait.drop + gait.bounce * math.cos(4 * math.pi * (phase - middle - sink))
    pose.shift = np.array([0.018 * math.sin(2 * math.pi * (phase - middle + 0.25)) if gait.stance > 0.5 else 0.008 * s, gait.back, height])
    # At phase 0 the left heel touches the ground and the left hip is in front.
    pose.rotate("pelvis", around(UP, -turn * c) @ around(FRONT, -3.0 * math.sin(2 * math.pi * (phase - middle + 0.25))) @ around(LEFT, lean * 0.4))
    pose.spine(forward=lean * 0.6, side=1.6 * math.sin(2 * math.pi * (phase - middle + 0.25)), twist=turn * 2.1 * c)
    pose.neck(forward=-lean * 0.75, twist=-turn * 1.1 * c)
    pose.shoulders(raised=LOW)
    for name, sign in _sides():
        ankle, foot, pitch = gait.foot(name, sign, phase)
        pose.leg(name, ankle, FRONT + LEFT * 0.07 * sign, foot)
        if pitch < 0:
            # The toes stay on the ground while the heel rises.
            pose.bend(f"ball_{name}", LEFT, min(0.0, pitch * 0.62))
        swing = -c * sign
        _hanging(pose, name, sign, swing=arms * swing + arms * 0.10, elbow=elbow[0] + elbow[1] * (0.5 + 0.5 * swing), away=8)
        pose.fingers(name, (0.24, 0.30, 0.35, 0.40) if elbow[0] < 60 else (0.5, 0.56, 0.6, 0.62), 0.4)
    return pose


_gaits = {}


def _gait(skeleton, kind, **settings):
    key = skeleton.gender, kind
    if key not in _gaits:
        _gaits[key] = Gait(skeleton, **settings)
    return _gaits[key]


def walk(skeleton, t, seconds):
    size = skeleton.place("thigh_l")[2] / 0.969
    gait = _gait(skeleton, "walk", speed=WALK_SPEED, seconds=seconds, stance=0.61, strike=19, push=52, width=0.052, drop=0.030 * size, bounce=0.016,
                 lift=((0.22, 0.20, 0.135, -46), (0.52, 0.56, 0.085, -10), (0.80, 0.93, 0.055, 14)), middle=0.47, back=0.018)
    return _go(skeleton, t / seconds, gait, lean=3.0, turn=4.5, arms=16.0, elbow=(11, 14), sink=0.0)


def run(skeleton, t, seconds):
    size = skeleton.place("thigh_l")[2] / 0.969
    gait = _gait(skeleton, "run", speed=RUN_SPEED, seconds=seconds, stance=0.34, strike=9, push=58, width=0.035, drop=0.062 * size, bounce=-0.034,
                 lift=((0.20, 0.10, 0.300, -82), (0.42, 0.38, 0.390, -74), (0.68, 0.84, 0.235, -18), (0.88, 1.03, 0.080, 14)), middle=0.42, back=0.070)
    return _go(skeleton, t / seconds, gait, lean=9.0, turn=7.0, arms=31.0, elbow=(72, 14), sink=0.0)


def _low(pose, hips, back, lean):
    """Hips down, back forward, face up. hips is the height of the hip joints."""
    pose.shift = pose.shift + np.array([0, back, hips - pose.skeleton.place("thigh_l")[2]])
    pose.bend("pelvis", LEFT, lean * 0.4)
    pose.spine(forward=lean * 0.6)
    pose.neck(forward=-lean * 0.85)


def crouch(skeleton, t, seconds):
    """On one knee, sitting close to the heel: the way to look at something on the floor."""
    pose = Pose(skeleton)
    size = skeleton.place("thigh_l")[2] / 0.969
    pose.shift = np.array([drift(t, seconds, 1.0, 0.006), drift(t, seconds, 2.0, 0.005), drift(t, seconds, 3.0, 0.004)])
    _low(pose, 0.405 * size, 0.315 * size, 38 + drift(t, seconds, 4.0, 0.8))
    pose.spine(side=1.5, twist=drift(t, seconds, 5.0, 1.2))

    # The left foot stands flat in front, the right knee rests on the floor and the right foot on its toes.
    left = skeleton.place("foot_l")
    pose.leg("l", [left[0] * 0.95, -0.215 * size, left[2]], FRONT + LEFT * 0.22, around(UP, 7))
    hip, knee = pose.at("thigh_r"), 0.066
    thigh, calf = (np.linalg.norm(skeleton.place(end) - skeleton.place(start)) for start, end in (("thigh_r", "calf_r"), ("calf_r", "foot_r")))
    ankle = 0.177 * size
    place = hip[1] - math.sqrt(thigh ** 2 - (hip[2] - knee) ** 2) + math.sqrt(calf ** 2 - (ankle - knee) ** 2)
    pose.leg("r", [hip[0] - 0.015, place, ankle], FRONT - LEFT * 0.16, around(UP, -4) @ around(LEFT, 66))
    pose.bend("ball_r", LEFT, -58)
    _on_thigh(pose, "l", 1, 0.76, 0.112, 0.35)
    _on_thigh(pose, "r", -1, 0.44, 0.142, 0.30)
    for name in "lr":
        pose.fingers(name, (0.24, 0.28, 0.33, 0.38), 0.25)
    return pose


def creep(skeleton, t, seconds):
    """Walking on bent knees."""
    size = skeleton.place("thigh_l")[2] / 0.969
    phase = t / seconds
    gait = _gait(skeleton, "creep", speed=WALK_SPEED, seconds=seconds, stance=0.62, strike=6, push=36, width=0.090, drop=0.0, bounce=0.010,
                 lift=((0.25, 0.22, 0.120, -32), (0.55, 0.62, 0.095, -8), (0.82, 0.95, 0.045, 6)), middle=0.50, back=0.135 * size)
    pose = Pose(skeleton)
    c = math.cos(2 * math.pi * phase)
    pose.shift = np.array([0.02 * math.sin(2 * math.pi * (phase - 0.06)), 0.0, 0.010 * math.cos(4 * math.pi * (phase - 0.31))])
    _low(pose, 0.455 * size, 0.325 * size, 42)
    pose.bend("pelvis", UP, -4 * c)
    pose.spine(twist=7 * c)
    for name, sign in _sides():
        ankle, foot, pitch = gait.foot(name, sign, phase)
        pose.leg(name, ankle, FRONT + LEFT * 0.20 * sign, foot)
        if pitch < 0:
            pose.bend(f"ball_{name}", LEFT, pitch * 0.6)
        _hanging(pose, name, sign, swing=14 - 13 * c * sign, elbow=46, away=12)
        pose.fingers(name, (0.28, 0.34, 0.40, 0.44), 0.35)
    return pose


# ---------------------------------------------------------------------------------------------------------------------
# On a chair
# ---------------------------------------------------------------------------------------------------------------------

def _seated(skeleton, forward, tilt, apart, feet=(-0.36, -0.36)):
    """Hips on the seat, soles on the floor. forward moves the hips on the seat, tilt leans them, positive to the front."""
    pose = Pose(skeleton)
    hip = (skeleton.place("thigh_l") + skeleton.place("thigh_r")) / 2
    size = skeleton.size.scale
    goal = np.array([0.0, 0.085 - forward, SEAT + 0.093 * size])
    pose.bend("pelvis", LEFT, tilt)
    pose.shift = goal - (pose.at("thigh_l") + pose.at("thigh_r")) / 2
    for (name, sign), y in zip(_sides(), feet):
        ankle = np.array([sign * (apart * 0.92), y, skeleton.place(f"foot_{name}")[2]])
        knee = LEFT * sign * max(0.0, apart - hip[0] - 0.085) * 1.6
        pose.leg(name, ankle, FRONT * 1.0 + UP * 0.9 + knee, around(UP, 9 * sign))
    return pose


def _wide(skeleton):
    """How far the feet stand from the middle: men sit wider."""
    return 0.165 if skeleton.gender == "male" else 0.105


def sit(skeleton, t, seconds):
    """Upright, hands on the thighs."""
    pose = _seated(skeleton, 0.0, -9, _wide(skeleton), (-0.36, -0.33))
    pose.spine(forward=7 + drift(t, seconds, 1.0, 0.7), side=drift(t, seconds, 2.0, 0.6), twist=drift(t, seconds, 3.0, 1.0))
    pose.neck(forward=4 + drift(t, seconds, 4.0, 1.0), side=drift(t, seconds, 5.0, 0.8), twist=drift(t, seconds, 6.0, 1.6))
    pose.shoulders(raised=-2)
    for name, sign in _sides():
        _on_thigh(pose, name, sign, 0.58 if sign > 0 else 0.52, 0.101 + drift(t, seconds, 7 + sign, 0.0012), 0.42)
        pose.fingers(name, np.array([0.20, 0.23, 0.27, 0.31]) + drift(t, seconds, 11 + sign, 0.02), 0.22)
    return pose


def sit_forward(skeleton, t, seconds):
    """Both forearms on the table, one hand around the other."""
    pose = _seated(skeleton, 0.075, 7, _wide(skeleton), (-0.24, -0.33))
    lean = 21 if skeleton.gender == "male" else 24
    pose.spine(forward=lean + drift(t, seconds, 1.0, 0.8), side=drift(t, seconds, 2.0, 0.8), twist=drift(t, seconds, 3.0, 1.0))
    pose.neck(forward=-lean * 0.62 + drift(t, seconds, 4.0, 1.0), twist=drift(t, seconds, 5.0, 1.6))
    pose.shoulders(raised=5, forward=8)
    rub = drift(t, seconds, 6.0, 0.006)
    top = TABLE + 0.034
    pose.arm("r", [-0.052 + rub, EDGE - 0.165, top + 0.004], [-1.0, 0.25, -0.28], [0.80, -0.52, 0.0], [-0.10, -0.42, 1.0])
    pose.fingers("r", (0.50, 0.53, 0.56, 0.60), 0.35)
    pose.arm("l", [0.078 + rub, EDGE - 0.200, top + 0.036], [1.0, 0.25, -0.28], [-0.92, -0.22, -0.10], [0.05, -0.72, 0.80])
    pose.fingers("l", (0.40, 0.44, 0.47, 0.50), 0.30)
    return pose


def sit_back(skeleton, t, seconds):
    """Leaning back with crossed arms and stretched legs: come and prove it."""
    pose = _seated(skeleton, 0.045, -19, _wide(skeleton) * 0.9, (-0.47, -0.40))
    pose.spine(forward=7 + drift(t, seconds, 1.0, 0.6), side=drift(t, seconds, 2.0, 0.7), twist=-2 + drift(t, seconds, 3.0, 0.8))
    pose.neck(forward=9 + drift(t, seconds, 4.0, 0.8), side=1.5, twist=drift(t, seconds, 5.0, 1.4))
    pose.shoulders(raised=2, forward=7)
    s = skeleton
    front = _front(s)
    chest = lambda x, y, z: pose.carried("spine_03", np.array([x, front - y, s.place("spine_03")[2] + z]) * [1, 1, 1])
    turn = pose.turn[s.index["spine_03"]]
    k = s.size.scale if s.gender == "male" else s.size.scale * 0.92
    pose.arm("l", chest(-0.030 * k, 0.058, -0.012), turn @ [0.62, -0.10, -1.0], turn @ [-1.0, 0.12, 0.12], turn @ [0.0, -1.0, 0.15])
    pose.fingers("l", (0.36, 0.40, 0.44, 0.48), 0.20)
    pose.arm("r", chest(0.055 * k, 0.108, 0.042), turn @ [-0.62, -0.10, -1.0], turn @ [1.0, 0.40, 0.22], turn @ [0.25, -1.0, 0.25])
    pose.fingers("r", (0.34, 0.37, 0.40, 0.44), 0.16)
    return pose


def _front(skeleton):
    """How far the clothed chest reaches to the front, above the height of the lower ribs."""
    low = skeleton.place("spine_03")[2]
    near = skeleton.trunk[np.abs(skeleton.trunk[:, 2] - low - 0.03) < 0.09]
    return near[:, 1].min() - 0.014


def sit_slump(skeleton, t, seconds):
    """Everything is out: bent over the table, face down, hands lying open."""
    pose = _seated(skeleton, 0.095, 12, _wide(skeleton), (-0.20, -0.27))
    pose.spine(forward=36 + drift(t, seconds, 1.0, 1.2), side=2.5, twist=drift(t, seconds, 2.0, 0.8))
    pose.neck(forward=24 + drift(t, seconds, 3.0, 1.6), side=drift(t, seconds, 4.0, 1.0))
    pose.shoulders(raised=9, forward=10)
    top = TABLE + 0.033
    pose.arm("r", [-0.115, EDGE - 0.230, top], [-1.0, 0.30, -0.15], [0.62, -0.80, 0.0], [-0.05, -0.10, 1.0])
    pose.fingers("r", (0.26, 0.30, 0.34, 0.38), 0.20)
    pose.arm("l", [0.120, EDGE - 0.205, top], [1.0, 0.30, -0.15], [-0.66, -0.76, 0.0], [0.05, -0.10, 1.0])
    pose.fingers("l", (0.22, 0.26, 0.31, 0.35), 0.20)
    return pose


def sit_write(skeleton, t, seconds):
    """Signing: the left hand holds the paper, the right one writes lines from right to left."""
    pose = _seated(skeleton, 0.075, 8, _wide(skeleton), (-0.26, -0.33))
    pose.spine(forward=24 + drift(t, seconds, 1.0, 0.6), side=-3, twist=5)
    pose.neck(forward=20 + drift(t, seconds, 2.0, 0.6), side=-3, twist=-4)
    pose.shoulders(raised=3, forward=9)
    top = TABLE + 0.034
    pose.arm("l", [0.135, EDGE - 0.140, top - 0.002], [1.0, 0.30, -0.25], [-0.70, -0.72, 0.0], [0.04, -0.06, 1.0])
    pose.fingers("l", (0.16, 0.19, 0.23, 0.28), 0.16, together=0.35)
    # Two lines per clip. The hand moves slowly to the side while the letters shake it, then it jumps back.
    line = (t / seconds * 2) % 1
    along = line / 0.88 if line < 0.88 else 1 - (line - 0.88) / 0.12
    writing = min(1.0, line / 0.05, max(0.0, (0.88 - line) / 0.05))
    lifted = math.sin(math.pi * min(max((line - 0.88) / 0.12, 0), 1))
    quick = 2 * math.pi * t / seconds
    x = 0.035 - 0.070 * along + 0.0022 * writing * math.sin(quick * 33)
    y = 0.0030 * writing * math.sin(quick * 41 + 1) + 0.012 * (1 if t / seconds < 0.5 else -1) * math.sin(math.pi * min(1, line * 8))
    pose.arm("r", [x - 0.055, EDGE - 0.150 + y, top + 0.012 + 0.012 * lifted], [-1.0, 0.35, -0.25], [0.52, -0.85, -0.10], [-0.74, -0.22, 0.64])
    pose.fingers("r", (0.46, 0.50, 0.60, 0.66), 0.52)
    return pose


CLIPS = {
    "StandIdle": (stand, 8.0), "Walk": (walk, 1.0333333), "Run": (run, 0.7), "CrouchIdle": (crouch, 8.0), "CrouchWalk": (creep, 0.8),
    "SitIdle": (sit, 9.0), "SitForward": (sit_forward, 9.0), "SitBack": (sit_back, 9.0), "SitSlump": (sit_slump, 9.0), "SitWrite": (sit_write, 8.0),
}


def pose(clip, skeleton, t):
    function, seconds = CLIPS[clip]
    return function(skeleton, t % seconds if t != seconds else 0.0, seconds)
