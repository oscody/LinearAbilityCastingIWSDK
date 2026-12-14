/**
 * Aim maths, ported from the source's `AimController._resolve()`.
 *
 * Pure: no IWSDK, no three.js, no allocation. Given where the cast starts
 * (the player's feet) and where the ray hits the floor, it works out the
 * heading on the floor, the clamped cast distance, and whether the aim is
 * legal (not inside the ability's `minRange`).
 *
 * @param {{x:number,z:number}} origin  cast start on the floor
 * @param {{x:number,z:number}|null} hit floor hit, or null when not pointing at the floor
 * @param {{minRange:number, range:number}} config the ability's settings block
 * @param {{dirX:number,dirZ:number,yaw:number,distance:number,valid:boolean}} out
 *   updated in place. With no usable hit the last heading is kept (the source
 *   does the same, rather than snapping to north).
 * @returns {boolean} whether `out` got a fresh heading this call
 */
export function resolveAim(origin, hit, config, out) {
  const minD = Math.max(0.2, config.minRange);
  const maxD = Math.max(0.4, config.range);
  if (hit) {
    const fx = hit.x - origin.x;
    const fz = hit.z - origin.z;
    const lenSq = fx * fx + fz * fz;
    // Dead on top of the caster is degenerate: keep the last good heading.
    if (lenSq > 1e-6) {
      const raw = Math.sqrt(lenSq);
      out.dirX = fx / raw;
      out.dirZ = fz / raw;
      out.yaw = Math.atan2(out.dirX, out.dirZ);
      out.valid = raw >= config.minRange;
      out.distance = Math.min(Math.max(raw, minD), maxD);
      return true;
    }
  }
  out.valid = false;
  out.distance = Math.min(Math.max(out.distance, minD), maxD);
  return false;
}

/**
 * Where a pointing ray meets the floor (the plane y = 0).
 *
 * @param {{x:number,y:number,z:number}} o ray start, world metres
 * @param {{x:number,y:number,z:number}} d ray direction, unit length
 * @param {{x:number,y:number,z:number}} out the floor point, written in place
 * @returns {boolean} false when the ray points level or upward (no floor hit)
 */
export function floorHit(o, d, out) {
  // Nearly level rays meet the floor absurdly far away; treat them as misses.
  if (d.y > -1e-3 || o.y <= 0) return false;
  const t = -o.y / d.y;
  out.x = o.x + d.x * t;
  out.y = 0;
  out.z = o.z + d.z * t;
  return true;
}

/** Farther than any cast range: a "point at the horizon" target, clamped by resolveAim. */
export const HORIZON_DISTANCE = 1000;

/**
 * The floor target for a pointing ray. On the floor where the ray meets it;
 * if the ray is level or points up (aiming far, past the horizon), a point far
 * out in the ray's compass direction, so the aim follows the hand at maximum
 * range instead of freezing. Fails only for a ray pointing almost straight up
 * or down, which has no compass direction.
 *
 * @returns {boolean} whether `out` holds a target
 */
export function aimTarget(o, d, out) {
  if (floorHit(o, d, out)) return true;
  const flat = Math.hypot(d.x, d.z);
  if (flat < 0.05) return false;
  out.x = o.x + (d.x / flat) * HORIZON_DISTANCE;
  out.y = 0;
  out.z = o.z + (d.z / flat) * HORIZON_DISTANCE;
  return true;
}

/**
 * Phase 12 E2: the fence. A line `length` long across the aim, centred on
 * where it lands: from the left end to the right (direction × up, as
 * `Ability.side`).
 * @param {{x:number,z:number}} origin cast start on the floor
 * @param {{dirX:number,dirZ:number,distance:number}} aim from `resolveAim`
 * @param {number} length
 * @param {{x:number,z:number,dirX:number,dirZ:number,yaw:number}} out
 */
export function acrossLine(origin, aim, length, out) {
  const tx = origin.x + aim.dirX * aim.distance, tz = origin.z + aim.dirZ * aim.distance;
  // side = (dirX, 0, dirZ) × (0, 1, 0) = (-dirZ, 0, dirX)
  out.dirX = -aim.dirZ;
  out.dirZ = aim.dirX;
  out.x = tx - out.dirX * length / 2;
  out.z = tz - out.dirZ * length / 2;
  out.yaw = Math.atan2(out.dirX, out.dirZ);
  return out;
}

/**
 * Phase 12 E2: is the hand twisted on its side? `sideUp` is how far the
 * hand's sideways axis points up or down (the y of its unit +X, -1..1).
 * With a gap between switching on and off, so it doesn't flicker.
 */
export function twisted(sideUp, wasTwisted, on, off) {
  const a = Math.abs(sideUp);
  return wasTwisted ? a > off : a > on;
}
