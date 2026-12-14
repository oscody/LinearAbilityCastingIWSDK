/**
 * Phase 12 E4 (devlog/Phase_12_Enemies/Plan.md): the stalker's leap. Pure,
 * no three.js, no allocation, node-tested.
 *
 * Every `every` seconds, a stalker between `min` and `max` metres from you,
 * with no ice in the way, picks a spot just short of where you stand and
 * marks it on the floor (MARK, `markTime`, it crouches and glows), then
 * leaps there in an arc (AIR, `airTime`). Landing, it hits you if you are
 * still within `hitRadius` of the spot: step away from the mark to dodge.
 * A root (snare) cancels the leap: in the air it drops where it is. Slowed
 * (ice), its leap timer runs at half speed. Donor: "Shadow", every ~3.5 s,
 * glows 0.58 s with a mark where it will land.
 */
import { KIND, KINDS } from './enemyKinds.js';
import { wayRound } from '../imps/iceWalls.js';

export const LEAP = Object.freeze({
  every: 3.5,
  /** The first leap waits this long after it walks in. */
  firstAfter: 0.8,
  /** Between leaps it keeps about this far off (hit and run): closer, it
   *  backs away at `backSpeed` × its speed. Without this it is so fast it
   *  reached you before its first leap and only ever punched (Quest). */
  hold: 4.5,
  backSpeed: 0.6,
  min: 2.5,
  max: 7.5,
  markTime: 0.58,
  airTime: 0.32,
  /** Peak height of the arc, metres. */
  height: 1.3,
  /** Lands this far short of you (its stop distance). */
  short: 1.0,
  /** You are hit if within this of the landing spot when it lands. */
  hitRadius: 1.45,
  /** Slowed: the timer runs at this rate. */
  slowRate: 0.5,
});

export const LEAP_NONE = 0, LEAP_MARK = 1, LEAP_AIR = 2;

const _way = new Float32Array(2);

/**
 * Advance every stalker's leap. Call before `stepImps` (which leaves a
 * leaping stalker alone). Landing hits go in `p.landHits` (a running count)
 * and set `p.landDamage`.
 * @param {import('../imps/ImpPool.js').ImpPool} p
 * @param {number} dt
 * @param {number} hx your x
 * @param {number} hz your z
 * @param {import('../imps/iceWalls.js').Walls | null} [walls]
 * @param {typeof LEAP} [c]
 */
export function stepLeaps(p, dt, hx, hz, walls = null, c = LEAP) {
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.kind[i] !== KIND.stalker) continue;
    if (p.dying[i] > 0) { if (p.leap[i]) cancelLeap(p, i, c); continue; }
    const st = p.leap[i];
    if (st === LEAP_NONE) {
      p.leapCd[i] -= dt * (p.slow[i] > 0 ? c.slowRate : 1);
      if (p.leapCd[i] > 0 || p.root[i] > 0 || (p.freeze && p.freeze[i] > 0)) continue;
      const dx = hx - p.x[i], dz = hz - p.z[i];
      const d = Math.hypot(dx, dz);
      if (d < c.min || d > c.max) continue;
      if (walls && walls.count > 0 && wayRound(walls, p.x[i], p.z[i], hx, hz, p.radius[i], _way)) continue;
      p.leap[i] = LEAP_MARK;
      p.leapT[i] = 0;
      p.leapSX[i] = p.x[i]; p.leapSZ[i] = p.z[i];
      p.leapX[i] = hx - (dx / d) * c.short;
      p.leapZ[i] = hz - (dz / d) * c.short;
      p.heading[i] = Math.atan2(dx, dz);
      p.leaps++;
      continue;
    }
    p.leapT[i] += dt;
    if (st === LEAP_MARK) {
      if (p.leapT[i] < c.markTime) continue;
      p.leap[i] = LEAP_AIR;
      p.leapT[i] = 0;
      continue;
    }
    // In the air: along the line from start to the mark, in an arc.
    const t = Math.min(1, p.leapT[i] / c.airTime);
    p.x[i] = p.leapSX[i] + (p.leapX[i] - p.leapSX[i]) * t;
    p.z[i] = p.leapSZ[i] + (p.leapZ[i] - p.leapSZ[i]) * t;
    p.lift[i] = c.height * 4 * t * (1 - t);
    if (t < 1) continue;
    p.lift[i] = 0;
    p.leap[i] = LEAP_NONE;
    p.leapCd[i] = c.every;
    const ex = hx - p.x[i], ez = hz - p.z[i];
    if (ex * ex + ez * ez <= c.hitRadius * c.hitRadius) {
      p.landHits++;
      p.landDamage = Math.max(p.landDamage, KINDS[KIND.stalker].damage);
      p.attackCd[i] = Math.max(p.attackCd[i], 0.6); // no extra swing at once
    }
  }
}

/** Stop a leap (snare, death): it drops where it is and waits a full turn. */
export function cancelLeap(p, i, c = LEAP) {
  if (!p.leap[i]) return;
  p.leap[i] = LEAP_NONE;
  p.lift[i] = 0;
  p.leapCd[i] = c.every;
  p.leapsCancelled++;
}
