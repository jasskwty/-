// Sound: effects with a place in the room, loops, and music in layers that follow the tension.
import { sound } from "./files.js";

let context = null, master, effects, music, echo, echoIn;
const buffers = new Map();
const variants = new Map();
const stems = {};
const loops = [];
let names = [];
const levels = { all: 0.9, music: 0.6, effects: 0.9 };
const STEMS = ["Pad", "Piano", "Bass", "Pulse", "Strings", "Drums", "Choir"];
const state = { mood: "Menu", tension: 0, surge: 0 };

export const mood = (name) => { state.mood = name; };
export const tension = (value) => { state.tension = value; };
export const surge = (value) => { state.surge = Math.max(state.surge, value); };

export function catalogue(list) {
  names = list;
  for (const name of list) {
    const kind = name.replace(/_\d+$/, "");
    if (!variants.has(kind)) variants.set(kind, []);
    variants.get(kind).push(name);
  }
}

/** Browsers allow sound only after a click. */
export function wake() {
  if (context) {
    if (context.state === "suspended" && !document.hidden) context.resume();
    return;
  }
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  context = new Context();
  master = new GainNode(context);
  const limiter = new DynamicsCompressorNode(context, { threshold: -10, ratio: 6 });
  master.connect(limiter).connect(context.destination);
  effects = new GainNode(context);
  music = new GainNode(context);
  effects.connect(master);
  music.connect(master);
  echo = new ConvolverNode(context);
  echoIn = new GainNode(context, { gain: 0.2 });
  echoIn.connect(echo).connect(effects);
  hall(0.3);
  volumes({});
  startMusic();
}

export function volumes(next) {
  Object.assign(levels, next);
  if (!context) return;
  master.gain.value = levels.all;
  effects.gain.value = levels.effects;
  music.gain.value = levels.music;
}

/** The echo of the room, between 0 and 1. */
export function hall(amount) {
  state.hall = amount;
  if (!context) return;
  const seconds = 0.35 + amount * 2, length = Math.floor(seconds * context.sampleRate);
  const shape = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: context.sampleRate });
  for (let c = 0; c < 2; c++) {
    const data = shape.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
  }
  echo.buffer = shape;
  echoIn.gain.value = 0.12 + amount * 0.5;
}

function load(name) {
  if (!buffers.has(name)) {
    buffers.set(name, sound(name).then((data) => context.decodeAudioData(data)).catch(() => null));
  }
  return buffers.get(name);
}

async function startMusic() {
  const loaded = await Promise.all(STEMS.map(load));
  const start = context.currentTime + 0.1;
  loaded.forEach((buffer, i) => {
    if (!buffer) return;
    const gain = new GainNode(context, { gain: 0 });
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    source.connect(gain).connect(music);
    source.start(start);
    stems[STEMS[i]] = { gain, level: 0 };
  });
}

/** Plays a sound. at is a place in the room, or nothing for sounds of the interface. */
export async function play(kind, { at, volume = 1, rate = 1 } = {}) {
  if (!context || context.state !== "running") return;
  const options = variants.get(kind);
  if (!options) return;
  const asked = context.currentTime;
  const buffer = await load(options[Math.floor(Math.random() * options.length)]);
  if (!buffer || context.currentTime - asked > 1.5) return;
  const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate * (at ? 0.96 + Math.random() * 0.08 : 1) });
  const gain = new GainNode(context, { gain: volume });
  source.connect(gain);
  if (at) {
    const panner = spot(at, 1, 14);
    gain.connect(panner).connect(effects);
    panner.connect(echoIn);
  } else gain.connect(effects);
  source.start();
}

function spot(at, near, far) {
  return new PannerNode(context, { panningModel: "HRTF", distanceModel: "linear", refDistance: near, maxDistance: far, positionX: at.x, positionY: at.y, positionZ: at.z });
}

/** The sounds that belong to a place. */
export async function surround(list) {
  for (const loop of loops.splice(0)) {
    loop.gain.gain.setTargetAtTime(0, context.currentTime, 0.2);
    loop.source.stop(context.currentTime + 1);
  }
  if (!context) return;
  const ticket = (state.ticket = {});
  for (const { loop, at, volume, near, far } of list) {
    const buffer = names.includes(loop) && (await load(loop));
    if (!buffer || state.ticket !== ticket) continue;
    const gain = new GainNode(context, { gain: 0 });
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    source.connect(gain).connect(spot(at, near, far)).connect(effects);
    source.start(0, Math.random() * buffer.duration);
    gain.gain.setTargetAtTime(volume, context.currentTime, 0.6);
    loops.push({ source, gain });
  }
}

const late = (value, from) => {
  const t = Math.min(1, Math.max(0, (value - from) / (Math.min(1, from + 0.35) - from || 1)));
  return t * t * (3 - 2 * t);
};

function mix(name, t) {
  switch (name) {
    case "Menu": return { Pad: 0.7, Piano: 0.6, Bass: 0.2 };
    case "Search": return { Pad: 0.5, Piano: 0.12, Bass: 0.35 * t, Pulse: late(t, 0.35) * 0.6, Strings: late(t, 0.55) * 0.5 };
    case "Analysis": return { Pad: 0.45, Piano: 0.55, Bass: 0.25, Pulse: late(t, 0.6) * 0.4 };
    case "Interview": return { Pad: 0.35, Piano: 0.18 * (1 - t), Bass: 0.3 + 0.4 * t, Pulse: late(t, 0.25) * 0.8, Strings: late(t, 0.45) * 0.85, Drums: late(t, 0.72) * 0.8 };
    case "Resolution": return { Pad: 0.7, Piano: 0.4, Bass: 0.4, Strings: 0.6, Choir: 0.55 };
    default: return {};
  }
}

export function update(delta, camera) {
  if (!context || context.state !== "running") return;
  state.surge = Math.max(0, state.surge - delta / 7);
  const wanted = mix(state.mood, Math.min(1, state.tension + state.surge));
  for (const [name, stem] of Object.entries(stems)) {
    const goal = wanted[name] ?? 0;
    stem.level += Math.sign(goal - stem.level) * Math.min(Math.abs(goal - stem.level), delta * 0.45 * Math.max(0.15, goal));
    stem.gain.gain.value = stem.level;
  }
  const e = camera.matrixWorld.elements, ear = context.listener;
  if (ear.positionX) {
    ear.positionX.value = e[12]; ear.positionY.value = e[13]; ear.positionZ.value = e[14];
    ear.forwardX.value = -e[8]; ear.forwardY.value = -e[9]; ear.forwardZ.value = -e[10];
    ear.upX.value = e[4]; ear.upY.value = e[5]; ear.upZ.value = e[6];
  } else {
    ear.setPosition(e[12], e[13], e[14]);
    ear.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
  }
}

document.addEventListener("visibilitychange", () => {
  if (context) document.hidden ? context.suspend() : context.resume();
});
