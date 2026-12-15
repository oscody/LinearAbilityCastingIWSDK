/**
 * Phase 14 puzzle 2, "climb the broken pillar" (devlog/Phase_14_EarnPower/
 * concept/ice-puzzles/02-2-stairs.png): where it happens. The inner ring of
 * cover pillars is all broken at the same height (`COVER.climbRing`); a shaft
 * top is too high to jump to from the floor. The frost mark, and so the ice
 * step, sits at a pillar's foot on the side toward the centre, just clear of
 * the plinth; the ice core floats over the shaft top.
 *
 * Owner 2026-12-14 ("puzzle 2 was at the same location"): the core moves to
 * another of those pillars each wave (`STAIRS.move`), so `STAIRS` is the
 * spot in use now and changes in place.
 */
import { arenaLayout, COVER, PILLAR, PILLAR_PARTS, type PillarSpec } from '../arena/layout.js';
import { brokenTopY } from '../arena/pillars.js';
import { ICE_STEP } from './iceStep.js';

/** Gap (m) between the step's foot and the plinth's edge. */
const FOOT_GAP = 0.1;
/** Centre to centre (m) of a tall pillar's low and high steps: their marks don't overlap. */
const STEP_SPACING = 1.8;

/** The pillars puzzle 2 can use: the climb ring's (all broken, same height). */
export function climbPillars(seed?: number): PillarSpec[] {
  // The layout lists cover ring by ring: skip the rings before the climb ring.
  let start = 0;
  for (let i = 0; i < COVER.climbRing; i++) start += COVER.rings[i].angles.length;
  const ps = arenaLayout(seed).cover.slice(start, start + COVER.rings[COVER.climbRing].angles.length);
  if (!ps.length || ps.some((p) => !p.broken)) throw new Error('puzzle 2 needs the climb ring of broken cover pillars');
  return ps;
}

/** The first climb pillar (puzzle 2's spot before Phase 14's moving core). */
export function brokenPillar(seed?: number): PillarSpec {
  return climbPillars(seed)[0];
}

/** How far the (turned) square plinth reaches from its centre along (ux, uz). */
function plinthReach(p: PillarSpec, ux: number, uz: number): number {
  const half = (PILLAR.radius * PILLAR.plinthScale * COVER.scale) / 2;
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  // The plinth's own axes on the floor (composeMatrix turns by yaw about +Y).
  return half * (Math.abs(ux * c - uz * s) + Math.abs(ux * s + uz * c));
}

export type StairsSpot = ReturnType<typeof spotFor>;

export function stairsSpot(seed?: number) {
  return spotFor(brokenPillar(seed));
}

/** Every spot puzzle 2 can be at. */
export function stairsSpots(seed?: number) {
  return climbPillars(seed).map(spotFor);
}

function spotFor(p: PillarSpec) {
  const len = Math.hypot(p.x, p.z);
  const ux = -p.x / len, uz = -p.z / len; // toward the centre
  const reach = plinthReach(p, ux, uz);
  const along = reach + ICE_STEP.topRadius * 1.15 + FOOT_GAP;
  const shaftRadius = PILLAR.radius * COVER.scale * PILLAR_PARTS.shaftTop;
  const top = brokenTopY(p);
  // Owner 2026-12-15: a tall pillar is out of reach from the low step, so a
  // high step stands where the low one would, and the low one a pace further out.
  const tall = top - ICE_STEP.height > 1.2;
  const near = { x: p.x + ux * along, z: p.z + uz * along };
  const far = { x: p.x + ux * (along + STEP_SPACING), z: p.z + uz * (along + STEP_SPACING) };
  return {
    pillar: { x: p.x, z: p.z, top, shaftRadius },
    tall,
    /** Where the low step rises (`iceSteps[0]`). */
    step: tall ? far : near,
    /** Where the high step rises (`iceSteps[1]`), on a tall pillar only. */
    high: tall ? near : null,
    /** Across the gap, from the nearest step's top edge to the shaft's edge (m). */
    gap: along - ICE_STEP.topRadius - shaftRadius,
  };
}

const SPOTS = stairsSpots();

/**
 * Where puzzle 2 is now: one of `STAIRS.spots`. `pillar`, `step` and `gap`
 * are that spot's (the same objects, swapped by `move`); `moves` only goes up.
 */
export const STAIRS = {
  spots: SPOTS,
  /** Starts where the first broken pillar was (south-west), then moves each wave. */
  index: Math.max(0, SPOTS.findIndex((s) => s.pillar.x < 0 && s.pillar.z < 0)),
  moves: 0,
  get pillar() { return SPOTS[this.index].pillar; },
  get step() { return SPOTS[this.index].step; },
  get gap() { return SPOTS[this.index].gap; },
  get high() { return SPOTS[this.index].high; },
  /** Go to another spot than now (`r` in 0..1, e.g. Math.random()). */
  move(r: number): void {
    if (SPOTS.length < 2) return;
    const k = 1 + Math.min(SPOTS.length - 2, Math.floor(r * (SPOTS.length - 1)));
    this.index = (this.index + k) % SPOTS.length;
    this.moves++;
  },
};
