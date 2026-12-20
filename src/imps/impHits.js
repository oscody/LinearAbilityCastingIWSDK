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
 * An effect is `{ damage, slow?, slowAfter?, root?, knock?, freeze?, ice?, shatter?, tint? }`:
 * health off, seconds slowed,
 * seconds rooted, metres pushed (away from the centre; along the line for a
 * line). Dying imps are not hit again. An optional `mask` (Uint8Array over
 * slots) skips imps already hit by this cast and marks the ones hit now, so a
 * front sweeping over an imp in several frames hits it once.
 */
import { IMPS } from './impSettings.js';
import { KIND, KINDS } from '../enemies/enemyKinds.js';
import { cancelLeap } from '../enemies/stalkerLeap.js';
import { deepFrost } from '../puzzles/deepFrost.js';
import { HIT, noteDamage, TINT } from './damageNumbers.js';

/** Seconds of the white hit flash. */
export const FLASH_TIME = 0.12;
/** Seconds of the death pop. */
export const DEATH_TIME = 0.3;

/** Ice 10× (owner 2026-12-13). A shard on a frozen enemy shatters it for
 *  `shatterDamage` × and a burst of `burstDamage` within `burstRadius` m. */
export const SHATTER = Object.freeze({ shatterDamage: 2, burstRadius: 1.6, burstDamage: 30, burstSlow: 2 });

/** End a freeze now (shattered, or broken out of). The boss keeps its chill and its gap. */
function thaw(p, i, def) {
  p.freeze[i] = 0;
  if (def?.chill) p.slow[i] = Math.max(p.slow[i], def.chill);
}

/**
 * Apply `effect` to imp `i`; push it `knock` metres along (kx, kz) (a unit vector).
 * Phase 11: `effect.tick` marks a steady drain (the snare's 0.25 s ticks): it
 * isn't counted as a hit (no hit sound four times a second) and can't combo.
 * Snare combo (G6): any other hit on a held imp does `IMPS.comboDamage` ×.
 * @returns {boolean} whether this hit killed it
 */
export function hurtImp(p, i, effect, kx, kz) {
  if (!p.alive[i] || p.dying[i] > 0) return false;
  let damage = effect.damage;
  let did = 0; // Phase 18: `HIT` bits for the floating number
  const def = KINDS[p.kind[i]];
  // Phase 14 Deep Frost (both puzzles in one wave): ice hits harder and freezes longer.
  const cold = effect.ice ? deepFrost.freezeScale() : 1;
  if (effect.ice) damage *= deepFrost.damageScale();
  // Ice 10× item 1: a shard on a frozen enemy shatters it. Item 4: a hit that
  // isn't ice frees a `breakout` kind (the bruiser) at once.
  if (p.freeze && p.freeze[i] > 0 && !effect.freeze) {
    if (effect.shatter) {
      damage *= SHATTER.shatterDamage;
      did |= HIT.shatter;
      thaw(p, i, def);
      p.shatters++;
      if (p.shatterN < p.shatterX.length) {
        p.shatterX[p.shatterN] = p.x[i]; p.shatterZ[p.shatterN] = p.z[i]; p.shatterSlot[p.shatterN] = i; p.shatterN++;
      }
    } else if (!effect.ice && def?.breakout) {
      thaw(p, i, def);
      p.breakouts++;
    }
  }
  if (!effect.tick && !effect.root && p.root[i] > 0 && damage > 0) {
    damage *= IMPS.comboDamage;
    did |= HIT.combo;
    p.combo[i] = IMPS.comboTime;
    p.combos++;
  }
  p.hp[i] -= damage;
  p.flash[i] = FLASH_TIME;
  if (!effect.tick) p.hits++;
  if (effect.slow) p.slow[i] = Math.max(p.slow[i], effect.slow * cold);
  if (effect.freeze && p.freeze) {
    // Owner 2026-12-13: ice pillars and crowns freeze, each kind by its weakness.
    // Item 4: not while it is still shaking off the last one (`refreezeGap`):
    // then the ice only slows it.
    const t = effect.freeze * (def?.iceWeak ?? 1) * cold;
    if (p.iceImmune && p.iceImmune[i] > 0) {
      p.slow[i] = Math.max(p.slow[i], t);
    } else if (t > p.freeze[i]) {
      if (!(p.freeze[i] > 0)) { p.freezes++; did |= HIT.froze; }
      p.freeze[i] = t;
      if (p.freezeMax) p.freezeMax[i] = t;
      if (p.iceImmune && def?.refreezeGap) p.iceImmune[i] = t + def.refreezeGap;
      if (def?.chill) p.slow[i] = Math.max(p.slow[i], t + def.chill);
      // `slowAfter` (the frost rune): slowed for that long once it thaws.
      if (effect.slowAfter) p.slow[i] = Math.max(p.slow[i], t + effect.slowAfter * cold);
      p.windup[i] = 0; // a frozen swing never lands
      if (p.leap[i]) cancelLeap(p, i); // a stalker frozen mid-leap drops (item 4)
    }
  }
  if (effect.root) {
    p.root[i] = Math.max(p.root[i], effect.root * (KINDS[p.kind[i]]?.rootShare ?? 1));
    if (p.leap[i]) cancelLeap(p, i); // Phase 12 E4: snare cancels a stalker's leap
  }
  // Frozen in place: only the freezing hit itself (and a shatter, which has thawed it) pushes it (review 2026-12-13).
  if (effect.knock && !(p.freeze && p.freeze[i] > 0 && !effect.freeze)) {
    const k = effect.knock * (KINDS[p.kind[i]]?.knock ?? 1); // big ones barely move
    p.x[i] += kx * k; p.z[i] += kz * k;
  }
  const tint = effect.tint ?? (effect.ice ? TINT.ice : TINT.plain);
  if (p.hp[i] > 0) { noteDamage(p, i, damage, did, tint, !!effect.tick); return false; }
  noteDamage(p, i, damage, did | HIT.kill, tint, !!effect.tick);
  p.hp[i] = 0;
  p.dying[i] = DEATH_TIME;
  p.kills++;
  p.points += KINDS[p.kind[i]]?.points ?? 0;
  if (p.kind[i] === KIND.boss) { p.bossKills++; if (p.atk[i]) p.atk[i] = 0; }
  return true;
}

/** @returns {number} imps hit */
export function hitLine(p, ox, oz, dx, dz, length, halfWidth, effect, mask) {
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const R = p.radius[i];
    const rx = p.x[i] - ox, rz = p.z[i] - oz;
    const along = rx * dx + rz * dz;
    if (along < -R || along > length + R) continue;
    if (Math.abs(rx * -dz + rz * dx) > halfWidth + R) continue;
    if (mask) { if (mask[i]) continue; mask[i] = 1; }
    hurtImp(p, i, effect, dx, dz);
    n++;
  }
  return n;
}

/** @returns {number} imps hit */
export function hitCircle(p, cx, cz, radius, effect, mask) {
  return hitRing(p, cx, cz, 0, radius, effect, mask);
}

/** @returns {number} imps hit */
export function hitRing(p, cx, cz, inner, outer, effect, mask) {
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const R = p.radius[i];
    const rx = p.x[i] - cx, rz = p.z[i] - cz;
    const d = Math.hypot(rx, rz);
    if (d > outer + R || d < inner - R) continue;
    if (mask) { if (mask[i]) continue; mask[i] = 1; }
    const e = d || 1;
    hurtImp(p, i, effect, d ? rx / e : 1, d ? rz / e : 0);
    n++;
  }
  return n;
}

/**
 * A cone on the floor from (ox, oz) along unit (dx, dz): out to `range`,
 * `halfAngle` radians either side (the body counts). Pushes along the cone.
 * @returns {number} imps hit
 */
export function hitCone(p, ox, oz, dx, dz, range, halfAngle, effect, mask) {
  const tan = Math.tan(halfAngle);
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const R = p.radius[i];
    const rx = p.x[i] - ox, rz = p.z[i] - oz;
    const along = rx * dx + rz * dz;
    if (along < -R || along > range + R) continue;
    if (Math.abs(rx * -dz + rz * dx) > Math.max(0, along) * tan + R) continue;
    if (mask) { if (mask[i]) continue; mask[i] = 1; }
    hurtImp(p, i, effect, dx, dz);
    n++;
  }
  return n;
}

/**
 * The first live imp whose body a point at height `y` touches (within
 * `reach` of its surface), or -1. For projectiles: below head height only.
 */
export function impAt(p, x, y, z, reach) {
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    if (y > p.height[i] + reach) continue;
    const r = p.radius[i] + reach;
    const ex = p.x[i] - x, ez = p.z[i] - z;
    if (ex * ex + ez * ez <= r * r) return i;
  }
  return -1;
}

/**
 * The first live imp a projectile touches while moving from (x0, y0, z0) to
 * (x1, y1, z1) this frame (within `reach` of the body; below head height), or
 * -1. Sweeping the whole step means a fast shard can't skip past an imp
 * between two frames. `t` of the hit (0..1 along the step) goes in `out[0]`.
 */
export function impOnSegment(p, x0, y0, z0, x1, y1, z1, reach, out) {
  const sx = x1 - x0, sz = z1 - z0;
  const ll = sx * sx + sz * sz;
  let best = -1, bestT = 2;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const r = p.radius[i] + reach;
    const ex = p.x[i] - x0, ez = p.z[i] - z0;
    let t = ll > 1e-9 ? (ex * sx + ez * sz) / ll : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = ex - sx * t, cz = ez - sz * t;
    const miss = cx * cx + cz * cz;
    if (miss > r * r) continue;
    // Back from the closest point to where the step first touches the body.
    if (ll > 1e-9) t = Math.max(0, t - Math.sqrt((r * r - miss) / ll));
    if (y0 + (y1 - y0) * t > p.height[i] + reach) continue;
    if (t < bestT) { bestT = t; best = i; }
  }
  if (out) out[0] = bestT;
  return best;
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
