// Pieces of evidence in a place and how the detective notices them.
import * as THREE from "three";
import { openModel } from "./place.js";
import { material, settled } from "./materials.js";

const models = new Map();
export let details = {};
export const loadDetails = async () => { details = await (await fetch("data/details.json")).json(); };

const VARIANTS = new Set(["cord__TrashBin", "key__DoorHandle", "photo_frame__Drawer"]);

export function fetchModel(file) {
  if (!models.has(file)) models.set(file, openModel("things/" + (file.startsWith("tool_") ? "tools" : file) + ".json", file).then((g) => g.scene));
  return models.get(file);
}

/** A copy of a model with materials of its own. */
export async function copyOf(file) {
  const copy = (await fetchModel(file)).clone(true);
  copy.traverse((mesh) => {
    if (!mesh.isMesh) return;
    mesh.userData.shared = true;
    mesh.material = material(mesh.material.name, "thing", true);
    mesh.castShadow = mesh.receiveShadow = !mesh.material.transparent;
  });
  return copy;
}

export const modelName = (model, anchor) => "ev_" + (VARIANTS.has(model + "__" + anchor) ? model + "__" + anchor : model);

const SPREAD = { Drawer: 4, Safe: 4, Cabinet: 6, Shelf: 6, DeskTop: 10, Computer: 10, Counter: 10 };
const ray = new THREE.Raycaster();
ray.firstHitOnly = true;

// A rug that is folded back no longer hides what was below it.
const isShut = ({ userData: { openable } }) => !(openable?.motion === "Shape" && openable.uncovered);

/** True when nothing solid lies between the eye and the point. */
export function isClear(place, eye, target, slack = 0.03) {
  const way = target.clone().sub(eye), length = way.length();
  ray.set(eye, way.divideScalar(length));
  ray.near = 0;
  ray.far = length - slack;
  return ray.intersectObjects(place.solids.filter(isShut), false).length === 0;
}

export class Scene {
  constructor(place) {
    this.place = place;
    this.items = [];
    this.markers = 0;
  }

  async fill(placements) {
    await Promise.all(placements.map(async (p) => {
      if (p.collected && !p.stays) return;
      const spot = this.place.spot(p.anchor, p.slot, p.trace);
      if (!spot) return console.warn(this.place.kind + " has no point " + p.anchor + " " + p.slot);
      const body = await copyOf(modelName(p.model, p.anchor));
      if (!p.stays && !p.trace && spot.up.y > 0.7) {
        const spread = SPREAD[p.anchor] ?? 28;
        body.rotation.y = THREE.MathUtils.degToRad((p.seed % (spread * 2 + 1)) - spread);
      }
      spot.group.add(body);
      spot.group.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(body), center = box.getCenter(new THREE.Vector3());
      // The eye of a crouching detective is 0.92 m above the floor, so the glass has to reach further than that.
      const reach = p.tool === "Magnifier" ? Math.max(p.reach, 1.6) : p.reach;
      const item = { ...p, reach, spot, body, attention: p.found ? 1 : 0, local: spot.group.worldToLocal(center.clone()), radius: box.getSize(new THREE.Vector3()).length() / 2, meshes: [] };
      body.traverse((mesh) => mesh.isMesh && item.meshes.push(mesh));
      const light = this.place.brightnessAt(center, spot.up);
      for (const mesh of item.meshes) {
        mesh.material.envMap = this.place.around.texture;
        mesh.material.envMapIntensity = light;
      }
      if (p.method === "FingerprintPowder") this.powder(item);
      this.items.push(item);
      if (p.found) this.mark(item, null);
    }));
  }

  center(item) {
    return item.spot.group.localToWorld(item.local.clone());
  }

  normal(item) {
    return new THREE.Vector3(0, 1, 0).transformDirection(item.spot.group.matrixWorld);
  }

  isOpen(item) {
    return !item.spot.cover || item.spot.cover.uncovered;
  }

  powder(item) {
    for (const mesh of item.meshes) {
      mesh.material.transparent = true;
      mesh.material.opacity = mesh.material.userData.opacity * item.attention;
    }
  }

  async mark(item, eye) {
    if (item.marker || this.normal(item).y < 0.7 || !this.isOpen(item) || ["Drawer", "Safe", "Cabinet", "UnderRug"].includes(item.anchor)) return;
    const index = this.markers++ % 20;
    const tent = (item.marker = await copyOf("tool_MarkerTent"));
    const at = this.center(item), look = eye ? new THREE.Vector3(eye.x - at.x, 0, eye.z - at.z).normalize() : new THREE.Vector3(0, 0, 1);
    const side = new THREE.Vector3(look.z, 0, -look.x);
    tent.position.copy(at).addScaledVector(side, item.radius + 0.13);
    tent.position.y = item.spot.group.getWorldPosition(new THREE.Vector3()).y;
    tent.rotation.y = Math.atan2(look.x, look.z);
    await settled();
    const light = this.place.brightnessAt(tent.position, new THREE.Vector3(0, 1, 0));
    tent.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.material.envMap = this.place.around.texture;
      mesh.material.envMapIntensity = light;
      for (const key of ["map", "roughnessMap", "metalnessMap", "normalMap"]) {
        if (!mesh.material[key] || !mesh.material.userData.spec.picture) continue;
        const map = (mesh.material[key] = mesh.material[key].clone());
        map.repeat.set(1 / 5, 1 / 4);
        map.offset.set((index % 5) / 5, Math.floor(index / 5) / 4);
      }
    });
    if (!this.closed && item.marker) this.place.scene.add(tent);
  }

  remove(item) {
    item.spot.group.removeFromParent();
    item.marker?.removeFromParent();
    item.marker = null;
    this.items.splice(this.items.indexOf(item), 1);
  }

  /** What the detective notices in this moment. */
  search(delta, eye, forward, tool, lampAt) {
    let attention = 0, proximity = 0, noticed = null;
    for (const item of this.items) {
      if (item.found) continue;
      const center = this.center(item), distance = eye.distanceTo(center);
      if (distance > 4) continue;
      proximity = Math.max(proximity, 1 - distance / 4);
      const seen = this.visibility(item, center, distance, eye, forward, tool, lampAt);
      item.attention = seen > 0 ? Math.min(1, item.attention + (seen * delta) / Math.max(0.05, item.dwell)) : Math.max(0, item.attention - 0.35 * delta);
      if (item.method === "FingerprintPowder") this.powder(item);
      if (seen > 0) attention = Math.max(attention, item.attention);
      if (item.attention >= 1) noticed = item;
    }
    return { attention, proximity, noticed };
  }

  visibility(item, center, distance, eye, forward, tool, lampAt) {
    if (item.covered && !this.isOpen(item)) return 0;
    if (item.tool !== "None" && item.tool !== tool) return 0;
    const angle = THREE.MathUtils.radToDeg(forward.angleTo(center.clone().sub(eye)));
    if (distance > item.reach || angle > 32) return 0;
    const normal = this.normal(item);
    if (!isClear(this.place, eye, center.clone().addScaledVector(normal, 0.015))) return 0;
    const closeness = 1 - Math.max(0, distance - item.reach * 0.45) / (item.reach * 0.55);
    const focus = 1 - Math.max(0, angle - 9) / 23;
    let factor = 1;
    if (item.method === "ObliqueAngle") {
      if (item.anchor === "CeilingCorner") factor = tool === "Flashlight" ? 1 : 0.35;
      else if (tool !== "Flashlight") factor = distance < 1.1 ? 0.35 : 0;
      else {
        const slant = THREE.MathUtils.radToDeg(Math.asin(Math.min(1, Math.abs(center.clone().sub(lampAt).normalize().dot(normal)))));
        factor = slant <= 32 ? 1 : Math.max(0.35, 1 - (slant - 32) / 40);
      }
    }
    return closeness * focus * factor;
  }

  /** The found piece the detective looks at. */
  aim(eye, forward) {
    let best = null, narrow = 13;
    for (const item of this.items) {
      if (!item.found || !this.isOpen(item)) continue;
      const center = this.center(item), way = center.clone().sub(eye);
      const angle = THREE.MathUtils.radToDeg(forward.angleTo(way));
      if (angle < narrow && way.length() < 3.4 && isClear(this.place, eye, center.addScaledVector(this.normal(item), 0.015))) {
        best = item;
        narrow = angle;
      }
    }
    return best;
  }
}
