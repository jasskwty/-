// The rules of the game run as WebAssembly. This is the line to them.
import { bytes, openBox } from "./files.js";

const part = async (name) => new Response(bytes((await openBox("brain/parts.json"))[name.replace(/\.wasm$/, "")]), { headers: { "Content-Type": "application/wasm" } });
let door = null;
const listeners = new Set();

export async function start(ask, hasClaude) {
  const { dotnet } = await import("../brain/dotnet.js");
  const runtime = await dotnet.withDiagnosticTracing(false).withResourceLoader((kind, name, url) => (name.endsWith(".wasm") ? part(name) : url)).create();
  runtime.setModuleImports("page", { ask, hasClaude });
  door = (await runtime.getAssemblyExports("Brain")).CrimeEngine.Web.Program;
}

function open(name, text) {
  const answer = JSON.parse(text);
  if (!answer.ok) throw new Error(name + ": " + answer.error);
  for (const listener of listeners) listener(answer.events ?? [], answer.closed);
  return answer.value;
}

/** Asks the rules something and returns the answer at once. */
export const call = (name, data = {}) => open(name, door.Call(name, JSON.stringify(data)));

/** For the two requests that may ask Claude first. */
export const callSlow = async (name, data = {}) => open(name, await door.CallAsync(name, JSON.stringify(data)));

export const onEvents = (listener) => listeners.add(listener);
