/**
 * The dash (owner 2026-12-18: a quick slide the way the left stick points,
 * on a click of that stick, limited by stamina that holds two). Pure rules,
 * no three.js, node-tested. `DashSystem.ts` reads the controls, moves the
 * player through IWSDK's locomotion and shows the stamina.
 */

export const DASH = Object.freeze({
  /** Top speed (m/s). The locomotion engine speeds up and slows down at 100 m/s², so the dash eases in and out. */
  speed: 14,
  /** Seconds the dash pushes for. About 4 m in all with the easing (measured in the browser). */
  time: 0.28,
  /** Stamina one dash uses (it holds 1): two dashes. */
  cost: 0.5,
  /** Seconds after a dash before stamina starts to come back. */
  refillDelay: 0.8,
  /** Stamina back a second: one dash in 2.5 s. */
  refill: 0.2,
  /** The stick counts as pushed past this (else you dash the way you look). */
  stick: 0.3,
  /** The dodge window (owner 2026-12-18): for this long from the start of a dash, attacks miss you. */
  dodge: 0.25,
  /** After a dodge, nothing hurts for this long (the same swing can't catch you as the window shuts). */
  dodgeSafe: 0.35,
  /** A dodge's reward: your next ice cast within `edgeTime` s does `edgePower` x damage (and the dash is given back). */
  edgeTime: 5,
  edgePower: 1.5,
  /** After a rewarded dodge, no new reward for this long (Quest 2026-12-18: surrounded, 8 dashes in 10 were free). The window still protects. */
  dodgeRest: 3,
  /** The comfort vignette's strength while dashing (0..1), headset only. */
  vignette: 0.85,
});

export class Dash {
  constructor() {
    /** 0..1; a dash needs `DASH.cost`. */
    this.stamina = 1;
    /** Seconds the dash still pushes for (0 = not dashing). */
    this.left = 0;
    /** The way it goes (flat, length 1). */
    this.dx = 0;
    this.dz = -1;
    this.wait = 0;
    /** Since made: dashes, and presses with too little stamina. */
    this.dashes = 0;
    this.refusals = 0;
    /** Seconds of the dodge window left, and whether this dash has dodged already (one reward a dash). */
    this.dodgeLeft = 0;
    this.rewarded = false;
    /** Seconds the dodge's reward (a stronger next cast) still waits to be used. */
    this.edge = 0;
    /** Seconds until a dodge can be rewarded again. */
    this.rest = 0;
    /** Since made: attacks dodged, and stronger casts used. */
    this.dodges = 0;
    this.edges = 0;
  }

  /** Attacks miss you now. */
  get dodging() {
    return this.dodgeLeft > 0;
  }

  /**
   * An attack landed on you inside the dodge window: it misses. The first one
   * each dash gives the dash back and makes your next ice cast stronger.
   * @returns {boolean} this was the rewarded one
   */
  dodged() {
    if (this.dodgeLeft <= 0 || this.rewarded || this.rest > 0) return false;
    this.rewarded = true;
    this.rest = DASH.dodgeRest;
    this.dodges++;
    this.stamina = Math.min(1, this.stamina + DASH.cost);
    this.wait = 0;
    this.edge = DASH.edgeTime;
    return true;
  }

  /** An ice cast goes off. @returns {number} its damage multiplier (1, or the dodge's reward, used up) */
  takeEdge() {
    if (this.edge <= 0) return 1;
    this.edge = 0;
    this.edges++;
    return DASH.edgePower;
  }

  get active() {
    return this.left > 0;
  }

  /** Enough stamina for one now. */
  get ready() {
    return this.left <= 0 && this.stamina >= DASH.cost - 1e-6;
  }

  /**
   * Dash toward (dx, dz) (any length but zero).
   * @returns {boolean} it started (false: already dashing, or too little stamina)
   */
  start(dx, dz) {
    if (this.left > 0) return false;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return false;
    if (this.stamina < DASH.cost - 1e-6) { this.refusals++; return false; }
    this.dx = dx / len;
    this.dz = dz / len;
    this.stamina = Math.max(0, this.stamina - DASH.cost);
    this.left = DASH.time;
    this.dodgeLeft = DASH.dodge;
    this.rewarded = false;
    this.wait = DASH.refillDelay;
    this.dashes++;
    return true;
  }

  /** @returns {boolean} the dash ended in this step */
  step(dt) {
    if (this.dodgeLeft > 0) this.dodgeLeft = Math.max(0, this.dodgeLeft - dt);
    if (this.edge > 0) this.edge = Math.max(0, this.edge - dt);
    if (this.rest > 0) this.rest = Math.max(0, this.rest - dt);
    if (this.left > 0) {
      this.left = Math.max(0, this.left - dt);
      return this.left === 0;
    }
    if (this.wait > 0) { this.wait = Math.max(0, this.wait - dt); return false; }
    if (this.stamina < 1) this.stamina = Math.min(1, this.stamina + DASH.refill * dt);
    return false;
  }

  /** Stop a dash now (the game paused): no more push, no dodge window. Stamina stays spent. */
  stop() {
    this.left = 0;
    this.dodgeLeft = 0;
  }

  /** A new game: full stamina, not dashing. */
  reset() {
    this.stamina = 1;
    this.left = 0;
    this.wait = 0;
    this.dodgeLeft = 0;
    this.edge = 0;
    this.rest = 0;
  }
}

/**
 * Wrap a locomotor's `slide` so that, while `d` is dashing, it gets the dash's
 * speed in place of whatever was asked. The caller's vector is never written
 * to: the standing-jump fix hands in one shared "still" vector, and a jump
 * during a dash used to leave the dash's speed in it for good (review
 * 2026-12-19), so every later standing jump threw you that way.
 * @template {{ set(x: number, y: number, z: number): V }} V
 * @param {(v: V) => void} slide the real one
 * @param {Dash} d
 * @param {V} scratch a vector this wrapper owns
 * @param {number} [speed]
 * @returns {(v: V) => void}
 */
export function dashSlide(slide, d, scratch, speed = DASH.speed) {
  return (v) => slide(d.active ? scratch.set(d.dx * speed, 0, d.dz * speed) : v);
}

/** The one the game runs. */
export const dash = new Dash();
