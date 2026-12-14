/**
 * Phase 15 round 3: low ruined platforms (`RUIN` in layout.ts), the first
 * "places to play". Each is a stone block with an overhanging top slab, a
 * half-height step on the centre side, a broken column stub on one corner,
 * two fallen chunks at its foot, and a faint rune border on top so it reads
 * as somewhere to stand. All stone/glow, merged into the arena's batch: no new
 * draw calls. `ruinBlockers` gives the collider boxes (walkable tops).
 */

import { BoxGeometry, CylinderGeometry, Matrix4 } from '@iwsdk/core';
import { RUIN, STONE_AO, type ArenaLayout, type RuinSpec } from './layout.js';
import { glowMaterial, stoneMaterial } from './palette.js';
import { STONE_TILE_METRES } from './textures.js';
import { Batch, type BatchStyle, composeMatrix } from './util.js';

const UNIT_BOX = new BoxGeometry(1, 1, 1);
const STONE: BatchStyle = { uv: 'box', uvMetres: STONE_TILE_METRES, ao: STONE_AO };
/** A dim version of the pillars' rune blue. */
const RUNE: readonly [number, number, number] = [0.1, 0.32, 0.45];
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** Fallen chunks at the foot, in the platform's frame: [x, z, size, height, turn]. */
const CHUNKS = [[1.95, 0.7, 0.55, 0.3, 0.4], [-1.3, 1.95, 0.4, 0.22, 1.1]] as const;

/** World position of a point (lx, y, lz) in a ruin's own frame. */
function at(r: RuinSpec, lx: number, y: number, lz: number): [number, number, number] {
  const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  return [r.x + lx * c + lz * s, y, r.z - lx * s + lz * c];
}

function stubSpot(r: RuinSpec): [number, number] {
  const [sx, sz] = CORNERS[r.stubCorner];
  const inset = RUIN.size / 2 - 0.5;
  return [sx * inset, sz * inset];
}

export function addRuins(batch: Batch, layout: ArenaLayout): void {
  const half = RUIN.size / 2;
  const body = RUIN.height - RUIN.capThickness;
  for (const r of layout.ruins) {
    const rot: [number, number, number] = [0, r.yaw, 0];
    batch.put(UNIT_BOX, stoneMaterial, at(r, 0, body / 2, 0), rot, [RUIN.size - 0.3, body, RUIN.size - 0.3], STONE);
    batch.put(UNIT_BOX, stoneMaterial, at(r, 0, body + RUIN.capThickness / 2, 0), rot, [RUIN.size, RUIN.capThickness, RUIN.size], STONE);
    const [sw, sh, sd] = RUIN.step;
    batch.put(UNIT_BOX, stoneMaterial, at(r, 0, sh / 2, -(half + sd / 2)), rot, [sw, sh, sd], STONE);
    const [cx, cz] = stubSpot(r);
    const stub = new CylinderGeometry(RUIN.stubRadius * 0.9, RUIN.stubRadius, r.stubHeight, 8);
    batch.put(stub, stoneMaterial, at(r, cx, RUIN.height + r.stubHeight / 2, cz), [0.06, r.yaw, -0.05], 1, STONE);
    for (const [lx, lz, size, h, turn] of CHUNKS) {
      batch.put(UNIT_BOX, stoneMaterial, at(r, lx, h / 2, lz), [0, r.yaw + turn, 0.08], [size, h, size * 0.8], STONE);
    }
    // Rune border on top, 0.35 m in from the edge.
    const b = half - 0.35, t = 0.05, y = RUIN.height + 0.006;
    for (const [lx, lz, w, d] of [[0, b, 2 * b, t], [0, -b, 2 * b, t], [b, 0, t, 2 * b], [-b, 0, t, 2 * b]] as const) {
      batch.put(UNIT_BOX, glowMaterial, at(r, lx, y, lz), rot, [w, 0.012, d], { color: RUNE });
    }
  }
}

/** Collider boxes: the platform (top at `RUIN.height`), the step, the stub. */
export function ruinBlockers(layout: ArenaLayout): Matrix4[] {
  const out: Matrix4[] = [];
  for (const r of layout.ruins) {
    const rot: [number, number, number] = [0, r.yaw, 0];
    out.push(composeMatrix(at(r, 0, RUIN.height / 2, 0), rot, [RUIN.size, RUIN.height, RUIN.size]));
    const [sw, sh, sd] = RUIN.step;
    out.push(composeMatrix(at(r, 0, sh / 2, -(RUIN.size / 2 + sd / 2)), rot, [sw, sh, sd]));
    const [cx, cz] = stubSpot(r);
    const d = RUIN.stubRadius * 2;
    out.push(composeMatrix(at(r, cx, RUIN.height + r.stubHeight / 2, cz), rot, [d, r.stubHeight, d]));
  }
  return out;
}
