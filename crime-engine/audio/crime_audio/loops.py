"""Backgrounds. Everything is laid around a circle, so the end runs into the beginning."""

import numpy as np

from .synth import RATE, burst, drift, endless_band, endless_noise, endless_tone, generator, modes, place_around

LOOPS = {}


def loop(duration, level):
    """`level` is the average loudness in dB below full scale."""
    def register(function):
        name = "".join(word.capitalize() for word in function.__name__.split("_"))
        LOOPS[name] = (function, duration, level)
        return function
    return register


def build(name):
    function, duration, level = LOOPS[name]
    sound = endless_band(function(generator(name), int(duration * RATE)), 28)
    sound *= 10 ** (level / 20) / np.sqrt(np.mean(sound ** 2))
    # Single drops and clicks may stand out, but never clip.
    return np.tanh(sound / 0.9) * 0.9


def drops(rng, length, per_second, partials, hiss, loudness):
    """Single drops between the many."""
    out = np.zeros(length)
    for _ in range(int(per_second * length / RATE)):
        pitch = rng.uniform(0.7, 1.5)
        drop = modes(0.05, [(f * pitch, a, d) for f, a, d in partials], 0.0004) + burst(rng, 0.05, 1500, 9000, 0.012) * hiss
        place_around(out, drop, int(rng.integers(length)), loudness * rng.uniform(0.1, 1.0) ** 2.5)
    return out


@loop(24, -25)
def rain_window(rng, length):
    sheet = endless_noise(rng, length, lambda f: (f / 1800) ** 0.5 / (1 + (f / 3500) ** 2)) * (1 + 0.25 * drift(rng, length))
    return sheet * 0.3 + drops(rng, length, 42, [(1900, 0.7, 0.018), (3400, 0.4, 0.012), (760, 0.3, 0.025)], 0.3, 2.6)


@loop(24, -24)
def rain_roof(rng, length):
    sheet = endless_noise(rng, length, lambda f: 1 / (1 + (f / 900) ** 1.3) * np.minimum(1, f / 130)) * (1 + 0.3 * drift(rng, length))
    return sheet * 0.5 + drops(rng, length, 60, [(310, 0.8, 0.04), (690, 0.5, 0.03), (1420, 0.25, 0.018)], 0.1, 2.4)


@loop(10, -27)
def neon_hum(rng, length):
    hum = sum(endless_tone(length, 100 * k, k * 1.3) / k ** 0.9 for k in range(1, 13))
    sizzle = endless_noise(rng, length, lambda f: np.exp(-((f - 5200) / 2200) ** 2)) * (0.5 + 0.5 * endless_tone(length, 100) ** 2)
    return hum * (1 + 0.08 * drift(rng, length, 2, 9)) + sizzle * 0.22


@loop(20, -38)
def room_tone(rng, length):
    return endless_noise(rng, length, lambda f: 1 / (1 + (f / 140) ** 1.5)) * (1 + 0.1 * drift(rng, length)) + endless_tone(length, 50) * 0.12


@loop(20, -30)
def air_conditioning(rng, length):
    air = endless_noise(rng, length, lambda f: 1 / (1 + (f / 420) ** 1.6) * np.minimum(1, f / 70)) * (1 + 0.07 * drift(rng, length))
    fan = endless_tone(length, 47.5) * 0.35 + endless_tone(length, 95, 1) * 0.25 + endless_tone(length, 285, 2) * 0.06
    return air + fan * (1 + 0.1 * endless_tone(length, 0.8))


@loop(40, -32)
def city_night(rng, length):
    out = endless_noise(rng, length, lambda f: 1 / (1 + (f / 190) ** 1.5)) * 0.7
    time = np.arange(int(9 * RATE)) / (9 * RATE)
    for _ in range(6):
        # A car: it comes closer, its hiss gets brighter, and it goes.
        pass_by = np.sin(np.pi * time) ** 4
        car = endless_noise(rng, len(time), lambda f: 1 / (1 + (f / 700) ** 1.7) * np.minimum(1, f / 60))
        place_around(out, car * pass_by, int(rng.integers(length)), rng.uniform(0.5, 1.2))
    return out


@loop(20, -28)
def server_hum(rng, length):
    fans = sum(endless_tone(length, f, i) * a for i, (f, a) in enumerate(((118, 0.4), (236, 0.3), (241, 0.25), (472, 0.14), (708, 0.1), (1416, 0.04))))
    out = fans + endless_noise(rng, length, lambda f: 1 / (1 + np.abs(f - 900) / 700) ** 1.5) * 0.45
    for _ in range(26):
        place_around(out, burst(rng, 0.03, 900, 4200, 0.012), int(rng.integers(length)), 0.3)
    return out


@loop(20, -31)
def fridge_hum(rng, length):
    motor = sum(endless_tone(length, 50 * k, k) * a for k, a in ((1, 0.6), (2, 1.0), (3, 0.3), (4, 0.4), (6, 0.15), (8, 0.08)))
    return motor * (1 + 0.12 * drift(rng, length, 1, 7)) + endless_noise(rng, length, lambda f: 1 / (1 + (f / 260) ** 1.6)) * 0.25


@loop(24, -31)
def lab_equipment(rng, length):
    centrifuge = sum(endless_tone(length, f, i) * a for i, (f, a) in enumerate(((73, 0.5), (146, 0.35), (292, 0.18), (1168, 0.03))))
    out = centrifuge * (1 + 0.1 * drift(rng, length)) + endless_noise(rng, length, lambda f: 1 / (1 + (f / 600) ** 1.5)) * 0.4
    for at in (4.0, 4.35, 16.5):
        place_around(out, modes(0.14, [(1865, 1.0, 0.3)], 0.004), int(at * RATE), 0.35)
    return out


@loop(32, -33)
def office_murmur(rng, length):
    """People talk two rooms away: the rhythm and the vowels of speech, and no words."""
    out = endless_noise(rng, length, lambda f: 1 / (1 + (f / 300) ** 1.5)) * 0.35
    for voice in range(5):
        pitch = rng.uniform(95, 215)
        at = rng.uniform(0, 5)
        while at < length / RATE - 1:
            for _ in range(rng.integers(4, 15)):
                duration = rng.uniform(0.09, 0.24)
                t = np.arange(int(duration * RATE)) / RATE
                first, second = rng.uniform(300, 750), rng.uniform(900, 2000)
                note = pitch * rng.uniform(0.9, 1.12)
                syllable = np.zeros(len(t))
                for k in range(1, 16):
                    f = note * k
                    syllable += np.sin(2 * np.pi * f * t + k) * (np.exp(-((f - first) / 130) ** 2) + 0.4 * np.exp(-((f - second) / 180) ** 2) + 0.06)
                place_around(out, syllable * np.sin(np.pi * t / duration) ** 1.2, int(at * RATE), 0.35 * rng.uniform(0.4, 1.0))
                at += duration * rng.uniform(0.95, 1.3)
            at += rng.uniform(1.0, 5.0)
    for _ in range(40):
        place_around(out, burst(rng, 0.03, 1200, 4500, 0.014), int(rng.integers(length)), rng.uniform(0.05, 0.3))
    return endless_band(out, None, 1500)
