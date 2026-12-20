/**
 * Phase 14 hold-to-charge, idea 3 (owner 2026-12-14): enemies near you react
 * to a spell being charged.
 *
 * - `flinchImps`: on each step climbed, enemies within `radius` jump back a
 *   little and lose a swing they were winding up (not the boss's).
 * - `backAwayImps`: at full charge, enemies within `radius` edge away from you
 *   each frame, more the closer they are.
 *
 * Both are scaled by each kind's `knock` (big ones barely move), and skip
 * enemies that are frozen, dying, mid-leap or mid boss attack. Walls push them
 * back out in `impWalk` as usual. Pure maths on the pool: no engine imports.
 */
import { KIND, KINDS } from '../enemies/enemyKinds.js';

/** Tuning. */
export const SCARE = Object.freeze({
  flinchRadius: 4,
  flinchPush: 0.35, // metres at the centre, fading to 0 at the edge
  backRadius: 3.5,
  backSpeed: 1.2, // metres per second at the centre
});

function canMove(p, i) {
  return p.alive[i] && !(p.dying[i] > 0) && !(p.freeze && p.freeze[i] > 0)
    && !(p.leap && p.leap[i]) && !(p.atk && p.atk[i]);
}

/** Push each movable enemy within `radius` of (cx, cz) away by `push` × closeness × kind knock. */
function pushAway(p, cx, cz, radius, push, flinch) {
  let n = 0;
  const r2 = radius * radius;
  for (let i = 0; i < p.max; i++) {
    if (!canMove(p, i)) continue;
    const dx = p.x[i] - cx, dz = p.z[i] - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r2) continue;
    const d = Math.sqrt(d2);
    const k = push * (1 - d / radius) * (KINDS[p.kind[i]]?.knock ?? 1);
    if (d > 1e-4) { p.x[i] += (dx / d) * k; p.z[i] += (dz / d) * k; }
    if (flinch && p.kind[i] !== KIND.boss) p.windup[i] = 0;
    n++;
  }
  return n;
}

/** On a step: enemies near (cx, cz) jump back and lose a wound-up swing. @returns {number} enemies moved */
export function flinchImps(p, cx, cz, c = SCARE) {
  return p ? pushAway(p, cx, cz, c.flinchRadius, c.flinchPush, true) : 0;
}

/** At full charge, each frame: enemies near (cx, cz) edge away. @returns {number} enemies moved */
export function backAwayImps(p, cx, cz, dt, c = SCARE) {
  return p ? pushAway(p, cx, cz, c.backRadius, c.backSpeed * dt, false) : 0;
}
