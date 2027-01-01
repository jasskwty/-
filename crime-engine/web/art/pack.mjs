// node pack.mjs <tools folder with node_modules> : squeezes the models in work/ into site/.
import { createRequire } from "node:module";
import { readdirSync, mkdirSync, statSync, existsSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";

const need = createRequire(path.resolve(process.argv[2], "x.js"));
const load = (name) => import(pathToFileURL(need.resolve(name)).href);
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dedup, meshopt, prune, weld, resample, join, flatten } = await load("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await load("meshoptimizer");
await MeshoptEncoder.ready;

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

const isRoomFile = (file) => path.basename(path.dirname(file)) === "rooms";

async function pack(from, to, isRoom) {
  // wrap.py turns the result into a JSON file, so that one tells whether the model is up to date.
  const done = isRoomFile(to) ? to.replace(/\.glb$/, ".model.json") : path.basename(to).startsWith("tool_") ? path.join(path.dirname(to), "tools.json") : to.replace(/\.glb$/, ".json");
  if (!existsSync(from) || (existsSync(done) && statSync(done).mtimeMs > statSync(from).mtimeMs)) return;
  const file = await io.read(from);
  const steps = [dedup({ keepUniqueNames: true }), weld()];
  if (!isRoom) steps.push(resample());
  // Texture coordinates are metres and reach far, so they keep more digits.
  steps.push(prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16, quantizationVolume: isRoom ? "scene" : "mesh" }));
  await file.transform(...steps);
  await io.write(to, file);
  console.log(path.basename(to), (statSync(from).size / 1e6).toFixed(2), "->", (statSync(to).size / 1e6).toFixed(2), "MB");
}

mkdirSync(path.join(web, "site/rooms"), { recursive: true });
mkdirSync(path.join(web, "site/things"), { recursive: true });
for (const name of readdirSync(path.join(web, "work")).filter((n) => n.endsWith(".glb"))) await pack(path.join(web, "work", name), path.join(web, "site/rooms", name), true);
if (existsSync(path.join(web, "work/things"))) for (const name of readdirSync(path.join(web, "work/things"))) await pack(path.join(web, "work/things", name), path.join(web, "site/things", name), false);
