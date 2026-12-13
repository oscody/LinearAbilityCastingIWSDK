/**
 * Frost on the floor slows imps (owner, 2026-12-13): "as long as the glacier
 * or frost is active and the enemies are on it they should be frozen or
 * moving slow".
 *
 * Every frost patch a spell lays (ice pillars, shards, the crown) is recorded
 * here as a circle with a lifetime: CastSystem wraps its decal `spawn`, so
 * no spell has to know about this. Each frame ImpSystem calls `chill()`,
 * which keeps every imp standing on live frost slowed (the same slow a hit
 * gives: × `IMPS.slowFactor`), and for `HOLD` seconds after it steps off.
 *
 * Fixed arrays, no allocation per frame. When all slots are taken the patch
 * with the least time left is replaced.
 */
const MAX = 256;
/** Share of a patch's radius that counts as frost (its edge is ragged and faint). */
const COVER = 0.8;
/** Share of a patch's life that counts (it fades out at the end). */
const LIVE = 0.9;
/** Seconds an imp stays slowed after leaving the frost. */
export const HOLD = 0.3;

export const frostField = {
  x: new Float32Array(MAX),
  z: new Float32Array(MAX),
  r2: new Float32Array(MAX),
  left: new Float32Array(MAX),
  /** Live patches (for tests and the perf readout). */
  live: 0,

  /** Record a frost patch at (x, z), `radius` metres, lasting `life` seconds. */
  add(x, z, radius, life) {
    if (!(radius > 0) || !(life > 0)) return;
    let slot = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.left[i] <= 0) { slot = i; break; }
      if (this.left[i] < this.left[slot]) slot = i;
    }
    if (this.left[slot] <= 0) this.live++;
    const r = radius * COVER;
    this.x[slot] = x;
    this.z[slot] = z;
    this.r2[slot] = r * r;
    this.left[slot] = life * LIVE;
  },

  /** Age every patch by `dt` seconds. */
  step(dt) {
    if (this.live === 0) return;
    let live = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.left[i] <= 0) continue;
      this.left[i] -= dt;
      if (this.left[i] > 0) live++;
    }
    this.live = live;
  },

  /** Keep every imp of pool `p` that stands on live frost slowed. */
  chill(p, hold = HOLD) {
    if (this.live === 0 || !p) return;
    for (let k = 0; k < MAX; k++) {
      if (this.left[k] <= 0) continue;
      const fx = this.x[k], fz = this.z[k], r2 = this.r2[k];
      for (let i = 0; i < p.max; i++) {
        if (!p.alive[i] || p.dying[i] > 0) continue;
        const dx = p.x[i] - fx, dz = p.z[i] - fz;
        if (dx * dx + dz * dz < r2 && p.slow[i] < hold) p.slow[i] = hold;
      }
    }
  },

  /** No frost anywhere (a restart, the title). */
  clear() {
    this.left.fill(0);
    this.live = 0;
  },
};
