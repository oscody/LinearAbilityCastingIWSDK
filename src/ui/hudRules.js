/**
 * Phase 13 S10: the rules behind the head HUD (health bar, stamina and mana
 * arcs), after Subspace Hunter (ideas only, studied in
 * `open_source/REA/Subspace_Hunter/HOW_IT_WORKS.md`). Plain functions so the
 * node tests can check them without a renderer.
 */

/** Health bar colour steps: normal from 51 %, orange from 21 %, red below. */
export const HEALTH_ORANGE_BELOW = 0.51;
export const HEALTH_RED_BELOW = 0.21;
/** The bar slides 25 % of its length a second (SH: 0.5 % per 0.02 s step). */
export const SLIDE_PER_SECOND = 0.25;
/** Fade in over 0.3 s on a change; after 7 s with no change, fade out over 1 s. */
export const FADE_IN = 0.3;
export const IDLE_BEFORE_FADE = 7;
export const FADE_OUT = 1;

/** @returns 'normal' | 'orange' | 'red' for a health fraction 0..1. */
export function healthStep(frac) {
  if (frac < HEALTH_RED_BELOW) return 'red';
  if (frac < HEALTH_ORANGE_BELOW) return 'orange';
  return 'normal';
}

/** Move `shown` toward `target` at SLIDE_PER_SECOND, never past it. */
export function slideToward(shown, target, delta, rate = SLIDE_PER_SECOND) {
  const step = rate * delta;
  if (Math.abs(target - shown) <= step) return target;
  return shown + Math.sign(target - shown) * step;
}

/**
 * Shows a bar while its value changes, hides it after a quiet spell.
 * `update(value, delta)` returns the opacity 0..1. The first value counts
 * as a change, so a bar fades in when play starts.
 */
export class Fader {
  constructor() {
    this.opacity = 0;
    this.idle = 0;
    this.last = NaN;
  }

  reset() {
    this.opacity = 0;
    this.idle = 0;
    this.last = NaN;
  }

  update(value, delta) {
    if (value !== this.last) { this.last = value; this.idle = 0; } else this.idle += delta;
    const target = this.idle > IDLE_BEFORE_FADE ? 0 : 1;
    const rate = target ? 1 / FADE_IN : 1 / FADE_OUT;
    const gap = target - this.opacity;
    this.opacity += Math.sign(gap) * Math.min(rate * delta, Math.abs(gap));
    return this.opacity;
  }
}

/** Cooldown arc fill: 1 when the spell is ready, 0 just after casting. */
export function cooldownFill(left, total) {
  if (!(total > 0) || left <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - left / total));
}
