import { IMPS } from './impSettings.js';

/**
 * Phase 11 pass G1: solid imps (devlog/Phase_11_Game/Plan.md).
 *
 * The player can't walk through imps, and imps never push the player
 * (moving someone without their input makes them sick: VR_BEST_PRACTICES
 * 5.1, 6.2). So instead of moving the player back, the stick's movement is
 * cleaned before the locomotor sees it. Pure, no allocation, node-tested.
 *
 * Why a speed limit and not a wall at `reach`: the locomotor runs in a
 * worker and keeps applying the last movement it was given until a new one
 * arrives. A hard stop at the edge let one slow frame (17 ms on the Quest)
 * carry the player through a ring, and switching on and off at the edge
 * made the head shake ~2 mm a frame. So you may only close in on an imp as
 * fast as you could still stop in `lead` seconds: full speed when far,
 * slowing near it, nothing at its edge. Sideways is always free, so you
 * slide along a crowd.
 */

/**
 * Limit `move` (metres a second on the floor, [x, z], changed in place) so
 * the head at (hx, hz) closes in on each imp no faster than
 * (distance − reach) / lead. Moving away is always allowed, so a player who
 * stepped inside one in the real room can still back out.
 * @param {import('./ImpPool.js').ImpPool} p
 * @param {number} hx head x
 * @param {number} hz head z
 * @param {Float32Array | number[]} move [x, z]
 * @param {number} reach closest the head may get to an imp's centre
 * @param {number} [lead] seconds of warning (a stalled frame must fit in it)
 * @returns {boolean} true if anything was limited
 */

export function blockMove(p, hx, hz, move, reach, lead = 0.15) {
  let vx = move[0], vz = move[1];
  if (vx === 0 && vz === 0) return false;
  const speed = Math.hypot(vx, vz);
  // Phase 12: `reach` is for an imp; bigger kinds add their extra size.
  const near0 = reach + speed * lead; // beyond this, full speed can't reach the edge in `lead`
  let limited = false;
  // Two imps at once make a corner: limit against each in turn, and repeat,
  // since fixing the second can point back into the first.
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i] || p.dying[i] > 0) continue;
      const r = reach + extra(p, i);
      const nn = (near0 + extra(p, i)) ** 2;
      let nx = hx - p.x[i], nz = hz - p.z[i];
      const dd = nx * nx + nz * nz;
      if (dd >= nn || dd < 1e-8) continue;
      const d = Math.sqrt(dd);
      nx /= d; nz /= d;
      const maxIn = Math.max(0, d - r) / lead;
      const into = -(vx * nx + vz * nz);
      if (into > maxIn + 1e-6) {
        const fix = into - maxIn;
        vx += fix * nx; vz += fix * nz;
        changed = true;
      }
    }
    if (!changed) break;
    limited = true;
  }
  // Still too fast into something after the passes (two imps either side
  // pull the fix back and forth): slow down, keeping the direction. Every
  // limit is linear in the speed, so the smallest ratio satisfies them all.
  if (limited) {
    let scale = 1;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i] || p.dying[i] > 0) continue;
      const r = reach + extra(p, i);
      const nn = (near0 + extra(p, i)) ** 2;
      const nx = hx - p.x[i], nz = hz - p.z[i];
      const dd = nx * nx + nz * nz;
      if (dd >= nn || dd < 1e-8) continue;
      const d = Math.sqrt(dd);
      const into = -(vx * nx + vz * nz) / d;
      if (into > 1e-9) scale = Math.min(scale, Math.max(0, d - r) / lead / into);
    }
    vx *= scale; vz *= scale;
  }
  move[0] = vx; move[1] = vz;
  return limited;
}

/** How much bigger than an imp slot i's body is (0 for an imp or an untyped pool). */
function extra(p, i) { return p.radius ? Math.max(0, p.radius[i] - IMPS.radius) : 0; }
