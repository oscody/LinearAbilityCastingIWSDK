import {
  Data3DTexture, DataUtils, DoubleSide, HalfFloatType, InstancedMesh, LinearFilter,
  MeshBasicMaterial, RedFormat, RepeatWrapping, ShaderChunk,
} from '@iwsdk/core';
import { noiseGLSL } from '../shaders/lib/noise.glsl.js';

/**
 * V2 crystal-material changes, applied on top of the untouched original
 * `createIceMaterial()` (src/materials/IceMaterial.js). Only the vfx=v2 path
 * calls this; the original material and IceAbility are unchanged.
 *
 * Experiment 4: noise from a texture. The crystal shader evaluated ~11 octaves
 * of 3D simplex noise per pixel, on both faces (experiment 3 put that at
 * ~3 ms). Here one tileable 3D gradient (Perlin) noise field is computed once on
 * the CPU and stored in a 64^3 half-float texture; each octave becomes one
 * hardware-filtered texture read. Same octave counts, frequency steps and
 * weights as the original fbm3 / ridged / snoise calls, so the character and
 * scale match; the exact pattern differs (Perlin vs simplex).
 */
export const NOISE_PERIOD = 16; // noise units per texture repeat
export const NOISE_RES = 64; // texels per repeat (4 per lattice cell)

/** Deterministic, periodic 3D Perlin noise, roughly in [-1, 1]. */
export function makePeriodicNoise(period = NOISE_PERIOD, seed = 0x51ce) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const grads = new Float32Array(period * period * period * 3);
  for (let i = 0; i < grads.length; i += 3) {
    // Uniform direction on the sphere.
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    grads[i] = r * Math.cos(a); grads[i + 1] = r * Math.sin(a); grads[i + 2] = z;
  }
  const wrap = (v) => ((v % period) + period) % period;
  const dotGrad = (ix, iy, iz, dx, dy, dz) => {
    const g = (wrap(ix) + period * (wrap(iy) + period * wrap(iz))) * 3;
    return grads[g] * dx + grads[g + 1] * dy + grads[g + 2] * dz;
  };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const u = fade(fx), v = fade(fy), w = fade(fz);
    const c = (ox, oy, oz) => dotGrad(ix + ox, iy + oy, iz + oz, fx - ox, fy - oy, fz - oz);
    return 1.15 * lerp(
      lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
      lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
  };
}

let sharedTexture = null;
function noiseTexture() {
  if (sharedTexture) return sharedTexture;
  const noise = makePeriodicNoise();
  const n = NOISE_RES, step = NOISE_PERIOD / n;
  const data = new Uint16Array(n * n * n);
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    data[i] = DataUtils.toHalfFloat(noise(x * step, y * step, z * step));
  }
  const texture = new Data3DTexture(data, n, n, n);
  texture.format = RedFormat;
  texture.type = HalfFloatType;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  sharedTexture = texture;
  return texture;
}

// Texel centres sit at (i + 0.5) / n, so shift by half a texel to line the
// filtered field up with the lattice the CPU sampled.
const TEXTURE_NOISE = `
uniform highp sampler3D uIceNoise;
float tsnoise(vec3 p) {
  return texture(uIceNoise, p * ${(1 / NOISE_PERIOD).toFixed(6)} + ${(0.5 / NOISE_RES).toFixed(6)}).r;
}
float tfbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * tsnoise(p); p *= 2.02; a *= 0.5; }
  return v;
}
float tridged(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * (1.0 - abs(tsnoise(p))); p *= 2.06; a *= 0.5; }
  return v;
}
`;

// The four noise calls in the ice block (and nothing else) switch to the texture.
export const NOISE_CALLS = [
  ['ridged(fp, 4)', 'tridged(fp)'],
  ['fbm3(vIceLocal * uVeinScale', 'tfbm3(vIceLocal * uVeinScale'],
  ['fbm3(vIceLocal * 9.0', 'tfbm3(vIceLocal * 9.0'],
  ['snoise(vIceWorld * uSparkleScale', 'tsnoise(vIceWorld * uSparkleScale'],
];

function replaceOnce(source, find, replacement) {
  const at = source.indexOf(find);
  if (at < 0 || source.indexOf(find, at + find.length) >= 0) {
    throw new Error(`IceCrystalsV2: expected exactly one "${find.slice(0, 40)}"`);
  }
  return source.slice(0, at) + replacement + source.slice(at + find.length);
}

export function useTextureNoise(fragmentShader) {
  let fs = replaceOnce(fragmentShader, noiseGLSL, noiseGLSL + TEXTURE_NOISE);
  for (const [from, to] of NOISE_CALLS) fs = replaceOnce(fs, from, to);
  return fs;
}

/**
 * Experiment 5: skip point lights that are switched off.
 * The ability light pool keeps all 6 PointLights in the scene permanently
 * (adding/removing lights would recompile every material) and parks unused ones
 * at intensity 0, yet three still runs the full lighting maths for each, per
 * pixel. A light whose colour * intensity is zero adds exactly zero, so skipping
 * it cannot change the image. The test is on a uniform: every pixel branches
 * the same way.
 */
export function pointLightsSkipOff(chunk) {
  const start = chunk.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )');
  const end = chunk.indexOf('#pragma unroll_loop_end', start);
  const fetch = 'pointLight = pointLights[ i ];';
  const direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  let section = chunk.slice(start, end);
  if (start < 0 || end < 0 || !section.includes(fetch) || !section.includes(direct)) {
    throw new Error('three lights_fragment_begin changed; update IceCrystalsV2');
  }
  section = section
    .replace(fetch, `${fetch}\n\t\tif ( pointLight.color.r + pointLight.color.g + pointLight.color.b > 0.0 ) {`)
    .replace(direct, `${direct}\n\t\t}`);
  return chunk.slice(0, start) + section + chunk.slice(end);
}

let lightsV2 = null;

/** Idempotent: safe to call on every cast. */
export function upgradeIceMaterialV2(material) {
  if (!material || material.userData.crystalsV2) return;
  material.userData.crystalsV2 = true;
  const original = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    original.call(material, shader, renderer);
    shader.uniforms.uIceNoise = { value: noiseTexture() };
    shader.fragmentShader = useTextureNoise(shader.fragmentShader);
    lightsV2 ??= pointLightsSkipOff(ShaderChunk.lights_fragment_begin);
    shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <lights_fragment_begin>', lightsV2);
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}|crystalsV2-texnoise-lightskip`;
  material.needsUpdate = true;
}

/**
 * Experiment 6: depth prepass. Before the crystals draw, an invisible copy of
 * each crystal mesh (same geometry, same instance matrices, no colour) writes
 * only depth. The expensive ice shader then runs only for the nearest crystal
 * surface at each pixel, instead of for every back face and every crystal
 * behind it. Look change: crystals no longer show through each other.
 * The ice vertex shader does not move vertices, so the depths match exactly.
 */
let depthOnly = null;
export function upgradeIceMeshesV2(ability) {
  if (!ability?.meshes || ability.userData?.crystalsPrepassV2) return;
  (ability.userData ??= {}).crystalsPrepassV2 = true;
  depthOnly ??= new MeshBasicMaterial({
    colorWrite: false, depthWrite: true, side: DoubleSide, transparent: true,
  });
  for (const mesh of ability.meshes) {
    const pre = new InstancedMesh(mesh.geometry, depthOnly, mesh.instanceMatrix.count);
    pre.instanceMatrix = mesh.instanceMatrix; // shared: one upload per frame
    pre.frustumCulled = false;
    pre.layers.mask = mesh.layers.mask;
    pre.renderOrder = mesh.renderOrder - 1; // before the crystals
    pre.onBeforeRender = () => {
      pre.count = mesh.count;
      pre.geometry = mesh.geometry; // shape regeneration swaps geometry
    };
    pre.visible = true;
    mesh.add(pre); // identity transform: same space as the crystals
  }
}
