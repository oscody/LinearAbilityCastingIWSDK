/**
 * Phase 12 (devlog/Phase_12_Enemies/Plan.md, pass E0): the bodies of the new
 * enemies, built in code from boxes, cylinders and spheres (owner rule: no
 * model files). Low-poly and flat-shaded like the imps.
 *
 * Each kind is two merged geometries, so a whole crowd of one kind draws in
 * two calls (instanced):
 *  - `body`: the solid part, tinted per instance (hit flash, held, slowed);
 *  - `glow`: eyes, cracks and seams, drawn unlit and bright.
 * Every body stands on y = 0 and faces +Z (the imps' forward, (sin h, cos h)).
 * Deterministic: no Math.random().
 */
import { BoxGeometry, type BufferGeometry, CylinderGeometry, type Matrix4, SphereGeometry } from '@iwsdk/core';
import { composeMatrix, mergeIndexed } from '../arena/util.js';

export type EnemyKind = 'bruiser' | 'stalker' | 'boss';

export interface EnemyBody {
  body: BufferGeometry;
  glow: BufferGeometry;
  /** Colours: the body's base, and the glow. */
  bodyColor: string;
  glowColor: string;
  /** Standing height and body radius, metres (for hits, blocking, health bars). */
  height: number;
  radius: number;
}

type V3 = [number, number, number];
type Part = { geometry: BufferGeometry; matrix: Matrix4 };

const box = (w: number, h: number, d: number, pos: V3, rot: V3 = [0, 0, 0]): Part =>
  ({ geometry: new BoxGeometry(w, h, d), matrix: composeMatrix(pos, rot) });
/** A cylinder (or cone, when `top` is 0) with `sides` faces. */
const cyl = (top: number, bottom: number, h: number, sides: number, pos: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): Part =>
  ({ geometry: new CylinderGeometry(Math.max(top, 0.001), bottom, h, sides), matrix: composeMatrix(pos, rot, scale) });
const ball = (r: number, pos: V3, scale: V3 = [1, 1, 1], w = 7, h = 5): Part =>
  ({ geometry: new SphereGeometry(r, w, h), matrix: composeMatrix(pos, [0, 0, 0], scale) });
/** The same part on both sides (x and -x). */
const pair = (make: (side: number) => Part): Part[] => [make(1), make(-1)];

function merge(parts: Part[]): BufferGeometry {
  const g = mergeIndexed(parts);
  for (const p of parts) p.geometry.dispose();
  g.computeBoundingSphere();
  return g;
}

/**
 * Bruiser ("Stonebound"): a 2.2 m stone brute, wider than tall at the
 * shoulders, small head sunk between them, arms to its knees ending in
 * block fists. A glowing orange crack down the chest, ember eyes.
 */
function bruiser(): EnemyBody {
  const body: Part[] = [
    ...pair((s) => box(0.34, 0.62, 0.38, [s * 0.26, 0.31, 0])), // legs
    cyl(0.62, 0.42, 0.95, 6, [0, 1.12, 0], [0, Math.PI / 6, 0], [1, 1, 0.72]), // torso, wide at the top
    box(1.25, 0.34, 0.62, [0, 1.52, -0.02]), // shoulder slab
    box(0.36, 0.3, 0.34, [0, 1.75, 0.12]), // head, sunk and forward
    ...pair((s) => box(0.3, 0.86, 0.32, [s * 0.66, 1.08, 0.04], [0.12, 0, s * 0.08])), // arms
    ...pair((s) => box(0.44, 0.4, 0.44, [s * 0.72, 0.55, 0.1])), // fists
    ...pair((s) => box(0.36, 0.16, 0.4, [s * 0.38, 1.74, -0.04], [0, 0, s * -0.3])), // shoulder rocks
  ];
  const glow: Part[] = [
    box(0.09, 0.55, 0.08, [0.03, 1.18, 0.41], [0, 0, 0.18]), // chest crack
    box(0.07, 0.26, 0.08, [-0.08, 0.95, 0.37], [0, 0, -0.5]),
    ...pair((s) => box(0.08, 0.05, 0.04, [s * 0.09, 1.78, 0.3])), // eyes
  ];
  return { body: merge(body), glow: merge(glow), bodyColor: '#6f6a64', glowColor: '#ff8a2a', height: 2.2, radius: 0.65 };
}

/**
 * Stalker ("Shadow"): a thin 1.6 m shadow, hunched forward, long arms with
 * claws reaching ahead, a narrow pointed head. Purple eyes and claw tips.
 */
function stalker(): EnemyBody {
  const lean = 0.45;
  const body: Part[] = [
    ...pair((s) => cyl(0.08, 0.05, 0.7, 5, [s * 0.13, 0.35, -0.05], [0, 0, s * 0.06])), // legs
    cyl(0.17, 0.1, 0.72, 6, [0, 0.98, 0.12], [lean, 0, 0], [1.25, 1, 0.8]), // torso leaning forward
    ball(0.15, [0, 1.38, 0.34], [0.8, 0.9, 1.5], 6, 4), // narrow, long head
    cyl(0.001, 0.07, 0.22, 4, [0, 1.52, 0.25], [-0.5, 0, 0]), // a spine of a crest
    ...pair((s) => cyl(0.05, 0.035, 0.75, 5, [s * 0.24, 1.0, 0.35], [1.05, 0, s * 0.18])), // arms reaching ahead
  ];
  const glow: Part[] = [
    ...pair((s) => ball(0.035, [s * 0.065, 1.4, 0.53], [1.4, 0.7, 1], 5, 3)), // eyes
    ...pair((s) => cyl(0.001, 0.03, 0.2, 4, [s * 0.27, 0.78, 0.72], [1.5, 0, 0])), // claws
    ...pair((s) => cyl(0.001, 0.03, 0.18, 4, [s * 0.21, 0.8, 0.72], [1.5, 0, 0])),
  ];
  return { body: merge(body), glow: merge(glow), bodyColor: '#241a33', glowColor: '#c04dff', height: 1.6, radius: 0.35 };
}

/**
 * Boss ("Obsidian Warden"): a 3.6 m obsidian giant. Thick legs, a broad
 * eight-sided chest, spiked shoulders, a horned crown, massive fists.
 * Purple seams across the chest, eyes and a crown core.
 */
function boss(): EnemyBody {
  const body: Part[] = [
    ...pair((s) => cyl(0.24, 0.3, 1.15, 6, [s * 0.36, 0.58, 0])), // legs
    box(0.95, 0.3, 0.6, [0, 1.25, 0]), // hips
    cyl(0.95, 0.6, 1.25, 8, [0, 2.0, 0], [0, Math.PI / 8, 0], [1, 1, 0.68]), // chest
    box(2.0, 0.42, 0.85, [0, 2.65, -0.02]), // shoulder mass
    ...pair((s) => cyl(0.001, 0.2, 0.6, 5, [s * 0.88, 3.05, -0.05], [0, 0, s * -0.35])), // shoulder spikes
    box(0.5, 0.48, 0.48, [0, 3.07, 0.1]), // head
    ...pair((s) => cyl(0.001, 0.08, 0.42, 4, [s * 0.2, 3.45, 0.06], [0, 0, s * -0.25])), // crown horns
    ...pair((s) => box(0.42, 1.25, 0.45, [s * 1.12, 1.95, 0.05], [0.1, 0, s * 0.06])), // arms
    ...pair((s) => box(0.62, 0.55, 0.62, [s * 1.18, 1.12, 0.12])), // fists
  ];
  const glow: Part[] = [
    box(0.07, 1.0, 0.1, [0, 2.0, 0.56]), // seams: down the chest
    box(1.0, 0.07, 0.1, [0, 2.3, 0.6]), // and across
    ...pair((s) => box(0.06, 0.55, 0.1, [s * 0.32, 1.85, 0.53], [0, 0, s * 0.4])),
    ...pair((s) => box(0.11, 0.06, 0.04, [s * 0.12, 3.12, 0.35])), // eyes
    ball(0.07, [0, 3.38, 0.25], [1, 1, 0.6], 6, 4), // crown core
  ];
  return { body: merge(body), glow: merge(glow), bodyColor: '#1c1922', glowColor: '#d44dff', height: 3.6, radius: 1.1 };
}

/** Build one kind's geometry (call once; the caller owns and disposes it). */
export function makeEnemyBody(kind: EnemyKind): EnemyBody {
  return kind === 'bruiser' ? bruiser() : kind === 'stalker' ? stalker() : boss();
}
