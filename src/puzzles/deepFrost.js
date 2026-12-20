/**
 * Phase 14, "both puzzles in one wave" (owner 2026-12-14: "a power up that
 * make the ice spell freeze longer and do more damage"). Pure rules, no
 * three.js, so tests can drive it.
 *
 * With pillar ice, freeze the four fires (the altar rises empty) and then set
 * the ice core in (the crystal appears) in the same wave. Claim that crystal
 * and Deep Frost is on: every ice hit does `damage` x and freezes and slows
 * for `freeze` x as long. It lasts until the end of the next wave (the next
 * "wave cleared"), and a restart (you died) ends it.
 */

export const DEEP_FROST = Object.freeze({
  /** Ice damage multiplier while on. */
  damage: 1.5,
  /** Ice freeze and slow time multiplier while on. */
  freeze: 2,
});

export class DeepFrost {
  constructor() {
    this.active = false;
    /** Times it was earned (only goes up; for sounds and tests). */
    this.earned = 0;
  }

  /** The crystal from both puzzles was claimed. */
  start() {
    this.active = true;
    this.earned++;
  }

  /** A wave was cleared: if it was on during that wave, it ends. */
  waveCleared() {
    this.active = false;
  }

  /** A new game. */
  reset() {
    this.active = false;
  }

  /** Multiplier for an ice hit's damage. */
  damageScale() {
    return this.active ? DEEP_FROST.damage : 1;
  }

  /** Multiplier for an ice hit's freeze and slow seconds. */
  freezeScale() {
    return this.active ? DEEP_FROST.freeze : 1;
  }
}

/** The one the game runs. */
export const deepFrost = new DeepFrost();
