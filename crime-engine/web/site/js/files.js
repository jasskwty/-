// Pictures, sounds, models and the rules lie in JSON files, many things in one file.
const boxes = new Map();
const MARKS = Uint8Array.from({ length: 123 }, (_, i) => Math.max(0, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".indexOf(String.fromCharCode(i))));

/** Base64 to bytes. */
export function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const size = (text.length / 4) * 3 - (text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0), result = new Uint8Array(size);
  for (let i = 0, at = 0; i < text.length; i += 4) {
    const bits = (MARKS[text.charCodeAt(i)] << 18) | (MARKS[text.charCodeAt(i + 1)] << 12) | (MARKS[text.charCodeAt(i + 2)] << 6) | MARKS[text.charCodeAt(i + 3)];
    result[at++] = bits >> 16;
    result[at++] = bits >> 8;
    result[at++] = bits;
  }
  return result;
}

/** A file of things as a list of names and texts. It is dropped from memory as soon as everybody has read it. */
export async function openBox(url) {
  if (!boxes.has(url)) {
    boxes.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error("The file " + url + " is missing.");
      return r.json();
    }));
    boxes.get(url).catch(() => {}).finally(() => setTimeout(() => boxes.delete(url), 20000));
  }
  return boxes.get(url);
}

const surfaces = fetch("data/boxes.json").then((r) => r.json());
const address = (text, type) => URL.createObjectURL(new Blob([bytes(text)], { type }));

/** The address of a texture such as Brick_Base. */
export async function texture(name) {
  const box = (await surfaces)[name.replace(/_(Base|Normal|Mask|Glow)$/, "")];
  return address((await openBox("tex/" + box + ".json"))[name], "image/webp");
}

export async function sound(name) {
  return bytes((await openBox("snd/" + (/_\d$/.test(name) ? "short" : name) + ".json"))[name]).buffer;
}

const pictures = {};
/** Small pictures are ready before the first screen, so the screens may ask for them by name. */
export async function loadPictures() {
  for (const [name, text] of Object.entries(await openBox("img/pictures.json"))) pictures[name] = address(text, "image/webp");
}
export const picture = (name) => pictures[name] ?? "";
