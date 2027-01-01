// The flow of the game: what is open, where the detective is and what the keys do.
import * as THREE from "three";
import { View } from "./view.js";
import { loadTable, runRain, settled } from "./materials.js";
import { openPlace, vector } from "./place.js";
import { Scene, loadDetails, details, copyOf, modelName } from "./evidence.js";
import { Player, TOOLS } from "./player.js";
import { Interview } from "./interview.js";
import { start, call, onEvents } from "./brain.js";
import { $, h, button, notice, evidencePicture } from "./ui.js";
import { loadPictures, picture } from "./files.js";
import * as screens from "./screens.js";
import { board } from "./board.js";
import * as audio from "./audio.js";
import * as voice from "./voice.js";
import * as claude from "./claude.js";

const SAVE = "crime-engine/case", SECRET = "crime-engine/secret", SETTINGS = "crime-engine/settings", TAUGHT = "crime-engine/taught";
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
  drop(key) { try { localStorage.removeItem(key); } catch { /* Nothing is kept in this browser. */ } },
};
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const DESKS = { Map: screens.map, Board: () => game.board(), Indictment: screens.indictment, Laboratory: screens.laboratory, Prosecutor: screens.prosecutor, Summons: screens.summons };
const LOADING = ["تُكتب الوقائع كما حدثت", "تُرتّب الأدلة والأقوال", "يُراجع الملف بحثاً عن ثغرة", "يُختم الملف السري"];

class Game {
  constructor() {
    this.mode = "busy";
    this.isTouch = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches;
    this.settings = { all: 0.9, music: 0.55, effects: 0.9, voices: true, sensitivity: 1, field: 62, inverted: false, quality: 1, auto: true, advice: true, captions: true, claude: true, ...JSON.parse(store.get(SETTINGS) ?? "{}") };
    this.clock = new THREE.Clock();
    this.view = new View($("#view"));
    this.inspection = null;
    this.stack = [];
  }

  async open() {
    document.body.classList.toggle("is-touch", this.isTouch);
    const table = await loadTable(Math.min(8, this.view.renderer.capabilities.getMaxAnisotropy()));
    audio.catalogue(table.sounds);
    this.brain = start(claude.ask, claude.isReady);
    this.brain.catch(() => {});
    await Promise.all([loadDetails(), loadPictures()]);
    this.player = new Player(this.view);
    for (const key of Object.keys(this.settings)) this.apply(key);
    this.buildHud();
    this.listen();
    onEvents((events, closed) => this.hear(events, closed));
    await this.showMenu();
    requestAnimationFrame(() => this.frame());
  }

  // Settings

  set(key, value) {
    this.settings[key] = value;
    this.apply(key);
    store.set(SETTINGS, JSON.stringify(this.settings));
  }

  apply(key) {
    const value = this.settings[key];
    if (["all", "music", "effects"].includes(key)) audio.volumes({ [key]: value });
    else if (key === "voices") voice.enable(value);
    else if (key === "claude") claude.enable(value);
    else if (["sensitivity", "field", "inverted"].includes(key)) this.player[key] = value;
    else if (key === "quality") {
      this.view.scale = value;
      this.view.resize();
    } else if (key === "auto") this.view.fixed = !value;
  }

  hasClaude() { return claude.isOffered(); }
  hasSave() { return !!store.get(SAVE); }

  // The curtain hides every change of place

  async curtain(title, work, note = "") {
    const curtain = $("#curtain");
    this.mode = "busy";
    document.exitPointerLock?.();
    curtain.querySelector(".curtain-title").textContent = title;
    curtain.querySelector(".curtain-note").textContent = note;
    curtain.classList.remove("open");
    await pause(500);
    try {
      return await work();
    } catch (error) {
      console.error(error);
      setTimeout(() => this.recover());
    } finally {
      await pause(60);
      curtain.classList.add("open");
    }
  }

  /** A place could not be loaded. The case itself is saved, so the way leads back to the menu. */
  async recover() {
    notice("تعذّر تحميل المكان", "تأكد من الاتصال بالإنترنت ثم تابع القضية من القائمة.", "bad");
    this.status = null;
    this.interview = null;
    if (this.place || !this.hasFailed) {
      this.hasFailed = true;
      await this.showMenu();
      this.hasFailed = false;
    }
  }

  async enterPlace(kind, seed) {
    if (this.place && this.place.kind === kind && this.place.seed === seed) return;
    this.player.leave();
    const before = this.place;
    this.place = null;
    before?.close();
    const place = await openPlace(kind, this.view, seed);
    place.seed = seed;
    place.activate(this.view);
    this.place = place;
    audio.hall(place.data.reverb);
    audio.surround(place.data.loops.map((loop) => ({ ...loop, at: vector(loop.at) })));
  }

  async warmUp() {
    await settled();
    this.view.renderer.compile(this.place.scene, this.view.camera);
    this.view.draw(this.place.scene, this.view.camera, 0);
  }

  async showMenu() {
    await this.curtain("محرك التحقيقات الجنائية", async () => {
      await this.enterPlace("Headquarters", 0);
      this.place.showTime(22.3);
      this.mode = "menu";
      this.menuCamera(0);
      await this.warmUp();
      this.show(screens.menu);
    });
    this.mode = "menu";
    audio.mood("Menu");
    $("#hud").hidden = $("#touch").hidden = true;
  }

  menuCamera(seconds) {
    const view = this.place.data.views[0], camera = this.view.camera, at = vector(view.at), to = vector(view.to);
    camera.position.copy(at);
    camera.lookAt(at.clone().add(to));
    camera.rotateY(Math.sin(seconds * 0.05) * 0.09 - 0.1);
    camera.fov = 2 * Math.atan(12 / view.lens) * THREE.MathUtils.RAD2DEG;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // The case

  async begin(difficulty, category) {
    audio.wake();
    this.fullScreen();
    await this.curtain("قضية جديدة", async () => {
      const note = $(".curtain-note");
      let line = 0;
      const timer = setInterval(() => (note.textContent = LOADING[++line % LOADING.length]), 1600);
      try {
        await this.brain;
        await pause(700);
        const seed = crypto.getRandomValues(new BigUint64Array(1))[0].toString();
        call("begin", { seed, difficulty, category });
        this.isClosed = false;
        this.hide();
        await this.enterField();
        this.show(screens.briefing);
      } finally {
        clearInterval(timer);
      }
    }, LOADING[0]);
  }

  async resume() {
    audio.wake();
    this.fullScreen();
    await this.curtain("متابعة القضية", async () => {
      try {
        await this.brain;
        call("load", { data: store.get(SAVE), secret: store.get(SECRET) });
      } catch (error) {
        console.error(error);
        store.drop(SAVE);
        notice("تعذّر فتح القضية", "ملف الحفظ تالف أو يعود إلى متصفح آخر.", "bad");
        this.show(screens.menu);
        return;
      }
      this.isClosed = false;
      this.hide();
      await this.enterField();
      this.close();
    });
    this.checkClosed();
  }

  save() {
    if (!this.status || this.isClosed) return;
    try {
      let secret = store.get(SECRET);
      if (!secret) store.set(SECRET, (secret = call("secret")));
      if (!store.set(SAVE, call("save", { secret })) && !this.warned) {
        this.warned = true;
        notice("لا يمكن الحفظ في هذا المتصفح", "يمكنك اللعب، لكن التقدّم لن يبقى بعد إغلاق الصفحة.", "bad");
      }
    } catch (error) {
      console.error(error);
    }
  }

  async enterField() {
    this.refresh();
    const here = this.status.place;
    await this.enterPlace(here.environment, here.variationSeed);
    this.scene && (this.scene.closed = true);
    this.scene = new Scene(this.place);
    this.markers?.forEach((m) => m.removeFromParent());
    await this.scene.fill(call("placements", { id: here.id }));
    this.player.enter(this.place);
    await this.warmUp();
    audio.mood(here.isCrimeScene ? "Search" : "Analysis");
    audio.tension(0);
  }

  async travel(id) {
    const target = call("locations").find((l) => l.view.id === id);
    if (!target || this.mode === "busy") return;
    if (!target.view.isAccessible) return notice(target.view.name, target.view.lockReason, "bad");
    audio.play("DoorOpen", { volume: 0.7 });
    this.hide();
    await this.curtain(target.view.name, async () => {
      // A place is left behind with everything that stood in it.
      this.player.leave();
      this.place?.close();
      this.place = null;
      const answer = call("travel", { id });
      if (!answer.ok) notice(target.view.name, answer.message, "bad");
      await this.enterField();
      this.save();
      this.close();
    }, target.view.address);
    audio.play("DoorClose", { volume: 0.6 });
    this.checkClosed();
  }

  async meet(id) {
    if (this.mode === "busy") return;
    const person = call("people").find((p) => p.file.person.id === id).file.person;
    this.hide();
    let isSeated = false;
    await this.curtain("استدعاء " + person.name, async () => {
      if (this.status.place.environment !== "InterrogationRoom") {
        const room = call("locations").find((l) => l.view.environment === "InterrogationRoom");
        call("travel", { id: room.view.id });
        await this.enterField();
      }
      const answer = call("meet", { id });
      if (!answer.ok) {
        notice("تعذّر الاستدعاء", answer.message, "bad");
        return this.close();
      }
      this.refresh();
      this.player.leave();
      const screen = new screens.InterviewScreen(this);
      this.interview = new Interview(this, this.place, screen);
      await this.interview.open();
      this.interview.film(0);
      await this.warmUp();
      const root = screen.open(this.interview);
      $("#screen").replaceChildren(root);
      $("#screen").hidden = false;
      screen.phase("Listening");
      isSeated = true;
    }, person.occupation);
    if (isSeated) {
      this.mode = "interview";
      $("#hud").hidden = $("#touch").hidden = true;
      audio.play("ChairCreak", { at: this.interview.face });
    }
  }

  async endInterview() {
    const interview = this.interview;
    if (!interview) return;
    this.interview = null;
    await this.curtain("", async () => {
      interview.close();
      this.refresh();
      this.player.enter(this.place);
      audio.mood("Analysis");
      this.save();
      this.close();
    });
    this.checkClosed();
  }

  hear(events, closed) {
    this.isClosed = closed;
    for (const event of events) {
      const { kind, title, text } = event;
      if (kind === "EvidenceDiscovered" || kind === "EvidenceCollected" || kind === "CaseClosed") continue;
      const bad = ["CustodyExpiring", "CustodyExpired", "EvidenceDestroyed", "DeadlineNear", "LawyerRequested"].includes(kind);
      notice(title, text, bad ? "bad" : "good");
      if (this.mode !== "interview") audio.play("Notification", { volume: 0.7 });
    }
    if (closed) setTimeout(() => this.checkClosed(), 50);
  }

  checkClosed() {
    if (!this.isClosed || this.mode === "busy" || this.screen === screens.verdict) return;
    if (this.interview) return this.endInterview();
    store.drop(SAVE);
    audio.mood("Resolution");
    audio.play("GavelHit");
    this.show(screens.verdict);
  }

  async finish(next) {
    this.status = null;
    this.isClosed = false;
    this.hide();
    await this.showMenu();
    this.show(next);
  }

  async quit() {
    this.save();
    this.status = null;
    await this.showMenu();
  }

  refresh() {
    this.status = call("status");
    this.place?.showTime(this.status.hour);
    const lead = this.settings.advice ? call("advice")[0]?.text : "";
    const { place, clock, date, left } = this.status;
    this.hud.place.textContent = place.name;
    this.hud.clock.textContent = clock;
    this.hud.date.textContent = date;
    this.hud.left.textContent = "المتبقي " + left;
    this.hud.goal.textContent = lead ?? "";
    this.hud.goal.hidden = !lead;
  }

  // Screens

  show(screen, isSame = false) {
    const box = $("#screen");
    const scrolls = isSame ? [...box.querySelectorAll(".scroll")].map((s) => s.scrollTop) : [];
    if (!isSame) {
      if (this.screen && this.screen !== screen) this.stack.push(this.screen);
      audio.play("UiOpen", { volume: 0.4 });
    }
    this.screen = screen;
    box.replaceChildren(screen(this));
    box.hidden = false;
    box.querySelectorAll(".scroll").forEach((s, i) => (s.scrollTop = scrolls[i] ?? 0));
    this.mode = this.status ? "screen" : "menu";
    $("#hud").hidden = $("#touch").hidden = true;
    this.player.keys.clear();
    document.exitPointerLock?.();
  }

  hide() {
    this.screen = null;
    this.stack = [];
    $("#screen").hidden = true;
    $("#screen").replaceChildren();
  }

  back() {
    const before = this.stack.pop();
    if (!before) return this.close();
    this.screen = null;
    this.show(before);
  }

  /** Back to walking. */
  close() {
    if (!this.status) {
      this.mode = "menu";
      return this.show(screens.menu);
    }
    if (this.isClosed) return this.checkClosed();
    this.hide();
    this.refresh();
    this.mode = "field";
    $("#hud").hidden = false;
    $("#touch").hidden = !this.isTouch;
    this.capture();
    if (!store.get(TAUGHT)) {
      store.set(TAUGHT, "1");
      setTimeout(() => this.mode === "field" && this.show(screens.help), 300);
    }
  }

  board() { this.show(board); }

  tell(answer, title) {
    if (answer.message) notice(title, answer.message, answer.ok ? "good" : "bad");
    if (!answer.ok) audio.play("UiError", { volume: 0.6 });
  }

  fullScreen() {
    if (this.isTouch) document.documentElement.requestFullscreen?.().catch(() => {});
  }

  // Looking at one thing closely

  async inspect(id) {
    const item = call("item", { id });
    if (!item || this.inspection) return;
    const body = await copyOf(modelName(item.view.modelId)), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, this.view.camera.aspect, 0.01, 20), pivot = new THREE.Group();
    const box = new THREE.Box3().setFromObject(body), middle = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    body.position.sub(middle);
    pivot.add(body);
    pivot.scale.setScalar(1 / size);
    pivot.rotation.set(0.5, 0.5, 0);
    scene.add(pivot);
    scene.environment = this.place.around.texture;
    scene.environmentIntensity = 0.7;
    scene.background = new THREE.Color(0x0b0e13).multiplyScalar(1 / this.view.exposure);
    const unit = 1 / this.view.exposure, key = new THREE.DirectionalLight(0xffeed6, 9 * unit), rim = new THREE.DirectionalLight(0x8fb4e8, 5 * unit);
    key.position.set(1.4, 2, 1.8);
    rim.position.set(-2, 1, -1.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 0.5, far: 6 });
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.003;
    scene.add(key, rim);
    camera.position.z = 2.2;
    const detail = details[item.view.modelId]?.[1];
    this.inspection = { item, scene, camera, pivot, key, spin: new THREE.Vector2(), turned: 0, seen: 0, detail: detail && new THREE.Vector3(...detail).normalize(), before: this.screen, was: this.mode };
    this.mode = "inspect";
    this.stackBefore = [...this.stack];
    audio.play("PickUp");
    this.drawInspection();
    $("#hud").hidden = $("#touch").hidden = true;
    document.exitPointerLock?.();
  }

  drawInspection() {
    const { item } = this.inspection, v = item.view, again = () => { this.inspection.item = call("item", { id: v.id }); this.drawInspection(); };
    const root = h("section.inspect", h("div.what", h("h2", v.name), h("p", v.description), v.inspectionNote ? h("div.secret", v.inspectionNote) : h("p.amber.small", "أدر القطعة حتى تجد ما تخفيه."), h("p.small.dim", [v.natureLabel, v.isCollected && "محرز برقم " + v.sealNumber, v.isPhotographed && "موثّق بالصورة"].filter(Boolean).join("، "))),
      h("div.do", !v.isCollected && !v.isPhotographed && button("تصوير في مكانه", () => { this.photograph(v.id); again(); }), !v.isCollected && button("تحريز", () => { this.collect(v.id); this.endInspection(); }, "main"), button(v.isCollected ? "إغلاق" : "إعادتها إلى مكانها", () => this.endInspection())));
    $("#screen").replaceChildren(root);
    $("#screen").hidden = false;
  }

  endInspection() {
    const { before, was, key } = this.inspection;
    this.inspection = null;
    key.dispose();
    audio.play("PutDown");
    if (before) {
      this.mode = was;
      this.screen = null;
      this.show(before);
      this.stack = this.stackBefore;
    } else this.close();
  }

  turnInspection(x, y) {
    const { pivot, spin } = this.inspection;
    spin.set(x, y).multiplyScalar(0.008);
    pivot.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(spin.y, spin.x, 0)));
    this.inspection.turned += Math.abs(spin.x) + Math.abs(spin.y);
  }

  updateInspection(delta) {
    const now = this.inspection, { pivot, item, detail, spin } = now;
    if (!this.dragging && spin.lengthSq() > 1e-7) {
      spin.multiplyScalar(Math.exp(-4 * delta));
      pivot.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(spin.y, spin.x, 0)));
    }
    if (item.view.isExamined) return;
    const facing = detail ? detail.clone().applyQuaternion(pivot.quaternion).z > 0.72 : true;
    now.seen = facing && now.turned > 1.2 ? now.seen + delta : 0;
    if (now.seen > 0.55) {
      now.item = call("examine", { id: item.view.id });
      if (!now.item.view.inspectionNote) return;
      audio.play("ClueFound");
      this.drawInspection();
    }
  }

  // In the field

  photograph(id) {
    this.flash = 1;
    audio.play("CameraShutter");
    if (!id) return notice("الكاميرا", "لا يوجد دليل داخل إطار الصورة.", "bad");
    const answer = call("photograph", { id });
    notice(answer.ok ? "صُوّر الدليل" : "الكاميرا", answer.message ?? call("item", { id }).view.name, answer.ok ? "good" : "bad");
  }

  collect(id) {
    if (!id) return notice("كيس التحريز", "وجّه النظر إلى الدليل المراد تحريزه.", "bad");
    const answer = call("collect", { id });
    audio.play("BagSeal");
    const item = this.scene.items.find((i) => i.id === id), view = call("item", { id }).view;
    notice(answer.ok ? "حُرّز الدليل" : view.name, answer.message ?? view.name + "، رقم " + view.sealNumber, answer.ok ? "good" : "bad", evidencePicture(view.modelId));
    if (answer.ok && item && !item.stays) this.scene.remove(item);
    this.refresh();
  }

  use() {
    const target = this.target;
    if (!target) return;
    if (target.kind === "evidence") return this.inspect(target.item.id);
    if (target.kind === "desk") return target.desk.screen === "Board" ? this.board() : this.show(DESKS[target.desk.screen]);
    const { part } = target;
    part.isOpen = !part.isOpen;
    audio.play(part.isOpen ? part.open : part.close, { at: part.mover.getWorldPosition(new THREE.Vector3()) });
  }

  useTool() {
    const { tool } = this.player;
    if (tool === "Camera") this.photograph(this.aimed?.id);
    else if (tool === "EvidenceBag") this.collect(this.aimed?.id);
    else if (tool === "FingerprintPowder") audio.play("PowderBrush", { volume: 0.7 });
    else this.use();
  }

  findTarget() {
    const { camera } = this.view, eye = camera.position, forward = this.player.forward;
    this.aimed = this.scene.aim(eye, forward);
    const ray = new THREE.Raycaster(eye, forward, 0, 6);
    ray.firstHitOnly = true;
    const hit = ray.intersectObjects(this.place.solids, false)[0];
    this.player.ahead = hit?.distance ?? 6;
    const reach = hit ? hit.distance + 0.06 : 2.5;
    const part = hit?.object.userData.openable;
    const near = this.aimed && eye.distanceTo(this.scene.center(this.aimed)) < 2.6 ? this.aimed : null;
    if (near) return { kind: "evidence", item: near, text: "فحص " + call("item", { id: near.id }).view.name };
    if (part && hit.distance < 2.1) return { kind: "part", part, text: (part.isOpen ? "إغلاق " : "فتح ") + part.noun };
    for (const desk of this.place.data.workstations) {
      const middle = vector(desk.at), half = new THREE.Vector3(...desk.size).multiplyScalar(0.5);
      const spot = ray.ray.intersectBox(new THREE.Box3(middle.clone().sub(half), middle.clone().add(half)), new THREE.Vector3());
      if (spot && spot.distanceTo(eye) < reach + 0.35 && spot.distanceTo(eye) < 2.5) return { kind: "desk", desk, text: desk.prompt };
    }
    return null;
  }

  search(delta) {
    const { player, scene } = this;
    const found = scene.search(delta, this.view.camera.position, player.forward, player.tool ?? "None", player.lampAt);
    this.hud.ring.style.strokeDashoffset = 126 * (1 - found.attention);
    audio.tension(this.status.place.isCrimeScene ? found.proximity * 0.55 + found.attention * 0.4 : 0);
    if (found.noticed) this.discover(found.noticed);
    this.since = (this.since ?? 0) + delta;
    if (this.since < 0.1) return;
    this.since = 0;
    this.target = this.findTarget();
    const { prompt, sight } = this.hud, extra = this.aimed && { Camera: "تصوير", EvidenceBag: "تحريز" }[player.tool];
    sight.classList.toggle("on", !!this.target);
    const text = [this.target?.text, extra].join("|");
    if (prompt.dataset.text !== text) {
      prompt.dataset.text = text;
      prompt.replaceChildren(...[this.target && h("div", h("kbd", "E"), this.target.text), extra && h("div", h("kbd", "زر الفأرة"), extra)].filter(Boolean));
    }
  }

  discover(item) {
    item.found = true;
    item.attention = 1;
    call("discover", { id: item.id });
    const { view } = call("item", { id: item.id });
    if (item.method === "FingerprintPowder") this.scene.powder(item);
    this.scene.mark(item, this.view.camera.position);
    audio.play("ClueFound", { volume: 0.8 });
    audio.surge(0.25);
    notice("دليل: " + view.name, view.description, "found", evidencePicture(view.modelId));
    this.refresh();
  }

  buildHud() {
    const hud = (this.hud = { place: h("b"), goal: h("div.goal"), clock: h("b"), date: h("div.small"), left: h("div.small.amber"), prompt: h("div.prompt"), held: h("div.held"), finder: h("div.finder", { hidden: true }) });
    hud.sight = h("div.sight");
    hud.sight.innerHTML = '<svg viewBox="0 0 46 46"><circle class="dot" cx="23" cy="23" r="2"/><circle class="ring" cx="23" cy="23" r="20" stroke-dasharray="126" stroke-dashoffset="126"/></svg>';
    hud.ring = hud.sight.querySelector(".ring");
    hud.belt = h("div.belt", TOOLS.map((tool, i) => button([h("img", { src: picture("tool_" + tool.id), alt: tool.name, draggable: false }), h("span", i + 1)], () => this.hold(i), "", { title: tool.name, tabIndex: -1 })));
    const key = (name, text, action) => button([h("kbd", name), text], action, "", { tabIndex: -1 });
    $("#hud").append(hud.finder, h("div.where", hud.place, hud.goal), h("div.when", hud.clock, hud.date, hud.left), hud.sight, hud.prompt, hud.held, hud.belt,
      h("div.keys", key("Tab", "ملف القضية", () => this.show(screens.caseFile)), key("M", "الخريطة", () => this.show(screens.map)), key("B", "لوحة الأدلة", () => this.board()), key("Esc", "استراحة", () => this.show(screens.pause))));
    const pad = h("div.pad", h("i")), put = (text, place, action) => h("button", { type: "button", style: place, onpointerdown: (event) => { event.preventDefault(); action(); } }, text);
    $("#touch").append(pad, put("استعمال", { right: "4.6rem", bottom: "1.6rem" }, () => this.use()), put("الأداة", { right: "4.6rem", bottom: "6.6rem" }, () => this.useTool()), put("انحناء", { right: "9.6rem", bottom: "1.6rem" }, () => (this.player.crouched = !this.player.crouched)),
      put("الملف", { left: "1.3rem", top: "6.5rem" }, () => this.show(screens.caseFile)), put("الخريطة", { left: "6.2rem", top: "6.5rem" }, () => this.show(screens.map)), put("قائمة", { left: "11.1rem", top: "6.5rem" }, () => this.show(screens.pause)));
    const steer = (event) => {
      const box = pad.getBoundingClientRect(), way = new THREE.Vector2(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2).multiplyScalar(2 / box.width).clampLength(0, 1);
      this.player.stick.copy(way);
      pad.firstChild.style.transform = `translate(${way.x * 2.4}rem, ${way.y * 2.4}rem)`;
    };
    const rest = () => { this.player.stick.set(0, 0); pad.firstChild.style.transform = ""; };
    pad.addEventListener("pointerdown", (event) => { pad.setPointerCapture(event.pointerId); steer(event); });
    pad.addEventListener("pointermove", (event) => event.buttons && steer(event));
    pad.addEventListener("pointerup", rest);
    pad.addEventListener("pointercancel", rest);
  }

  hold(index) {
    const { id, name } = TOOLS[index];
    this.player.hold(id);
    const isHeld = this.player.tool === id;
    [...this.hud.belt.children].forEach((element, i) => element.classList.toggle("on", isHeld && i === index));
    this.hud.held.textContent = isHeld ? name : "";
    this.hud.finder.hidden = this.player.tool !== "Camera";
  }

  /** Takes the mouse. Where the browser does not allow it, the view turns while a button is held. */
  capture() {
    if (this.isTouch || document.pointerLockElement) return;
    try {
      this.view.renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
    } catch { /* The mouse stays free. */ }
  }

  listen() {
    const canvas = $("#view");
    let last = null, moved = 0;
    addEventListener("pointerdown", () => audio.wake());
    canvas.addEventListener("pointerdown", (event) => {
      last = { x: event.clientX, y: event.clientY };
      moved = 0;
      this.dragging = true;
      canvas.setPointerCapture?.(event.pointerId);
      if (this.mode === "field" && !this.isTouch) {
        const wasLocked = document.pointerLockElement === canvas;
        if (event.button === 2) this.player.zoom = 1;
        else if (wasLocked) this.useTool();
        else this.capture();
      }
    });
    addEventListener("pointermove", (event) => {
      const isLocked = document.pointerLockElement === canvas;
      let x = event.movementX, y = event.movementY;
      if (!isLocked) {
        if (!this.dragging || !last) return;
        x = event.clientX - last.x;
        y = event.clientY - last.y;
        last = { x: event.clientX, y: event.clientY };
        moved += Math.abs(x) + Math.abs(y);
      }
      // Some browsers report a wild jump right after the mouse is taken.
      if (Math.abs(x) > 400 || Math.abs(y) > 400) return;
      if (this.mode === "field") this.player.look(isLocked ? x : x * 2.2, isLocked ? y : y * 2.2);
      else if (this.mode === "inspect") this.turnInspection(x, y);
      else if (this.mode === "interview") this.interview.drag(x, y);
    });
    const up = (event) => {
      if (event.button === 2) this.player.zoom = 0;
      if (this.dragging && this.mode === "field" && !this.isTouch && event.button === 0 && moved < 4 && !document.pointerLockElement && this.failedLock) this.useTool();
      this.dragging = false;
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    document.addEventListener("pointerlockerror", () => (this.failedLock = true));
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement) this.locked = true;
      else if (this.locked) {
        this.locked = false;
        // Escape releases the mouse, and that is how a player asks for a break.
        if (this.mode === "field" && document.hasFocus()) this.show(screens.pause);
      }
    });
    addEventListener("contextmenu", (event) => event.preventDefault());
    addEventListener("wheel", (event) => {
      if (this.mode === "inspect") this.inspection.camera.position.z = THREE.MathUtils.clamp(this.inspection.camera.position.z + event.deltaY * 0.0012, 0.9, 3.2);
      else if (this.mode === "field" && Math.abs(event.deltaY) > 20 && performance.now() - (this.turnedAt ?? 0) > 160) {
        this.turnedAt = performance.now();
        const now = TOOLS.findIndex((t) => t.id === this.player.tool);
        this.hold((now + Math.sign(event.deltaY) + TOOLS.length + (now < 0 && event.deltaY < 0 ? 1 : 0)) % TOOLS.length);
      }
    }, { passive: true });
    addEventListener("keydown", (event) => this.key(event));
    addEventListener("keyup", (event) => this.player.keys.delete(event.code));
    addEventListener("blur", () => this.player.keys.clear());
    document.addEventListener("visibilitychange", () => document.hidden && this.mode !== "busy" && !this.interview && this.save());
  }

  key(event) {
    const { code } = event;
    if (event.target.matches?.("input[type=text], textarea")) {
      if (code === "Escape") event.target.blur();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (["Tab", "Space"].includes(code) && this.mode !== "menu") event.preventDefault();
    if (event.repeat) return;
    if (this.mode === "field") {
      this.player.keys.add(code);
      const digit = /^(?:Digit|Numpad)([1-6])$/.exec(code);
      if (digit) this.hold(digit[1] - 1);
      else if (code === "KeyE" || code === "KeyF") this.use();
      else if (code === "KeyC") this.player.crouched = !this.player.crouched;
      else if (code === "Tab") this.show(screens.caseFile);
      else if (code === "KeyM") this.show(screens.map);
      else if (code === "KeyB") this.board();
      else if (code === "Escape" || code === "KeyP") this.show(screens.pause);
    } else if (this.mode === "inspect") {
      if (["Escape", "KeyE"].includes(code)) this.endInspection();
    } else if (this.mode === "interview") {
      if (code === "Space" || code === "Enter") this.interview.skip();
    } else if (this.mode === "screen") {
      const own = { Tab: screens.caseFile, KeyM: screens.map, KeyB: board }[code];
      if (this.screen === screens.verdict || this.screen === screens.briefing) return;
      if (code === "Escape") this.back();
      else if (own && own === this.screen) this.close();
    }
  }

  frame() {
    requestAnimationFrame(() => this.frame());
    const passed = this.clock.getDelta(), delta = Math.min(0.1, passed), seconds = this.clock.elapsedTime;
    if (!this.place || this.mode === "busy") return;
    runRain(seconds);
    const { film } = this.view;
    this.flash = Math.max(0, (this.flash ?? 0) - delta * 2.6);
    film.uniforms.flash.value = this.flash ** 2 * 0.85;
    let scene = this.place.scene, { camera } = this.view, tension = 0, blur = 0;
    if (this.mode === "menu") this.menuCamera(seconds);
    else if (this.mode === "interview" && this.interview) {
      this.interview.update(delta);
      tension = this.interview.tension;
      blur = 0.55 + 0.3 * tension;
    } else if (this.mode === "inspect") {
      this.updateInspection(delta);
      ({ scene, camera } = this.inspection);
      camera.aspect = innerWidth / innerHeight;
      camera.fov = camera.aspect < 1 ? 52 : 32;
      camera.updateProjectionMatrix();
    } else {
      this.place.update(delta);
      this.player.update(delta, this.mode === "field");
      if (this.mode === "field") this.search(delta);
      else if (this.screen !== screens.pause) blur = 1;
    }
    film.uniforms.tension.value += (tension - film.uniforms.tension.value) * Math.min(1, delta * 2);
    film.uniforms.blur.value = blur;
    audio.update(delta, this.view.camera);
    this.view.draw(scene, camera, seconds);
    this.view.govern(passed);
  }
}

const game = new Game();
globalThis.game = game;
game.open().catch((error) => {
  console.error(error);
  $(".curtain-title").textContent = "تعذّر تشغيل اللعبة";
  $(".curtain-bar").hidden = true;
  $(".curtain-note").textContent = "تحتاج اللعبة إلى متصفح حديث مع تفعيل رسوميات WebGL. جرّب Chrome أو Edge ثم أعد فتح الصفحة.";
});
