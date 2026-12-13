/**
 * Phase 12 E2 (devlog/Phase_12_Enemies/Plan.md): ice pillars as a wall.
 * While an ice line from level 5 up (5-8; 9-10 are the crown) stands, it is a strip on the floor
 * (a capsule: segment A-B, radius r) that imps can't walk through. Pure,
 * no three.js, no allocation per frame: node-tested.
 *
 * Ice claims a slot when it casts, moves B out as its pillars rise, and
 * frees the slot when they sink.
 */

/** At most this many ice walls at once (one player casts one at a time; spare for later). */
export const MAX_WALLS = 6;
/** Imps aim this far past a wall's end to get round it, metres. */
export const ROUND_MARGIN = 0.35;

export class Walls {
  constructor(max = MAX_WALLS) {
    this.max = max;
    /** Per slot: ax, az, bx, bz, r. */
    this.seg = new Float32Array(max * 5);
    this.on = new Uint8Array(max);
    /** Phase 12 E3: smashed by a bruiser or the boss. A broken wall blocks
     *  nobody; the ice that owns it sees this and shatters. */
    this.broken = new Uint8Array(max);
    /** Walls smashed so far (sounds, tests). */
    this.smashes = 0;
    this.count = 0;
  }

  /** @returns {number} a free slot, or -1 */
  claim() {
    for (let i = 0; i < this.max; i++) {
      if (this.on[i]) continue;
      this.on[i] = 1;
      this.broken[i] = 0;
      this.count++;
      this.set(i, 0, 0, 0, 0, 0);
      return i;
    }
    return -1;
  }

  set(i, ax, az, bx, bz, r) {
    const o = i * 5;
    this.seg[o] = ax; this.seg[o + 1] = az; this.seg[o + 2] = bx; this.seg[o + 3] = bz; this.seg[o + 4] = r;
  }

  free(i) {
    if (i < 0 || i >= this.max || !this.on[i]) return;
    this.on[i] = 0;
    this.broken[i] = 0;
    this.count--;
  }

  /** Break slot i (a bruiser or the boss smashed it). */
  smash(i) {
    if (i < 0 || i >= this.max || !this.on[i] || this.broken[i]) return;
    this.broken[i] = 1;
    this.smashes++;
  }

  clear() {
    this.on.fill(0);
    this.broken.fill(0);
    this.count = 0;
  }
}

/** Closest point on segment A-B to P, as the fraction t (0..1) along it. */
export function closestT(ax, az, bx, bz, px, pz) {
  const ex = bx - ax, ez = bz - az;
  const ll = ex * ex + ez * ez;
  if (ll < 1e-9) return 0;
  return Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / ll));
}

/** Shortest distance between segments P-Q and A-B. */
export function segSegDistance(px, pz, qx, qz, ax, az, bx, bz) {
  // Crossing: the two segments intersect.
  const d1x = qx - px, d1z = qz - pz, d2x = bx - ax, d2z = bz - az;
  const den = d1x * d2z - d1z * d2x;
  if (Math.abs(den) > 1e-9) {
    const s = ((ax - px) * d2z - (az - pz) * d2x) / den;
    const u = ((ax - px) * d1z - (az - pz) * d1x) / den;
    if (s >= 0 && s <= 1 && u >= 0 && u <= 1) return 0;
  }
  let best = Infinity;
  let t = closestT(ax, az, bx, bz, px, pz);
  best = Math.min(best, Math.hypot(px - (ax + d2x * t), pz - (az + d2z * t)));
  t = closestT(ax, az, bx, bz, qx, qz);
  best = Math.min(best, Math.hypot(qx - (ax + d2x * t), qz - (az + d2z * t)));
  t = closestT(px, pz, qx, qz, ax, az);
  best = Math.min(best, Math.hypot(ax - (px + d1x * t), az - (pz + d1z * t)));
  t = closestT(px, pz, qx, qz, bx, bz);
  best = Math.min(best, Math.hypot(bx - (px + d1x * t), bz - (pz + d1z * t)));
  return best;
}

/**
 * If a wall stands between (x, z) and the player (tx, tz), the way round it:
 * writes into `out` [x, z] the point just past the end of the wall that makes
 * the shorter path, on this side of it.
 * @param {Walls} w
 * @param {number} R the walker's radius
 * @param {Float32Array | number[]} out
 * @returns {boolean} whether a wall is in the way
 */
export function wayRound(w, x, z, tx, tz, R, out) {
  if (w.count === 0) return false;
  let found = false, bestLen = Infinity;
  for (let i = 0; i < w.max; i++) {
    if (!w.on[i] || w.broken[i]) continue;
    const o = i * 5;
    const ax = w.seg[o], az = w.seg[o + 1], bx = w.seg[o + 2], bz = w.seg[o + 3], r = w.seg[o + 4];
    if (r <= 0) continue;
    const clear = r + R;
    if (segSegDistance(x, z, tx, tz, ax, az, bx, bz) >= clear) continue;
    // Along the wall (unit) and its normal toward the walker.
    let ux = bx - ax, uz = bz - az;
    const len = Math.hypot(ux, uz);
    if (len < 1e-4) { ux = 1; uz = 0; } else { ux /= len; uz /= len; }
    let nx = -uz, nz = ux;
    if ((x - ax) * nx + (z - az) * nz < 0) { nx = -nx; nz = -nz; }
    const reach = clear + ROUND_MARGIN;
    // Where the walker is along the wall: beside it, or already past an end.
    const along = (x - ax) * ux + (z - az) * uz;
    for (let e = 0; e < 2; e++) {
      const endX = e === 0 ? ax - ux * reach : bx + ux * reach;
      const endZ = e === 0 ? az - uz * reach : bz + uz * reach;
      // Beside the wall: aim past the end on this side. Already past that end:
      // round the corner, to the player's side (else the line from the first
      // point still clips the end and it would wait there).
      const past = e === 0 ? along < -clear : along > len + clear;
      const k = past ? -reach : reach;
      const ex = endX + nx * k, ez = endZ + nz * k;
      const L = Math.hypot(ex - x, ez - z) + Math.hypot(tx - ex, tz - ez);
      if (L < bestLen) { bestLen = L; out[0] = ex; out[1] = ez; found = true; }
    }
  }
  return found;
}

/**
 * Push a walker at (x, z) out of every wall. Writes the result to `out`.
 * @returns {boolean} whether it was inside one
 */
export function pushOut(w, x, z, R, out) {
  out[0] = x; out[1] = z;
  if (w.count === 0) return false;
  let moved = false;
  for (let i = 0; i < w.max; i++) {
    if (!w.on[i] || w.broken[i]) continue;
    const o = i * 5;
    const ax = w.seg[o], az = w.seg[o + 1], bx = w.seg[o + 2], bz = w.seg[o + 3], r = w.seg[o + 4];
    if (r <= 0) continue;
    const t = closestT(ax, az, bx, bz, out[0], out[1]);
    const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
    let dx = out[0] - cx, dz = out[1] - cz;
    const d = Math.hypot(dx, dz);
    const clear = r + R;
    if (d >= clear) continue;
    if (d < 1e-4) {
      // Dead on the line: out along the normal (or +x for a wall with no length yet).
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-4) { dx = 1; dz = 0; } else { dx = -(bz - az) / len; dz = (bx - ax) / len; }
    } else { dx /= d; dz /= d; }
    out[0] = cx + dx * clear;
    out[1] = cz + dz * clear;
    moved = true;
  }
  return moved;
}

/**
 * Phase 12 E3: the standing wall a body of radius R at (x, z) is pressed
 * against (within `touch` of its surface), or -1.
 */
export function wallTouching(w, x, z, R, touch = 0.12) {
  for (let i = 0; i < w.max; i++) {
    if (!w.on[i] || w.broken[i]) continue;
    const o = i * 5, r = w.seg[o + 4];
    if (r <= 0) continue;
    const ax = w.seg[o], az = w.seg[o + 1], bx = w.seg[o + 2], bz = w.seg[o + 3];
    const t = closestT(ax, az, bx, bz, x, z);
    const cx = ax + (bx - ax) * t - x, cz = az + (bz - az) * t - z;
    const reach = r + R + touch;
    if (cx * cx + cz * cz <= reach * reach) return i;
  }
  return -1;
}
