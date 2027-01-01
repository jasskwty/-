// The detective: walking, looking, the lamp in the hand.
import * as THREE from "three";
import { vector } from "./place.js";
import { material, room } from "./materials.js";
import { copyOf } from "./evidence.js";
import * as audio from "./audio.js";

const WALK = 1.9, RUN = 3.5, CREEP = 1, EYE = 1.66, CROUCHED = 0.92;
export const TOOLS = [
  { id: "Flashlight", name: "المصباح" }, { id: "UvLight", name: "الأشعة فوق البنفسجية" }, { id: "Magnifier", name: "العدسة المكبرة" },
  { id: "FingerprintPowder", name: "مسحوق البصمات" }, { id: "Camera", name: "الكاميرا" }, { id: "EvidenceBag", name: "كيس التحريز" },
];

// Where each tool is held, in front of the eye: place, turn in degrees, size.
const HOLD = {
  Flashlight: [[0.21, -0.2, -0.42], [0, 180, 0]], UvLight: [[0.21, -0.2, -0.42], [0, 180, 0]], Magnifier: [[0.14, -0.13, -0.4], [0, 0, 0]],
  FingerprintPowder: [[0.19, -0.17, -0.42], [0, 112, 0]], Camera: [[0.2, -0.22, -0.46], [0, 180, 0]], EvidenceBag: [[0.27, -0.33, -0.62], [0, -12, 0]],
};

export class Player {
  constructor(view) {
    this.view = view;
    this.camera = view.camera;
    this.keys = new Set();
    this.stick = new THREE.Vector2();
    this.position = new THREE.Vector3();
    this.speed = new THREE.Vector3();
    this.yaw = this.pitch = 0;
    this.height = EYE;
    this.crouched = false;
    this.stride = 0;
    this.sway = new THREE.Vector2();
    this.tool = null;
    this.sensitivity = 1;
    this.inverted = false;
    this.field = 62;
    this.zoom = 0;
    this.rig = new THREE.Group();
    this.hand = new THREE.Group();
    this.rig.add(this.hand);
    this.lamp = new THREE.SpotLight(0xfff0d6, 0, 14, THREE.MathUtils.degToRad(24), 0.55, 2);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(1024, 1024);
    this.lamp.shadow.camera.near = 0.15;
    this.lamp.shadow.bias = -0.0006;
    this.lamp.shadow.normalBias = 0.012;
    this.lamp.position.set(0.16, -0.14, -0.1);
    this.lamp.target.position.set(0, 0, -4);
    this.lamp.visible = false;
    this.rig.add(this.lamp, this.lamp.target);
    this.held = {};
    for (const { id } of TOOLS) {
      copyOf("tool_" + id).then((model) => {
        const frame = new THREE.Group(), [at, turn] = HOLD[id];
        frame.add(model);
        frame.position.set(...at);
        frame.rotation.set(...turn.map(THREE.MathUtils.degToRad));
        frame.visible = false;
        model.traverse((mesh) => mesh.isMesh && (mesh.castShadow = mesh.receiveShadow = false));
        this.held[id] = frame;
        this.hand.add(frame);
      });
    }
  }

  enter(place) {
    this.place = place;
    place.scene.add(this.rig);
    const { at, forward } = place.data.spawn;
    this.position.copy(vector(at));
    this.position.y = 0;
    const look = vector(forward);
    this.yaw = Math.atan2(-look.x, -look.z);
    this.pitch = -0.06;
    this.speed.set(0, 0, 0);
    this.crouched = false;
    this.height = EYE;
    if (!place.isFree(this.position.x, this.position.z)) this.unstick();
    this.pose(0);
  }

  /** Steps to the nearest free spot. */
  unstick() {
    for (let reach = 0.05; reach < 3; reach += 0.05) for (let a = 0; a < 24; a++) {
      const x = this.position.x + Math.cos(a * 0.2618) * reach, z = this.position.z + Math.sin(a * 0.2618) * reach;
      if (this.place.isFree(x, z)) return this.position.set(x, 0, z);
    }
  }

  look(x, y) {
    const scale = 0.0021 * this.sensitivity * (this.camera.fov / 62);
    this.yaw -= x * scale;
    this.pitch = THREE.MathUtils.clamp(this.pitch - y * scale * (this.inverted ? -1 : 1), -1.45, 1.45);
    this.sway.x = THREE.MathUtils.clamp(this.sway.x + x * 0.0004, -0.05, 0.05);
    this.sway.y = THREE.MathUtils.clamp(this.sway.y + y * 0.0004, -0.05, 0.05);
  }

  hold(id) {
    this.tool = this.tool === id ? null : id;
    for (const [name, model] of Object.entries(this.held)) model.visible = name === this.tool;
    const isLamp = this.tool === "Flashlight", isUv = this.tool === "UvLight";
    this.lamp.visible = isLamp || isUv;
    this.lamp.color.set(isUv ? 0x5a28ff : 0xfff0d6);
    this.lamp.angle = THREE.MathUtils.degToRad(isUv ? 20 : 26);
    audio.play(isLamp || isUv ? "LampSwitch" : this.tool === "Magnifier" ? "MagnifierRaise" : this.tool ? "PickUp" : "PutDown", { volume: 0.7 });
  }

  get forward() {
    return this.camera.getWorldDirection(new THREE.Vector3());
  }

  get lampAt() {
    return this.lamp.getWorldPosition(new THREE.Vector3());
  }

  update(delta, isActive) {
    const keys = this.keys, wish = new THREE.Vector3();
    if (isActive) {
      wish.x = (keys.has("KeyD") || keys.has("ArrowRight")) - (keys.has("KeyA") || keys.has("ArrowLeft")) + this.stick.x;
      wish.z = (keys.has("KeyS") || keys.has("ArrowDown")) - (keys.has("KeyW") || keys.has("ArrowUp")) + this.stick.y;
      if (wish.length() > 1) wish.normalize();
    }
    const isRunning = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && !this.crouched;
    wish.multiplyScalar(this.crouched ? CREEP : isRunning ? RUN : WALK).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    this.speed.lerp(wish, 1 - Math.exp(-9 * delta));
    const { x, z } = this.position, dx = this.speed.x * delta, dz = this.speed.z * delta;
    if (this.place.isFree(x + dx, z)) this.position.x += dx;
    else this.speed.x = 0;
    if (this.place.isFree(this.position.x, z + dz)) this.position.z += dz;
    else this.speed.z = 0;
    const pace = Math.hypot(this.speed.x, this.speed.z), before = this.stride;
    this.stride += (pace * delta) / (isRunning ? 1.15 : this.crouched ? 0.6 : 0.78);
    if (pace > 0.3 && Math.floor(before) !== Math.floor(this.stride)) this.footstep(isRunning ? 0.7 : this.crouched ? 0.16 : 0.42);
    this.height += ((this.crouched ? CROUCHED : EYE) - this.height) * (1 - Math.exp(-8 * delta));
    this.pose(delta, pace);
  }

  pose(delta, pace = 0) {
    const swing = this.stride * Math.PI, strength = Math.min(1, pace / WALK);
    this.camera.position.set(this.position.x, this.height + Math.abs(Math.sin(swing)) * 0.022 * strength, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(swing) * 0.0022 * strength, "YXZ");
    const goal = this.field * (1 - 0.45 * this.zoom) * (this.tool === "Magnifier" ? 0.82 : 1);
    if (Math.abs(goal - this.camera.fov) > 0.01) {
      this.camera.fov += (goal - this.camera.fov) * (1 - Math.exp(-10 * delta));
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
    this.rig.position.copy(this.camera.position);
    this.rig.quaternion.copy(this.camera.quaternion);
    this.sway.multiplyScalar(Math.exp(-7 * delta));
    this.hand.position.set(-this.sway.x + Math.sin(swing) * 0.006 * strength, this.sway.y + Math.abs(Math.sin(swing)) * 0.006 * strength, 0);
    const unit = 1 / this.view.exposure, isUv = this.tool === "UvLight";
    // A bright lamp is turned down for near things, as the eye would do it.
    const near = THREE.MathUtils.clamp((this.ahead ?? 3) / 2.4, 0.16, 1.15);
    this.beam = (this.beam ?? 1) + (near ** 1.7 - (this.beam ?? 1)) * (1 - Math.exp(-7 * delta));
    this.lamp.intensity = unit * this.beam * (isUv ? 22 : 42);
    room.uv.value = isUv ? 1 : 0;
    room.uvAt.value.copy(this.lamp.position).applyMatrix4(this.rig.matrixWorld);
    room.uvTo.value.copy(this.camera.getWorldDirection(new THREE.Vector3()));
    this.rig.updateMatrixWorld();
  }

  footstep(volume) {
    const surfaces = this.place.data.surfaces;
    audio.play(surfaces.find((s) => s.object === "RoomFloor")?.sound ?? "FootstepTile", { at: { x: this.position.x, y: 0.1, z: this.position.z }, volume });
  }

  leave() {
    this.rig.removeFromParent();
    room.uv.value = 0;
  }
}
