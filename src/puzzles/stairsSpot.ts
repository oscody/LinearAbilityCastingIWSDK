/**
 * Phase 14 puzzle 2, "climb the broken pillar" (devlog/Phase_14_EarnPower/
 * concept/ice-puzzles/02-2-stairs.png): where it happens. The arena has one
 * broken cover pillar (seeded layout); its shaft top is too high to jump to
 * from the floor. The frost mark, and so the ice step, sits at its foot on
 * the side toward the centre, just clear of the plinth; the ice core floats
 * over the shaft top.
 */
import { arenaLayout, COVER, PILLAR, PILLAR_PARTS, type PillarSpec } from '../arena/layout.js';
import { brokenTopY } from '../arena/pillars.js';
import { ICE_STEP } from './iceStep.js';

/** Gap (m) between the step's foot and the plinth's edge. */
const FOOT_GAP = 0.1;

/** The one broken cover pillar (the layout is seeded, so it is always the same). */
export function brokenPillar(seed?: number): PillarSpec {
  const p = arenaLayout(seed).cover.find((c) => c.broken);
  if (!p) throw new Error('puzzle 2 needs a broken cover pillar in the arena layout');
  return p;
}

/** How far the (turned) square plinth reaches from its centre along (ux, uz). */
function plinthReach(p: PillarSpec, ux: number, uz: number): number {
  const half = (PILLAR.radius * PILLAR.plinthScale * COVER.scale) / 2;
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  // The plinth's own axes on the floor (composeMatrix turns by yaw about +Y).
  return half * (Math.abs(ux * c - uz * s) + Math.abs(ux * s + uz * c));
}

export function stairsSpot(seed?: number) {
  const p = brokenPillar(seed);
  const len = Math.hypot(p.x, p.z);
  const ux = -p.x / len, uz = -p.z / len; // toward the centre
  const reach = plinthReach(p, ux, uz);
  const along = reach + ICE_STEP.topRadius * 1.15 + FOOT_GAP;
  const shaftRadius = PILLAR.radius * COVER.scale * PILLAR_PARTS.shaftTop;
  return {
    pillar: { x: p.x, z: p.z, top: brokenTopY(p), shaftRadius },
    step: { x: p.x + ux * along, z: p.z + uz * along },
    /** Across the gap, from the step's top edge to the shaft's edge (m). */
    gap: along - ICE_STEP.topRadius - shaftRadius,
  };
}

/** Where puzzle 2 is in this game. */
export const STAIRS = stairsSpot();
