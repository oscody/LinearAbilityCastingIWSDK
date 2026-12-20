/**
 * Phase 10: where spells find the imps. `ImpSystem` puts its pool here at
 * start-up; spells (plain JS abilities and systems alike) call the helpers,
 * which do nothing while there is no pool (node tests, pages without imps).
 * Keeps the spells free of an import on the imp system.
 */
import { IMPS } from './impSettings.js';
import { Walls } from './iceWalls.js';
import { Bolts } from '../enemies/bossAttacks.js';
import { hitCircle, hitCone, hitLine, hitRing, hurtImp, impAt, impOnSegment, nearestImps } from './impHits.js';

/** Phase 11: `frozen` = game over, imps stand still and none walk in;
 * `waves` = the game's waves decide who walks in (ImpSystem's `wanted` test
 * hook is off). Phase 12: `walls` = standing ice imps can't walk through.
 * Phase 12 E5: `bolts` = the boss's bolts in flight.
 * @type {{ pool: import('./ImpPool.js').ImpPool | null, frozen: boolean, waves: boolean, walls: Walls, bolts: Bolts, hurry: number, ring: { x: number, z: number, r: number, n: number } }} */
export const impField = {
  pool: null, frozen: false, waves: false, walls: new Walls(), bolts: new Bolts(), hurry: 1,
  /** The last ice crown's ring as it opened (it lays no wall): centre, radius, and a count that goes up each frame one is opening. */
  ring: { x: 0, z: 0, r: 0, n: 0 },
};

export { hitCircle, hitCone, hitLine, hitRing, hurtImp, impAt, impOnSegment, nearestImps };

/**
 * Hits along a path as its front moves out (ice pillars, the glacier wave,
 * beam, thunder): each call hits only the new stretch, and each imp at most
 * once per cast. One per ability instance, made once, reset per cast.
 */
export class FrontHits {
  constructor() {
    this.mask = new Uint8Array(IMPS.max);
    this.done = 0;
  }

  reset() {
    this.mask.fill(0);
    this.done = 0;
  }

  /**
   * Hit from where the last call stopped out to `upTo` metres along the path
   * from (ox, oz) along unit (dx, dz), `halfWidth` either side.
   * @returns {number} imps hit
   */
  sweep(ox, oz, dx, dz, upTo, halfWidth, effect) {
    const p = impField.pool;
    if (!p || upTo <= this.done) return 0;
    const from = this.done;
    this.done = upTo;
    return hitLine(p, ox + dx * from, oz + dz * from, dx, dz, upTo - from, halfWidth, effect, this.mask);
  }
}
