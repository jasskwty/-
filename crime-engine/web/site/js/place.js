// One place: its model, its baked light, what opens, where one can walk and where evidence lies.
import * as THREE from "three";
import { GLTFLoader } from "../lib/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../lib/jsm/libs/meshopt_decoder.module.js";
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from "../lib/three-mesh-bvh.js";
import { material, room } from "./materials.js";
import { bytes, openBox } from "./files.js";
import { warmth } from "./view.js";

THREE.Mesh.prototype.raycast = acceleratedRaycast;
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** Opens one model out of a file of models. */
export const openModel = async (url, name) => loader.parseAsync(bytes((await openBox(url))[name]).buffer, "");

/** The lists of a place use x to the left. */
export const vector = ([x, y, z]) => new THREE.Vector3(-x, y, z);

const RADIUS = 0.21;
const probe = new THREE.Raycaster();
let parts = null;

function pixels(url) {
  return new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      pen.drawImage(image, 0, 0);
      done(pen.getImageData(0, 0, image.width, image.height));
    };
    image.onerror = () => fail(new Error("The picture " + url + " is missing."));
    image.src = url;
  });
}

function surroundings(image, top, renderer) {
  const { width, height, data } = image;
  const light = new Float32Array(width * height * 4);
  let sum = 0, weight = 0;
  for (let y = 0; y < height; y++) {
    const share = Math.sin(((y + 0.5) / height) * Math.PI);
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      // The camera looked to the north, the browser expects the east in the middle.
      const to = ((height - 1 - y) * width + ((x + width - width / 4) % width)) * 4;
      for (let c = 0; c < 3; c++) light[to + c] = (data[from + c] / 255) ** 2 * top;
      light[to + 3] = 1;
      sum += share * (light[to] * 0.2126 + light[to + 1] * 0.7152 + light[to + 2] * 0.0722);
      weight += share;
    }
  }
  const texture = new THREE.DataTexture(light, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const maker = new THREE.PMREMGenerator(renderer);
  const result = maker.fromEquirectangular(texture);
  maker.dispose();
  texture.dispose();
  return { target: result, mean: sum / weight };
}

export async function openPlace(kind, view, seed = 0) {
  parts ??= await (await fetch("data/parts.json")).json();
  const base = "rooms/" + kind;
  const [data, file, around, light] = await Promise.all([
    fetch(base + ".json").then((r) => r.json()), openModel(base + ".model.json", kind), pixels(base + ".env.webp"), pixels(base + ".light.webp"),
  ]);
  return new Place(kind, data, file.scene, around, light, view, seed);
}

export class Place {
  constructor(kind, data, model, around, light, view, seed) {
    this.kind = kind;
    this.data = data;
    this.scene = new THREE.Scene();
    this.scene.add(model);
    this.openables = [];
    this.solids = [];
    this.byName = new Map();
    this.pixels = light;
    this.light = new THREE.DataTexture(new Uint8Array(light.data.buffer), light.width, light.height);
    this.light.magFilter = this.light.minFilter = THREE.LinearFilter;
    this.light.needsUpdate = true;
    const { target, mean } = surroundings(around, data.light.envTop, view.renderer);
    this.around = target;
    this.mean = mean;
    this.scene.environment = target.texture;
    this.scene.background = new THREE.Color(0.0016, 0.0022, 0.0038);
    const probe = data.light.probe;
    const middle = vector(probe.at), half = new THREE.Vector3(...probe.size).multiplyScalar(0.5);
    this.low = middle.clone().sub(half);
    this.high = middle.clone().add(half);
    this.middle = middle;
    this.exposure = data.light.exposure;
    // Eyes get used to the colour of a lamp, but not completely.
    const white = warmth(data.light.white);
    this.balance = new THREE.Vector3(1 / white.x, 1 / white.y, 1 / white.z).lerp(new THREE.Vector3(1, 1, 1), 0.25);
    this.dress(model, data, seed);
    this.hinge(data);
    this.plan = widened(data.plan);
    this.addClock();
  }

  dress(model, data, seed) {
    const lit = new Set(data.light.lit), airy = new Set(data.noCollider), spare = new Set(data.spare);
    const shown = new Set();
    for (const group of data.variations) {
      const option = group[seed % group.length];
      for (const name of option) shown.add(name);
    }
    const varied = new Set(data.variations.flat(2));
    for (const node of [...model.children]) this.byName.set(node.name, node);
    model.traverse((node) => {
      if (node.name && !this.byName.has(node.name)) this.byName.set(node.name, node);
    });
    model.traverse((mesh) => {
      if (!mesh.isMesh) return;
      let owner = mesh;
      while (owner.parent !== model && !lit.has(owner.name) && !airy.has(owner.name) && !spare.has(owner.name)) owner = owner.parent;
      const name = owner.name;
      const isLit = lit.has(name) && mesh.geometry.hasAttribute("uv1");
      mesh.material = material(mesh.material.name, isLit ? "room" : "thing");
      mesh.userData.part = name;
      if (varied.has(name) && !shown.has(name)) {
        mesh.visible = false;
        return;
      }
      if (name.startsWith("House") || name.startsWith("Street")) return;
      if (airy.has(name) || mesh.material.transparent) return;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.geometry.computeBoundsTree();
      this.solids.push(mesh);
    });
    for (const tint of data.tints) {
      const owner = this.byName.get(tint.object);
      owner?.traverse((mesh) => {
        if (mesh.isMesh && mesh.material.name === tint.material) {
          mesh.material = material(tint.material, mesh.geometry.hasAttribute("uv1") ? "room" : "thing", true);
          mesh.material.color.set(tint.colors[seed % tint.colors.length]);
        }
      });
    }
  }

  hinge(data) {
    for (const entry of data.openables) {
      const thing = this.byName.get(entry.part);
      const [x, y, z, turn] = parts[this.kind][entry.part];
      const frame = new THREE.Group();
      frame.position.set(x, y, z);
      frame.rotation.y = THREE.MathUtils.degToRad(turn);
      const mover = new THREE.Group();
      frame.add(mover);
      this.scene.add(frame);
      this.scene.updateMatrixWorld(true);
      mover.attach(thing);
      const item = { ...entry, mover, thing, axis: vector(entry.axis), isOpen: false, progress: 0, meshes: [] };
      thing.traverse((mesh) => {
        if (mesh.isMesh) {
          mesh.userData.openable = item;
          item.meshes.push(mesh);
        }
      });
      this.openables.push(item);
    }
  }

  /** The point where a piece of evidence lies. Returns a group that travels with drawers and doors. */
  spot(anchor, slot, isTrace) {
    const point = this.data.points.find((p) => p.kind === anchor && p.slot === slot);
    if (!point) return null;
    const use = isTrace && point.outside ? point.outside : point;
    const up = vector(use.up).normalize(), forward = vector(use.forward);
    const side = new THREE.Vector3().crossVectors(up, forward).normalize();
    forward.crossVectors(side, up);
    const group = new THREE.Group();
    group.matrixAutoUpdate = true;
    group.setRotationFromMatrix(new THREE.Matrix4().makeBasis(side, up, forward));
    group.position.copy(vector(use.at));
    this.scene.add(group);
    const carrier = this.openables.find((o) => o.part === point.part);
    if (carrier && carrier.motion !== "Shape") {
      this.scene.updateMatrixWorld(true);
      const was = carrier.progress;
      this.pose(carrier, 0);
      carrier.mover.attach(group);
      this.pose(carrier, was);
    }
    return { group, cover: use === point ? this.openables.find((o) => o.part === point.cover) : null, up };
  }

  pose(item, progress) {
    item.progress = progress;
    const eased = progress * progress * (3 - 2 * progress);
    if (item.motion === "Slide") item.mover.position.copy(item.axis).multiplyScalar(item.amount * eased);
    else if (item.motion === "Turn") item.mover.quaternion.setFromAxisAngle(item.axis, THREE.MathUtils.degToRad(-item.amount * eased));
    else for (const mesh of item.meshes) if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[mesh.morphTargetInfluences.length - 1] = eased;
    item.uncovered = eased > 0.6;
    if (item.motion === "Shape") this.fold(item, eased);
    item.mover.updateMatrixWorld(true);
  }

  /** Tells the materials which floor a folded rug lays bare. */
  fold(item, share) {
    if (!item.area) {
      item.area = new THREE.Box3().setFromObject(item.thing);
      item.light = new THREE.Vector3();
      const spot = new THREE.Vector3();
      let count = 0;
      for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) {
        const light = this.lightAt(spot.set(THREE.MathUtils.lerp(item.area.min.x, item.area.max.x, i / 6), item.area.max.y, THREE.MathUtils.lerp(item.area.min.z, item.area.max.z, j / 6)), new THREE.Vector3(0, 1, 0));
        if (light) item.light.add(light), count++;
      }
      item.light.divideScalar(count || 1);
    }
    const { min, max } = item.area;
    room.fold.value.set((min.x + max.x) / 2, (min.z + max.z) / 2, (max.x - min.x) / 2, (max.z - min.z) / 2);
    room.foldLight.value.copy(item.light).multiplyScalar(Math.min(1, share * 4) * 0.7);
  }

  update(delta) {
    for (const item of this.openables) {
      const goal = item.isOpen ? 1 : 0;
      if (item.progress !== goal) this.pose(item, THREE.MathUtils.clamp(item.progress + Math.sign(goal - item.progress) * delta / item.seconds, 0, 1));
    }
  }

  addClock() {
    this.hands = ["Hour", "Minute", "Second"].map((name) => {
      const key = Object.keys(parts[this.kind]).find((k) => k.endsWith("Clock_" + name));
      const thing = key && this.byName.get(key);
      if (!thing) return null;
      const [x, y, z, turn] = parts[this.kind][key];
      const frame = new THREE.Group();
      frame.position.set(x, y, z);
      frame.rotation.y = THREE.MathUtils.degToRad(turn);
      const mover = new THREE.Group();
      frame.add(mover);
      this.scene.add(frame);
      this.scene.updateMatrixWorld(true);
      mover.attach(thing);
      return mover;
    });
  }

  showTime(hours) {
    const turn = [hours / 12, hours % 1, (hours * 60) % 1];
    this.hands.forEach((hand, i) => hand && (hand.rotation.z = -turn[i] * Math.PI * 2));
  }

  /** How bright the surface under a point is, compared with the whole room. */
  brightnessAt(point, up) {
    const light = this.lightAt(point, up);
    return light ? THREE.MathUtils.clamp((light.x * 0.2126 + light.y * 0.7152 + light.z * 0.0722) / this.mean, 0.25, 3) : 0.7;
  }

  lightAt(point, up) {
    const start = point.clone().addScaledVector(up, 0.12);
    probe.set(start, up.clone().negate());
    probe.far = 1.2;
    const hit = probe.intersectObjects(this.solids, false).find((h) => h.uv1 && h.object.material.customProgramCacheKey().startsWith("baked"));
    if (!hit) return null;
    const { width, height, data } = this.pixels;
    const x = Math.min(width - 1, Math.max(0, Math.floor(hit.uv1.x * width))), y = Math.min(height - 1, Math.max(0, Math.floor(hit.uv1.y * height)));
    const at = (y * width + x) * 4, light = (c) => (data[at + c] / 255) ** 2 * this.data.light.top;
    return new THREE.Vector3(light(0), light(1), light(2));
  }

  /** True when a person can stand here. */
  isFree(x, z) {
    const { plan } = this;
    const i = Math.floor((x - plan.x) / plan.step), j = Math.floor((-z - plan.y) / plan.step);
    return j >= 0 && j < plan.height && i >= 0 && i < plan.width && plan.cells[j * plan.width + i] === 0;
  }

  activate(view) {
    room.lightMap.value = this.light;
    room.lightTop.value = this.data.light.top;
    room.low.value.copy(this.low);
    room.high.value.copy(this.high);
    room.probe.value.copy(this.middle);
    room.usual.value = this.mean;
    room.fold.value.set(0, 0, 0, 0);
    view.expose(this.exposure, this.balance);
  }

  close() {
    this.scene.traverse((mesh) => {
      if (mesh.isMesh && !mesh.userData.shared) {
        mesh.geometry.disposeBoundsTree?.();
        mesh.geometry.dispose();
      }
    });
    this.light.dispose();
    this.around.dispose();
  }
}

/** Widens everything that stands in the way by the breadth of a person, so moving only asks for one cell. */
function widened({ x, y, step, rows }) {
  const height = rows.length, width = rows[0].length, reach = Math.round(RADIUS / step);
  const cells = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    if (rows[j][i] === "0") continue;
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) {
      const q = j + b, p = i + a;
      if (a * a + b * b <= reach * reach + 1 && q >= 0 && q < height && p >= 0 && p < width) cells[q * width + p] = 1;
    }
  }
  return { x, y, step, width, height, cells };
}
