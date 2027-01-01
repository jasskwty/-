// The interview: the seat, the camera, the lines and the reactions.
import * as THREE from "three";
import { vector } from "./place.js";
import { seatPerson } from "./person.js";
import { call, callSlow } from "./brain.js";
import * as audio from "./audio.js";
import * as voice from "./voice.js";

const ease = (rate, delta) => 1 - Math.exp(-rate * delta);

export class Interview {
  constructor(game, place, screen) {
    Object.assign(this, { game, place, screen });
    this.camera = game.view.camera;
    this.look = new THREE.Vector2();
    this.shot = "Seat";
    this.until = 0;
    this.field = 36;
    this.time = 0;
    this.tension = 0;
    this.shake = 0;
    this.beat = this.tick = 0;
    this.statement = null;
    this.phase = "Listening";
  }

  async open() {
    this.room = call("interview");
    this.goal = this.tension = this.room.tension;
    const { suspectSeat, detectiveSeat } = this.place.data;
    this.suspect = await seatPerson(this.room.person, this.place);
    const body = this.suspect.body, seat = vector(suspectSeat.at), look = vector(suspectSeat.forward);
    body.position.copy(seat);
    body.rotation.set(0, Math.atan2(look.x, look.z), 0);
    this.place.scene.add(body);
    this.eyes = vector(detectiveSeat.at).add(new THREE.Vector3(0, 1.2, 0));
    this.suspect.target.copy(this.eyes);
    this.suspect.onCue = (cue) => cue.caption && this.screen.caption(cue.caption);
    this.suspect.update(0.01);
    this.face = this.suspect.face;
    this.light();
    audio.mood("Interview");
  }

  light() {
    const unit = 1 / this.game.view.exposure, lamp = vector(this.place.data.lamps[0].at);
    this.key = new THREE.DirectionalLight(0xfff2e0, 3.3 * unit);
    this.key.position.copy(lamp).add(new THREE.Vector3(0.12, 0.1, 0.1));
    this.key.target.position.copy(this.face).add(new THREE.Vector3(0, -0.25, 0));
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, { left: -0.55, right: 0.55, top: 0.7, bottom: -0.7, near: 0.05, far: 4 });
    this.key.shadow.bias = -0.0007;
    this.key.shadow.normalBias = 0.004;
    this.key.shadow.radius = 4;
    this.fill = new THREE.PointLight(0x9db8dc, 0.5 * unit, 4, 2);
    this.fill.position.copy(this.eyes).add(new THREE.Vector3(-0.9, 0.2, 0));
    this.rim = new THREE.PointLight(0x7fa6d8, 1.3 * unit, 4, 2);
    this.rim.position.copy(this.face).add(new THREE.Vector3(0.75, 0.45, -0.7));
    // The room itself must not darken under this lamp, it was lit in advance.
    for (const mesh of this.place.solids) mesh.userData.cast = mesh.castShadow, (mesh.castShadow = false);
    this.place.scene.add(this.key, this.key.target, this.fill, this.rim);
  }

  cut(shot, seconds) {
    this.shot = shot;
    this.until = this.time + seconds;
  }

  drag(x, y) {
    this.look.x = THREE.MathUtils.clamp(this.look.x + x * 0.03, -9, 9);
    this.look.y = THREE.MathUtils.clamp(this.look.y + y * 0.03, -7, 7);
  }

  async run(ask) {
    if (this.phase !== "Listening" || this.over) return;
    this.setPhase("Thinking");
    try {
      const answer = await ask();
      if (this.closed) return;
      await this.perform(answer.turn);
      if (this.closed) return;
      this.goal = answer.tension;
      this.statement = answer.turn.statementId;
      this.over = answer.isOver;
      this.room = call("interview");
      this.screen.finished(answer.turn);
    } catch (error) {
      console.error(error);
    }
    if (!this.closed) this.setPhase(this.over ? "Over" : "Listening");
  }

  ask(id) { return this.run(async () => call("ask", { id })); }
  say(text) { return this.run(() => callSlow("say", { text })); }
  move(move) { return this.run(async () => call("move", { move })); }
  accuse(id) { return this.statement ? this.run(async () => call("accuse", { id })) : null; }
  revisit(id) { return this.run(async () => call("revisit", { id })); }
  skip() { this.skipping = true; }

  setPhase(phase) {
    this.phase = phase;
    this.screen.phase(phase);
  }

  wait(seconds) {
    const end = this.time + seconds;
    return new Promise((done) => (this.waiting = { end, done }));
  }

  async perform(turn) {
    this.skipping = false;
    if (turn.detectiveLine) {
      this.screen.line("المحقق", turn.detectiveLine, true);
      await this.wait(THREE.MathUtils.clamp(turn.detectiveLine.length * 0.045, 1.1, 6.5));
    }
    if (this.closed) return;
    this.skipping = false;
    this.choose(turn);
    this.suspect.react(turn.performance);
    const { person } = this.room, seconds = Math.max(1.3, (turn.reply.length * 0.068) / person.voice.rate);
    this.setPhase("Answering");
    this.screen.line(person.name, turn.reply, false, seconds);
    this.suspect.speak(turn.reply, seconds, turn.performance.cues);
    audio.play("BreathIn", { at: this.suspect.face, volume: 0.25 + 0.5 * this.tension });
    const spoken = voice.say(turn.reply, person, turn.performance.tone);
    await Promise.all([this.wait(seconds + 0.35), Promise.race([spoken, new Promise((done) => (this.release = done))])]);
    voice.stop();
    this.suspect.hush();
    if (turn.reaction === "Confessed" && !this.closed) {
      this.suspect.take("SitWrite");
      this.cut("Profile", 7);
      this.skipping = false;
      await this.wait(4.5);
    }
  }

  choose(turn) {
    const { reaction } = turn;
    if (reaction === "StoryChanged" || reaction === "Rattled") {
      this.cut("Close", 7);
      this.shake = 0.5;
      audio.surge(0.5);
      audio.play("Contradiction");
    } else if (reaction === "Confessed") {
      this.cut("Close", 14);
      audio.surge(0.7);
      audio.play("Contradiction");
    } else if (["Offended", "AskedForLawyer", "LeftTheRoom"].includes(reaction)) {
      this.cut("Low", 6);
      if (reaction === "Offended") audio.play("TableHit", { at: this.face });
    } else if (reaction === "HeldFirm" && turn.performance.gazeAversion > 0.45) this.cut("Profile", 5);
  }

  update(delta) {
    this.time += delta;
    if (this.waiting && (this.time >= this.waiting.end || this.skipping)) {
      this.waiting.done();
      this.waiting = null;
      if (this.skipping) this.release?.();
    }
    this.tension += Math.sign(this.goal - this.tension) * Math.min(Math.abs(this.goal - this.tension), delta * 0.22);
    audio.tension(this.tension);
    this.suspect.update(delta);
    this.pulse(delta);
    this.film(delta);
  }

  /** The clock on the wall runs faster as the tension rises, and the heart joins in. */
  pulse(delta) {
    this.tick += delta * (1 + this.tension * 1.1);
    if (this.tick >= 1) {
      this.tick -= 1;
      audio.play("ClockTick", { at: this.face.clone().add(new THREE.Vector3(0, 0.8, 1)), volume: 0.35 + 0.4 * this.tension });
    }
    if (this.tension > 0.5) {
      this.beat += delta * (1 + this.tension * 0.9);
      if (this.beat >= 1) {
        this.beat -= 1;
        audio.play("HeartBeat", { volume: (this.tension - 0.45) * 1.1 });
      }
    }
  }

  film(delta) {
    if (this.time > this.until) this.shot = "Seat";
    this.face.lerp(this.suspect.face, ease(3.5, delta));
    this.look.multiplyScalar(Math.exp(-0.5 * delta));
    const to = this.eyes.clone().sub(this.face).setY(0).normalize(), side = new THREE.Vector3(to.z, 0, -to.x), at = new THREE.Vector3(), aim = this.face.clone();
    let field;
    aim.y -= 0.05;
    if (this.shot === "Profile") at.copy(this.face).addScaledVector(to, 0.72).addScaledVector(side, 0.86).setY(this.face.y + 0.03), (field = 27);
    else if (this.shot === "Low") at.copy(this.face).addScaledVector(to, 1.02).addScaledVector(side, -0.28).setY(this.face.y - 0.24), (field = 26);
    else if (this.shot === "Close") at.copy(this.face).addScaledVector(to, 0.92).addScaledVector(side, 0.12), (aim.y += 0.035), (field = 24);
    else {
      at.copy(this.eyes);
      aim.y = this.face.y - THREE.MathUtils.lerp(0.16, 0.04, this.tension);
      field = THREE.MathUtils.lerp(35, 22, this.tension);
      this.field += (field - this.field) * ease(1.6, delta);
      field = this.field;
    }
    // The picture leaves room for the questions, which lie at the lower edge.
    const camera = this.camera, t = this.time;
    this.shake = Math.max(0, this.shake - delta);
    const unrest = 0.0012 + this.shake * 0.004;
    camera.position.copy(at).add(new THREE.Vector3(Math.sin(t * 0.9), Math.sin(t * 1.3 + 1), 0).multiplyScalar(unrest * 1.4));
    camera.lookAt(aim);
    camera.rotateY((-this.look.x * Math.PI) / 180);
    camera.rotateX((-this.look.y * Math.PI) / 180 - field * 0.0022);
    camera.rotateZ(Math.sin(t * 0.7) * unrest);
    camera.fov = field * (camera.aspect < 1 ? 1.7 : 1);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  close() {
    this.closed = true;
    this.waiting?.done();
    this.release?.();
    voice.stop();
    this.suspect.leave();
    for (const mesh of this.place.solids) mesh.castShadow = mesh.userData.cast;
    this.place.scene.remove(this.key, this.key.target, this.fill, this.rim);
    this.key.dispose();
    audio.tension(0);
    call("leave");
  }
}
