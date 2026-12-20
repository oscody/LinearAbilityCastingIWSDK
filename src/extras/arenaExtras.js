/**
 * Phase 18 arena extras (devlog/Phase_18_ArenaExtras/Plan.md): the rules of
 * the mana crystals and the rune tiles. Pure: no three.js, no allocation per
 * frame, node-tested. Where they stand is `extrasSpots.ts`; how they look and
 * sound is `ArenaExtrasSystem.ts`.
 *
 * Mana crystals (owner 2026-12-16: "make it something that's a part of the
 * map"): a cluster grown round the foot of each outer cover pillar. Ice on
 * one (a shard into it, a shard landing by it, an ice line standing across
 * it) lights it; after a short fuse it blasts every enemy within `blast` m.
 * Then it is stumps, and grows back over `regrow` s.
 *
 * Rune tiles (owner: "make it 10x better"): a big rune cut into the floor of
 * each gate lane, where enemies walk in. Asleep it does nothing. Ice on it
 * wakes it for `armed` s: the next enemy to step on it sets it off. A frost
 * rune (north, south) freezes everything round it; a storm rune (east, west)
 * blasts and throws them back. Then it is spent and fills again over
 * `recharge` s.
 *
 * They work together: a crystal's blast wakes the rune of the gate beside it
 * (and lights any other grown crystal it reaches), so one shard at a crystal
 * can set a trap as well.
 *
 * Neither hurts the player.
 */
import { closestT } from '../imps/iceWalls.js';
import { hitCircle } from '../imps/impHits.js';
import { TINT } from '../imps/damageNumbers.js';

export const CRYSTAL = Object.freeze({
  /** A flying shard this close (flat) to the pillar's centre, below `top`, is in the cluster. */
  reach: 1.9,
  top: 2.2,
  /** A shard landing on the floor this close lights it too. */
  floorReach: 2.2,
  /** Seconds from lit to the blast (it flickers white: time to see it coming). */
  fuse: 0.5,
  /** Blast radius, metres. */
  blast: 5,
  /** Seconds to grow back; it can't be lit before then. */
  regrow: 30,
});

/** The blast: kills a plain imp (100 health), shatters frozen ones, throws them back. Not ice. */
export const CRYSTAL_EFFECT = Object.freeze({ damage: 100, knock: 1.6, shatter: true, tint: TINT.crystal });

export const CRYSTAL_STATE = Object.freeze({ grown: 0, lit: 1, broken: 2 });

export const RUNE = Object.freeze({
  /** The tile: a shard landing inside wakes it, an enemy inside sets it off. */
  radius: 2.2,
  /** Seconds it stays awake waiting for an enemy before it goes back to sleep (no cost). */
  armed: 25,
  /** Its last seconds awake, when it flickers. */
  fading: 5,
  /** Radius of what it does when set off. */
  nova: 3.6,
  /** Seconds spent before it can be woken again. */
  recharge: 18,
});

export const RUNE_KIND = Object.freeze({ frost: 0, storm: 1 });

/** What each kind does to everything within `RUNE.nova`. Frost is ice (Deep Frost makes it stronger). */
export const RUNE_EFFECTS = Object.freeze([
  // `slowAfter`: still slowed for 2 s once it thaws (review 2026-12-18: a plain `slow` of 2 s
  // ran out inside the 3.5 s freeze, so it did nothing for anything that froze).
  Object.freeze({ damage: 25, freeze: 3.5, slow: 2, slowAfter: 2, ice: true }),
  Object.freeze({ damage: 110, knock: 2.4, shatter: true, tint: TINT.storm }),
]);

export const RUNE_STATE = Object.freeze({ asleep: 0, armed: 1, spent: 2 });

export class ArenaExtras {
  /**
   * @param {ReadonlyArray<{x:number,z:number}>} crystals
   * @param {ReadonlyArray<{x:number,z:number,kind:number}>} runes
   */
  constructor(crystals, runes) {
    this.crystals = crystals;
    this.runes = runes;
    this.cState = new Uint8Array(crystals.length);
    /** Seconds in the current state (lit: of the fuse; broken: of the regrow). */
    this.cT = new Float32Array(crystals.length);
    /** Blasts so far, per crystal (the system plays each once). */
    this.cBlasts = new Uint16Array(crystals.length);
    this.rState = new Uint8Array(runes.length);
    this.rT = new Float32Array(runes.length);
    this.rNovas = new Uint16Array(runes.length);
    /** Totals since made (sounds, the coach, tests). */
    this.lights = 0;
    this.blasts = 0;
    this.regrows = 0;
    this.arms = 0;
    this.novas = 0;
    /** Enemies hit by blasts and runes so far. */
    this.hits = 0;
    /** Runes woken by a crystal's blast (the coach's chain card). */
    this.chains = 0;
    /** New games so far (the system drops what it was still showing from the last one). */
    this.resets = 0;
  }

  /** A new game: every crystal grown, every rune asleep. */
  reset() {
    this.cState.fill(CRYSTAL_STATE.grown);
    this.cT.fill(0);
    this.rState.fill(RUNE_STATE.asleep);
    this.rT.fill(0);
    this.resets++;
  }

  /** Runes awake now. */
  get awake() {
    let n = 0;
    for (let i = 0; i < this.rState.length; i++) if (this.rState[i] === RUNE_STATE.armed) n++;
    return n;
  }

  /** 0 = stumps .. 1 = fully grown. */
  grown(i) {
    return this.cState[i] === CRYSTAL_STATE.broken ? Math.min(1, this.cT[i] / CRYSTAL.regrow) : 1;
  }

  /** 0 = just lit .. 1 = the blast. */
  fuse(i) {
    return this.cState[i] === CRYSTAL_STATE.lit ? Math.min(1, this.cT[i] / CRYSTAL.fuse) : 0;
  }

  /** 0 = just spent .. 1 = can be woken (asleep or armed: 1). */
  charge(i) {
    return this.rState[i] === RUNE_STATE.spent ? Math.min(1, this.rT[i] / RUNE.recharge) : 1;
  }

  /** Seconds an armed rune has left awake (0 when not armed). */
  armedLeft(i) {
    return this.rState[i] === RUNE_STATE.armed ? Math.max(0, RUNE.armed - this.rT[i]) : 0;
  }

  /** Light crystal `i` (if grown). @returns {boolean} it was lit now */
  light(i) {
    if (i < 0 || this.cState[i] !== CRYSTAL_STATE.grown) return false;
    this.cState[i] = CRYSTAL_STATE.lit;
    this.cT[i] = 0;
    this.lights++;
    return true;
  }

  /** Wake rune `i` (if asleep). @returns {boolean} it woke now */
  arm(i) {
    if (i < 0 || this.rState[i] !== RUNE_STATE.asleep) return false;
    this.rState[i] = RUNE_STATE.armed;
    this.rT[i] = 0;
    this.arms++;
    return true;
  }

  /**
   * A flying shard is at (x, y, z).
   * @returns {number} the grown crystal it is in (now lit), or -1: the shard bursts there
   */
  shardAt(x, y, z) {
    if (y > CRYSTAL.top) return -1;
    const i = this.crystalNear(x, z, CRYSTAL.reach);
    return i >= 0 && this.light(i) ? i : -1;
  }

  /**
   * A shard flew from (x0, y0, z0) to (x1, y1, z1) this frame. The whole step
   * is tested, not just where it ended (review 2026-12-18: at 30 frames a
   * second a shard moves a metre a frame, and a shot across the edge of a
   * cluster hit or missed by the frame rate).
   * @param {Float32Array} [out] `out[0]` = how far along the step (0..1) it met the cluster
   * @returns {number} the grown crystal it went into (now lit), or -1
   */
  shardThrough(x0, y0, z0, x1, y1, z1, out) {
    const sx = x1 - x0, sz = z1 - z0, ll = sx * sx + sz * sz;
    let best = -1, bestT = 2;
    for (let i = 0; i < this.crystals.length; i++) {
      if (this.cState[i] !== CRYSTAL_STATE.grown) continue;
      const ex = x0 - this.crystals[i].x, ez = z0 - this.crystals[i].z;
      // Where the step is inside the cluster's circle: t in [t0, t1].
      let t0 = 0, t1 = 1;
      if (ll > 1e-12) {
        const b = ex * sx + ez * sz, c = ex * ex + ez * ez - CRYSTAL.reach * CRYSTAL.reach;
        const disc = b * b - ll * c;
        if (disc < 0) continue;
        const root = Math.sqrt(disc);
        t0 = Math.max(0, (-b - root) / ll); t1 = Math.min(1, (-b + root) / ll);
        if (t0 > t1) continue;
      } else if (ex * ex + ez * ez > CRYSTAL.reach * CRYSTAL.reach) continue;
      // ...and below the top of the cluster somewhere in that stretch.
      const ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1;
      if (Math.min(ya, yb) > CRYSTAL.top) continue;
      const t = ya <= CRYSTAL.top ? t0 : t0 + (t1 - t0) * (ya - CRYSTAL.top) / (ya - yb);
      if (t < bestT) { bestT = t; best = i; }
    }
    if (best < 0) return -1;
    if (out) out[0] = bestT;
    this.light(best);
    return best;
  }

  /**
   * A shard landed on the floor at (x, z), or burst on an enemy standing
   * there (`body` = its radius): lights a crystal by it, wakes a rune under
   * it. With a body it is the enemy that counts, as when one steps on an
   * awake rune (review 2026-12-18: the point where the shard touched the
   * enemy was used, so a shot from outside the tile could miss it).
   */
  landedAt(x, z, body = 0) {
    this.light(this.crystalNear(x, z, CRYSTAL.floorReach + body));
    this.arm(this.runeNear(x, z, RUNE.radius + body));
  }

  /** @returns {number} the nearest crystal within `reach` (flat) of (x, z), or -1 */
  crystalNear(x, z, reach) {
    return nearest(this.crystals, x, z, reach);
  }

  /** @returns {number} the nearest rune whose centre is within `reach` of (x, z), or -1 */
  runeNear(x, z, reach) {
    return nearest(this.runes, x, z, reach);
  }

  /**
   * One frame.
   * @param {number} dt seconds (0 while paused)
   * @param {import('../imps/ImpPool.js').ImpPool | null} pool
   * @param {import('../imps/iceWalls.js').Walls | null} walls standing ice lines
   */
  step(dt, pool, walls) {
    if (walls && walls.count > 0) this.touchedByIce(walls);
    const C = this.crystals, R = this.runes;
    for (let i = 0; i < C.length; i++) {
      const s = this.cState[i];
      if (s === CRYSTAL_STATE.grown) continue;
      this.cT[i] += dt;
      if (s === CRYSTAL_STATE.lit && this.cT[i] >= CRYSTAL.fuse) this.blast(i, pool);
      else if (s === CRYSTAL_STATE.broken && this.cT[i] >= CRYSTAL.regrow) {
        this.cState[i] = CRYSTAL_STATE.grown;
        this.cT[i] = 0;
        this.regrows++;
      }
    }
    for (let i = 0; i < R.length; i++) {
      const s = this.rState[i];
      if (s === RUNE_STATE.asleep) continue;
      this.rT[i] += dt;
      if (s === RUNE_STATE.armed) {
        if (pool && steppedOn(pool, R[i].x, R[i].z, RUNE.radius)) this.nova(i, pool);
        else if (this.rT[i] >= RUNE.armed) { this.rState[i] = RUNE_STATE.asleep; this.rT[i] = 0; }
      } else if (this.rT[i] >= RUNE.recharge) {
        this.rState[i] = RUNE_STATE.asleep;
        this.rT[i] = 0;
      }
    }
  }

  /** An ice crown opened here: crystals it reaches light, runes whose middle is inside wake. */
  iceRing(x, z, r) {
    const C = this.crystals, R = this.runes;
    for (let i = 0; i < C.length; i++) {
      if (this.cState[i] === CRYSTAL_STATE.grown && Math.hypot(C[i].x - x, C[i].z - z) <= r + CRYSTAL.reach) this.light(i);
    }
    for (let i = 0; i < R.length; i++) {
      if (this.rState[i] === RUNE_STATE.asleep && Math.hypot(R[i].x - x, R[i].z - z) <= r) this.arm(i);
    }
  }

  /** An ice line standing across a crystal lights it; across a rune's middle wakes it. */
  touchedByIce(walls) {
    const C = this.crystals, R = this.runes;
    for (let w = 0; w < walls.max; w++) {
      if (!walls.on[w] || walls.broken[w]) continue;
      const o = w * 5, r = walls.seg[o + 4];
      if (r <= 0) continue;
      const ax = walls.seg[o], az = walls.seg[o + 1], bx = walls.seg[o + 2], bz = walls.seg[o + 3];
      for (let i = 0; i < C.length; i++) {
        if (this.cState[i] === CRYSTAL_STATE.grown && segDistance(ax, az, bx, bz, C[i].x, C[i].z) <= r + CRYSTAL.reach) this.light(i);
      }
      for (let i = 0; i < R.length; i++) {
        if (this.rState[i] === RUNE_STATE.asleep && segDistance(ax, az, bx, bz, R[i].x, R[i].z) <= r + RUNE.radius * 0.5) this.arm(i);
      }
    }
  }

  blast(i, pool) {
    const c = this.crystals[i];
    this.cState[i] = CRYSTAL_STATE.broken;
    this.cT[i] = 0;
    this.cBlasts[i]++;
    this.blasts++;
    if (pool) this.hits += hitCircle(pool, c.x, c.z, CRYSTAL.blast, CRYSTAL_EFFECT);
    // It reaches further things: another grown crystal goes too, a sleeping rune wakes.
    for (let k = 0; k < this.crystals.length; k++) {
      if (k !== i && near(this.crystals[k], c.x, c.z, CRYSTAL.blast + CRYSTAL.reach)) this.light(k);
    }
    for (let k = 0; k < this.runes.length; k++) {
      if (near(this.runes[k], c.x, c.z, CRYSTAL.blast + RUNE.radius) && this.arm(k)) this.chains++;
    }
  }

  nova(i, pool) {
    const r = this.runes[i];
    this.rState[i] = RUNE_STATE.spent;
    this.rT[i] = 0;
    this.rNovas[i]++;
    this.novas++;
    this.hits += hitCircle(pool, r.x, r.z, RUNE.nova, RUNE_EFFECTS[r.kind] ?? RUNE_EFFECTS[0]);
    for (let k = 0; k < this.crystals.length; k++) {
      if (near(this.crystals[k], r.x, r.z, RUNE.nova + CRYSTAL.reach)) this.light(k);
    }
  }
}

function near(spot, x, z, reach) {
  const dx = spot.x - x, dz = spot.z - z;
  return dx * dx + dz * dz <= reach * reach;
}

function nearest(spots, x, z, reach) {
  let best = -1, bestD = reach * reach;
  for (let i = 0; i < spots.length; i++) {
    const dx = x - spots[i].x, dz = z - spots[i].z, d = dx * dx + dz * dz;
    if (d <= bestD) { bestD = d; best = i; }
  }
  return best;
}

function segDistance(ax, az, bx, bz, px, pz) {
  const t = closestT(ax, az, bx, bz, px, pz);
  return Math.hypot(px - (ax + (bx - ax) * t), pz - (az + (bz - az) * t));
}

/** Any live enemy with part of its body inside the circle. */
function steppedOn(p, x, z, radius) {
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const dx = p.x[i] - x, dz = p.z[i] - z, r = radius + p.radius[i];
    if (dx * dx + dz * dz <= r * r) return true;
  }
  return false;
}
