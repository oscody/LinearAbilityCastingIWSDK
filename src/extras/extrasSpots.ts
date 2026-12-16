/**
 * Phase 18: where the mana crystals and rune tiles are, from the arena plan
 * (`layout.ts`), and the one set of them the game uses (`arenaExtras`).
 *
 * - A crystal cluster grows round the foot of each pillar of the OUTER cover
 *   ring (17 m). The inner ring is puzzle 2's climb, so it stays clear.
 * - A rune tile lies in each gate lane at `RUNE_RING` m, where enemies walk
 *   in: frost north and south, storm east and west.
 *
 * Each crystal's blast reaches the tile of the gate beside it (tested).
 */
import { compassToXZ, COVER, GATES } from '../arena/layout.js';
import { ArenaExtras, RUNE_KIND } from './arenaExtras.js';

/** The cover ring the crystals grow on (the other one is the climb ring). */
export const CRYSTAL_RING = COVER.climbRing === 0 ? 1 : 0;
/** Distance of the rune tiles from the centre, metres. */
export const RUNE_RING = 16;

export interface CrystalSpot { x: number; z: number; /** Compass angle of the pillar (radians). */ angle: number }
export interface RuneSpot { x: number; z: number; kind: number; /** Compass angle of its gate (radians). */ angle: number }

export function crystalSpots(): CrystalSpot[] {
  const ring = COVER.rings[CRYSTAL_RING];
  return ring.angles.map((deg) => {
    const angle = (deg * Math.PI) / 180;
    const [x, z] = compassToXZ(angle, ring.radius);
    return { x, z, angle };
  });
}

export function runeSpots(): RuneSpot[] {
  return GATES.map((gate, i) => {
    const [x, z] = compassToXZ(gate.angle, RUNE_RING);
    return { x, z, kind: i % 2 === 0 ? RUNE_KIND.frost : RUNE_KIND.storm, angle: gate.angle };
  });
}

export const CRYSTAL_SPOTS = crystalSpots();
export const RUNE_SPOTS = runeSpots();

/** The game's crystals and runes. Shards report to it; `ArenaExtrasSystem` steps and draws it. */
export const arenaExtras = new ArenaExtras(CRYSTAL_SPOTS, RUNE_SPOTS);
