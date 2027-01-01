// Small helpers for building the screens.
import * as audio from "./audio.js";
import { picture } from "./files.js";

export const $ = (selector) => document.querySelector(selector);

/** h("div.list", {onclick}, child, child). Text is always set as text, never as markup. */
export function h(tag, ...rest) {
  const [name, ...classes] = tag.split(".");
  const element = document.createElement(name || "div");
  if (classes.length) element.className = classes.join(" ");
  const isChild = (x) => x === null || x === undefined || x === false || typeof x === "string" || typeof x === "number" || Array.isArray(x) || x instanceof Node;
  const props = isChild(rest[0]) ? {} : rest.shift();
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) element.addEventListener(key.slice(2), value);
    else if (key === "class") element.className += " " + value;
    else if (key === "style") Object.assign(element.style, value);
    else if (key in element && key !== "list") element[key] = value;
    else element.setAttribute(key, value);
  }
  element.append(...rest.flat(3).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x))));
  return element;
}

export const button = (text, action, look = "", props = {}) =>
  h("button", { type: "button", class: look, ...props, onclick: (event) => { audio.wake(); audio.play("UiClick", { volume: 0.5 }); action(event); } }, text);

export const portrait = (person) => {
  const look = person.appearance;
  return picture(`pp_${look.gender}_${look.headVariant}_${look.skinTone}_${look.headwear === "None" ? 0 : 1}`);
};

export const evidencePicture = (model) => picture("ev_" + model);

/** A row with a picture, a title and a line below it. */
export function row({ picture, isFace, title, detail, badge, badgeLook = "amber", isOn, action, tail }) {
  const inside = [
    picture && h("img", { src: picture, alt: "", class: isFace ? "face" : "", draggable: false }),
    h("div", h("b", title), detail && h("span.small.dim", detail)), badge && h("span.small", { class: badgeLook }, badge), tail,
  ];
  return action ? button(inside, action, "item" + (isOn ? " on" : "")) : h("div.item", inside);
}

export function tabs(names, active, pick) {
  return h("nav.tabs", Object.entries(names).map(([id, name]) => button(name, () => pick(id), id === active ? "on" : "")));
}

/** A full screen with a title and a way out. */
export function sheet(title, close, look, ...content) {
  return h("section.sheet", h("header", h("h1", title), close && button("إغلاق", close)), h("main", { class: look }, content));
}

export function facts(pairs) {
  return h("dl", pairs.filter((pair) => pair && pair[1]).map(([name, value]) => [h("dt", name), h("dd", value)]));
}

const TIMES = { found: 6500 };
export function notice(title, text, look = "", picture) {
  const box = $("#notices");
  const element = h("div.notice", { class: look }, picture && h("img", { src: picture, alt: "" }), h("div", h("b", title), text && h("div.small", text)));
  while (box.children.length > 2) box.firstChild.remove();
  box.append(element);
  setTimeout(() => element.remove(), TIMES[look] ?? 5000);
}
