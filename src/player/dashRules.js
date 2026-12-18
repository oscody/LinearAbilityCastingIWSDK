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
    this.wait = DASH.refillDelay;
    this.dashes++;
    return true;
  }

  /** @returns {boolean} the dash ended in this step */
  step(dt) {
    if (this.left > 0) {
      this.left = Math.max(0, this.left - dt);
      return this.left === 0;
    }
    if (this.wait > 0) { this.wait = Math.max(0, this.wait - dt); return false; }
    if (this.stamina < 1) this.stamina = Math.min(1, this.stamina + DASH.refill * dt);
    return false;
  }

  /** A new game: full stamina, not dashing. */
  reset() {
    this.stamina = 1;
    this.left = 0;
    this.wait = 0;
  }
}

/** The one the game runs. */
export const dash = new Dash();
