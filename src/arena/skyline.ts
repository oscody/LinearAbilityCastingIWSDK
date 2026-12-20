/**
 * Phase 15 round 6: a skyline of broken towers outside the walls.
 *
 * Eight octagonal towers 45-60 m out, 14-24 m tall, with jagged broken tops,
 * a ledge band, and a few slit windows glowing faint ice-blue. Four stand just
 * off the line of each gate, so a tower is framed in every gateway; four sit
 * between. Out of reach (no collider, no obstacles). Stone and glow, merged
 * into the arena's batch, so no new draw calls; the moonlight from
 * `stoneLight.ts` picks out their sides against the horizon glow.
 */

import { CylinderGeometry, PlaneGeometry } from '@iwsdk/core';
import { ARENA_SEED, compassToXZ, STONE_AO } from './layout.js';
import { glowMaterial, stoneMaterial } from './palette.js';
import { STONE_TILE_METRES } from './textures.js';
import { Batch, type BatchStyle, makeRandom } from './util.js';

const STONE: BatchStyle = { uv: 'box', uvMetres: STONE_TILE_METRES * 2, ao: STONE_AO };
const WINDOW: readonly [number, number, number] = [0.09, 0.3, 0.42];

/** Compass angle (deg), distance (m). The first four sit just off the gates. */
export const TOWERS = [
  [9, 52], [98, 56], [187, 50], [263, 58],
  [44, 47], [136, 60], [221, 45], [312, 54],
] as const;
const SIZE = { minH: 14, maxH: 24, minR: 1.8, maxR: 2.8, jagged: 2.2, sides: 8 } as const;

/** A tower's shaft with its top ring of vertices dropped by seeded amounts. */
function brokenShaft(r: number, h: number, rand: () => number): CylinderGeometry {
  const g = new CylinderGeometry(r * 0.9, r, h, SIZE.sides, 3, false);
  g.translate(0, h / 2, 0);
  const pos = g.getAttribute('position');
  const drops = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < h - 1e-3) continue;
    const key = `${Math.round(pos.getX(i) * 100)},${Math.round(pos.getZ(i) * 100)}`;
    if (!drops.has(key)) drops.set(key, rand() * SIZE.jagged);
    pos.setY(i, h - drops.get(key)!);
  }
  return g;
}

export function addSkyline(batch: Batch, seed = ARENA_SEED): void {
  const rand = makeRandom(seed + 2020);
  const slit = new PlaneGeometry(0.35, 1.1);
  for (const [deg, dist] of TOWERS) {
    const a = (deg * Math.PI) / 180;
    const [x, z] = compassToXZ(a, dist);
    const h = SIZE.minH + rand() * (SIZE.maxH - SIZE.minH);
    const r = SIZE.minR + rand() * (SIZE.maxR - SIZE.minR);
    const yaw = rand() * Math.PI;
    batch.put(brokenShaft(r, h, rand), stoneMaterial, [x, 0, z], [0, yaw, 0], 1, STONE);
    // Ledge band at about 60% up, and a wider footing.
    batch.put(new CylinderGeometry(r * 1.06, r * 1.06, 0.5, SIZE.sides), stoneMaterial, [x, h * 0.6, z], [0, yaw, 0], 1, STONE);
    batch.put(new CylinderGeometry(r * 1.15, r * 1.25, 1.6, SIZE.sides), stoneMaterial, [x, 0.8, z], [0, yaw, 0], 1, STONE);
    // Slit windows on the side facing the arena; some towers have none lit.
    const toCentre = Math.atan2(-x, -z);
    const lit = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < lit; k++) {
      const y = h * (0.3 + 0.18 * k) + rand() * 0.8;
      const turn = toCentre + (rand() - 0.5) * 0.9;
      const wx = x + Math.sin(turn) * (r * 0.93 + 0.02);
      const wz = z + Math.cos(turn) * (r * 0.93 + 0.02);
      batch.put(slit, glowMaterial, [wx, y, wz], [0, turn, 0], 1, { color: WINDOW });
    }
  }
}
