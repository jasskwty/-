// Turns the shared table of materials into materials for the browser.
import * as THREE from "three";
import { texture } from "./files.js";

const table = new Map();
const files = new Set();
const images = new Map();
const made = new Map();
let gloss = 8;

// The room fills these in. Every lit material reads them.
export const room = {
  lightMap: { value: null },
  lightTop: { value: 1 },
  low: { value: new THREE.Vector3(-5, 0, -5) },
  high: { value: new THREE.Vector3(5, 3, 5) },
  probe: { value: new THREE.Vector3(0, 1.5, 0) },
  usual: { value: 0.1 },
  uv: { value: 0 },
  uvAt: { value: new THREE.Vector3() },
  uvTo: { value: new THREE.Vector3(0, 0, -1) },
  fold: { value: new THREE.Vector4(0, 0, 0, 0) },
  foldLight: { value: new THREE.Vector3() },
};

export async function loadTable(anisotropy) {
  const data = await (await fetch("data/materials.json")).json();
  for (const entry of data.materials) table.set(entry.name, entry);
  for (const name of data.textures) files.add(name);
  gloss = anisotropy;
  return data;
}

const waiting = new Set();
export const settled = () => Promise.all(waiting);

function picture(name, colored, repeat) {
  if (!files.has(name)) return null;
  const key = name + "|" + repeat;
  let texture = images.get(key);
  if (texture) return texture;
  texture = new THREE.Texture();
  texture.flipY = false;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = colored ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = gloss;
  images.set(key, texture);
  const job = image(name).then((source) => {
    texture.source = source;
    texture.needsUpdate = true;
  }).finally(() => waiting.delete(job));
  waiting.add(job);
  return texture;
}

const sources = new Map();
function image(name) {
  if (!sources.has(name)) {
    sources.set(name, new Promise((done, fail) => {
      const element = new Image();
      element.onload = () => {
        URL.revokeObjectURL(element.src);
        done(new THREE.Source(element));
      };
      element.onerror = () => fail(new Error("The picture " + name + " is missing."));
      texture(name).then((url) => {
        element.src = url;
      }, fail);
    }));
  }
  return sources.get(name);
}

const NITS = 683;

/** kind is "room" for things with baked light, otherwise "thing". */
export function material(name, kind = "thing", fresh = false) {
  const key = kind + "|" + name;
  if (!fresh && made.has(key)) return made.get(key);
  const spec = table.get(name) ?? { name, tint: 0x888888 };
  const stem = spec.surface ?? spec.picture;
  const repeat = spec.surface ? 1 / (spec.tile ?? 1) : 1;
  // Hair scatters light, it must not shine like metal below a lamp.
  const [low, high] = name.startsWith("Hair") && spec.picture ? [0, 0.3] : spec.smooth ?? [0, 1];
  const mask = stem && picture(stem + "_Mask", false, repeat);
  const result = new THREE.MeshStandardMaterial({
    name,
    color: new THREE.Color(spec.tint ?? 0xffffff),
    map: stem ? picture(stem + "_Base", true, repeat) : null,
    normalMap: stem ? picture(stem + "_Normal", false, repeat) : null,
    roughnessMap: mask,
    metalnessMap: spec.metal === undefined ? mask : null,
    aoMap: null,
    roughness: mask ? 1 : 1 - high,
    metalness: spec.metal ?? (mask ? 1 : 0),
    side: spec.double ? THREE.DoubleSide : THREE.FrontSide,
  });
  const strength = spec.normal ?? 1;
  result.normalScale.set(strength, strength);
  if (spec.glow) {
    const glow = stem && (picture(stem + "_Glow", true, repeat) ?? (spec.picture && spec.glow_color === undefined ? picture(stem + "_Base", true, repeat) : null));
    result.emissiveMap = glow || null;
    result.emissive.set(glow ? 0xffffff : spec.glow_color ?? spec.tint ?? 0xffffff);
    result.emissiveIntensity = spec.glow / NITS;
  }
  if (spec.kind === "glass") {
    result.transparent = true;
    result.depthWrite = false;
    result.opacity = Math.min(1, 0.06 + (spec.alpha ?? 1) * 0.7);
    result.roughnessMap = null;
    result.roughness = 0.04;
    result.metalnessMap = null;
    result.metalness = 0;
    if (name === "Cornea") result.opacity = 0.05;
  } else if (spec.kind === "fade") {
    result.transparent = true;
    result.depthWrite = false;
    result.opacity = spec.alpha ?? 1;
    result.polygonOffset = true;
    result.polygonOffsetFactor = -2;
  } else if (spec.kind === "cutout") {
    result.alphaTest = 0.5;
    result.alphaToCoverage = true;
  }
  result.userData = { spec, reactive: !!spec.reactive, opacity: result.opacity };
  adapt(result, kind === "room" && !result.transparent, mask ? [1 - high, 1 - low] : null);
  if (!fresh) made.set(key, result);
  return result;
}

const BAKED_LIGHTS = `
#ifdef BAKED
  vec3 bakedTexel = texture2D( bakedLight, vBakedUv ).rgb;
  bakedTexel = bakedTexel * bakedTexel * bakedTop;
  // Below a rug the light was never measured. Once the rug is folded back, its own light is used there.
  vec2 foldWay = abs( vRoomPosition.xz - foldArea.xy );
  float folded = step( foldWay.x, foldArea.z ) * step( foldWay.y, foldArea.w ) * step( vRoomPosition.y, 0.5 );
  bakedTexel += foldLight * folded * ( 1.0 - smoothstep( 0.0, 0.3, dot( bakedTexel, vec3( 0.3333 ) ) / max( 1e-6, dot( foldLight, vec3( 0.3333 ) ) ) ) );
  irradiance = bakedTexel * PI;
#endif
#if defined( USE_ENVMAP ) && defined( STANDARD )
  #ifndef BAKED
    iblIrradiance += getIBLIrradiance( geometryNormal );
  #endif
  radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
  #ifdef BAKED
    // Where little light falls, little is mirrored too.
    radiance *= clamp( dot( bakedTexel, vec3( 0.3333 ) ) / usualLight, 0.06, 1.15 );
  #endif
#endif
`;

function adapt(target, isBaked, range) {
  target.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      bakedLight: room.lightMap, bakedTop: room.lightTop, roomLow: room.low, roomHigh: room.high, roomProbe: room.probe, usualLight: room.usual,
      foldArea: room.fold, foldLight: room.foldLight, uvLight: room.uv, uvAt: room.uvAt, uvTo: room.uvTo, glossRange: { value: new THREE.Vector2(...(range ?? [0, 1])) },
    });
    const head = (target.alphaTest > 0 ? `#define CUT_EDGE ${/Brow|Lash/.test(target.name) ? "0.5" : "0.3"}\n` : "") + (isBaked ? "#define BAKED\n" : "") + (target.userData.reactive ? "#define REACTIVE\n" : "");
    shader.vertexShader = head + shader.vertexShader
      .replace("#include <common>", "#include <common>\n#ifdef BAKED\nattribute vec2 uv1;\nvarying vec2 vBakedUv;\n#endif\nvarying vec3 vRoomPosition;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        #ifdef BAKED
          vBakedUv = uv1;
        #endif
        vec4 roomPosition = vec4( transformed, 1.0 );
        vRoomPosition = ( modelMatrix * roomPosition ).xyz;`);
    shader.fragmentShader = head + shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D bakedLight; uniform float bakedTop; uniform vec3 roomLow; uniform vec3 roomHigh; uniform vec3 roomProbe; uniform float usualLight; uniform float uvLight; uniform vec3 uvAt; uniform vec3 uvTo; uniform vec2 glossRange; uniform vec4 foldArea; uniform vec3 foldLight;
        #ifdef BAKED
          varying vec2 vBakedUv;
        #endif
        varying vec3 vRoomPosition;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor = mix( glossRange.x, glossRange.y, texture2D( roughnessMap, vRoughnessMapUv ).g );
        #endif`)
      // Thin hair would vanish in the small versions of a picture, so it gets denser with distance and keeps one sharp edge.
      .replace("#include <alphatest_fragment>", target.alphaTest > 0 ? `
        vec2 cutPixel = vMapUv * vec2( textureSize( map, 0 ) );
        float cutLevel = max( 0.0, 0.5 * log2( max( dot( dFdx( cutPixel ), dFdx( cutPixel ) ), dot( dFdy( cutPixel ), dFdy( cutPixel ) ) ) ) );
        diffuseColor.a = ( diffuseColor.a * ( 1.0 + cutLevel * 0.3 ) - CUT_EDGE ) / max( fwidth( diffuseColor.a ), 0.0001 ) + 0.5;
        if ( diffuseColor.a <= 0.02 ) discard;
        diffuseColor.a = min( 1.0, diffuseColor.a );` : "#include <alphatest_fragment>")
      // Metal shows only what it mirrors. A part of the baked light keeps it from turning black.
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n#ifdef BAKED\nmetalnessFactor *= 0.7;\n#endif")
      .replace("#include <lights_fragment_maps>", BAKED_LIGHTS)
      // Reflections belong to the walls of the room and not to the far distance.
      .replace("#include <envmap_physical_pars_fragment>", THREE.ShaderChunk.envmap_physical_pars_fragment
        .replace("reflectVec = inverseTransformDirection( reflectVec, viewMatrix );", `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
          #ifdef BAKED
          {
            vec3 toHigh = ( roomHigh - vRoomPosition ) / reflectVec;
            vec3 toLow = ( roomLow - vRoomPosition ) / reflectVec;
            vec3 far = max( toHigh, toLow );
            float reach = max( 0.0, min( min( far.x, far.y ), far.z ) );
            reflectVec = normalize( vRoomPosition + reflectVec * reach - roomProbe );
          }
          #endif`))
      .replace("#include <opaque_fragment>", `
        #ifdef REACTIVE
          // Only ultraviolet light shows these traces.
          vec3 uvWay = vRoomPosition - uvAt;
          float shine = uvLight * diffuseColor.a * smoothstep( 0.9, 0.97, dot( normalize( uvWay ), uvTo ) ) / ( 1.0 + 0.12 * dot( uvWay, uvWay ) );
          outgoingLight = vec3( 0.16, 0.62, 1.0 ) * shine * 2.2 * usualLight;
          diffuseColor.a = shine;
        #endif
        #include <opaque_fragment>`);
    if (isBaked) {
      // The sun lamp that models people is not part of the baked room.
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin
        .replaceAll("NUM_DIR_LIGHTS > 0", "NUM_DIR_LIGHTS > 99").replaceAll("NUM_POINT_LIGHTS > 0", "NUM_POINT_LIGHTS > 99"));
    }
  };
  target.customProgramCacheKey = () => (isBaked ? "baked" : "free") + (target.alphaTest > 0 ? (/Brow|Lash/.test(target.name) ? "b" : "c") : "") + (target.userData.reactive ? "r" : "");
}

/** Raindrops run down the windows: 64 pictures on one sheet. */
export function runRain(seconds) {
  for (const key of ["room|RainGlass", "thing|RainGlass"]) {
    const glass = made.get(key);
    if (!glass) continue;
    const frame = Math.floor(seconds * 20) % 64;
    for (const map of [glass.map, glass.normalMap]) {
      if (!map) continue;
      map.repeat.set(1 / 8, 1 / 8);
      map.offset.set((frame % 8) / 8, Math.floor(frame / 8) / 8);
    }
  }
}
