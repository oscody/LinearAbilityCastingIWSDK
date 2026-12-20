/**
 * The arena plan as numbers (devlog/Phase_7_Arena/Plan.md). Every builder, the
 * collider, and later the enemy spawner read from here, so scenery, walking and
 * gates always agree. Keep every radius here and nowhere else: the later 50 m
 * enlargement should be mostly a change to this file.
 *
 * Coordinates: +Y up, floor top at y = 0 (the aim plane, `src/aim/AimSystem.ts`).
 * Compass angles: 0 = north = -Z (the way the player faces at spawn),
 * PI/2 = east = +X. See `compassToXZ`.
 *
 * Deterministic: the same seed always gives the same arena, in both the editor
 * and the runtime realm (VR_BEST_PRACTICES 4.13).
 */

import { makeRandom, range } from './util.js';

/** Seed for everything random in the arena. Change it for a different arena. */
export const ARENA_SEED = 20261206;

// ---------------------------------------------------------------------------
// Radii (meters)
// ---------------------------------------------------------------------------

/** Flat, clear fighting floor. Thunder's range is 24 m. */
export const FLOOR_RADIUS = 24;

/** Centre platform, the spawn point. A low frustum so it can be walked onto. */
export const PLATFORM = {
  /** Radius of the flat top. */
  radius: 1.5,
  /** Height of the top above the floor; the player spawns standing here. */
  height: 0.3,
  /** Radius at the floor: wider than the top, so the edge is a ramp, not a step. */
  footRadius: 2.1,
  segments: 24,
} as const;

/** The ring of broken pillars and rubble that frames the fighting floor. */
export const PILLAR_RING = {
  /** Inner edge of the ring; nothing in it reaches inside this. */
  inner: 24,
  /** Outer edge of the ring. */
  outer: 28,
} as const;

/** The low cliff wall that closes the world. */
export const CLIFF = {
  /** Inner face of the wall. */
  radius: 32,
  /** Depth of each slab, outward from the inner face. */
  thickness: 3,
  minHeight: 2.6,
  maxHeight: 4.6,
  /** Slabs around the ring; they overlap a little so the wall reads as solid. */
  segments: 40,
  /** Max random lean (radians) of a slab, toward or away from the centre. */
  maxLean: 0.12,
} as const;

/**
 * Raised ground the player can stand on, as round frustums: a flat top of
 * `radius` at `height`, sloping down to the floor at `footRadius`. The visible
 * mesh and the collider use the same numbers. Add more spots here and
 * `groundHeightAt` follows.
 */
export const RAISED_GROUND: ReadonlyArray<{
  x: number;
  z: number;
  radius: number;
  footRadius: number;
  height: number;
}> = [{ x: 0, z: 0, radius: PLATFORM.radius, footRadius: PLATFORM.footRadius, height: PLATFORM.height }];

/**
 * Continuous floor under the scenery, including the spawn platform and ramp.
 * Floor markings and imps stay on this surface when they pass beside cover.
 */
export function floorHeightAt(x: number, z: number): number {
  let y = 0;
  for (const spot of RAISED_GROUND) {
    const r = Math.hypot(x - spot.x, z - spot.z);
    if (r >= spot.footRadius) continue;
    const h = r <= spot.radius
      ? spot.height
      : (spot.height * (spot.footRadius - r)) / (spot.footRadius - spot.radius);
    if (h > y) y = h;
  }
  return y;
}

/** Ground under everything: reaches the back of the cliffs, so nothing floats. */
export const GROUND_RADIUS = CLIFF.radius + CLIFF.thickness;

/**
 * Phase 8 makeover: the courtyard wall ring, just outside the pillar ring and
 * inside the cliffs. Gaps at the gates. Battlements on top, some broken.
 */
export const WALL = {
  radius: 29.5,
  thickness: 1.2,
  height: 2.6,
  /** Length of one wall segment along the ring. */
  segment: 2.4,
  ruinedChance: 0.18,
  ruinedMinHeight: 0.45,
  ruinedMaxHeight: 0.75,
  merlonWidth: 0.75,
  merlonMinHeight: 0.55,
  merlonMaxHeight: 0.9,
  merlonMissingChance: 0.22,
  buttressEvery: 4,
  /** Extra clearance either side of a gate corridor (the gateposts' width). */
  gateMargin: 1.2,
} as const;

/**
 * The paving runs up to the wall's inner face. Look only: the fight still aims
 * out to `FLOOR_RADIUS`.
 */
export const PAVED_RADIUS = WALL.radius - WALL.thickness / 2;

/** Soft light/dark patches on the paving (vertex colours), so the tile doesn't read as a grid. */
export const PAVING = {
  /**
   * Vertex rings across the paving (about 1.5 m apart) and segments round it.
   * Phase 15 round 4 tried 44 x 224 for finer wear (+15k triangles); its
   * Quest cost couldn't be told apart from the headset warming up, and the
   * wear reads well enough at this spacing, so it stays 20 x 128.
   */
  rings: 20,
  segments: 128,
  /** Size of the big and the small patches, metres. */
  patchSize: 7,
  detailSize: 3,
  /** Brightness range: base + spread x noise. */
  base: 0.72,
  spread: 0.5,
  /** Paving beyond the fight radius is a little darker. */
  beyondFight: 0.85,
  /** Darker band along the wall: its width (m) and how dark it gets at the wall. */
  wallBand: 2.5,
  wallDark: 0.8,
  /**
   * Phase 15 round 4 (vertex colour only, nothing per pixel):
   * - lanes: paths worn lighter along the four gate lanes, where enemies come in;
   * - moss: a green-grey tint in patches near the wall;
   * - scorch: a dark ring round each brazier.
   */
  laneHalfWidth: 2.2,
  laneLift: 0.38,
  laneFrom: 4,
  /** Metres over which a lane fades in after `laneFrom`. */
  laneFadeIn: 3,
  mossBand: 6,
  mossTint: [0.66, 0.86, 0.58] as const,
  scorchRadius: 3.4,
  scorchDark: 0.3,
  /** How sharply the scorch fades toward `scorchRadius` (a power). */
  scorchFalloff: 1.5,
} as const;

/** Thickness of the invisible collider's ground slab (VR_BEST_PRACTICES 5.5). */
export const COLLIDER_THICKNESS = 0.2;

/** Radial segments of the floor discs. */
export const FLOOR_SEGMENTS = 96;

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

/** Four gaps in the pillar ring: N, E, S, W. The enemy spawner reads these. */
export const GATES = [
  { name: 'N', angle: 0 },
  { name: 'E', angle: Math.PI / 2 },
  { name: 'S', angle: Math.PI },
  { name: 'W', angle: (3 * Math.PI) / 2 },
] as const;

/** Half the width of each gate's clear corridor. */
export const GATE_HALF_WIDTH = 3;

// ---------------------------------------------------------------------------
// Pillars and rubble
// ---------------------------------------------------------------------------

export const PILLAR = {
  /** Pillars between each pair of neighbouring gates (4 arcs, so 4x this). */
  perArc: 3,
  radius: 0.55,
  /** Radial segments; low, it is a graybox. */
  segments: 8,
  minHeight: 3.4,
  maxHeight: 4.8,
  /** Chance a pillar is broken: shorter and leaning. */
  brokenChance: 0.45,
  brokenMinHeight: 0.9,
  brokenMaxHeight: 2.4,
  /** Max lean of a broken pillar (radians). */
  maxTilt: 0.18,
  /** Square plinth under every pillar: width as a multiple of the radius, and height. */
  plinthScale: 2.8,
  plinthHeight: 0.3,
} as const;

/** Taller square posts on either side of each gate, so the gaps read as gates. */
export const GATEPOST = {
  halfSize: 0.6,
  height: 5.6,
  /** Extra clearance between the corridor edge and the post. */
  margin: 0.3,
} as const;

export const RUBBLE = {
  minPerPillar: 1,
  maxPerPillar: 3,
  /** Distance from the pillar centre. */
  minOffset: 1.0,
  maxOffset: 2.4,
  minSize: 0.3,
  maxSize: 0.9,
  minHeight: 0.15,
  maxHeight: 0.5,
} as const;

/**
 * Phase 8: pillars out on the fighting floor, as cover. Two rings, set off
 * the gate axes so they stay out of the gate lanes (tested).
 */
export const COVER = {
  rings: [
    { radius: 10, angles: [45, 135, 225, 315] },
    { radius: 17, angles: [22.5, 112.5, 202.5, 292.5] },
  ],
  /** Cover pillars are a little stouter than the ring's. */
  scale: 1.25,
  brokenChance: 0.35,
  /**
   * Phase 14 puzzle 2 (owner 2026-12-14: "puzzle 2 was at the same location"):
   * every pillar of this ring is broken at `climbHeight`, so the ice core can
   * move between them each wave. The short top at 2.4 m clears a jump from
   * the 0.3 m plinth even when the locomotor's rounded foot rides up an edge.
   *
   * Owner 2026-12-15 ("some pillars should be higher and take ... 2 ice
   * shards"): every other one is a metre taller (shaft top 3.4 m), out of
   * reach from one ice step; it needs a high step and a low one (stairsSpot).
   */
  climbRing: 0,
  climbHeight: 2.2,
  /** Per pillar of the climb ring, in `rings[climbRing].angles` order: true = tall. */
  climbTall: [false, true, false, true],
  tallExtra: 1.0,
} as const;

/** Phase 8: fire braziers on the floor between the gates (no real light). */
export const BRAZIER = {
  radius: 21,
  angles: [67.5, 157.5, 247.5, 337.5],
  height: 1.5,
  bowlRadius: 0.62,
  /** Warm glow disc on the floor round each one. */
  glowRadius: 3.6,
  /** Blocker for the collider. */
  footprint: 0.8,
} as const;

/**
 * Phase 14 (owner 2026-12-14): the ice altar, in the centre of the spawn
 * platform ("the altar should appear at the centre"). While sealed, only its
 * fire ring and four gems lie on the platform; when all four braziers are
 * frozen the stone rises out of the platform (`src/puzzles/AltarSystem.ts`).
 * Not in the walking collider: you spawn standing where it rises.
 */
export const ALTAR = {
  /** Height of the stone above the platform top: the crystal floats at ~1.35 m, chest height. */
  height: 0.6,
  /** Plinth half-width at the top and at the foot. */
  topHalf: 0.3,
  footHalf: 0.4,
  /** The crystal floats this far above the stone. */
  crystalLift: 0.45,
  /** The fire ring on the platform, and the gems round it (one toward each brazier). */
  ringRadius: 0.7,
  gemRadius: 0.95,
  /** Seconds for the stone to rise out of the platform (and sink back after a claim). */
  riseTime: 1.4,
} as const;

/** Phase 8: the glowing ring round the platform and the marks pointing at the gates. */
export const CENTRE_RING = {
  inner: 2.45,
  outer: 2.6,
  markRadius: 3.2,
  markLength: 0.9,
  markWidth: 0.12,
} as const;

/**
 * Phase 15 round 8: the rune circle round the platform (platform.ts
 * `addRuneCircle`). Each glyph is `strokes` straight strokes starting on a
 * `grid` x `grid` grid, each along one of `directions` directions.
 */
export const RUNE_CIRCLE = {
  ringRadius: 3.95, ringWidth: 0.05, glyphRadius: 3.35, glyphs: 16, size: 0.34, stroke: 0.035,
  strokes: 3, grid: 3, directions: 4, minLength: 0.45,
  glow: [0.05, 0.17, 0.24] as const,
} as const;

/** Phase 8: stone arches across the gates, resting on the gateposts. */
export const LINTEL = {
  height: 0.7,
  /** The gate (index in `GATES`) whose lintel has fallen. */
  fallenGate: 2,
  /** The fallen one lies in two pieces (fractions of the span), spread and turned. */
  fallenPieces: [0.55, 0.4],
  fallenSpread: 0.3,
  fallenTurn: 0.3,
  fallenRoll: 0.08,
} as const;

/** Phase 8: the parts of a pillar, bottom to top (metres, before `COVER.scale`). */
export const PILLAR_PARTS = {
  baseHeight: 0.35,
  baseTop: 1.2,
  baseBottom: 1.35,
  shaftTop: 0.9,
  collarHeight: 0.18,
  collarRadius: 1.08,
  capitalHeight: 0.32,
  capitalWidth: 2.4,
  /** Glowing rune band: height, radius, and where on the shaft (0..1). */
  runeHeight: 0.08,
  runeRadius: 0.93,
  runeAt: 0.62,
  /** How far a broken top's edge drops, at most. */
  jagged: 0.45,
} as const;

/**
 * Phase 15 round 3 (owner picked "places to play"): low ruined platforms on
 * the floor, high enough to need the jump (1.5 m) or the half-height step.
 * They sit just inward of three braziers, 15 m out, where a search of the
 * layout found the most room (3.1 m clear of every pillar, rubble and gate
 * lane). High ground, not a safe spot: imps still come to the edge.
 * Owner 2026-12-15 ("we have to much maybe 1 or 2"): two, east and west,
 * facing each other across the arena (the north-west one went).
 */
export const RUIN = {
  angles: [67.5, 247.5],
  radius: 15,
  /** Top slab: width, and the height of its top (the walkable surface). */
  size: 3.2,
  height: 0.9,
  capThickness: 0.14,
  /** The step on the centre side: width, height, depth. */
  step: [1.5, 0.45, 0.9] as const,
  /** Floor circle the imps walk round (covers the step too). */
  footprint: 2.3,
  /** Broken column stub on one corner: radius and height range. */
  stubRadius: 0.32,
  stubMin: 0.5,
  stubMax: 1.3,
  /** Turn jitter (radians). */
  jitter: 0.25,
} as const;

/** Phase 8: fake contact shadow at the foot of stone (vertex colour). */
export const STONE_AO = { depth: 1.2, min: 0.45 } as const;

/** Height of the invisible blockers that stand in for pillars and posts. */
export const BLOCKER_HEIGHT = 3;

// ---------------------------------------------------------------------------
// Generated layout
// ---------------------------------------------------------------------------

export interface PillarSpec {
  x: number;
  z: number;
  height: number;
  broken: boolean;
  /** Lean about the X and Z axes (radians). */
  tiltX: number;
  tiltZ: number;
  yaw: number;
  /** Radius of a circle on the floor that contains the whole pillar and plinth. */
  footprint: number;
}

export interface BoxSpec {
  x: number;
  z: number;
  /** Width (local X), height, depth (local Z). */
  size: [number, number, number];
  yaw: number;
  footprint: number;
}

/** One courtyard wall segment, centred on `angle` round the ring. */
export interface WallSpec {
  angle: number;
  /** Arc length along the ring. */
  length: number;
  height: number;
  ruined: boolean;
  /** Battlements on top: offset along the segment and height. */
  merlons: Array<{ offset: number; height: number }>;
  buttress: boolean;
}

export interface CliffSpec {
  /** Compass angle of the slab's centre. */
  angle: number;
  height: number;
  /** Arc length covered, including overlap. */
  width: number;
  lean: number;
}

export interface ArenaLayout {
  pillars: PillarSpec[];
  gateposts: BoxSpec[];
  rubble: BoxSpec[];
  cliffs: CliffSpec[];
  /** Phase 8 makeover. */
  walls: WallSpec[];
  cover: PillarSpec[];
  braziers: Array<{ x: number; z: number }>;
  /** Phase 15: low ruined platforms you can jump onto. */
  ruins: RuinSpec[];
}

/** Phase 15 round 3: a low ruined platform; its step faces the centre (`yaw`). */
export interface RuinSpec {
  x: number;
  z: number;
  /** Turn so the step (local -Z) faces the centre, plus a little jitter. */
  yaw: number;
  /** Which top corner the broken column stub stands on (0-3), and its height. */
  stubCorner: number;
  stubHeight: number;
  footprint: number;
}

/** Centre of the column stub in the ruin's local XZ frame. */
export function ruinStubSpot(r: RuinSpec): [number, number] {
  const inset = RUIN.size / 2 - 0.5;
  return [r.stubCorner < 2 ? inset : -inset, r.stubCorner % 2 ? -inset : inset];
}

/** The walkable cap is slightly below the tallest spikes of the jagged rim. */
export const BROKEN_TOP_SINK = 0.1;
export const BROKEN_SHAFT_RADIUS = PILLAR.radius * COVER.scale * PILLAR_PARTS.shaftTop;

export function brokenTopY(p: PillarSpec): number {
  return PILLAR.plinthHeight + p.height - BROKEN_TOP_SINK;
}

/** Point at compass `angle` and `radius` on the floor: [x, z]. */
export function compassToXZ(angle: number, radius: number): [number, number] {
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
}

/**
 * How far a floor circle at (x, z) with radius `footprint` stays clear of every
 * gate corridor. Negative means it pokes into a gate. A corridor runs from the
 * centre out through the gate, `GATE_HALF_WIDTH` either side of its axis.
 */
export function gateClearance(x: number, z: number, footprint: number): number {
  let clearance = Infinity;
  for (const gate of GATES) {
    const [gx, gz] = compassToXZ(gate.angle, 1);
    const along = x * gx + z * gz;
    if (along <= 0) continue; // behind the centre: the other side's corridor
    const lateral = Math.abs(x * gz - z * gx);
    clearance = Math.min(clearance, lateral - GATE_HALF_WIDTH - footprint);
  }
  return clearance;
}

/** Angle from a gate's axis that keeps a footprint clear of it, at `radius`. */
function gateHalfAngle(radius: number, footprint: number): number {
  return Math.asin(Math.min(1, (GATE_HALF_WIDTH + footprint) / radius));
}

/** Build the arena's layout from a seed. Pure and deterministic. */
export function arenaLayout(seed: number = ARENA_SEED): ArenaLayout {
  const rand = makeRandom(seed);
  const pillars: PillarSpec[] = [];
  const gateposts: BoxSpec[] = [];
  const rubble: BoxSpec[] = [];
  const cliffs: CliffSpec[] = [];

  const ringMid = (PILLAR_RING.inner + PILLAR_RING.outer) / 2;
  const postFootprint = GATEPOST.halfSize * Math.SQRT2;
  const plinthHalf = (PILLAR.radius * PILLAR.plinthScale) / 2;

  // Gateposts: one on each side of every gate, on the middle of the ring.
  for (const gate of GATES) {
    const half = gateHalfAngle(ringMid, postFootprint + GATEPOST.margin);
    for (const side of [-1, 1]) {
      const angle = gate.angle + side * half;
      const [x, z] = compassToXZ(angle, ringMid);
      gateposts.push({
        x,
        z,
        size: [GATEPOST.halfSize * 2, GATEPOST.height, GATEPOST.halfSize * 2],
        yaw: -angle,
        footprint: postFootprint,
      });
    }
  }

  // Pillars: spread along each arc between neighbouring gates, clear of the posts.
  for (let g = 0; g < GATES.length; g++) {
    const start = GATES[g].angle;
    const end = g + 1 < GATES.length ? GATES[g + 1].angle : GATES[0].angle + Math.PI * 2;
    for (let k = 0; k < PILLAR.perArc; k++) {
      const broken = rand() < PILLAR.brokenChance;
      const height = broken
        ? range(rand, PILLAR.brokenMinHeight, PILLAR.brokenMaxHeight)
        : range(rand, PILLAR.minHeight, PILLAR.maxHeight);
      const tilt = broken ? range(rand, 0, PILLAR.maxTilt) : 0;
      const tiltDir = rand() * Math.PI * 2;
      const lean = height * Math.sin(tilt);
      const footprint = Math.max(plinthHalf * Math.SQRT2, PILLAR.radius + lean);
      // Keep the whole footprint inside the ring.
      const radius = range(rand, PILLAR_RING.inner + footprint, PILLAR_RING.outer - footprint);
      // Free arc at this radius: clear of both gate corridors and their posts.
      const keepOut = gateHalfAngle(radius, footprint + postFootprint * 2 + GATEPOST.margin);
      const a0 = start + keepOut;
      const a1 = end - keepOut;
      const slot = (a1 - a0) / PILLAR.perArc;
      const angle = a0 + slot * (k + 0.5 + range(rand, -0.3, 0.3));
      const [x, z] = compassToXZ(angle, radius);
      pillars.push({
        x,
        z,
        height,
        broken,
        tiltX: Math.cos(tiltDir) * tilt,
        tiltZ: Math.sin(tiltDir) * tilt,
        yaw: rand() * Math.PI * 2,
        footprint,
      });
    }
  }

  // Rubble: a few low boxes beside each pillar, kept in the ring and out of gates.
  for (const p of pillars) {
    const n = RUBBLE.minPerPillar + Math.floor(rand() * (RUBBLE.maxPerPillar - RUBBLE.minPerPillar + 1));
    for (let i = 0; i < n; i++) {
      const w = range(rand, RUBBLE.minSize, RUBBLE.maxSize);
      const d = range(rand, RUBBLE.minSize, RUBBLE.maxSize);
      const h = range(rand, RUBBLE.minHeight, RUBBLE.maxHeight);
      const dir = rand() * Math.PI * 2;
      const off = range(rand, RUBBLE.minOffset, RUBBLE.maxOffset);
      const yaw = rand() * Math.PI * 2;
      const x = p.x + Math.cos(dir) * off;
      const z = p.z + Math.sin(dir) * off;
      const footprint = Math.hypot(w, d) / 2;
      const r = Math.hypot(x, z);
      if (r - footprint < PILLAR_RING.inner || r + footprint > PILLAR_RING.outer) continue;
      if (gateClearance(x, z, footprint) < 0) continue;
      rubble.push({ x, z, size: [w, h, d], yaw, footprint });
    }
  }

  // Cliffs: overlapping slabs all the way round. Arc length at the inner face.
  const step = (Math.PI * 2) / CLIFF.segments;
  for (let i = 0; i < CLIFF.segments; i++) {
    cliffs.push({
      angle: i * step + range(rand, -0.15, 0.15) * step,
      height: range(rand, CLIFF.minHeight, CLIFF.maxHeight),
      width: CLIFF.radius * step * range(rand, 1.15, 1.35),
      lean: range(rand, -CLIFF.maxLean, CLIFF.maxLean),
    });
  }

  // --- Phase 8 makeover. Its own random stream, so the parts above stay put. ---
  const rand8 = makeRandom(seed + 8);

  // Courtyard wall: equal segments round the ring, skipping the gate lanes.
  const walls: WallSpec[] = [];
  const count = Math.round((2 * Math.PI * WALL.radius) / WALL.segment);
  const length = (2 * Math.PI * WALL.radius) / count;
  const merlonOffset = length / 4;
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * Math.PI * 2;
    const [x, z] = compassToXZ(angle, WALL.radius);
    if (gateClearance(x, z, WALL.gateMargin) < 0) continue;
    const ruined = rand8() < WALL.ruinedChance;
    const height = ruined
      ? WALL.height * range(rand8, WALL.ruinedMinHeight, WALL.ruinedMaxHeight)
      : WALL.height;
    const merlons: WallSpec['merlons'] = [];
    if (!ruined) {
      for (const offset of [-merlonOffset, merlonOffset]) {
        if (rand8() < WALL.merlonMissingChance) continue;
        merlons.push({ offset, height: range(rand8, WALL.merlonMinHeight, WALL.merlonMaxHeight) });
      }
    }
    walls.push({ angle, length, height, ruined, merlons, buttress: !ruined && i % WALL.buttressEvery === 0 });
  }

  // Cover pillars on the floor.
  const cover: PillarSpec[] = [];
  const coverFoot = PILLAR.radius * PILLAR.plinthScale * COVER.scale * Math.SQRT1_2;
  COVER.rings.forEach((ring, ringIndex) => {
    const climb = ringIndex === COVER.climbRing;
    ring.angles.forEach((deg, k) => {
      const [x, z] = compassToXZ((deg * Math.PI) / 180, ring.radius);
      // (The same draws as before, so the rest of the arena is unchanged.)
      const rolledBroken = rand8() < COVER.brokenChance;
      const rolledHeight = rolledBroken
        ? range(rand8, PILLAR.brokenMinHeight, PILLAR.brokenMaxHeight)
        : range(rand8, PILLAR.minHeight, PILLAR.maxHeight);
      const broken = climb || rolledBroken;
      cover.push({
        x,
        z,
        height: climb ? COVER.climbHeight + (COVER.climbTall[k] ? COVER.tallExtra : 0) : rolledHeight,
        broken,
        tiltX: 0,
        tiltZ: 0,
        yaw: rand8() * Math.PI * 2,
        footprint: coverFoot,
      });
    });
  });

  const braziers = BRAZIER.angles.map((deg) => {
    const [x, z] = compassToXZ((deg * Math.PI) / 180, BRAZIER.radius);
    return { x, z };
  });

  // Phase 15: its own random stream, so the rest of the arena is unchanged.
  const randRuin = makeRandom(seed + 1515);
  const ruins: RuinSpec[] = RUIN.angles.map((deg) => {
    const [x, z] = compassToXZ((deg * Math.PI) / 180, RUIN.radius);
    return {
      x,
      z,
      yaw: Math.atan2(x, z) + (randRuin() - 0.5) * 2 * RUIN.jitter,
      stubCorner: Math.floor(randRuin() * 4),
      stubHeight: range(randRuin, RUIN.stubMin, RUIN.stubMax),
      footprint: RUIN.footprint,
    };
  });

  return { pillars, gateposts, rubble, cliffs, walls, cover, braziers, ruins };
}

// Precompute the inverse turns once. Spell effects sample many points in a
// frame, so the lookup does no scene traversal, allocation or trigonometry.
const surfaces = (() => {
  const { ruins, cover } = arenaLayout();
  const turn = (p: RuinSpec | PillarSpec) => ({ x: p.x, z: p.z, c: Math.cos(p.yaw), s: Math.sin(p.yaw) });
  return {
    ruins: ruins.map(r => {
      const [sx, sz] = ruinStubSpot(r);
      return { ...turn(r), sx, sz, top: RUIN.height + r.stubHeight };
    }),
    shafts: cover.filter(p => p.broken).map(p => ({ ...turn(p), top: brokenTopY(p) })),
  };
})();

/** Height under a cast, including the walkable tops in the arena collider. */
export function groundHeightAt(x: number, z: number): number {
  const half = RUIN.size / 2;
  const [width, height, depth] = RUIN.step;
  for (const r of surfaces.ruins) {
    const dx = x - r.x, dz = z - r.z;
    if (Math.abs(dx) > RUIN.size || Math.abs(dz) > RUIN.size) continue;
    const u = dx * r.c - dz * r.s, v = dx * r.s + dz * r.c;
    if (Math.abs(u - r.sx) <= RUIN.stubRadius && Math.abs(v - r.sz) <= RUIN.stubRadius) return r.top;
    if (Math.abs(u) <= half && Math.abs(v) <= half) return RUIN.height;
    if (Math.abs(u) <= width / 2 && v < -half && v >= -half - depth) return height;
  }
  const plinth = PILLAR.radius * PILLAR.plinthScale * COVER.scale / 2;
  for (const p of surfaces.shafts) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > plinth * Math.SQRT2 || Math.abs(dz) > plinth * Math.SQRT2) continue;
    const u = Math.abs(dx * p.c - dz * p.s), v = Math.abs(dx * p.s + dz * p.c);
    // The eight-sided shaft has vertices on both local axes and the diagonals.
    if (Math.max(u, v) + (Math.SQRT2 - 1) * Math.min(u, v) <= BROKEN_SHAFT_RADIUS) return p.top;
    if (u <= plinth && v <= plinth) return PILLAR.plinthHeight;
  }
  return floorHeightAt(x, z);
}
