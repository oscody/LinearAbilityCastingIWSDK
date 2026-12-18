/**
 * Phase 10: every imp is a row in these fixed arrays, not an entity or an
 * Object3D (VR_BEST_PRACTICES rule 3: object count costs CPU time). Made once
 * at start-up; spawning and killing allocate nothing. No three.js, no DOM, so
 * it runs in node tests.
 */
import { KINDS } from '../enemies/enemyKinds.js';
import { DMG } from './damageNumbers.js';

/** Shatters one frame can queue for their burst (more are still shattered, without a burst). */
export const SHATTER_QUEUE = 16;

export class ImpPool {
  /** @param {number} max slots */
  constructor(max) {
    this.max = max;
    this.x = new Float32Array(max);
    this.z = new Float32Array(max);
    /** Facing, radians: forward is (sin h, cos h) on x/z, as `rotation.y`. */
    this.heading = new Float32Array(max);
    this.hp = new Float32Array(max);
    /** Seconds left slowed, rooted, and of the hit flash. */
    this.slow = new Float32Array(max);
    this.root = new Float32Array(max);
    /** Seconds frozen solid by ice pillars or a crown (owner 2026-12-13): no walking, swinging or leaping. */
    this.freeze = new Float32Array(max);
    /** The freeze it started with (for the thaw ring and shell), and seconds before it can freeze again. */
    this.freezeMax = new Float32Array(max);
    this.iceImmune = new Float32Array(max);
    /** Ice 10× item 1: shatters waiting for their burst (ShardSystem drains them). */
    this.shatterX = new Float32Array(SHATTER_QUEUE);
    this.shatterZ = new Float32Array(SHATTER_QUEUE);
    this.shatterSlot = new Int16Array(SHATTER_QUEUE);
    this.shatterN = 0;
    /** Phase 18: hits waiting to be shown as floating numbers (`damageNumbers.js`). */
    this.dmgSlot = new Int16Array(DMG.queue);
    this.dmgAmount = new Float32Array(DMG.queue);
    this.dmgFlags = new Uint8Array(DMG.queue);
    this.dmgTint = new Uint8Array(DMG.queue);
    this.dmgTick = new Uint8Array(DMG.queue);
    this.dmgN = 0;
    this.flash = new Float32Array(max);
    /** Seconds left of the death pop (> 0: dying, no longer walks or takes hits). */
    this.dying = new Float32Array(max);
    /** Seconds since it appeared. */
    this.age = new Float32Array(max);
    /** Phase 11: seconds until it can hit the player again. */
    this.attackCd = new Float32Array(max);
    /** Phase 11: walking speed, m/s (0 = the default `IMPS.speed`); waves raise it. */
    this.speed = new Float32Array(max);
    this.alive = new Uint8Array(max);
    /** How many are alive. */
    this.count = 0;
    /** Imps killed since made (each counted once, when its health ran out). */
    this.kills = 0;
    /** Phase 11 G5: spell hits that landed (each imp once per hit), for the hit sound. */
    this.hits = 0;
    /** Phase 11 G6: snare combos landed, and per imp the seconds left of its combo burst. */
    this.combos = 0;
    /** Ice 10×: freezes started, shatters, and bruisers that broke out (for buzzes, sounds and tests). */
    this.freezes = 0;
    this.shatters = 0;
    this.breakouts = 0;
    this.combo = new Float32Array(max);
    /** Phase 12 health bars: health at spawn, and the trailing chunk (0..1 of it). */
    this.maxHp = new Float32Array(max);
    this.trail = new Float32Array(max);
    /** Phase 12 E1: kind (`KIND`), and from it the body's radius and height
     *  (metres) and what one of its hits does to you. */
    this.kind = new Uint8Array(max);
    this.radius = new Float32Array(max);
    this.height = new Float32Array(max);
    this.damage = new Float32Array(max);
    /** Phase 12 E3: seconds left of a swing's wind-up (0 = none), and how
     *  long it has been pushing on ice to smash it. */
    this.windup = new Float32Array(max);
    this.smash = new Float32Array(max);
    /** Phase 12 E4, the stalker's leap (`stalkerLeap.js`): state (0 none,
     *  1 mark, 2 air), its time, the start and the mark, the time to the
     *  next one, and the height off the floor now. */
    this.leap = new Uint8Array(max);
    this.leapT = new Float32Array(max);
    this.leapSX = new Float32Array(max);
    this.leapSZ = new Float32Array(max);
    this.leapX = new Float32Array(max);
    this.leapZ = new Float32Array(max);
    this.leapCd = new Float32Array(max);
    this.lift = new Float32Array(max);
    /** Phase 12 E5, the boss's attacks (`bossAttacks.js`): which one (0
     *  none, 1 slam, 2 barrage, 3 charge), its time, whether the charge has
     *  hit you, how many it has done, time to the next; the charge's start,
     *  direction, length and how far it has run. */
    this.atk = new Uint8Array(max);
    this.atkT = new Float32Array(max);
    this.atkHit = new Uint8Array(max);
    this.atkTurn = new Uint8Array(max);
    this.atkCd = new Float32Array(max);
    this.atkX = new Float32Array(max);
    this.atkZ = new Float32Array(max);
    this.atkDX = new Float32Array(max);
    this.atkDZ = new Float32Array(max);
    this.atkLen = new Float32Array(max);
    this.atkRun = new Float32Array(max);
    /** Running counts: boss attacks started, bosses killed. */
    this.bossAttacks = 0;
    this.bossKills = 0;
    /** Running counts: leaps started, cancelled (snare), hits on you from
     *  landings and boss attacks, and the biggest of them since last read. */
    this.leaps = 0;
    this.leapsCancelled = 0;
    this.landHits = 0;
    this.landDamage = 0;
    /** Points for every kill so far (each kind is worth its own). */
    this.points = 0;
    /** The biggest hit on you this frame (set by `impAttacks`). */
    this.hitDamage = 0;
    this._next = 0;
  }

  /**
   * Bring an imp to life in a free slot. `speed` 0 = the default walking speed.
   * @returns {number} its slot, or -1 when every slot is in use
   */
  spawn(x, z, heading, hp, speed = 0, kind = 0) {
    for (let k = 0; k < this.max; k++) {
      const i = (this._next + k) % this.max;
      if (this.alive[i]) continue;
      this.alive[i] = 1;
      this.x[i] = x;
      this.z[i] = z;
      this.heading[i] = heading;
      this.hp[i] = hp;
      this.maxHp[i] = hp;
      const def = KINDS[kind] ?? KINDS[0];
      this.kind[i] = KINDS[kind] ? kind : 0;
      this.radius[i] = def.radius;
      this.height[i] = def.height;
      this.damage[i] = def.damage;
      this.windup[i] = 0;
      this.smash[i] = 0;
      this.leap[i] = 0;
      this.leapT[i] = 0;
      this.lift[i] = 0;
      this.leapCd[i] = 0.8; // LEAP.firstAfter (kept here: no import cycle)
      this.atk[i] = 0;
      this.atkT[i] = 0;
      this.atkRun[i] = 0;
      this.atkTurn[i] = 0;
      this.atkCd[i] = 4; // BOSS.firstAfter
      this.trail[i] = 1;
      this.slow[i] = 0;
      this.root[i] = 0;
      this.freeze[i] = 0;
      this.freezeMax[i] = 0;
      this.iceImmune[i] = 0;
      this.flash[i] = 0;
      this.combo[i] = 0;
      this.dying[i] = 0;
      this.age[i] = 0;
      this.attackCd[i] = 0;
      this.speed[i] = speed;
      this.count++;
      this._next = (i + 1) % this.max;
      return i;
    }
    return -1;
  }

  /** @returns {boolean} whether it was alive */
  kill(i) {
    if (!this.alive[i]) return false;
    this.alive[i] = 0;
    this.count--;
    return true;
  }

  clear() {
    this.alive.fill(0);
    this.count = 0;
    this._next = 0;
    this.shatterN = 0; // no burst from before a restart (review 2026-12-13)
    this.dmgN = 0;
  }
}
