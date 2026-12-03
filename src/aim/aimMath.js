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
