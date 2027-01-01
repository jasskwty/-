// The evidence board: cards on a wall and red threads between them.
import { h, button, portrait, evidencePicture } from "./ui.js";
import { call } from "./brain.js";
import * as audio from "./audio.js";

const LOOK = { Contradiction: ["#ff5a4a", 3, "تناقض"], Corroboration: ["#d8382b", 3, "تأييد"], Connection: ["#d8382b", 3, "صلة ثابتة"], Conflict: ["#ff8a5a", 3, "روايتان متعارضتان"], Hypothesis: ["#8e3a33", 1.5, "فرضية"] };
const ORDER = { Person: 0, Evidence: 1, Statement: 2, Location: 3 };
let sight = null;

export function board(game) {
  const people = new Map(call("people").map((p) => [p.file.person.id, p.file.person])), items = new Map(call("inventory").map((i) => [i.view.id, i.view]));
  const thread = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const cards = h("div.cards", thread), wall = h("div.wall", cards), info = h("div.overlay", { style: { bottom: "1rem", right: "1rem", maxWidth: "min(30rem, 92vw)" } }), times = h("div.overlay.scroll", { hidden: true, style: { top: "4.6rem", left: "1rem", bottom: "1rem", width: "min(25rem, 88vw)" } });
  const at = new Map(), elements = new Map();
  let data = call("board"), picked = null, linking = false;
  const kindAt = {};
  const place = (node) => {
    if (node.pin) return { x: node.pin.x, y: node.pin.y };
    const line = ORDER[node.kind] ?? 3, index = (kindAt[line] = (kindAt[line] ?? -1) + 1), wide = line === 1 ? 7 : 6;
    const tops = [80, 300, 300 + Math.ceil(data.nodes.filter((n) => n.kind === "Evidence").length / 7) * 190, 0];
    tops[3] = tops[2] + Math.ceil(data.nodes.filter((n) => n.kind === "Statement").length / 6) * 190;
    return { x: 120 + (index % wide) * (line === 0 ? 215 : 172) + ((index * 37) % 23), y: tops[line] + Math.floor(index / wide) * 190 + ((index * 53) % 21) };
  };
  const apply = () => (cards.style.transform = `translate(${sight.x}px, ${sight.y}px) scale(${sight.zoom})`);
  const say = (title, text, ...more) => info.replaceChildren(h("h3", title), text && h("p.small.pre", text), h("div.row", { style: { marginTop: ".5rem" } }, more));
  const usual = () => say("لوحة الأدلة", "اختر بطاقة، ثم «ربط بخيط»، ثم البطاقة الثانية. الخيط الواضح يعني أن الملف يدعم الصلة، والباهت مجرد فرضية.");

  function draw() {
    thread.replaceChildren();
    for (const link of data.links) {
      const a = at.get(link.from), b = at.get(link.to);
      if (!a || !b) continue;
      const [color, width, name] = LOOK[link.result] ?? LOOK.Hypothesis, d = `M${a.x} ${a.y - 12} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + 16} ${b.x} ${b.y - 12}`;
      for (const [stroke, size, look] of [["#0007", width + 2, "translate(3 5)"], [color, width, ""], ["transparent", 18, ""]]) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        for (const [key, value] of Object.entries({ d, stroke, "stroke-width": size, fill: "none", transform: look, "stroke-dasharray": link.result === "Hypothesis" && size < 18 ? "7 6" : "" })) path.setAttribute(key, value);
        if (size === 18) {
          path.style.pointerEvents = "stroke";
          path.style.cursor = "pointer";
          path.addEventListener("pointerdown", (event) => {
            event.stopPropagation();
            say(name, link.explanation, button("قطع الخيط", () => { call("disconnect", { from: link.from, to: link.to }); data = call("board"); draw(); usual(); }));
          });
        }
        thread.append(path);
      }
    }
  }

  function pick(node) {
    if (linking && picked && picked.id !== node.id) {
      const link = call("connect", { from: picked.id, to: node.id });
      audio.play(link?.result === "Contradiction" || link?.result === "Conflict" ? "Contradiction" : "ThreadPull");
      linking = false;
      data = call("board");
      draw();
      mark(null);
      const look = LOOK[link?.result] ?? LOOK.Hypothesis;
      return say(look[2], link?.explanation);
    }
    linking = false;
    mark(node);
    const item = items.get(node.id);
    say(node.title, node.detail, button("ربط بخيط", () => { linking = true; say(node.title, "اختر البطاقة الثانية."); }, "main"), item && !item.isRecord && item.isCollected && button("فحصه عن قرب", () => game.inspect(node.id)));
  }

  function mark(node) {
    picked = node;
    for (const [id, element] of elements) element.classList.toggle("picked", id === node?.id);
  }

  for (const node of [...data.nodes].sort((a, b) => ORDER[a.kind] - ORDER[b.kind])) {
    const spot = place(node), person = people.get(node.pictureId), item = items.get(node.pictureId ?? node.id);
    at.set(node.id, spot);
    const isNote = node.kind === "Statement";
    const source = isNote ? null : person ? portrait(person) : item ? evidencePicture(item.modelId) : node.pictureId && /^[a-z_]+$/.test(node.pictureId) ? evidencePicture(node.pictureId) : null;
    const element = h("div.card", { class: isNote ? "note" : "", style: { left: spot.x + "px", top: spot.y + "px", transform: `rotate(${((node.id.length * 7 + spot.x) % 5) - 2}deg)` } }, source && h("img", { src: source, alt: "", class: person ? "face" : "", draggable: false }), h("b", node.title), isNote && h("div", node.detail.length > 90 ? node.detail.slice(0, 88) + "…" : node.detail));
    drag(element, (dx, dy) => {
      spot.x += dx / sight.zoom;
      spot.y += dy / sight.zoom;
      element.style.left = spot.x + "px";
      element.style.top = spot.y + "px";
      draw();
    }, (moved) => {
      if (!moved) return pick(node);
      call("pin", { id: node.id, x: spot.x, y: spot.y });
      audio.play("PinStick");
    });
    elements.set(node.id, element);
    cards.append(element);
  }
  drag(wall, (dx, dy) => { sight.x += dx; sight.y += dy; apply(); }, (moved) => { if (!moved) { linking = false; mark(null); usual(); } });
  wall.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * 0.0012), event.clientX, event.clientY);
  }, { passive: false });
  const zoom = (by, x, y) => {
    const next = Math.min(2, Math.max(0.3, sight.zoom * by)), share = next / sight.zoom;
    sight = { zoom: next, x: x - (x - sight.x) * share, y: y - (y - sight.y) * share };
    apply();
  };
  if (!sight) {
    const spots = [...at.values()], right = Math.max(900, ...spots.map((s) => s.x + 90)), low = Math.max(500, ...spots.map((s) => s.y + 190));
    const fit = Math.max(0.35, Math.min(1, (innerWidth - 30) / right, (innerHeight - 90) / low));
    sight = { zoom: fit, x: Math.max(10, (innerWidth - right * fit) / 2), y: 66 };
  }
  times.append(h("h3", "خط الزمن"), ...data.timeline.map((t) => h("p.small", { class: t.isRefuted ? "red" : "" }, h("b.amber", t.clock + " "), t.text, t.isRefuted ? " (ثبت عدم صحته)" : t.isVerified ? "" : " (بحسب قوله)")));
  if (!data.timeline.length) times.append(h("p.dim.small", "يمتلئ خط الزمن مع الأقوال والتقارير."));
  apply();
  draw();
  usual();
  const close = () => game.close();
  return h("section", { style: { position: "absolute", inset: 0 } }, wall, h("div.row", { style: { position: "absolute", top: "1rem", left: "1rem", right: "1rem" } }, h("h1.grow", { style: { textShadow: "0 2px 6px #000" } }, "لوحة الأدلة"), button("+", () => zoom(1.25, innerWidth / 2, innerHeight / 2)), button("−", () => zoom(0.8, innerWidth / 2, innerHeight / 2)), button("الزمن", () => (times.hidden = !times.hidden)), button("إغلاق", close)), times, info);
}

function drag(element, move, end) {
  element.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    event.stopPropagation();
    let x = event.clientX, y = event.clientY, total = 0;
    element.setPointerCapture(event.pointerId);
    const go = (e) => {
      total += Math.abs(e.clientX - x) + Math.abs(e.clientY - y);
      if (total > 4) move(e.clientX - x, e.clientY - y);
      x = e.clientX;
      y = e.clientY;
    };
    const stop = () => {
      element.removeEventListener("pointermove", go);
      element.removeEventListener("pointerup", stop);
      element.removeEventListener("pointercancel", stop);
      end(total > 4);
    };
    element.addEventListener("pointermove", go);
    element.addEventListener("pointerup", stop);
    element.addEventListener("pointercancel", stop);
  });
}
