// The rules may ask Claude about free questions and about the reasons of a request. Everything works without it.
import { PROMPTS } from "./prompts.js";

let sample = null, isOn = true, pause = 0;
window.claude?.use?.("sample").then((found) => (sample = found), () => {});

export const enable = (value) => (isOn = value);
export const isOffered = () => !!sample;
export const isReady = () => !!sample && isOn && Date.now() > pause;

const LIMIT = { dialogue: 15000, intent: 12000, review: 15000 };

export async function ask(operation, request) {
  const prompt = PROMPTS[operation];
  if (!prompt || !isReady()) throw new Error("not offered");
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), LIMIT[operation]);
  try {
    const value = await sample.json(prompt + "\n\nThe message of the game:\n" + request, { signal: stop.signal, modelTier: "default" });
    return JSON.stringify(value);
  } catch (error) {
    if (error?.code === "not_granted") sample = null;
    else if (error?.code === "rate_limited") pause = Date.now() + 120000;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
