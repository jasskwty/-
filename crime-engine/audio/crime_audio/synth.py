"""The building blocks: struck objects, shaped noise, envelopes and sounds that close into a loop."""

import zlib

import numpy as np
from scipy import signal

RATE = 44100


def generator(name):
    """The same name always gives the same random numbers, so a rebuild changes nothing."""
    return np.random.default_rng(zlib.crc32(name.encode("utf-8")))


def seconds(duration):
    return np.arange(int(round(duration * RATE))) / RATE


def modes(duration, partials, strike=0.0008):
    """A struck object. Each partial is (frequency, loudness, seconds until it has faded by 60 dB)."""
    t = seconds(duration)
    out = np.zeros(len(t))
    for index, (frequency, loudness, fade) in enumerate(partials):
        out += loudness * np.sin(2 * np.pi * frequency * t + index * 1.7) * np.exp(-6.91 * t / fade)
    return out * np.minimum(1.0, t / strike)


def band(sound, low=None, high=None, order=2):
    """Keeps what lies between two frequencies."""
    if low:
        sound = signal.sosfilt(signal.butter(order, low, "highpass", fs=RATE, output="sos"), sound)
    if high:
        sound = signal.sosfilt(signal.butter(order, high, "lowpass", fs=RATE, output="sos"), sound)
    return sound


def noise(rng, duration, low=None, high=None, order=2):
    """Noise between two frequencies with an even loudness."""
    out = band(rng.standard_normal(int(round(duration * RATE))), low, high, order)
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-9)


def burst(rng, duration, low, high, fade, attack=0.001):
    """A short hiss that dies away."""
    t = seconds(duration)
    return noise(rng, duration, low, high) * np.minimum(1.0, t / attack) * np.exp(-6.91 * t / fade)


def swell(duration, peak=0.5, sharpness=2.0):
    """Rises from nothing to one and back. `peak` says when, as a share of the duration."""
    x = np.linspace(0.0, 1.0, int(round(duration * RATE)), endpoint=False)
    rise = np.clip(x / peak, 0.0, 1.0)
    fall = np.clip((1.0 - x) / (1.0 - peak), 0.0, 1.0)
    return np.sin(0.5 * np.pi * np.minimum(rise, fall)) ** sharpness


def place(target, sound, at, loudness=1.0):
    """Adds a sound at a moment. Whatever would pass the end is cut off."""
    start = int(round(at * RATE))
    length = min(len(sound), len(target) - start)
    if length > 0:
        target[start:start + length] += sound[:length] * loudness


def place_around(target, sound, start, loudness=1.0):
    """Adds a sound at a sample. What passes the end continues at the beginning, so loops have no seam."""
    length = len(target)
    while len(sound):
        start %= length
        part = sound[:length - start]
        target[start:start + len(part)] += part * loudness
        sound = sound[len(part):]
        start = 0


def endless_noise(rng, length, shape):
    """Noise that repeats without a seam. `shape` gives the loudness for an array of frequencies."""
    frequencies = np.fft.rfftfreq(length, 1 / RATE)
    gains = np.zeros(len(frequencies))
    gains[1:] = shape(frequencies[1:])
    spectrum = gains * np.exp(2j * np.pi * rng.random(len(frequencies)))
    out = np.fft.irfft(spectrum, length)
    return out / np.sqrt(np.mean(out ** 2))


def endless_band(sound, low=None, high=None, order=2):
    """Filters a loop as if it had been playing forever."""
    frequencies = np.fft.rfftfreq(len(sound), 1 / RATE)
    gain = np.ones(len(frequencies))
    if low:
        gain *= 1 / np.sqrt(1 + (low / np.maximum(frequencies, 1e-3)) ** (2 * order))
    if high:
        gain *= 1 / np.sqrt(1 + (frequencies / high) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(sound) * gain, len(sound))


def endless_tone(length, frequency, phase=0.0):
    """A sine whose frequency is moved by a hair so that it fits the loop."""
    turns = max(1, round(frequency * length / RATE))
    return np.sin(2 * np.pi * turns * np.arange(length) / length + phase)


def drift(rng, length, slowest=1, fastest=5):
    """A slow, repeating wander between -1 and 1."""
    out = sum(np.sin(2 * np.pi * (k * np.arange(length) / length + rng.random())) * rng.uniform(0.4, 1.0) for k in range(slowest, fastest + 1))
    return out / np.max(np.abs(out))


def finish(sound, peak):
    """Removes rumble nobody hears, closes both ends and sets the loudness."""
    sound = band(sound, 25)
    edge = min(len(sound) // 4, int(0.004 * RATE))
    sound[-edge:] *= np.linspace(1.0, 0.0, edge)
    sound[:8] *= np.linspace(0.0, 1.0, 8)
    return sound * (peak / np.max(np.abs(sound)))
