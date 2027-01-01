"""
The score: one piece of 24 bars in D minor at 72 beats a minute, split into seven layers that the game mixes live.
Every combination of layers has to sound right, so all of them follow the same chords.
"""

import numpy as np

from .synth import RATE, band, burst, drift, endless_band, endless_noise, generator, modes, noise, place_around, seconds

TEMPO = 72
BEATS = 96
BEAT = 60 / TEMPO
LENGTH = int(round(BEATS * BEAT * RATE))

# One chord for every two bars: bass note and the notes above it, as MIDI numbers.
CHORDS = [
    (38, (53, 57, 62, 64)),  # Dm add9
    (34, (53, 58, 62, 65)),  # B flat
    (31, (55, 58, 62, 65)),  # Gm7
    (33, (52, 57, 61, 64)),  # A
    (38, (53, 57, 62, 65)),  # Dm
    (41, (53, 57, 60, 67)),  # F add9
    (40, (55, 58, 62, 64)),  # E half diminished
    (33, (55, 57, 61, 64)),  # A7
    (34, (53, 57, 58, 62)),  # B flat maj7
    (31, (55, 58, 62, 69)),  # Gm add9
    (40, (55, 58, 61, 64)),  # E diminished
    (33, (52, 57, 62, 64)),  # A sus4, which leads back to the beginning
]
CHORD_BEATS = BEATS // len(CHORDS)

STEMS = {}


def stem(level):
    def register(function):
        STEMS[function.__name__.capitalize()] = (function, level)
        return function
    return register


def build(name):
    """Returns two channels."""
    function, level = STEMS[name]
    left, right = function(generator("Music " + name))
    both = np.stack([endless_band(left, 30), endless_band(right, 30)], axis=1)
    both *= 10 ** (level / 20) / np.sqrt(np.mean(both ** 2))
    return np.tanh(both / 0.9) * 0.9


def pitch(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def sample(beat):
    return int(round(beat * BEAT * RATE))


def hall(rng, sound, size, mix):
    """A large room, built from fading noise and laid around the circle."""
    t = seconds(size * 1.3)
    answer = noise(rng, size * 1.3, 180, 4200) * np.exp(-6.91 * t / size) * np.minimum(1, t / 0.02)
    around = np.zeros(len(sound))
    place_around(around, answer / np.sqrt(np.sum(answer ** 2)), 0)
    return sound * (1 - mix) + np.fft.irfft(np.fft.rfft(sound) * np.fft.rfft(around), len(sound)) * mix


def stereo(rng, sides, size, mix):
    return hall(rng, sides[0], size, mix), hall(rng, sides[1], size, mix)


def empty():
    return [np.zeros(LENGTH), np.zeros(LENGTH)]


def pan(target, sound, beat, loudness, side):
    """`side` runs from -1 (left) to 1 (right)."""
    angle = (side + 1) * np.pi / 4
    place_around(target[0], sound, sample(beat), loudness * np.cos(angle))
    place_around(target[1], sound, sample(beat), loudness * np.sin(angle))


def held(rng, note, beats, attack, release, partials, brightness, vibrato=0.0):
    """A sustained note of several slightly detuned voices."""
    t = seconds(beats * BEAT + release)
    end = beats * BEAT
    shape = np.minimum(1, t / attack) * np.clip((end + release - t) / release, 0, 1)
    shape = np.sin(0.5 * np.pi * shape) ** 2
    out = np.zeros(len(t))
    for detune in (-5, 1, 6):
        f = pitch(note + detune / 100)
        phase = 2 * np.pi * f * t + vibrato * np.sin(2 * np.pi * rng.uniform(4.6, 5.6) * t + rng.uniform(0, 6)) * np.minimum(1, t / 1.2)
        for k in range(1, partials + 1):
            if f * k < 9000:
                out += np.sin(k * phase + rng.uniform(0, 6)) / k ** brightness
    return out * shape


@stem(-25)
def pad(rng):
    out = empty()
    for i, (_, notes) in enumerate(CHORDS):
        for j, note in enumerate(notes):
            for side in (-0.7, 0.7):
                pan(out, held(rng, note - 12 * (j == 0), CHORD_BEATS, 2.6, 3.4, 7, 1.9), i * CHORD_BEATS, 0.3, side * rng.uniform(0.5, 1))
    air = endless_noise(rng, LENGTH, lambda f: np.exp(-((np.log(f) - np.log(900)) / 0.5) ** 2)) * (0.5 + 0.5 * drift(rng, LENGTH, 2, 6))
    return stereo(rng, [side + air * 0.03 for side in out], 4.5, 0.5)


def piano_note(rng, note, loudness):
    f = pitch(note)
    duration = float(np.clip(7.0 - (note - 40) * 0.08, 2.5, 7.0))
    partials = []
    for k in range(1, 13):
        sharp = f * k * np.sqrt(1 + 0.0004 * k * k)
        if sharp < 9000:
            strength = np.exp(-k * (0.62 - 0.25 * loudness)) * (1 if k % 7 else 0.2)
            partials += [(sharp, strength, duration / (1 + 0.22 * k)), (sharp * 1.0006, strength * 0.6, duration / (1 + 0.3 * k))]
    felt = burst(rng, duration, 150, 1400, 0.05, 0.002) * 0.05
    return (modes(duration, partials, 0.004) + felt) * loudness


@stem(-26)
def piano(rng):
    """Few notes with much room around them. The melody answers itself after twelve bars."""
    melody = [(0, 69), (3, 65), (4, 64), (8, 65), (11, 62), (16, 70), (19, 69), (20, 67), (24, 64), (30, 61),
              (32, 62), (35, 65), (36, 69), (40, 72), (43, 69), (44, 67), (48, 70), (51, 67), (52, 64), (56, 69), (62, 67),
              (64, 65), (67, 62), (68, 58), (72, 69), (75, 70), (76, 67), (80, 64), (83, 61), (84, 58), (88, 62), (92, 64)]
    out = empty()
    for beat, note in melody:
        late = rng.uniform(0, 0.03)
        pan(out, piano_note(rng, note, rng.uniform(0.55, 0.85)), beat + late, 1.0, (note - 64) / 24)
        if beat % 8 == 0:
            pan(out, piano_note(rng, CHORDS[beat // CHORD_BEATS % len(CHORDS)][0] + 12, 0.5), beat + late, 0.8, -0.35)
    return stereo(rng, out, 3.2, 0.32)


@stem(-24)
def bass(rng):
    out = empty()
    for i, (root, _) in enumerate(CHORDS):
        for beat, beats, note in ((0, 5, root), (6, 1.6, root + 7 if i % 2 else root)):
            tone = held(rng, note, beats, 0.06, 0.5, 5, 1.7)
            pan(out, band(tone, None, 420), i * CHORD_BEATS + beat, 0.5, 0.0)
            # Small loudspeakers cannot play the root, so the octave above hints at it.
            pan(out, held(rng, note + 12, beats, 0.08, 0.5, 3, 2.2), i * CHORD_BEATS + beat, 0.12, 0.0)
    return out


@stem(-27)
def pulse(rng):
    """Muted eighth notes that never rest."""
    out = empty()
    for step in range(BEATS * 2):
        root, notes = CHORDS[step // (CHORD_BEATS * 2)]
        note = (root + 24, notes[1], root + 24, notes[2])[step % 4]
        f = pitch(note)
        tone = modes(0.3, [(f * k, 1 / k ** 1.1, 0.24 / k ** 0.5) for k in range(1, 9)], 0.003)
        accent = 1.0 if step % 8 == 0 else 0.72 if step % 2 == 0 else 0.5
        pan(out, band(tone, 90, 2400), step / 2, accent * rng.uniform(0.9, 1.05), 0.45 if step % 2 else -0.45)
    return stereo(rng, out, 1.4, 0.2)


@stem(-25)
def strings(rng):
    """High, close intervals, and a tremolo in the second half of each chord."""
    out = empty()
    for i, (_, notes) in enumerate(CHORDS):
        for j, note in enumerate(notes[1:]):
            tone = held(rng, note + 12 * (j > 0), CHORD_BEATS, 1.8, 1.6, 12, 1.15, vibrato=0.06)
            t = seconds(len(tone) / RATE)[:len(tone)]
            late = np.clip(t / (CHORD_BEATS * BEAT) * 2 - 1, 0, 1)
            tone = tone * (1 - 0.55 * late * (0.5 + 0.5 * np.sin(2 * np.pi * TEMPO / 60 * 8 * t)))
            pan(out, band(tone, 180, 5200), i * CHORD_BEATS, 0.3, (-0.6, 0.1, 0.65)[j])
    return stereo(rng, out, 3.0, 0.38)


@stem(-24)
def drums(rng):
    """Low skins and a dry tick, like a clock that lost its patience."""
    out = empty()

    def skin(f, fade):
        t = seconds(1.2)
        fall = f * (1 + 0.5 * np.exp(-t / 0.03))
        tone = np.sin(2 * np.pi * np.cumsum(fall) / RATE) * np.exp(-6.91 * t / fade)
        return tone * np.minimum(1, t / 0.002) + burst(rng, 1.2, 150, 1800, 0.05) * 0.12

    for bar in range(BEATS // 4):
        pattern = [(0, 52, 1.0, 0.0), (1.5, 61, 0.5, -0.3), (2.5, 52, 0.75, 0.1), (3.5, 74, 0.4, 0.4)]
        if bar % 4 == 3:
            pattern += [(3.0, 74, 0.55, 0.5), (3.25, 74, 0.6, 0.3), (3.75, 61, 0.7, -0.2)]
        for beat, f, loudness, side in pattern:
            pan(out, skin(f, 0.9), bar * 4 + beat, loudness * rng.uniform(0.92, 1.05), side)
        for step in range(16):
            tick = modes(0.05, [(3150, 0.5, 0.02), (5200, 0.4, 0.014)], 0.0005)
            pan(out, tick, bar * 4 + step / 4, (0.2 if step % 4 == 0 else 0.09) * rng.uniform(0.8, 1.1), 0.55 if step % 2 else -0.55)
    return stereo(rng, out, 1.8, 0.2)


@stem(-26)
def choir(rng):
    """Voices on a dark vowel: a rich tone seen through the resonances of a throat."""
    out = empty()
    formants = ((430, 90, 1.0), (820, 110, 0.5), (2500, 220, 0.1), (3300, 260, 0.06))
    for i, (root, notes) in enumerate(CHORDS):
        for j, note in enumerate((root + 12,) + notes[1:]):
            tone = held(rng, note, CHORD_BEATS, 2.0, 2.2, 24, 0.9, vibrato=0.09)
            f = np.fft.rfftfreq(len(tone), 1 / RATE)
            throat = sum(a / (1 + ((f - c) / w) ** 2) for c, w, a in formants)
            pan(out, np.fft.irfft(np.fft.rfft(tone) * throat, len(tone)), i * CHORD_BEATS, 0.3, (-0.2, -0.7, 0.3, 0.75)[j])
    breath = endless_noise(rng, LENGTH, lambda f: np.exp(-((f - 1400) / 900) ** 2))
    return stereo(rng, [side + breath * 0.01 for side in out], 4.8, 0.5)
