/**
 * Phase 11 pass G2: imps hit you (devlog/Phase_11_Game/Plan.md). Pure
 * functions, no three.js, no allocation, node-tested.
 */

import { IMPS } from '../imps/impSettings.js';
import { KINDS } from '../enemies/enemyKinds.js';

/**
 * How far an enemy's swing reaches a player standing `above` m over the floor.
 * @param {number} above metres @param {{impReach:number, highGround:number, highGroundReach:number}} c
 */
export function reachAt(above, c) {
  return c.impReach + (above > c.highGround ? c.highGroundReach : 0);
}

/**
 * Where your head counts as being for melee: itself, or pulled straight back
 * toward the centre to `limit` m if it is further out (see `GAME.wallReach`).
 * @param {number} hx @param {number} hz @param {number} limit
 * @param {Float32Array | number[]} out [x, z], written
 */
export function meleeSpot(hx, hz, limit, out) {
  const r = Math.hypot(hx, hz);
  const k = r > limit ? limit / r : 1;
  out[0] = hx * k; out[1] = hz * k;
  return out;
}

/**
 * Count down every imp's attack timer, and let each one standing within
 * `reach` of the head with its timer run out hit (its timer restarts).
 * Dying imps don't hit. Rooted and slowed imps still do: they're beside you.
 * Phase 12: bigger kinds reach further (their extra size); the biggest hit
 * this frame goes in `p.hitDamage`. A kind with a `windup` (bruiser, boss)
 * first raises its arms for that long; the swing lands only if you are
 * still within its reach + `dodge` then, so stepping back dodges it.
 * @param {import('../imps/ImpPool.js').ImpPool} p
 * @param {number} dt
 * @param {number} hx head x
 * @param {number} hz head z
 * @param {number} reach metres
 * @param {number} every seconds between one imp's hits
 * @param {number} [dodge] metres past its reach that a wound-up swing still lands
 * @returns {number} hits this frame
 */
export function impAttacks(p, dt, hx, hz, reach, every, dodge = 0.3) {
  let hits = 0;
  p.hitDamage = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) { if (p.windup) p.windup[i] = 0; continue; }
    if (p.leap && p.leap[i]) continue; // a stalker marking or mid-leap: its landing is the hit
    if (p.atk && p.atk[i]) continue; // the boss mid-attack: the attack is the hit
    if (p.freeze && p.freeze[i] > 0) { if (p.windup) p.windup[i] = 0; continue; } // frozen solid (owner 2026-12-13)
    if (p.attackCd[i] > 0) p.attackCd[i] = Math.max(0, p.attackCd[i] - dt);
    const dx = p.x[i] - hx, dz = p.z[i] - hz;
    const dd = dx * dx + dz * dz;
    const r = reach + (p.radius ? Math.max(0, p.radius[i] - IMPS.radius) : 0);
    if (p.windup && p.windup[i] > 0) {
      // Arms up: the swing lands when the wind-up ends, if you're still close.
      p.windup[i] = Math.max(0, p.windup[i] - dt);
      if (p.windup[i] > 0) continue;
      p.attackCd[i] = swingGap(i, every);
      if (dd > (r + dodge) * (r + dodge)) continue; // dodged
      hits++;
      if (p.damage[i] > p.hitDamage) p.hitDamage = p.damage[i];
      continue;
    }
    if (dd > r * r || p.attackCd[i] > 0) continue;
    const wind = p.kind ? KINDS[p.kind[i]]?.windup ?? 0 : 0;
    if (wind > 0) { p.windup[i] = wind; continue; }
    if (p.damage && p.damage[i] > p.hitDamage) p.hitDamage = p.damage[i];
    p.attackCd[i] = swingGap(i, every);
    hits++;
  }
  return hits;
}

/**
 * Each slot swings at its own steady rhythm, 0.82-1.18 × `every`: imps that
 * arrive together would otherwise swing together, and the safe window would
 * cancel all but the first, so 8 round you hurt no more than 1 (seen on the
 * Quest). Fixed per slot, not random: testable.
 */
function swingGap(i, every) {
  return every * (0.82 + 0.36 * ((i * 0.618034) % 1));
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

/**
 * The dash's "perfect dodge" (owner 2026-12-18): is an attack about to land
 * on you at (hx, hz)? True if, within `within` seconds, an enemy in reach
 * would hit: one whose swing timer has nearly run out, a wound-up swing about
 * to fall, or a stalker about to land on a mark you are standing in. Changes
 * nothing. (The boss's slam, bolts and charge are not looked at here: the
 * dodge window itself covers those.)
 * @param {import('../imps/ImpPool.js').ImpPool} p
 * @param {number} within seconds
 * @param {{ markTime: number, airTime: number, hitRadius: number }} leap `LEAP`
 * @returns {boolean}
 */
export function attackComing(p, hx, hz, reach, within, dodge, leap) {
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    if (p.freeze && p.freeze[i] > 0) continue;
    if (p.leap && p.leap[i]) {
      // 1 = marking (then it flies), 2 = in the air.
      const left = p.leap[i] === 1 ? leap.markTime - p.leapT[i] + leap.airTime : leap.airTime - p.leapT[i];
      const ex = hx - p.leapX[i], ez = hz - p.leapZ[i];
      if (left <= within && ex * ex + ez * ez <= leap.hitRadius * leap.hitRadius) return true;
      continue;
    }
    if (p.atk && p.atk[i]) continue;
    const dx = p.x[i] - hx, dz = p.z[i] - hz, dd = dx * dx + dz * dz;
    const r = reach + (p.radius ? Math.max(0, p.radius[i] - IMPS.radius) : 0);
    if (p.windup && p.windup[i] > 0) {
      if (p.windup[i] <= within && dd <= (r + dodge) * (r + dodge)) return true;
      continue;
    }
    if (dd > r * r || p.attackCd[i] > within) continue;
    const wind = p.kind ? KINDS[p.kind[i]]?.windup ?? 0 : 0;
    if (wind <= 0) return true; // (a kind with a wind-up only raises its arms now)
  }
  return false;
}
