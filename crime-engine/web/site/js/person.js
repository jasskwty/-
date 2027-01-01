// The person across the table: clothes, posture, eyes, face and speech.
import * as THREE from "three";
import { openModel } from "./place.js";
import { material } from "./materials.js";

const TONES = [[1, 0.94, 0.89], [0.93, 0.82, 0.73], [0.79, 0.66, 0.56], [0.53, 0.43, 0.37]];
const FABRICS = {
  Suit: [0x23262b, 0x1d2538, 0x3a3d42, 0x2e2823, 0x20302c, 0x15171b],
  ShirtAndTrousers: [0xc9d2dc, 0x5b7288, 0xe3ded4, 0x6c4a44, 0x46584c, 0x8a8f96],
  Dishdasha: [0xe9e6de, 0xf1efea, 0xd8d0c0, 0xbfc3c6, 0xe2dccb, 0x9c948a],
  Abaya: [0x131316, 0x1a1c26, 0x261c24, 0x1c2422, 0x2b2724, 0x101014],
  Workwear: [0x2f4358, 0x4a4f45, 0x6a5b43, 0x3b3f44, 0x57402e, 0x274447],
};
const both = (name, weight) => ({ [name + "Left"]: weight, [name + "Right"]: weight });
const EMOTIONS = {
  Neutral: {},
  Fear: { browInnerUp: 0.75, ...both("browOuterUp", 0.3), ...both("eyeWide", 0.55), ...both("mouthStretch", 0.4), ...both("mouthFrown", 0.15), jawOpen: 0.06 },
  Anger: { ...both("browDown", 0.85), ...both("eyeSquint", 0.35), ...both("noseSneer", 0.3), ...both("mouthPress", 0.5), jawForward: 0.2, ...both("mouthFrown", 0.2) },
  Contempt: { mouthSmileLeft: 0.38, mouthDimpleLeft: 0.5, mouthPressRight: 0.2, browOuterUpRight: 0.3, ...both("eyeSquint", 0.25), mouthShrugLower: 0.15 },
  Sadness: { browInnerUp: 0.85, ...both("browDown", 0.12), ...both("mouthFrown", 0.6), mouthShrugLower: 0.35, ...both("eyeBlink", 0.16), ...both("cheekSquint", 0.15) },
  Surprise: { browInnerUp: 0.8, ...both("browOuterUp", 0.8), ...both("eyeWide", 0.7), jawOpen: 0.2 },
  Relief: { browInnerUp: 0.2, ...both("mouthSmile", 0.16), ...both("eyeBlink", 0.18), jawOpen: 0.04 },
};
const FLASHES = {
  LipPress: { ...both("mouthPress", 0.8), mouthRollLower: 0.45, mouthRollUpper: 0.4 },
  BrowRaise: { browInnerUp: 0.7, ...both("browOuterUp", 0.55), ...both("eyeWide", 0.25) },
  BrowFurrow: { ...both("browDown", 0.85), ...both("eyeSquint", 0.25) },
  NostrilFlare: { ...both("noseSneer", 0.55), ...both("mouthPress", 0.2) },
  Swallow: { mouthRollLower: 0.35, mouthPucker: 0.18, mouthShrugLower: 0.45, jawForward: 0.12 },
  Smirk: { mouthSmileLeft: 0.55, mouthDimpleLeft: 0.45, cheekSquintLeft: 0.25 },
  Freeze: { ...both("eyeWide", 0.3), mouthClose: 0.05 },
  Exhale: { cheekPuff: 0.3, mouthFunnel: 0.3, jawOpen: 0.08, browInnerUp: 0.2 },
  SelfTouch: { ...both("browDown", 0.2), mouthPressLeft: 0.25 },
  GazeAway: both("mouthPress", 0.12),
  BlinkBurst: both("eyeSquint", 0.15),
};
const MOUTHS = {
  Closed: { ...both("mouthPress", 0.45), mouthRollLower: 0.25, mouthRollUpper: 0.2 },
  LipOnTeeth: { mouthRollLower: 0.5, ...both("mouthUpperUp", 0.1), jawOpen: 0.05 },
  Between: { tongueOut: 0.25, jawOpen: 0.13, ...both("mouthLowerDown", 0.18) },
  TongueUp: { jawOpen: 0.16, ...both("mouthUpperUp", 0.05), ...both("mouthLowerDown", 0.1) },
  Hiss: { jawOpen: 0.06, ...both("mouthStretch", 0.12), ...both("mouthLowerDown", 0.12), ...both("mouthUpperUp", 0.05) },
  Pout: { mouthFunnel: 0.6, jawOpen: 0.08 },
  Back: { jawOpen: 0.22, mouthShrugUpper: 0.1 },
  Open: { jawOpen: 0.38, ...both("mouthLowerDown", 0.1) },
  Wide: { jawOpen: 0.13, ...both("mouthSmile", 0.16), ...both("mouthStretch", 0.12) },
  Round: { mouthPucker: 0.65, mouthFunnel: 0.25, jawOpen: 0.13 },
};
const LETTERS = new Map();
for (const [shape, letters] of Object.entries({
  Closed: "بم", LipOnTeeth: "ف", Between: "ثذظ", TongueUp: "تدطضلنر", Hiss: "سزص", Pout: "شج", Back: "كقغخحعهء", Open: "اأآىةَ", Wide: "يإئِ", Round: "وؤُ",
})) for (const letter of letters) LETTERS.set(letter, shape);

const files = new Map();
const random = (low, high) => low + Math.random() * (high - low);

export async function seatPerson(person, place) {
  const kind = person.appearance.gender === "Female" ? "female" : "male";
  if (!files.has(kind)) files.set(kind, openModel("things/" + kind + ".json", kind));
  return new Person(await files.get(kind), person, place);
}

export class Person {
  constructor(file, person, place) {
    const look = person.appearance, body = file.scene;
    this.body = body;
    this.person = person;
    this.head = [];
    const end = "_" + look.headVariant, covered = look.headwear !== "None";
    const tone = new THREE.Color(...TONES[look.skinTone % 4]), fabric = new THREE.Color(FABRICS[look.outfit][look.colorVariant % 6]);
    const gray = THREE.MathUtils.clamp((look.age - 42) / 30, 0, 1) ** 2;
    const named = new Map();
    body.traverse((node) => named.set(node.name, node));
    this.named = named;
    for (const [name, node] of named) {
      let worn;
      if (name.startsWith("Outfit_")) worn = name.startsWith("Outfit_" + look.outfit);
      else if (name.startsWith("Headwear_")) worn = covered && name.startsWith("Headwear_" + look.headwear);
      else if (/^Hair_[A-Za-z]+_\d$/.test(name)) worn = !covered && name.endsWith(end);
      else if (/^(Head|EyeL|EyeR)_\d$/.test(name)) worn = name.endsWith(end);
      else continue;
      node.visible = worn;
    }
    body.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.userData.shared = true;
      mesh.userData.label ??= mesh.material.name;
      const label = mesh.userData.label, paint = (mesh.material = material(label, "thing", true));
      mesh.castShadow = mesh.receiveShadow = !paint.transparent;
      paint.envMap = place.around.texture;
      paint.envMapIntensity = 1;
      if (label.startsWith("Skin")) {
        paint.color.copy(tone);
        if (label.match(/\d$/)) this.skin = paint;
        glowThrough(paint);
      } else if (label.startsWith("FabricTint")) paint.color.copy(fabric);
      else if (label.startsWith("Hair")) paint.color.lerp(new THREE.Color(0.62, 0.6, 0.58), gray);
      if (mesh.morphTargetDictionary && mesh.visible) this.head.push(mesh);
    });
    this.head = this.head.filter((m) => m.name.startsWith("Head" + end) || m.parent.name === "Head" + end);
    this.pen = named.get("Prop_Pen");
    this.pen.visible = false;
    this.eyes = [named.get("EyeL" + end), named.get("EyeR" + end)];
    for (const eye of this.eyes) eye.userData.rest ??= eye.quaternion.clone();
    this.skull = named.get("head");
    this.neck = named.get("neck_01");
    this.origin = named.get("Face_Origin");
    this.front = named.get("Face_Forward");
    this.mixer = new THREE.AnimationMixer(body);
    this.actions = {};
    for (const clip of file.animations) {
      const action = (this.actions[clip.name] = this.mixer.clipAction(clip));
      action.play();
      action.time = Math.random() * clip.duration;
      action.weight = clip.name === "SitIdle" ? 1 : 0;
    }
    this.pose = "SitIdle";
    this.target = new THREE.Vector3();
    this.mood = { emotion: "Neutral", intensity: 0, aversion: 0.15, blinks: 14, sweat: 0, tremor: 0 };
    this.sweat = 0;
    this.weights = {};
    this.faceNow = {};
    this.flashes = [];
    this.speech = null;
    this.energy = 0;
    this.angles = new THREE.Vector2();
    this.offset = new THREE.Vector2();
    this.away = new THREE.Vector2();
    this.awayUntil = this.nextFixation = this.nextDecision = 0;
    this.blinkStart = -1;
    this.nextBlink = 1;
    this.burst = 0;
    this.headTurn = new THREE.Vector2();
    this.time = 0;
    this.seed = Math.random() * 100;
  }

  get face() {
    return this.origin.getWorldPosition(new THREE.Vector3());
  }

  take(pose) {
    this.pose = this.actions[pose] ? pose : "SitIdle";
    this.pen.visible = pose === "SitWrite";
  }

  react(performance) {
    Object.assign(this.mood, {
      emotion: performance.emotion, intensity: performance.emotionIntensity, aversion: performance.gazeAversion, blinks: performance.blinksPerMinute, sweat: performance.sweat, tremor: performance.tremor,
    });
    const { emotion, emotionIntensity: strength, tone } = performance;
    this.take(
      tone === "Breaking" || (emotion === "Sadness" && strength > 0.4) ? "SitSlump"
      : emotion === "Anger" && strength > 0.35 ? "SitForward"
      : emotion === "Contempt" || tone === "Cold" ? "SitBack"
      : emotion === "Fear" && strength > 0.5 ? "SitBack" : "SitIdle");
  }

  /** seconds: how long the line takes. cues flash over the face on the way. */
  speak(text, seconds, cues = []) {
    const track = [];
    let at = 0;
    for (const letter of text) {
      const shape = LETTERS.get(letter);
      const length = ".،؟!:\n".includes(letter) ? 3.2 : letter === " " ? 0.7 : shape ? 1 : 0.2;
      if (shape || length > 0.5) track.push({ at, length, shape });
      at += length;
    }
    for (const part of track) {
      part.at *= seconds / at;
      part.length *= seconds / at;
    }
    this.speech = { track, seconds, start: this.time };
    for (const cue of cues) this.flashes.push({ ...cue, start: this.time + cue.at * (cue.at <= 1 ? seconds : 1) });
  }

  hush() {
    this.speech = null;
  }

  lookAway(seconds) {
    this.awayUntil = this.time + seconds;
    this.away.set((Math.random() < 0.5 ? -1 : 1) * random(14, 27), Math.random() < 0.75 ? random(6, 16) : random(-12, -5));
    this.nextFixation = 0;
  }

  update(delta) {
    this.time += delta;
    for (const [name, action] of Object.entries(this.actions)) {
      const goal = name === this.pose ? 1 : 0;
      action.weight += Math.sign(goal - action.weight) * Math.min(Math.abs(goal - action.weight), delta / 1.1);
      action.enabled = action.weight > 0;
    }
    this.mixer.update(delta);
    this.body.updateMatrixWorld(true);
    this.turnHead(delta);
    this.turnEyes(delta);
    this.moveFace(delta);
    this.sweat += (this.mood.sweat - this.sweat) * (1 - Math.exp(-0.5 * delta));
    if (this.skin) this.skin.roughness = 1 - 0.42 * this.sweat;
  }

  /** Where the target is seen from a node, in degrees. */
  bearing(from) {
    const face = this.faceTurn(), local = this.target.clone().sub(from).applyQuaternion(face.invert());
    return new THREE.Vector2(Math.atan2(local.x, local.z), -Math.atan2(local.y, Math.hypot(local.x, local.z))).multiplyScalar(THREE.MathUtils.RAD2DEG);
  }

  faceTurn() {
    const origin = this.face, z = this.front.getWorldPosition(new THREE.Vector3()).sub(origin).normalize();
    const y = this.named.get("Face_Up").getWorldPosition(new THREE.Vector3()).sub(origin).normalize();
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y.crossVectors(z, x), z));
  }

  turnHead(delta) {
    const want = this.bearing(this.face), share = this.time < this.awayUntil ? 0.25 : 0.72;
    want.x = THREE.MathUtils.clamp(want.x * share, -28, 28);
    want.y = THREE.MathUtils.clamp(want.y * share, -18, 16);
    if (this.time < this.awayUntil) want.addScaledVector(this.away, 0.3);
    this.headTurn.lerp(want, 1 - Math.exp(-2.6 * delta));
    const talk = this.energy * 1.6, t = this.time, shiver = this.mood.tremor * 0.5;
    const yaw = this.headTurn.x + Math.sin(t * 2.3 + this.seed) * talk + Math.sin(t * 41) * shiver, pitch = this.headTurn.y + Math.sin(t * 3.1) * talk + Math.sin(t * 37) * shiver;
    const face = this.faceTurn();
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * THREE.MathUtils.DEG2RAD * 0.5, yaw * THREE.MathUtils.DEG2RAD * 0.5, 0, "YXZ"));
    turn.premultiply(face).multiply(face.clone().invert());
    for (const bone of [this.neck, this.skull]) {
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
      bone.updateMatrixWorld(true);
    }
  }

  turnEyes(delta) {
    const now = this.time, aversion = this.mood.aversion;
    if (now >= this.nextDecision) {
      const glance = random(0.5, 1.1) + 1.4 * aversion * Math.random();
      this.nextDecision = now + glance + ((glance * (1 - aversion)) / Math.max(0.05, aversion)) * random(0.6, 1.4);
      if (now >= this.awayUntil && Math.random() < 0.35 + aversion) this.lookAway(glance);
    }
    const isAway = now < this.awayUntil;
    if (now >= this.nextFixation) {
      this.nextFixation = now + random(0.25, 1.6);
      const pick = Math.random();
      this.offset.set(random(-0.3, 0.3) + (isAway ? random(-2, 2) : pick < 0.4 ? -1.1 : pick < 0.8 ? 1.1 : 0), random(-0.3, 0.3) + (isAway ? random(-2, 2) : pick < 0.8 ? 0 : 2.2));
    }
    const want = (isAway ? this.away.clone() : this.bearing(this.face)).add(this.offset);
    want.set(THREE.MathUtils.clamp(want.x, -32, 32), THREE.MathUtils.clamp(want.y, -22, 22));
    const way = want.sub(this.angles), length = way.length();
    if (length > 14 && this.blinkStart < 0 && Math.random() < 0.5) this.blinkStart = now;
    this.angles.addScaledVector(way, Math.min(1, (420 * delta) / (length || 1)));
    const distance = Math.max(0.25, this.target.distanceTo(this.face)), converge = isAway ? 0 : Math.atan2(0.032, distance);
    this.eyes.forEach((eye, i) => {
      const turn = new THREE.Euler(this.angles.y * THREE.MathUtils.DEG2RAD, this.angles.x * THREE.MathUtils.DEG2RAD + (i ? converge : -converge), 0, "YXZ");
      eye.quaternion.setFromEuler(turn).multiply(eye.userData.rest);
    });
  }

  moveFace(delta) {
    const sum = {}, now = this.time;
    const add = (pose, strength) => {
      for (const key in pose) sum[key] = (sum[key] ?? 0) + pose[key] * strength;
    };
    const follow = 1 - Math.exp(-3.2 * delta), emotion = EMOTIONS[this.mood.emotion] ?? {};
    for (const key of new Set([...Object.keys(this.weights), ...Object.keys(emotion)])) {
      this.weights[key] = (this.weights[key] ?? 0) + ((emotion[key] ?? 0) * this.mood.intensity - (this.weights[key] ?? 0)) * follow;
      sum[key] = this.weights[key] * (/^(mouth|jaw)/.test(key) ? 1 - 0.55 * this.energy : 1);
    }
    this.flashes = this.flashes.filter((flash) => now < flash.start + flash.duration);
    for (const flash of this.flashes) {
      const t = (now - flash.start) / Math.max(0.12, flash.duration);
      if (t < 0) continue;
      if (!flash.begun) {
        flash.begun = true;
        if (flash.kind === "BlinkBurst") {
          this.burst = Math.max(3, Math.round(6 * flash.intensity));
          this.nextBlink = 0;
        } else if (flash.kind === "GazeAway") this.lookAway(flash.duration);
        this.onCue?.(flash);
      }
      add(FLASHES[flash.kind] ?? {}, flash.intensity * (t < 0.2 ? t / 0.2 : 1 - THREE.MathUtils.smoothstep(t, 0.2, 1)));
    }
    let open = 0;
    if (this.speech) {
      const at = now - this.speech.start;
      if (at > this.speech.seconds) this.speech = null;
      else for (const part of this.speech.track) {
        if (!part.shape) continue;
        // Neighbouring sounds melt into each other.
        const away = Math.abs(at - part.at - part.length / 2) / (part.length * 0.95);
        if (away >= 1) continue;
        add(MOUTHS[part.shape], (1 - away * away) * 0.7);
        open = Math.max(open, { Open: 1, Wide: 0.6, Round: 0.6, Back: 0.4 }[part.shape] ?? 0);
      }
    }
    this.energy += (open - this.energy) * 0.35;
    const wave = (speed, seed) => 0.5 + 0.5 * Math.sin(now * speed + this.seed + seed) * Math.sin(now * speed * 0.43 + seed);
    add({ browInnerUp: 0.06 }, wave(0.9, 0));
    add({ mouthPressLeft: 0.06 }, wave(0.7, 2));
    add({ mouthPressRight: 0.06 }, wave(0.7, 4));
    add(both("eyeSquint", 0.05), wave(1.1, 6));
    const x = this.angles.x / 32, y = -this.angles.y / 22;
    add(both("eyeLookUp", 1), Math.max(0, y));
    add(both("eyeLookDown", 1), Math.max(0, -y));
    add({ eyeLookOutLeft: 1, eyeLookInRight: 1 }, Math.max(0, x));
    add({ eyeLookOutRight: 1, eyeLookInLeft: 1 }, Math.max(0, -x));
    if (this.blinkStart < 0 && now >= this.nextBlink) this.blinkStart = now;
    if (this.blinkStart >= 0) {
      const t = now - this.blinkStart, closed = t < 0.07 ? t / 0.07 : 1 - THREE.MathUtils.smoothstep(t, 0.07, 0.2);
      if (t >= 0.2) {
        this.blinkStart = -1;
        this.burst = Math.max(0, this.burst - 1);
        this.nextBlink = now + (this.burst ? 0.09 : (60 / Math.max(2, this.mood.blinks)) * random(0.5, 1.5));
      } else for (const key of ["eyeBlinkLeft", "eyeBlinkRight"]) sum[key] = Math.max(sum[key] ?? 0, closed);
    }
    for (const mesh of this.head) {
      mesh.morphTargetInfluences.fill(0);
      for (const key in sum) {
        const index = mesh.morphTargetDictionary[key];
        if (index !== undefined) mesh.morphTargetInfluences[index] = Math.min(1, Math.max(0, sum[key]));
      }
    }
  }

  leave() {
    this.mixer.stopAllAction();
    this.body.removeFromParent();
  }
}

/** Light enters skin and comes out reddish a little further on, so the edge of a shadow is warm and soft. */
function glowThrough(paint) {
  const before = paint.onBeforeCompile;
  paint.onBeforeCompile = (shader) => {
    before(shader);
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment
      .replace("vec3 irradiance = dotNL * directLight.color;", `vec3 irradiance = dotNL * directLight.color;
        float softNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.35 ) / 1.35 );
        reflectedLight.directDiffuse += max( 0.0, softNL - dotNL ) * vec3( 0.9, 0.25, 0.12 ) * 0.55 * directLight.color * BRDF_Lambert( material.diffuseColor );`));
  };
  paint.customProgramCacheKey = () => "skin";
}
