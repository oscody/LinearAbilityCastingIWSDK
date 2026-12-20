/**
 * Phase 15 map polish, round 2: moonlight and firelight on the stone.
 *
 * The arena has no real lights (only the faint environment map), so walls and
 * pillars were lit the same from every side. This adds two fake lights to the
 * stone material, worked out per vertex (the stone is low-poly and flat
 * shaded, so per vertex is per face) and added as light on the albedo:
 *
 * - Moonlight: faces turned toward the moon (`moon.ts`) get a cool, pale lift.
 * - Firelight: stone within about 12 m of a brazier gets a warm glow that
 *   flickers with the flames. When the brazier is frozen (`brazierFrozen`,
 *   the Phase 14 puzzle) that light turns icy blue instead.
 *
 * No new draw calls, textures or lights; a few lines per vertex.
 */

import type { Material } from '@iwsdk/core';
import { BRAZIER_SPOTS, brazierFrozen, flameTime } from './braziers.js';
import { MOON_DIR } from './moon.js';
import { stoneMaterial } from './palette.js';

/** Strengths. Moon is a lift on the albedo; fire reaches `reach` m. */
const LIGHT = {
  moon: [0.2, 0.25, 0.34],
  fire: [1.0, 0.42, 0.13],
  fireStrength: 3.2,
  frost: [0.3, 0.68, 1.0],
  frostStrength: 2.0,
  reach: 12,
  /** Distance (m) where the firelight has dropped to half. */
  half: 3.6,
} as const;

const v3 = (a: readonly number[]) => `vec3(${a.map((n) => n.toFixed(4)).join(', ')})`;
const spot = (i: number) => `vec3(${BRAZIER_SPOTS[i].x.toFixed(4)}, 1.7, ${BRAZIER_SPOTS[i].z.toFixed(4)})`;

/**
 * Give `material` the moon and brazier light. `afterBegin` is optional GLSL run
 * right after `transformed` exists (round 5's banners sway with it).
 */
export function addArenaLight(material: Material, key: string, afterBegin = ''): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFlame = flameTime;
    shader.uniforms.uFrozen = brazierFrozen;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
      uniform float uFlame;
      uniform vec4 uFrozen;
      varying vec3 vStoneLight;
      vec3 brazierLight(vec3 wp, vec3 wn, vec3 s, float frozen, float seed) {
        vec3 to = s - wp;
        float d = length(to);
        float fall = smoothstep(${LIGHT.reach.toFixed(1)}, ${(LIGHT.reach * 0.45).toFixed(2)}, d) / (1.0 + pow(d / ${LIGHT.half.toFixed(2)}, 2.0));
        float facing = 0.25 + 0.75 * max(dot(wn, to / max(d, 0.001)), 0.0);
        float flick = 0.82 + 0.1 * sin(uFlame * 9.1 + seed) + 0.08 * sin(uFlame * 14.7 + seed * 2.3);
        return fall * facing * (mix(${v3(LIGHT.fire)} * ${LIGHT.fireStrength.toFixed(2)} * flick, ${v3(LIGHT.frost)} * ${LIGHT.frostStrength.toFixed(2)}, frozen));
      }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${afterBegin}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      {
        vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
        vStoneLight = ${v3(LIGHT.moon)} * max(dot(wn, ${v3(MOON_DIR)}), 0.0);
        vStoneLight += brazierLight(wp, wn, ${spot(0)}, uFrozen.x, 0.0);
        vStoneLight += brazierLight(wp, wn, ${spot(1)}, uFrozen.y, 1.7);
        vStoneLight += brazierLight(wp, wn, ${spot(2)}, uFrozen.z, 3.1);
        vStoneLight += brazierLight(wp, wn, ${spot(3)}, uFrozen.w, 4.6);
      }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n      varying vec3 vStoneLight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance += vStoneLight * diffuseColor.rgb;');
  };
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
}

addArenaLight(stoneMaterial, 'stone-light-v1');
