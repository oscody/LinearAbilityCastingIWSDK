/**
 * Phase 8: fire braziers between the gates. No real light (each PointLight
 * would light every floor pixel): the warmth is a soft additive disc on the
 * floor, and the flame is 3 crossed quads shaped and coloured in a shader.
 *
 * Stands go in the dark batch, coals in the glow batch; the flames and the
 * floor glow are one mesh each for all braziers.
 */

import {
  AdditiveBlending,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
  type BufferGeometry,
  Vector4,
} from '@iwsdk/core';
import { BRAZIER, BLOCKER_HEIGHT, compassToXZ, type ArenaLayout } from './layout.js';
import { darkMaterial, GLOW, glowMaterial } from './palette.js';
import { Batch, composeMatrix, mergeIndexed } from './util.js';

/** Stand proportions, as fractions of `BRAZIER.height` / `BRAZIER.bowlRadius`. */
const STAND = { legs: 3, legRadius: 0.06, legSpread: 0.5, legLean: 0.22, bowlDepth: 0.25, bowlFoot: 0.5, rim: 0.08 } as const;
/** Flame quads: width and height (m), and how many crossed per brazier. */
const FLAME = { width: 1.1, height: 1.7, quads: 3, sink: 0.1 } as const;

export function addBraziers(batch: Batch, layout: ArenaLayout): void {
  const H = BRAZIER.height;
  const R = BRAZIER.bowlRadius;
  const ao = { depth: H, min: 0.7 };
  for (const b of layout.braziers) {
    for (let k = 0; k < STAND.legs; k++) {
      const a = (k / STAND.legs) * Math.PI * 2;
      const leg = new CylinderGeometry(STAND.legRadius * 0.7, STAND.legRadius, H * 0.85, 5);
      leg.translate(0, (H * 0.85) / 2, 0);
      const m = composeMatrix(
        [b.x + Math.sin(a) * R * STAND.legSpread, 0, b.z + Math.cos(a) * R * STAND.legSpread],
        [Math.cos(a) * STAND.legLean, 0, -Math.sin(a) * STAND.legLean],
      );
      batch.add(leg, darkMaterial, m, { ao });
    }
    const bowlH = H * STAND.bowlDepth;
    const bowl = new CylinderGeometry(R, R * STAND.bowlFoot, bowlH, 10, 1, true);
    bowl.translate(0, H - bowlH / 2, 0);
    batch.add(bowl, darkMaterial, composeMatrix([b.x, 0, b.z]), { ao });
    const rim = new TorusGeometry(R, STAND.rim * R, 4, 10);
    rim.rotateX(Math.PI / 2);
    batch.add(rim, darkMaterial, composeMatrix([b.x, H, b.z]), { ao });
    const coals = new CircleGeometry(R * 0.92, 10);
    coals.rotateX(-Math.PI / 2);
    batch.add(coals, glowMaterial, composeMatrix([b.x, H - bowlH * 0.3, b.z]), { color: GLOW.coals });
  }
}

/**
 * The flames' clock. Shared by reference with the material, so the scene's
 * clone of the arena sees it too; `StageSystem` advances it each frame.
 * (An `onBeforeRender` hook would be lost: the scene asset is cloned, and
 * `Object3D.clone` doesn't copy callbacks.)
 */
export const flameTime = { value: 0 };

/**
 * Phase 14 puzzle 1 (freeze the braziers): how frozen each brazier is, 0 =
 * burning .. 1 = frozen, in `BRAZIER.angles` order. Shared by reference like
 * `flameTime`; `AltarSystem` writes it. The flame and floor-glow shaders find
 * which brazier a vertex belongs to by its world position, so the merged
 * meshes stay one draw call each.
 */
export const brazierFrozen = { value: new Vector4(0, 0, 0, 0) };

/** The braziers' (x, z), in `BRAZIER.angles` order (same as `arenaLayout().braziers`). */
export const BRAZIER_SPOTS: ReadonlyArray<{ x: number; z: number }> = BRAZIER.angles.map((deg) => {
  const [x, z] = compassToXZ((deg * Math.PI) / 180, BRAZIER.radius);
  return { x, z };
});

/** GLSL: `vFrozen` = this vertex's brazier's frozen amount (nearest brazier). */
const glslSpot = (i: number) => `vec2(${BRAZIER_SPOTS[i].x.toFixed(4)}, ${BRAZIER_SPOTS[i].z.toFixed(4)})`;
const FROZEN_VERTEX = /* glsl */ `
      {
        vec2 q = world.xz;
        float d0 = distance(q, ${glslSpot(0)}), d1 = distance(q, ${glslSpot(1)});
        float d2 = distance(q, ${glslSpot(2)}), d3 = distance(q, ${glslSpot(3)});
        vFrozen = uFrozen.x; float best = d0;
        if (d1 < best) { best = d1; vFrozen = uFrozen.y; }
        if (d2 < best) { best = d2; vFrozen = uFrozen.z; }
        if (d3 < best) { vFrozen = uFrozen.w; }
      }`;

const flameMaterial = new ShaderMaterial({
  name: 'arena-flame',
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
  uniforms: { uTime: flameTime, uFrozen: brazierFrozen },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying float vSeed;
    varying float vFrozen;
    uniform vec4 uFrozen;
    void main() {
      vUv = uv;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vSeed = world.x * 0.37 + world.z * 0.61;
      ${FROZEN_VERTEX}
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    varying float vSeed;
    varying float vFrozen;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv;
      float t = uTime * 2.0 + vSeed;
      float w = noise(vec2(p.x * 4.0 + vSeed, p.y * 3.0 - t)) * 0.35 + noise(vec2(p.x * 9.0, p.y * 6.0 - t * 1.7)) * 0.2;
      float shape = (1.0 - p.y) * (1.0 - p.y) * 0.9 - abs(p.x - 0.5) * (1.6 + p.y * 1.4) + w * 0.55 - 0.08;
      float a = smoothstep(0.0, 0.25, shape) * (1.0 - vFrozen);
      if (a < 0.01) discard;
      vec3 c = mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.8, 0.35), smoothstep(0.15, 0.6, shape));
      gl_FragColor = vec4(c * a * 1.2, a);
    }`,
});

const floorGlowMaterial = new ShaderMaterial({
  name: 'arena-brazier-glow',
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uFrozen: brazierFrozen },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying float vFrozen;
    uniform vec4 uFrozen;
    void main() {
      vUv = uv;
      vec4 world = modelMatrix * vec4(position, 1.0);
      ${FROZEN_VERTEX}
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    varying float vFrozen;
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      float a = pow(max(0.0, 1.0 - d), 2.2);
      // Phase 14: a frozen brazier's warm glow turns into a faint icy one.
      vec3 c = mix(vec3(1.0, 0.42, 0.12) * 0.55, vec3(0.45, 0.75, 1.0) * 0.22, vFrozen);
      gl_FragColor = vec4(c * a, 1.0);
    }`,
});

/** Flames for every brazier, one mesh; the shader animates from `uTime`. */
export function buildFlames(layout: ArenaLayout): Mesh {
  const parts: Array<{ geometry: BufferGeometry; matrix: Matrix4 }> = [];
  const quad = new PlaneGeometry(FLAME.width, FLAME.height);
  quad.translate(0, FLAME.height / 2, 0);
  for (const b of layout.braziers) {
    for (let k = 0; k < FLAME.quads; k++) {
      parts.push({ geometry: quad, matrix: composeMatrix([b.x, BRAZIER.height - FLAME.sink, b.z], [0, (k * Math.PI) / FLAME.quads, 0]) });
    }
  }
  const mesh = new Mesh(mergeIndexed(parts), flameMaterial);
  mesh.name = 'Arena flames';
  mesh.renderOrder = 2;
  return mesh;
}

/** The warm glow on the floor round every brazier, one mesh. */
export function buildBrazierGlow(layout: ArenaLayout): Mesh {
  const disc = new CircleGeometry(BRAZIER.glowRadius, 32);
  disc.rotateX(-Math.PI / 2);
  const lift = 0.015; // just above the paving, under the spell decals
  const parts = layout.braziers.map((b) => ({ geometry: disc, matrix: composeMatrix([b.x, lift, b.z]) }));
  const mesh = new Mesh(mergeIndexed(parts), floorGlowMaterial);
  mesh.name = 'Arena brazier glow';
  mesh.renderOrder = 1;
  return mesh;
}

/** Blockers so the player walks round the braziers. */
export function brazierBlockers(layout: ArenaLayout): Matrix4[] {
  const w = BRAZIER.footprint * 2;
  return layout.braziers.map((b) => composeMatrix([b.x, BLOCKER_HEIGHT / 2, b.z], [0, 0, 0], [w, BLOCKER_HEIGHT, w]));
}
