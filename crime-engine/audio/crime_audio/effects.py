"""Short sounds. Every function takes random numbers and returns one variant."""

import numpy as np

from .synth import RATE, band, burst, finish, generator, modes, noise, place, seconds, swell

EFFECTS = {}


def effect(variants=1, peak=0.6, loops=False):
    def register(function):
        name = "".join(word.capitalize() for word in function.__name__.split("_"))
        EFFECTS[name] = (function, variants, peak, loops)
        return function
    return register


def build(name):
    """Yields the file name and the samples of every variant."""
    function, variants, peak, loops = EFFECTS[name]
    for number in range(1, variants + 1):
        sound = function(generator(f"{name} {number}"))
        yield f"{name}_{number}", sound * (peak / np.max(np.abs(sound))) if loops else finish(sound, peak)


def silence(duration):
    return np.zeros(int(round(duration * RATE)))


def scaled(rng, partials, spread=0.06):
    """The same object, struck somewhere else."""
    pitch = rng.uniform(1 - spread, 1 + spread)
    return [(f * pitch * rng.uniform(0.985, 1.015), a * rng.uniform(0.7, 1.3), d * rng.uniform(0.85, 1.15)) for f, a, d in partials]


def scrape(rng, duration, low, high, roughness, peak=0.4):
    """Something slides: hiss that stutters because the surfaces catch on each other."""
    grain = noise(rng, duration, 8, roughness)
    return noise(rng, duration, low, high) * np.clip(0.55 + 0.4 * grain, 0.05, 2.0) * swell(duration, peak, 1.3)


# -- Steps ---------------------------------------------------------------------------------------------------------------

def step(rng, heel, sole, duration=0.32):
    """The heel lands, and the sole follows a moment later."""
    out = silence(duration)
    place(out, heel, 0.004)
    place(out, sole, rng.uniform(0.055, 0.085), rng.uniform(0.35, 0.55))
    return out


@effect(6, 0.55)
def footstep_wood(rng):
    board = [(92, 1.0, 0.16), (168, 0.7, 0.12), (265, 0.4, 0.09), (430, 0.25, 0.06), (790, 0.12, 0.04)]
    heel = modes(0.25, scaled(rng, board, 0.1)) + burst(rng, 0.25, 700, 4200, 0.03) * 0.16
    sole = modes(0.2, scaled(rng, board, 0.1)) * 0.6 + burst(rng, 0.2, 500, 5000, 0.07) * 0.14
    return step(rng, heel, sole)


@effect(6, 0.55)
def footstep_tile(rng):
    stone = [(190, 0.6, 0.07), (1150, 0.45, 0.035), (2350, 0.35, 0.025), (3900, 0.2, 0.02)]
    heel = modes(0.2, scaled(rng, stone)) + burst(rng, 0.2, 1500, 9000, 0.022) * 0.3
    sole = burst(rng, 0.2, 1200, 8000, 0.06) * 0.25 + modes(0.2, scaled(rng, stone)) * 0.3
    return step(rng, heel, sole)


@effect(6, 0.5)
def footstep_concrete(rng):
    heel = modes(0.2, scaled(rng, [(120, 1.0, 0.08), (310, 0.4, 0.05)])) + burst(rng, 0.2, 400, 5200, 0.04) * 0.3
    out = step(rng, heel, burst(rng, 0.22, 900, 7000, 0.11) * 0.28, 0.36)
    for _ in range(rng.integers(5, 11)):
        place(out, burst(rng, 0.02, 2500, 9000, 0.008), rng.uniform(0.04, 0.24), rng.uniform(0.02, 0.07))
    return out


@effect(6, 0.38)
def footstep_carpet(rng):
    heel = modes(0.2, scaled(rng, [(72, 1.0, 0.1), (118, 0.5, 0.08)]), 0.006) + burst(rng, 0.2, 150, 900, 0.09, 0.008) * 0.25
    return step(rng, heel, burst(rng, 0.24, 300, 2200, 0.16, 0.02) * 0.14, 0.36)


@effect(6, 0.5)
def footstep_metal(rng):
    plate = [(138, 0.9, 0.3), (287, 0.7, 0.4), (523, 0.45, 0.5), (911, 0.3, 0.38), (1630, 0.18, 0.25), (2710, 0.1, 0.16)]
    heel = modes(0.55, scaled(rng, plate)) + burst(rng, 0.55, 1200, 8000, 0.03) * 0.2
    return step(rng, heel, modes(0.5, scaled(rng, plate)), 0.62)


# -- Doors, drawers and furniture -------------------------------------------------------------------------------------------

def latch(rng):
    out = silence(0.16)
    metal = [(1480, 0.6, 0.05), (2630, 0.5, 0.04), (4170, 0.3, 0.03)]
    place(out, modes(0.1, scaled(rng, metal)) + burst(rng, 0.1, 1500, 9000, 0.02) * 0.3, 0.0)
    place(out, modes(0.1, scaled(rng, metal)) + modes(0.1, [(210, 0.7, 0.05)]), rng.uniform(0.045, 0.07), 0.8)
    return out


def creak(rng, duration, start, end):
    """A dry hinge sticks and slips. Each slip rings the wood."""
    out = silence(duration)
    at = 0.03
    while at < duration - 0.06:
        share = at / duration
        rate = start + (end - start) * share + rng.normal(0, 4)
        ring = modes(0.05, [(620 + 120 * share, 0.6, 0.03), (1240, 0.35, 0.02), (2050, 0.2, 0.015)])
        place(out, ring, at, np.sin(np.pi * share) * rng.uniform(0.5, 1.0))
        at += 1 / max(18.0, rate)
    return out


@effect(3, 0.55)
def door_open(rng):
    out = silence(1.2)
    place(out, latch(rng), 0.02, 0.9)
    place(out, creak(rng, 0.75, rng.uniform(40, 55), rng.uniform(70, 95)), 0.22, 0.3)
    place(out, noise(rng, 0.9, 90, 600) * swell(0.9, 0.35), 0.16, 0.05)
    return out


@effect(3, 0.7)
def door_close(rng):
    out = silence(1.0)
    place(out, noise(rng, 0.3, 90, 700) * swell(0.3, 0.8), 0.0, 0.07)
    slam = [(68, 1.0, 0.28), (121, 0.8, 0.2), (203, 0.5, 0.15), (355, 0.3, 0.1), (640, 0.15, 0.06)]
    place(out, modes(0.6, scaled(rng, slam)) + burst(rng, 0.6, 200, 3000, 0.05) * 0.2, 0.29)
    place(out, latch(rng), 0.31, 0.45)
    return out


@effect(4, 0.5)
def drawer_open(rng):
    out = silence(0.75)
    place(out, scrape(rng, 0.5, 220, 2600, 55, 0.35), 0.03, 0.14)
    place(out, modes(0.25, scaled(rng, [(130, 1.0, 0.12), (245, 0.6, 0.09), (520, 0.3, 0.05)])), 0.5, 0.55)
    return out


@effect(4, 0.55)
def drawer_close(rng):
    out = silence(0.65)
    place(out, scrape(rng, 0.34, 220, 2800, 60, 0.6), 0.0, 0.14)
    place(out, modes(0.3, scaled(rng, [(112, 1.0, 0.15), (208, 0.7, 0.1), (455, 0.4, 0.06)])) + burst(rng, 0.3, 500, 4000, 0.03) * 0.15, 0.31)
    return out


@effect(2, 0.65)
def safe_open(rng):
    out = silence(1.9)
    steel = [(96, 1.0, 0.4), (231, 0.7, 0.5), (418, 0.5, 0.55), (1130, 0.25, 0.3), (2240, 0.12, 0.2)]
    for i in range(7):
        place(out, modes(0.04, scaled(rng, [(2800, 0.5, 0.015), (4300, 0.4, 0.012)])), 0.02 + i * 0.055, 0.35)
    place(out, modes(0.9, scaled(rng, steel)) + burst(rng, 0.9, 700, 6000, 0.04) * 0.2, 0.5)
    place(out, modes(0.9, scaled(rng, steel)), 0.64, 0.5)
    place(out, scrape(rng, 1.0, 120, 900, 30), 0.78, 0.09)
    return out


@effect(3, 0.42)
def rug_lift(rng):
    out = silence(0.8)
    place(out, scrape(rng, 0.7, 250, 3200, 24, 0.3), 0.0, 0.2)
    place(out, modes(0.15, [(85, 1.0, 0.1)], 0.01), 0.56, 0.25)
    return out


@effect(4, 0.4)
def chair_creak(rng):
    return creak(rng, rng.uniform(0.35, 0.6), rng.uniform(24, 34), rng.uniform(36, 60))


@effect(3, 0.85)
def table_hit(rng):
    table = [(78, 1.0, 0.3), (147, 0.9, 0.22), (262, 0.6, 0.16), (487, 0.35, 0.1), (910, 0.18, 0.06)]
    out = modes(0.8, scaled(rng, table)) + burst(rng, 0.8, 300, 3500, 0.035) * 0.35
    for _ in range(4):
        place(out, modes(0.06, scaled(rng, [(1900, 0.5, 0.03), (3100, 0.3, 0.02)], 0.2)), rng.uniform(0.04, 0.22), 0.1)
    return out


# -- Tools and evidence ------------------------------------------------------------------------------------------------------

@effect(2, 0.6)
def camera_shutter(rng):
    out = silence(0.34)
    blade = [(1250, 0.5, 0.02), (2900, 0.5, 0.016), (5200, 0.3, 0.012)]
    place(out, modes(0.06, scaled(rng, blade)) + burst(rng, 0.06, 1800, 11000, 0.014) * 0.35, 0.004)
    place(out, modes(0.06, scaled(rng, blade)) + burst(rng, 0.06, 1400, 9000, 0.02) * 0.35, 0.085, 0.85)
    t = seconds(0.2)
    place(out, np.sin(2 * np.pi * (300 * t + 400 * t ** 2)) * swell(0.2, 0.3), 0.11, 0.045)
    return out


@effect(3, 0.45)
def lamp_switch(rng):
    out = silence(0.13)
    place(out, modes(0.05, scaled(rng, [(1700, 0.6, 0.015), (3600, 0.5, 0.012)])) + burst(rng, 0.05, 2000, 9000, 0.008) * 0.2, 0.002)
    place(out, modes(0.05, scaled(rng, [(980, 0.7, 0.02), (2500, 0.4, 0.014)])), 0.032, 0.6)
    return out


@effect(1, 0.3, loops=True)
def uv_hum(rng):
    """Two seconds of an electronic ballast. Every tone fits the two seconds, so it has no seam."""
    t = seconds(2.0)
    hum = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in ((100, 1.0, 0), (200, 0.5, 1), (300, 0.28, 2), (400, 0.12, 0.4), (2400, 0.05, 1.2), (2403, 0.05, 0)))
    return hum * (1 + 0.06 * np.sin(2 * np.pi * 3 * t))


@effect(2, 0.35)
def magnifier_raise(rng):
    out = silence(0.4)
    place(out, noise(rng, 0.24, 500, 3500) * swell(0.24, 0.45), 0.0, 0.1)
    place(out, modes(0.2, scaled(rng, [(2350, 0.5, 0.16), (4710, 0.25, 0.1), (6900, 0.1, 0.06)])), 0.17, 0.4)
    return out


@effect(4, 0.35)
def powder_brush(rng):
    out = silence(0.55)
    for i in range(3):
        place(out, noise(rng, 0.16, 2200, 9500) * swell(0.16, 0.4), i * 0.15 + rng.uniform(0, 0.02), rng.uniform(0.7, 1.0))
    return out


def crackle(rng, duration, count, low, high):
    """Many tiny folds: paper and plastic."""
    out = silence(duration)
    envelope = swell(duration, 0.4, 1.0)
    for _ in range(count):
        at = rng.uniform(0, duration * 0.96)
        place(out, burst(rng, 0.018, low, high, rng.uniform(0.003, 0.014), 0.0003), at, rng.uniform(0.1, 1.0) ** 2 * envelope[int(at * RATE)])
    return out


@effect(3, 0.5)
def bag_seal(rng):
    out = silence(0.95)
    place(out, crackle(rng, 0.42, 90, 2500, 12000), 0.0, 0.55)
    for i in range(34):
        place(out, modes(0.012, [(3200 + 25 * i, 0.6, 0.006), (5400, 0.3, 0.004)]), 0.42 + i * 0.0105, 0.32)
    place(out, modes(0.05, [(1600, 0.7, 0.02), (700, 0.5, 0.03)]), 0.8, 0.6)
    return out


@effect(4, 0.4)
def pick_up(rng):
    out = silence(0.3)
    place(out, scrape(rng, 0.2, 700, 5500, 70, 0.3), 0.0, 0.16)
    place(out, modes(0.08, scaled(rng, [(540, 0.6, 0.03), (1350, 0.4, 0.02)], 0.15)), 0.02, 0.4)
    return out


@effect(4, 0.45)
def put_down(rng):
    return modes(0.25, scaled(rng, [(185, 1.0, 0.07), (390, 0.6, 0.05), (1120, 0.3, 0.025)], 0.12)) + burst(rng, 0.25, 800, 5000, 0.03) * 0.14


@effect(5, 0.42)
def paper_turn(rng):
    duration = rng.uniform(0.42, 0.6)
    return crackle(rng, duration, 70, 1500, 9000) * 0.5 + noise(rng, duration, 1800, 8500) * swell(duration, 0.45, 2.5) * 0.14


@effect(3, 0.55)
def pin_stick(rng):
    out = silence(0.22)
    place(out, burst(rng, 0.05, 1800, 7000, 0.02), 0.0, 0.18)
    place(out, modes(0.18, scaled(rng, [(150, 1.0, 0.08), (330, 0.6, 0.05), (820, 0.25, 0.025)])), 0.018)
    return out


@effect(3, 0.35)
def thread_pull(rng):
    duration = 0.42
    t = seconds(duration)
    string = np.sin(2 * np.pi * (210 * t + 190 * t ** 2)) * swell(duration, 0.8)
    return scrape(rng, duration, 1500, 6000, 120, 0.7) * 0.2 + string * 0.25


# -- People and machines ---------------------------------------------------------------------------------------------------------

@effect(1, 0.5)
def phone_ring(rng):
    out = silence(2.0)
    t = seconds(0.42)
    bell = (np.sin(2 * np.pi * 1318.5 * t) + np.sin(2 * np.pi * 1568 * t) + 0.3 * np.sin(2 * np.pi * 2637 * t)) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 21 * t)))
    for at in (0.0, 0.6):
        place(out, band(bell, 500, 5000) * np.minimum(1, (0.42 - t) / 0.06), at)
    return out


@effect(1, 0.5)
def phone_buzz(rng):
    out = silence(0.95)
    t = seconds(0.33)
    motor = (np.sin(2 * np.pi * 158 * t) + 0.5 * np.sin(2 * np.pi * 316 * t + 1) + 0.3 * np.sin(2 * np.pi * 474 * t)) * swell(0.33, 0.5, 0.6)
    for at in (0.0, 0.47):
        place(out, np.tanh(1.8 * motor) + band(rng.standard_normal(len(t)), 1500, 4000) * 0.05 * np.abs(motor), at)
    return out


@effect(4, 0.5)
def clock_tick(rng):
    out = silence(0.14)
    place(out, modes(0.12, scaled(rng, [(2150, 0.7, 0.03), (3480, 0.5, 0.022), (5600, 0.3, 0.014), (410, 0.5, 0.04)], 0.03)), 0.0)
    place(out, modes(0.05, [(2900, 0.5, 0.012)]), 0.017, 0.35)
    return out


@effect(2, 0.85)
def heart_beat(rng):
    out = silence(0.6)
    place(out, modes(0.3, [(46, 1.0, 0.17), (71, 0.6, 0.12), (112, 0.3, 0.07)], 0.012), 0.0)
    place(out, modes(0.25, [(58, 1.0, 0.12), (92, 0.5, 0.08), (140, 0.25, 0.05)], 0.01), 0.24, 0.65)
    return out


@effect(3, 0.3)
def breath_in(rng):
    duration = rng.uniform(0.7, 1.0)
    air = noise(rng, duration, 350, 5000)
    throat = noise(rng, duration, 900, 1500) * 0.7 + noise(rng, duration, 2300, 3100) * 0.45
    return (air * 0.4 + throat) * swell(duration, 0.6, 1.8)


# -- Law -----------------------------------------------------------------------------------------------------------------------

@effect(2, 0.8)
def stamp_approve(rng):
    out = silence(0.6)
    place(out, modes(0.08, [(900, 0.4, 0.03), (1900, 0.3, 0.02)]), 0.0, 0.3)
    place(out, modes(0.45, scaled(rng, [(88, 1.0, 0.18), (176, 0.8, 0.12), (372, 0.4, 0.07)])) + burst(rng, 0.45, 400, 3800, 0.03) * 0.3, 0.07)
    return out


@effect(2, 0.85)
def stamp_reject(rng):
    out = silence(0.8)
    hit = modes(0.5, scaled(rng, [(66, 1.0, 0.24), (124, 0.9, 0.16), (251, 0.5, 0.09)])) + burst(rng, 0.5, 300, 2800, 0.04) * 0.35
    place(out, hit, 0.02)
    place(out, hit, 0.2, 0.8)
    return out


@effect(1, 0.9)
def gavel_hit(rng):
    out = silence(2.2)
    wood = [(312, 1.0, 0.16), (655, 0.8, 0.12), (1180, 0.5, 0.08), (2240, 0.25, 0.04), (104, 0.8, 0.22)]
    for at, loudness in ((0.0, 1.0), (0.42, 0.85)):
        place(out, modes(0.5, scaled(rng, wood, 0.02)) + burst(rng, 0.5, 900, 6000, 0.02) * 0.3, at, loudness)
        place(out, burst(rng, 1.5, 200, 2600, 1.3, 0.02), at + 0.015, 0.035 * loudness)
    return out


# -- Interface -------------------------------------------------------------------------------------------------------------------

def chime(duration, notes):
    """Soft bells. Each note is (moment, frequency, loudness, fade)."""
    out = silence(duration)
    for at, frequency, loudness, fade in notes:
        place(out, modes(duration - at, [(frequency, 1.0, fade), (frequency * 2.0, 0.25, fade * 0.6), (frequency * 2.76, 0.12, fade * 0.35)], 0.003), at, loudness)
    return out


@effect(2, 0.18)
def ui_hover(rng):
    return modes(0.05, scaled(rng, [(1900, 1.0, 0.02), (3300, 0.3, 0.012)], 0.02))


@effect(2, 0.35)
def ui_click(rng):
    return modes(0.09, scaled(rng, [(720, 1.0, 0.035), (1540, 0.6, 0.022), (3100, 0.25, 0.012)], 0.02))


@effect(1, 0.35)
def ui_open(rng):
    return noise(rng, 0.28, 900, 6000) * swell(0.28, 0.6) * 0.16 + chime(0.28, [(0.05, 440, 0.5, 0.2), (0.11, 660, 0.5, 0.2)])


@effect(1, 0.35)
def ui_close(rng):
    return noise(rng, 0.26, 700, 5000) * swell(0.26, 0.3) * 0.16 + chime(0.26, [(0.02, 660, 0.5, 0.16), (0.08, 440, 0.5, 0.18)])


@effect(1, 0.45)
def ui_error(rng):
    return chime(0.5, [(0.0, 233.1, 1.0, 0.22), (0.0, 246.9, 0.7, 0.2), (0.15, 196.0, 1.0, 0.3)])


@effect(1, 0.5)
def clue_found(rng):
    return chime(2.2, [(0.0, 587.3, 0.7, 1.4), (0.13, 880.0, 0.7, 1.5), (0.3, 1318.5, 0.5, 1.9)]) + chime(2.2, [(0.0, 146.8, 0.5, 1.6)])


@effect(1, 0.65)
def contradiction(rng):
    """A low swell that ends in a hit and a dissonant bell."""
    out = silence(2.6)
    place(out, noise(rng, 0.5, 200, 3000) * swell(0.5, 0.92, 3.0), 0.0, 0.12)
    place(out, modes(1.6, [(55, 1.0, 1.1), (82.4, 0.5, 0.8), (110, 0.35, 0.6)], 0.004), 0.47)
    place(out, chime(2.0, [(0.0, 311.1, 0.3, 1.5), (0.0, 440.0, 0.3, 1.6), (0.01, 466.2, 0.22, 1.5)]), 0.47)
    return out


@effect(1, 0.42)
def notification(rng):
    return chime(1.0, [(0.0, 784.0, 0.8, 0.6), (0.12, 1046.5, 0.8, 0.8)])
