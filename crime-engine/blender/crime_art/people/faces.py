"""Four faces for each gender and the 52 expressions of ARKit for every one of them."""

from dataclasses import dataclass, field
from functools import lru_cache

import numpy as np

from . import human


@dataclass(frozen=True)
class Head:
    years: float
    weight: float
    race: tuple
    details: dict = field(hash=False, default_factory=dict)
    brows: str = "eyebrow001"
    style: str = ""                  # Hair that is grown: swept, crop, parted, bald
    hair: str = ""                   # Hair of the library: ponytail, bun, bob, curled
    beard: str = ""                  # short, full, moustache, stubble
    shadow: float = 0.0              # How dark the shaved beard looks
    scalp: float = 0.75              # How dark the roots of the hair look
    iris: str = "Brown"


BODIES = {
    "male": dict(gender=1, years=38, muscle=0.55, weight=0.52, height=0.58, ideal=0.6, race=(0.8, 0.1, 0.1)),
    "female": dict(gender=0, years=34, muscle=0.45, weight=0.5, height=0.56, ideal=0.6, race=(0.8, 0.1, 0.1)),
}

HEADS = {
    "male": (
        Head(31, 0.42, (0.74, 0.16, 0.10), {"nose/nose-hump": 0.45, "nose/nose-scale-vert": 0.25, "chin/chin-width": 0.25, "cheek/*-cheek-bones": 0.35, "eyebrows/eyebrows-trans": -0.2, "eyes/*-eye-scale": 0.15}, "eyebrow009", style="swept", beard="short", shadow=0.85, iris="Brown"),
        Head(39, 0.72, (0.7, 0.14, 0.16), {"nose/nose-width2": 0.35, "nose/nose-volume": 0.3, "head/head-round": 0.5, "chin/chin-jaw-drop": 0.2, "mouth/mouth-lowerlip-volume": 0.2}, "eyebrow012", style="crop", beard="moustache", shadow=0.42, iris="Dark"),
        Head(52, 0.78, (0.76, 0.12, 0.12), {"nose/nose-hump": 0.3, "nose/nose-scale-horiz": 0.3, "head/head-square": 0.45, "forehead/forehead-scale-vert": 0.25, "neck/neck-double": 0.4}, "eyebrow008", style="parted", beard="full", shadow=0.9, iris="Brown"),
        Head(66, 0.38, (0.8, 0.1, 0.1), {"nose/nose-hump": 0.55, "nose/nose-point": -0.3, "head/head-rectangular": 0.5, "cheek/*-cheek-volume": -0.35, "chin/chin-prominent": 0.3, "ears/*-ear-scale": 0.25}, "eyebrow005", style="bald", beard="stubble", shadow=0.25, iris="Hazel"),
    ),
    "female": (
        Head(27, 0.42, (0.76, 0.12, 0.12), {"head/head-oval": 0.5, "nose/nose-scale-horiz": -0.2, "eyes/*-eye-scale": 0.3, "mouth/mouth-lowerlip-volume": 0.2, "cheek/*-cheek-bones": 0.2}, "eyebrow002", hair="curled", iris="Dark"),
        Head(35, 0.45, (0.72, 0.18, 0.10), {"head/head-diamond": 0.4, "nose/nose-hump": 0.3, "nose/nose-scale-vert": 0.15, "chin/chin-triangle": 0.3, "eyes/*-eye-corner2": 0.25}, "eyebrow011", hair="ponytail", iris="Brown"),
        Head(48, 0.72, (0.76, 0.12, 0.12), {"head/head-round": 0.5, "nose/nose-width2": 0.25, "mouth/mouth-scale-horiz": 0.2, "neck/neck-double": 0.25}, "eyebrow010", hair="bob", iris="Dark"),
        Head(61, 0.45, (0.8, 0.1, 0.1), {"head/head-rectangular": 0.3, "nose/nose-hump": 0.4, "cheek/*-cheek-volume": -0.25, "eyes/*-eye-bag": 0.3}, "eyebrow005", hair="bun", iris="Hazel"),
    ),
}

SKINS = {
    "male": (("system", "skins", "young_caucasian_male", "young_lightskinned_male_diffuse.png"), ("system", "skins", "young_caucasian_male2", "young_lightskinned_male_diffuse2.png"),
             ("system", "skins", "middleage_caucasian_male", "middleage_lightskinned_male_diffuse.png"), ("system", "skins", "old_caucasian_male", "old_lightskinned_male_diffuse.png")),
    "female": (("system", "skins", "young_caucasian_female", "young_lightskinned_female_diffuse.png"), ("system", "skins", "young_caucasian_female2", "young_lightskinned_female_diffuse2.png"),
               ("system", "skins", "middleage_caucasian_female", "middleage_lightskinned_female_diffuse.png"), ("system", "skins", "old_caucasian_female", "old_lightskinned_female_diffuse.png")),
}


@lru_cache(None)
def body(gender):
    """The body that all four people of a gender share."""
    return human.grown(**BODIES[gender])


@lru_cache(None)
def head(gender, variant):
    """The shared body with another head. The change fades out along the neck."""
    spec = HEADS[gender][variant]
    shared = body(gender)
    own = human.grown(**{**BODIES[gender], "years": spec.years, "weight": spec.weight, "race": spec.race}, details=spec.details)
    neck, top = (human.joints(shared)[name][0] for name in ("neck_01", "head"))
    neck_, top_ = (human.joints(own)[name][0] for name in ("neck_01", "head"))
    # Both heads stand on the same joint, whatever the bodies below look like.
    moved = own + (top - top_)
    rise = (shared[:, 1] - neck[1]) / (top[1] - neck[1])
    share = np.clip((rise - 0.1) / 0.75, 0, 1)
    share = share * share * (3 - 2 * share)
    return shared + (moved - shared) * share[:, None]


# ---------------------------------------------------------------------------------------------------------------------
# Expressions
# ---------------------------------------------------------------------------------------------------------------------

UPPER_TEETH = slice(15060, 15128)
LOWER_TEETH = slice(14992, 15060)
TONGUE = slice(13380, 13606)

NAMES = [name + side for name in ("eyeBlink", "eyeLookDown", "eyeLookIn", "eyeLookOut", "eyeLookUp", "eyeSquint", "eyeWide", "browDown", "browOuterUp", "cheekSquint", "noseSneer",
                                  "mouthSmile", "mouthFrown", "mouthDimple", "mouthStretch", "mouthPress", "mouthLowerDown", "mouthUpperUp") for side in ("Left", "Right")] + [
    "browInnerUp", "cheekPuff", "jawForward", "jawLeft", "jawRight", "jawOpen", "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight",
    "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "tongueOut"]


def _ease(value, low, high):
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


@dataclass(frozen=True)
class Eye:
    centre: np.ndarray
    radius: float


def eyes(points):
    """The ball behind the lids, for the left and the right eye."""
    result = {}
    for side, name in (("l", "helper-l-eye"), ("r", "helper-r-eye")):
        ball = points[np.unique(human.base().groups[name][0][:, 0])]
        front = ball[ball[:, 2] > ball[:, 2].mean()]
        # The sphere through the front half, by least squares.
        table = np.concatenate([2 * front, np.ones((len(front), 1))], axis=1)
        x = np.linalg.lstsq(table, (front ** 2).sum(1), rcond=None)[0]
        result[side] = Eye(x[:3], float(np.sqrt(x[3] + (x[:3] ** 2).sum())))
    return result


def _turned(points, centre, angle):
    """How points move when they turn about an axis from ear to ear. A positive angle lowers what lies in front."""
    y, z = points[:, 1] - centre[1], points[:, 2] - centre[2]
    c, s = np.cos(angle), np.sin(angle)
    return np.stack([np.zeros(len(points)), y * c - z * s - y, y * s + z * c - z], axis=1)


def _around(points, moved, eye, bulge=0.009, gap=0.004):
    """Shapes are mixed along straight lines, but a lid slides over a ball. This keeps it outside of the ball all the way."""
    chosen = np.flatnonzero((np.linalg.norm(moved, axis=1) > 1e-3) & (np.linalg.norm(points - eye.centre, axis=1) < eye.radius * 1.4))
    start, way = points[chosen] - eye.centre, moved[chosen].copy()
    for _ in range(3):
        for share in (0.4, 0.55, 0.7, 0.85, 1.0):
            place = start + way * share
            distance = np.linalg.norm(place, axis=1)
            outward = place / distance[:, None]
            # The cornea stands out in front.
            angle = np.arccos(np.clip(outward[:, 2], -1, 1))
            least = eye.radius + gap + bulge * np.clip(1 - (angle / 0.62) ** 2, 0, 1) ** 1.5
            way += outward * (np.maximum(least - distance, 0) / share)[:, None]
    result = moved.copy()
    result[chosen] = way
    return result


@lru_cache(None)
def expressions(gender, variant):
    """The 52 shapes as movements of all points of the base mesh, in decimetres."""
    neutral = head(gender, variant)
    race = HEADS[gender][variant].race

    def unit(name):
        return sum(human.target(f"expression/units/{origin}/{name}") * share for origin, share in zip(("caucasian", "african", "asian"), race))

    shape = human.target
    x, y, z = neutral.T
    left, right = _ease(x, -0.1, 0.1), _ease(-x, -0.1, 0.1)
    opened = unit("mouth-open")

    # The lower teeth are rigid, so their movement tells how the jaw turns; what follows them only partly gets a share of it.
    teeth = neutral[LOWER_TEETH]
    after = teeth + opened[LOWER_TEETH]
    a, b = teeth - teeth.mean(0), after - after.mean(0)
    angle = -np.arctan2((a[:, 1] * b[:, 2] - a[:, 2] * b[:, 1]).sum(), (a[:, 1] * b[:, 1] + a[:, 2] * b[:, 2]).sum())
    rigid = _turned(neutral, teeth.mean(0), -angle) + (after.mean(0) - teeth.mean(0))
    jaw = np.clip((opened * rigid).sum(1) / np.maximum((rigid ** 2).sum(1), 1e-9), 0, 1)
    jaw[LOWER_TEETH] = 1
    jaw[TONGUE] = _ease(z[TONGUE], z[TONGUE].min(), z[TONGUE].max()) * 0.85
    jaw[UPPER_TEETH] = 0
    opened = opened.copy()
    opened[TONGUE] = rigid[TONGUE] * jaw[TONGUE][:, None]
    opened[LOWER_TEETH] = rigid[LOWER_TEETH]

    line = 0.5 * (neutral[UPPER_TEETH][:, 1].min() + neutral[LOWER_TEETH][:, 1].max())
    lips = {name: np.linalg.norm(shape(f"mouth/mouth-{name}-volume-incr"), axis=1) for name in ("upperlip", "lowerlip")}
    lips = {name: np.clip(value / value.max() * 1.4, 0, 1) for name, value in lips.items()}
    lower = np.maximum(_ease(jaw, 0.25, 0.75), _ease(line - y, 0.02, 0.2) * (z > 0.9))
    upper = 1 - lower
    mouth = _ease(1 - np.sqrt((x / 0.62) ** 2 + ((y - line) / 0.55) ** 2 + ((z - z[UPPER_TEETH].max()) / 0.75) ** 2), 0.0, 0.75)
    mouth[TONGUE] = mouth[UPPER_TEETH] = mouth[LOWER_TEETH] = 0
    all_ = np.zeros_like(neutral)
    result = {}

    def move(share, dx=0.0, dy=0.0, dz=0.0):
        return share[:, None] * np.array([dx, dy, dz])

    for side, mask, letter, word, sign in (("Left", left, "l", "left", 1), ("Right", right, "r", "right", -1)):
        m = mask[:, None]
        eye = eyes(neutral)[letter]
        closed, slit, wide = unit(f"eye-{word}-closure"), unit(f"eye-{word}-slit"), unit(f"eye-{word}-opened-up")
        over = _ease(y - eye.centre[1], -0.05, 0.0)[:, None]
        near = _ease(np.linalg.norm(neutral - eye.centre, axis=1), eye.radius * 1.55, eye.radius * 1.02)
        lid = np.linalg.norm(closed, axis=1)
        lid = np.clip(lid / lid.max() * 2, 0, 1)
        closed = _around(neutral, closed, eye)
        result["eyeBlink" + side] = closed
        result["eyeSquint" + side] = slit * 1.15 + shape(f"cheek/{letter}-cheek-trans-up") * 0.18
        result["eyeWide" + side] = wide * 1.25 + unit(f"eyebrows-{word}-up") * 0.15
        result["eyeLookDown" + side] = closed * 0.46 * over + move(near * (1 - over[:, 0]) * lid, dy=-0.035)
        result["eyeLookUp" + side] = wide * 0.95 * over + move(near * (1 - over[:, 0]) * lid, dy=0.03)
        result["eyeLookOut" + side] = move(near * lid, dx=0.018 * sign)
        result["eyeLookIn" + side] = move(near * lid, dx=-0.018 * sign)
        result["browDown" + side] = unit(f"eyebrows-{word}-down") * 1.25
        result["browOuterUp" + side] = unit(f"eyebrows-{word}-extern-up") * 1.1 + unit(f"eyebrows-{word}-up") * 0.35
        result["cheekSquint" + side] = shape(f"cheek/{letter}-cheek-trans-up") * 0.8 + slit * 0.35 * (1 - over)
        result["noseSneer" + side] = unit(f"nose-{word}-elevation") * 1.25 + unit(f"nose-{word}-dilatation") + unit("mouth-elevation") * m * upper[:, None] * 0.16
        result["mouthSmile" + side] = unit("mouth-corner-puller") * m + shape(f"cheek/{letter}-cheek-trans-up") * 0.2
        result["mouthFrown" + side] = unit("mouth-depression") * m
        result["mouthDimple" + side] = (unit("mouth-retraction") * 0.9 + shape("mouth/mouth-dimples-in") * 1.2) * m
        result["mouthStretch" + side] = (unit("neck-platysma") * 0.65 + unit("mouth-retraction") * 0.45) * m
        result["mouthPress" + side] = unit("mouth-compression") * m
        result["mouthLowerDown" + side] = unit("mouth-depression-retraction") * 0.85 * m * lower[:, None]
        result["mouthUpperUp" + side] = unit("mouth-elevation") * 0.95 * m * upper[:, None]

    result["browInnerUp"] = (unit("eyebrows-left-inner-up") + unit("eyebrows-right-inner-up")) * 1.3
    puff = 0.45 * (shape("cheek/l-cheek-inner-incr") + shape("cheek/r-cheek-inner-incr")) + 0.9 * (shape("cheek/l-cheek-volume-incr") + shape("cheek/r-cheek-volume-incr"))
    result["cheekPuff"] = puff * 1.3 + unit("mouth-compression") * 0.25 + move(np.maximum(lips["upperlip"], lips["lowerlip"]), dz=0.02)
    result["jawForward"] = move(jaw, dz=0.055, dy=-0.004)
    result["jawLeft"] = move(jaw, dx=0.075) - move(jaw, dz=0.02) * np.clip(x / 0.4, 0, 1)[:, None]
    result["jawRight"] = move(jaw, dx=-0.075) - move(jaw, dz=0.02) * np.clip(-x / 0.4, 0, 1)[:, None]
    result["jawOpen"] = opened
    # With an open jaw this one brings the lips together again.
    reach = _ease(np.abs(y - line), 0.28, 0.06) * _ease(np.abs(x), 0.42, 0.2) * (z > z[UPPER_TEETH].max() - 0.12)
    result["mouthClose"] = -opened * (reach * jaw * 0.8)[:, None] + move(reach * (1 - jaw), dy=opened[LOWER_TEETH][:, 1].mean() * 0.35)
    result["mouthFunnel"] = unit("mouth-protusion") * 0.92
    result["mouthPucker"] = unit("mouth-pursing")
    for name, sign in (("mouthLeft", 1), ("mouthRight", -1)):
        shift = 0.085 * sign * mouth
        result[name] = np.stack([shift, 0.012 * mouth * np.clip(sign * x / 0.25, -1, 1), -1.5 * ((x + shift) ** 2 - x ** 2)], axis=1)
    thin, flat = (lambda lip: shape(f"mouth/mouth-{lip}-height-decr")), (lambda lip: shape(f"mouth/mouth-{lip}-volume-decr"))
    result["mouthRollLower"] = thin("lowerlip") * 0.7 + flat("lowerlip") * 1.1 + move(lips["lowerlip"], dy=0.018, dz=-0.042)
    result["mouthRollUpper"] = thin("upperlip") * 1.4 + flat("upperlip") * 1.1 + move(lips["upperlip"], dy=-0.018, dz=-0.036)
    evert = unit("mouth-eversion")
    result["mouthShrugLower"] = evert * lower[:, None] + move(lips["lowerlip"], dy=0.02, dz=0.01)
    result["mouthShrugUpper"] = evert * upper[:, None] * 0.8 + move(lips["upperlip"], dy=0.02, dz=0.016)
    tongue = all_.copy()
    along = _ease(z[TONGUE], z[TONGUE].min() + 0.08, z[TONGUE].max())
    tongue[TONGUE] = np.stack([-neutral[TONGUE][:, 0] * 0.15 * along, -0.05 * along ** 2 + 0.03 * along, 0.42 * along], axis=1)
    result["tongueOut"] = tongue + move(lips["lowerlip"], dy=-0.03, dz=0.012) + move(lips["upperlip"], dy=0.012)
    assert sorted(result) == sorted(NAMES)
    return result
