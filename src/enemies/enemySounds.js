/**
 * Phase 12 E6 (devlog/Phase_12_Enemies/Plan.md): which enemy sounds to play
 * this frame. It watches the pool from frame to frame (a swing wound up, a
 * leap started, a boss attack landing...) and fills a small queue of
 * `{name, loud, pitch}`; GameSystem plays it. Pure (no Web Audio, no three.js),
 * node-tested, nothing allocated per frame.
 *
 * Footsteps: each walking bruiser or boss gets a step every `stride` metres
 * it actually moves (so they stop when it stops, and quicken when it hurries);
 * only the loudest step of a frame plays, quieter the further away it is.
 */
import { KIND } from './enemyKinds.js';
import { LEAP_NONE, LEAP_MARK, LEAP_AIR } from './stalkerLeap.js';
import { ATK_NONE, ATK_SLAM, ATK_BARRAGE, ATK_CHARGE, isAngry, warnTime } from './bossAttacks.js';

export const EAR = Object.freeze({
  /** Metres walked per footfall. */
  stride: { [KIND.bruiser]: 1.15, [KIND.boss]: 1.7 },
  /** A footfall's volume: 1 at your feet, 0 at `stepFar` metres. */
  stepFar: 18,
  /** A jump bigger than this in one frame is a respawn or a leap, not a step. */
  teleport: 1.5,
  /** Pitch of the boss's attack warning per attack: low slam, high charge. */
  warnPitch: { [ATK_SLAM]: 0.8, [ATK_BARRAGE]: 1, [ATK_CHARGE]: 1.25 },
});

const MAX_OUT = 16;

export class EnemyEars {
  /** @param {number} max the pool's size */
  constructor(max) {
    this.max = max;
    this.alive = new Uint8Array(max);
    this.wind = new Uint8Array(max);
    this.leap = new Uint8Array(max);
    this.atk = new Uint8Array(max);
    this.blow = new Uint8Array(max); // the boss's attack has passed its warning
    this.angry = new Uint8Array(max);
    this.walked = new Float32Array(max);
    this.lx = new Float32Array(max);
    this.lz = new Float32Array(max);
    this.cancels = 0;
    this.smashes = 0;
    this.blocked = 0;
    this.bossKills = 0;
    /** This frame's sounds (read `count` of them). */
    this.count = 0;
    this.out = Array.from({ length: MAX_OUT }, () => ({ name: '', loud: 1, pitch: 1 }));
  }

  /** Forget everything (a restart): the next frame sets the baseline quietly. */
  reset(p, walls, bolts) {
    this.alive.fill(0);
    this.sync(p, walls, bolts);
  }

  /** Take the running counts as they are now, without playing anything. */
  sync(p, walls, bolts) {
    this.cancels = p.leapsCancelled;
    this.smashes = walls ? walls.smashes : 0;
    this.blocked = bolts ? bolts.blocked : 0;
    this.bossKills = p.bossKills;
  }

  push(name, loud = 1, pitch = 1) {
    if (this.count >= MAX_OUT) return;
    const o = this.out[this.count++];
    o.name = name; o.loud = loud; o.pitch = pitch;
  }

  /**
   * Look at the pool after this frame's step and queue what to play.
   * @param {import('../imps/ImpPool.js').ImpPool} p
   * @param {number} hx your x
   * @param {number} hz your z
   * @param {import('../imps/iceWalls.js').Walls | null} walls
   * @param {import('./bossAttacks.js').Bolts | null} bolts
   */
  listen(p, hx, hz, walls, bolts, c = EAR) {
    this.count = 0;
    let step = 0, stepPitch = 1;
    const cancelled = p.leapsCancelled !== this.cancels;
    for (let i = 0; i < p.max; i++) {
      const k = p.kind[i];
      const live = p.alive[i] && !(p.dying[i] > 0);
      if (!live) { this.alive[i] = 0; continue; }
      const fresh = !this.alive[i];
      this.alive[i] = 1;
      if (fresh) {
        // A new arrival: take its state as it is now. The boss roars.
        this.wind[i] = p.windup[i] > 0 ? 1 : 0;
        this.leap[i] = p.leap[i];
        this.atk[i] = p.atk[i];
        this.blow[i] = 0;
        this.angry[i] = k === KIND.boss && isAngry(p, i) ? 1 : 0;
        this.walked[i] = 0;
        this.lx[i] = p.x[i]; this.lz[i] = p.z[i];
        if (k === KIND.boss) this.push('bossRoar');
        continue;
      }
      if (k === KIND.imp) continue;

      // Bruiser (and boss) swings: a growl as the arms go up, a whoosh as they come down.
      const w = p.windup[i] > 0 ? 1 : 0;
      if (w && !this.wind[i]) this.push('growl', 1, k === KIND.boss ? 0.7 : 1);
      else if (!w && this.wind[i] && !p.atk[i]) this.push('whoosh', 1, k === KIND.boss ? 0.75 : 1);
      this.wind[i] = w;

      // Footsteps for the big ones, by the distance they really walked.
      const sx = p.x[i] - this.lx[i], sz = p.z[i] - this.lz[i];
      this.lx[i] = p.x[i]; this.lz[i] = p.z[i];
      const stride = c.stride[k];
      if (stride) {
        const moved = Math.hypot(sx, sz);
        if (moved < c.teleport && !p.atk[i]) this.walked[i] += moved;
        if (this.walked[i] >= stride) {
          this.walked[i] -= stride;
          const loud = Math.max(0, 1 - Math.hypot(p.x[i] - hx, p.z[i] - hz) / c.stepFar);
          if (loud > step) { step = loud; stepPitch = k === KIND.boss ? 0.7 : 1; }
        }
      }

      // Stalker: a hiss as it marks the floor, a whoosh as it jumps, a thud landing.
      if (k === KIND.stalker) {
        const l = p.leap[i], was = this.leap[i];
        if (l === LEAP_MARK && was !== LEAP_MARK) this.push('stalkerHiss');
        else if (l === LEAP_AIR && was !== LEAP_AIR) this.push('whoosh', 0.8, 1.7);
        else if (l === LEAP_NONE && was === LEAP_AIR && !cancelled) this.push('heavyStep', 0.9, 1.6);
        this.leap[i] = l;
      }

      // Boss: a warning swell as an attack starts, then the blow itself.
      if (k === KIND.boss) {
        const a = p.atk[i], was = this.atk[i];
        if (a !== ATK_NONE && a !== was) { this.push('bossWarn', 1, c.warnPitch[a]); this.blow[i] = 0; }
        if (a !== ATK_NONE && !this.blow[i] && p.atkT[i] >= warnTime(p, i, a)) {
          this.blow[i] = 1;
          if (a === ATK_CHARGE) this.push('bossCharge');
        }
        if (a === ATK_NONE && was !== ATK_NONE) {
          if (was === ATK_SLAM) this.push('bossSlam');
          else if (was === ATK_BARRAGE) this.push('bossBolts');
        }
        this.atk[i] = a;
        const angry = isAngry(p, i) ? 1 : 0;
        if (angry && !this.angry[i]) this.push('bossRoar', 1, 1.2);
        this.angry[i] = angry;
      }
    }
    if (step > 0.03) this.push('heavyStep', step, stepPitch);
    this.cancels = p.leapsCancelled;

    // Ice: a wall smashed (bruiser, the boss's charge); a bolt stopped by one.
    if (walls && walls.smashes !== this.smashes) { this.smashes = walls.smashes; this.push('iceSmash'); }
    if (bolts && bolts.blocked !== this.blocked) { this.blocked = bolts.blocked; this.push('iceSmash', 0.45, 1.8); }
    if (p.bossKills !== this.bossKills) { this.bossKills = p.bossKills; this.push('bossDeath'); }
    return this.count;
  }
}
