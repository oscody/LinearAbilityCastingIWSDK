/**
 * The pillar ring: plain pillars (some broken: shorter and leaning), a square
 * post either side of each gate, and low rubble boxes. Positions come from
 * `arenaLayout()`; this file only turns them into geometry.
 */

import { BoxGeometry, CylinderGeometry, Matrix4 } from '@iwsdk/core';
import { BLOCKER_HEIGHT, PILLAR, type ArenaLayout } from './layout.js';
import { stoneMaterial } from './palette.js';
import { Batch, composeMatrix } from './util.js';

const UNIT_BOX = new BoxGeometry(1, 1, 1);

/** A unit-height pillar shaft with its base at y = 0. */
const SHAFT = new CylinderGeometry(PILLAR.radius, PILLAR.radius * 1.08, 1, PILLAR.segments);
SHAFT.translate(0, 0.5, 0);

export function addPillars(batch: Batch, layout: ArenaLayout): void {
  const plinth = PILLAR.radius * PILLAR.plinthScale;
  for (const p of layout.pillars) {
    batch.put(UNIT_BOX, stoneMaterial, [p.x, PILLAR.plinthHeight / 2, p.z], [0, p.yaw, 0], [
      plinth,
      PILLAR.plinthHeight,
      plinth,
    ]);
    // Shaft stands on the plinth and leans from its foot.
    batch.put(SHAFT, stoneMaterial, [p.x, PILLAR.plinthHeight, p.z], [p.tiltX, p.yaw, p.tiltZ], [1, p.height, 1]);
  }
  for (const g of layout.gateposts) {
    batch.put(UNIT_BOX, stoneMaterial, [g.x, g.size[1] / 2, g.z], [0, g.yaw, 0], g.size);
  }
  for (const r of layout.rubble) {
    batch.put(UNIT_BOX, stoneMaterial, [r.x, r.size[1] / 2, r.z], [0, r.yaw, 0], r.size);
  }
}

/**
 * Invisible blockers for the collider: one upright box per pillar and post, so
 * the locomotor's capsule can't walk through them. Rubble is left out: it is
 * low enough to step over, and catching on it would feel like a bug.
 */
export function pillarBlockers(layout: ArenaLayout): Matrix4[] {
  const out: Matrix4[] = [];
  const plinth = PILLAR.radius * PILLAR.plinthScale;
  for (const p of layout.pillars) {
    const h = Math.min(BLOCKER_HEIGHT, p.height + PILLAR.plinthHeight);
    out.push(composeMatrix([p.x, h / 2, p.z], [0, p.yaw, 0], [plinth, h, plinth]));
  }
  for (const g of layout.gateposts) {
    out.push(composeMatrix([g.x, BLOCKER_HEIGHT / 2, g.z], [0, g.yaw, 0], [g.size[0], BLOCKER_HEIGHT, g.size[2]]));
  }
  return out;
}
