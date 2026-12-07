/**
 * Phase 10 pass I3: what a spell does to the imps it covers. Pure functions
 * over an `ImpPool`, no three.js, no allocation; each spell calls one of them
 * at its damage moment with sizes from its own level settings.
 *
 * Shapes count an imp as hit when any part of its body (radius `IMPS.radius`)
 * is inside:
 *   line   start (ox, oz), unit direction (dx, dz), `length` long, `halfWidth` either side
 *   circle centre (cx, cz), `radius`
 *   ring   centre (cx, cz), between `inner` and `outer`
 *
 * An effect is `{ damage, slow?, root?, knock? }`: health off, seconds slowed,
 * seconds rooted, metres pushed (away from the centre; along the line for a
 * line). Dying imps are not hit again.
 */
import { IMPS } from './impSettings.js';

/** Seconds of the white hit flash. */
export const FLASH_TIME = 0.12;
/** Seconds of the death pop. */
export const DEATH_TIME = 0.3;

/**
 * Apply `effect` to imp `i`; push it `knock` metres along (kx, kz) (a unit vector).
 * @returns {boolean} whether this hit killed it
 */
export function hurtImp(p, i, effect, kx, kz) {
  if (!p.alive[i] || p.dying[i] > 0) return false;
  p.hp[i] -= effect.damage;
  p.flash[i] = FLASH_TIME;
  if (effect.slow) p.slow[i] = Math.max(p.slow[i], effect.slow);
  if (effect.root) p.root[i] = Math.max(p.root[i], effect.root);
  if (effect.knock) { p.x[i] += kx * effect.knock; p.z[i] += kz * effect.knock; }
  if (p.hp[i] > 0) return false;
  p.hp[i] = 0;
  p.dying[i] = DEATH_TIME;
  p.kills++;
  return true;
}

/** @returns {number} imps hit */
export function hitLine(p, ox, oz, dx, dz, length, halfWidth, effect) {
  const R = IMPS.radius;
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const rx = p.x[i] - ox, rz = p.z[i] - oz;
    const along = rx * dx + rz * dz;
    if (along < -R || along > length + R) continue;
    if (Math.abs(rx * -dz + rz * dx) > halfWidth + R) continue;
    hurtImp(p, i, effect, dx, dz);
    n++;
  }
  return n;
}

/** @returns {number} imps hit */
export function hitCircle(p, cx, cz, radius, effect) {
  return hitRing(p, cx, cz, 0, radius, effect);
}

/** @returns {number} imps hit */
export function hitRing(p, cx, cz, inner, outer, effect) {
  const R = IMPS.radius;
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const rx = p.x[i] - cx, rz = p.z[i] - cz;
    const d = Math.hypot(rx, rz);
    if (d > outer + R || d < inner - R) continue;
    const e = d || 1;
    hurtImp(p, i, effect, d ? rx / e : 1, d ? rz / e : 0);
    n++;
  }
  return n;
}

/**
 * Up to `max` live imps nearest (x, z) within `range`, closest first, not in
 * `skip` (a Uint8Array over slots). For chains and forks.
 * @param {Int32Array} out filled with slots; returns how many
 */
export function nearestImps(p, x, z, range, max, skip, out) {
  let n = 0;
  for (let k = 0; k < max; k++) {
    let best = -1, bestD = range;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i] || p.dying[i] > 0 || (skip && skip[i])) continue;
      let taken = false;
      for (let m = 0; m < n; m++) if (out[m] === i) { taken = true; break; }
      if (taken) continue;
      const d = Math.hypot(p.x[i] - x, p.z[i] - z);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) break;
    out[n++] = best;
  }
  return n;
}
