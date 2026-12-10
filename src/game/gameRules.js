/**
 * Phase 11 pass G2: imps hit you (devlog/Phase_11_Game/Plan.md). Pure
 * functions, no three.js, no allocation, node-tested.
 */

/**
 * Count down every imp's attack timer, and let each one standing within
 * `reach` of the head with its timer run out hit (its timer restarts).
 * Dying imps don't hit. Rooted and slowed imps still do: they're beside you.
 * @param {import('../imps/ImpPool.js').ImpPool} p
 * @param {number} dt
 * @param {number} hx head x
 * @param {number} hz head z
 * @param {number} reach metres
 * @param {number} every seconds between one imp's hits
 * @returns {number} hits this frame
 */
import { IMPS } from '../imps/impSettings.js';

export function impAttacks(p, dt, hx, hz, reach, every) {
  let hits = 0;
  p.hitDamage = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    if (p.attackCd[i] > 0) p.attackCd[i] = Math.max(0, p.attackCd[i] - dt);
    const dx = p.x[i] - hx, dz = p.z[i] - hz;
    // Phase 12: bigger kinds stand further off, so reach further.
    const r = reach + (p.radius ? Math.max(0, p.radius[i] - IMPS.radius) : 0);
    if (dx * dx + dz * dz > r * r || p.attackCd[i] > 0) continue;
    if (p.damage && p.damage[i] > p.hitDamage) p.hitDamage = p.damage[i];
    // Each slot swings at its own steady rhythm, 0.82-1.18 × `every`: imps
    // that arrive together would otherwise swing together, and the safe
    // window would cancel all but the first, so 8 round you hurt no more
    // than 1 (seen on the Quest). Fixed per slot, not random: testable.
    p.attackCd[i] = every * (0.82 + 0.36 * ((i * 0.618034) % 1));
    hits++;
  }
  return hits;
}

/**
 * Your health after `hits` this frame. Within the safe window after a hit,
 * nothing hurts; otherwise the hits this frame count as one (as the donor's
 * `damagePlayer`: the first one starts the safe window).
 * @param {{health: number, safe: number}} s changed in place
 * @param {number} hits
 * @param {number} dt
 * @param {typeof import('./gameSettings.js').GAME} c
 * @param {number} [damage] the biggest hit this frame (Phase 12 kinds); 0 = an imp's
 * @returns {boolean} true if you were hurt this frame
 */
export function takeHits(s, hits, dt, c, damage = 0) {
  if (s.safe > 0) s.safe = Math.max(0, s.safe - dt);
  if (hits <= 0 || s.safe > 0 || s.health <= 0) return false;
  s.health = Math.max(0, s.health - (damage > 0 ? damage : c.impDamage));
  s.safe = c.safeWindow;
  return true;
}
