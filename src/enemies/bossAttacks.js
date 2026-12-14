/**
 * Phase 12 E5 (devlog/Phase_12_Enemies/Plan.md): the boss's three attacks.
 * Pure, no three.js, no allocation per frame, node-tested.
 *
 * Every `every` seconds the boss stops and does one, each with a warning on
 * the floor first (donor "Obsidian Warden", game.ts 2690-2870):
 *   SLAM    you're close: a ring round it fills in for `slam.warn` s, then
 *           everything inside `slam.radius` is hit. Step out of the ring.
 *   BARRAGE you're further: it glows, then throws a fan of slow bolts at
 *           where you stand. Step sideways between them (ice stops them).
 *   CHARGE  you're far: a lane on the floor points at you for `charge.warn`
 *           s, then it rushes down it. Step out of the lane. A snare slows
 *           the rush; it crashes through ice.
 * At half health it is angry: shorter warnings, attacks more often, more
 * and faster bolts. Hits go in the pool's running `landHits`/`landDamage`
 * (as a stalker's landing), so the game counts them the same way.
 */
import { KIND } from './enemyKinds.js';
import { wallTouching } from '../imps/iceWalls.js';

export const BOSS = Object.freeze({
  /** Seconds between attacks (the first comes this long after it walks in). */
  every: 5.5,
  firstAfter: 4,
  /** Angry (health below `angryAt` of full): warnings × `angryWarn`,
   *  time between attacks × `angryEvery`. */
  angryAt: 0.5,
  angryWarn: 0.72,
  angryEvery: 0.7,
  /** Donor ring 6.2 m with a 1.15 s warning; ours is smaller so you can
   *  slide out of it from where it stands (1.75 m) in time (~0.6 s). */
  slam: { radius: 3.5, warn: 1.15, damage: 25, reach: 3.0 },
  /** A fan of `count` bolts (`angryCount` angry) `spread` radians wide,
   *  flying at chest height. Hit if a bolt passes within `hitRadius` of you. */
  barrage: { warn: 0.75, count: 5, angryCount: 7, spread: 1.05, speed: 6.5, angrySpeed: 8, life: 3.2, hitRadius: 0.5, damage: 12, height: 1.35, max: 9 },
  /** Lane `over` metres past you; rush at `speed` (donor 16.5; less in VR),
   *  ×`rootSpeed` while snared (donor: snare slows it 65%). Hit if its body
   *  passes within `hitPad` of you. Only from `min` m away. */
  charge: { warn: 1.0, speed: 11, rootSpeed: 0.35, over: 3, max: 16, min: 5, hitPad: 0.35, damage: 22 },
});

export const ATK_NONE = 0, ATK_SLAM = 1, ATK_BARRAGE = 2, ATK_CHARGE = 3;

/** Bolts in flight. One per game, made once. */
export class Bolts {
  constructor(max = 32) {
    this.max = max;
    this.x = new Float32Array(max);
    this.z = new Float32Array(max);
    this.dx = new Float32Array(max);
    this.dz = new Float32Array(max);
    this.speed = new Float32Array(max);
    this.life = new Float32Array(max);
    this.alive = new Uint8Array(max);
    this.count = 0;
    /** Running counts: fired, hit you, stopped by ice. */
    this.fired = 0;
    this.hits = 0;
    this.blocked = 0;
  }

  fire(x, z, dx, dz, speed, life) {
    for (let i = 0; i < this.max; i++) {
      if (this.alive[i]) continue;
      this.alive[i] = 1;
      this.x[i] = x; this.z[i] = z; this.dx[i] = dx; this.dz[i] = dz;
      this.speed[i] = speed; this.life[i] = life;
      this.count++;
      this.fired++;
      return i;
    }
    return -1;
  }

  clear() {
    this.alive.fill(0);
    this.count = 0;
  }
}

/** Health share below which the boss is angry. */
export const isAngry = (p, i, c = BOSS) => p.maxHp[i] > 0 && p.hp[i] < p.maxHp[i] * c.angryAt;

/** How long the warning of attack `atk` lasts for boss `i` now. */
export function warnTime(p, i, atk, c = BOSS) {
  const w = atk === ATK_SLAM ? c.slam.warn : atk === ATK_BARRAGE ? c.barrage.warn : c.charge.warn;
  return w * (isAngry(p, i, c) ? c.angryWarn : 1);
}

/**
 * Advance every boss's attacks and every bolt. Call before `stepImps`
 * (which leaves an attacking boss alone).
 * @param {import('../imps/ImpPool.js').ImpPool} p
 * @param {Bolts} bolts
 * @param {number} dt
 * @param {number} hx your x
 * @param {number} hz your z
 * @param {import('../imps/iceWalls.js').Walls | null} [walls]
 * @param {number} [wallRadius] the courtyard wall (a charge stops there)
 * @param {typeof BOSS} [c]
 */
export function stepBoss(p, bolts, dt, hx, hz, walls = null, wallRadius = 27.5, c = BOSS) {
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.kind[i] !== KIND.boss) continue;
    if (p.dying[i] > 0) { p.atk[i] = ATK_NONE; continue; }
    // Ice 10× (review 2026-12-13): frozen, its attack breaks off (a charge stops dead) and no new one starts.
    if (p.freeze && p.freeze[i] > 0) { if (p.atk[i]) endAttack(p, i, c); continue; }
    const dx = hx - p.x[i], dz = hz - p.z[i];
    const d = Math.hypot(dx, dz) || 1e-6;
    const atk = p.atk[i];
    if (atk === ATK_NONE) {
      p.atkCd[i] -= dt;
      if (p.atkCd[i] > 0 || p.windup[i] > 0) continue;
      // Close: slam. Far: charge or barrage, taking turns.
      let pick = ATK_NONE;
      if (d <= c.slam.reach) pick = ATK_SLAM;
      else if (d >= c.charge.min && (p.atkTurn[i] & 1) === 0) pick = ATK_CHARGE;
      else pick = ATK_BARRAGE;
      p.atk[i] = pick;
      p.atkT[i] = 0;
      p.atkHit[i] = 0;
      p.atkTurn[i]++;
      p.windup[i] = 0;
      p.heading[i] = Math.atan2(dx, dz);
      // Where it goes: the charge's lane, locked now (that is the warning).
      p.atkDX[i] = dx / d; p.atkDZ[i] = dz / d;
      p.atkLen[i] = Math.min(c.charge.max, d + c.charge.over);
      p.atkX[i] = p.x[i]; p.atkZ[i] = p.z[i];
      p.bossAttacks++;
      continue;
    }
    p.atkT[i] += dt;
    const warn = warnTime(p, i, atk, c);
    if (atk !== ATK_CHARGE) p.heading[i] = Math.atan2(dx, dz); // it watches you
    if (p.atkT[i] < warn) continue;

    if (atk === ATK_SLAM) {
      const r = c.slam.radius;
      if (d <= r) hitYou(p, c.slam.damage);
      endAttack(p, i, c);
    } else if (atk === ATK_BARRAGE) {
      const angry = isAngry(p, i, c);
      const n = angry ? c.barrage.angryCount : c.barrage.count;
      const speed = angry ? c.barrage.angrySpeed : c.barrage.speed;
      const aim = Math.atan2(dx, dz);
      const front = p.radius[i] + 0.2;
      for (let k = 0; k < n; k++) {
        const a = aim + (n > 1 ? (k / (n - 1) - 0.5) * c.barrage.spread : 0);
        const ux = Math.sin(a), uz = Math.cos(a);
        bolts.fire(p.x[i] + ux * front, p.z[i] + uz * front, ux, uz, speed, c.barrage.life);
      }
      endAttack(p, i, c);
    } else {
      // The rush, down the lane locked at the start.
      const speed = c.charge.speed * (p.root[i] > 0 ? c.charge.rootSpeed : 1);
      const left = p.atkLen[i] - p.atkRun[i];
      const step = Math.min(left, speed * dt);
      p.atkRun[i] += step;
      p.x[i] += p.atkDX[i] * step;
      p.z[i] += p.atkDZ[i] * step;
      p.heading[i] = Math.atan2(p.atkDX[i], p.atkDZ[i]);
      if (walls && walls.count > 0) {
        const w = wallTouching(walls, p.x[i], p.z[i], p.radius[i]);
        if (w >= 0) walls.smash(w); // it crashes straight through
      }
      if (!p.atkHit[i]) {
        const ex = hx - p.x[i], ez = hz - p.z[i], reach = p.radius[i] + c.charge.hitPad;
        if (ex * ex + ez * ez <= reach * reach) { p.atkHit[i] = 1; hitYou(p, c.charge.damage); }
      }
      const atWall = Math.hypot(p.x[i], p.z[i]) >= wallRadius - p.radius[i];
      if (p.atkRun[i] >= p.atkLen[i] - 1e-4 || atWall || p.atkT[i] - warn > 4) endAttack(p, i, c);
    }
  }
  stepBolts(bolts, dt, hx, hz, walls, p, c);
}

/** A hit on you: counted, and the biggest since the game last read them
 *  (GameSystem zeroes `landDamage` after reading). */
function hitYou(p, damage) {
  p.landHits++;
  if (damage > p.landDamage) p.landDamage = damage;
}

function endAttack(p, i, c) {
  p.atk[i] = ATK_NONE;
  p.atkT[i] = 0;
  p.atkRun[i] = 0;
  p.atkCd[i] = c.every * (isAngry(p, i, c) ? c.angryEvery : 1);
  p.attackCd[i] = Math.max(p.attackCd[i], 0.8); // no swing straight after
}

/** Cancel boss `i`'s attack (death, a restart). */
export function cancelAttack(p, i, c = BOSS) {
  if (p.atk[i]) endAttack(p, i, c);
}

function stepBolts(b, dt, hx, hz, walls, p, c) {
  if (b.count === 0) return;
  const hr = c.barrage.hitRadius;
  for (let k = 0; k < b.max; k++) {
    if (!b.alive[k]) continue;
    b.life[k] -= dt;
    const s = b.speed[k] * dt;
    // Closest approach to you along this frame's step (fast bolts can't skip past).
    const x0 = b.x[k], z0 = b.z[k];
    const t = Math.max(0, Math.min(s, (hx - x0) * b.dx[k] + (hz - z0) * b.dz[k]));
    const cx = x0 + b.dx[k] * t - hx, cz = z0 + b.dz[k] * t - hz;
    b.x[k] = x0 + b.dx[k] * s;
    b.z[k] = z0 + b.dz[k] * s;
    let gone = b.life[k] <= 0;
    if (!gone && cx * cx + cz * cz <= hr * hr) {
      b.hits++;
      hitYou(p, c.barrage.damage);
      gone = true;
    } else if (!gone && walls && walls.count > 0 && wallTouching(walls, b.x[k], b.z[k], 0.15, 0) >= 0) {
      b.blocked++;
      gone = true;
    }
    if (gone) { b.alive[k] = 0; b.count--; }
  }
}
