/**
 * Phase 14 (earning power, idea 1): hold the trigger longer for a stronger cast.
 *
 * Owner 2026-12-14: every level is a step. A tap casts level 1; every
 * `stepTime` seconds held climbs one level, up to the highest level you have
 * unlocked (the ceiling). So unlocking level 2 is what starts charging, and
 * each level unlocked after that adds one more step to the hold.
 *
 * Until levels are earned, the X/Y level is the ceiling, and for testing every
 * spell starts fully unlocked (AimSystem). Pure data and maths: no engine
 * imports, so tests can run it.
 *
 * Held casts (thunder's Arc and the beam's Lance, level 4) start on the press
 * and follow the hand, so they can't be charged: they are skipped. With the
 * ceiling on one of them, the spell works as before (no charging).
 */
import { isBuilt, levelValue, maxLevel } from '../config/levels.js';

/**
 * Seconds held per step, and the overcharge (owner 2026-12-14, idea 1): stay
 * at full charge `overWait` s and a red window of `overWindow` s opens; let go
 * in it for `overPower` × damage. Hold past it and the spell backfires: no
 * cast, `backfireDamage` to you, a frost burst at your feet, and the cooldown.
 */
export const CHARGE = Object.freeze({
  stepTime: 0.3, // owner 2026-12-18, faster fire: was 0.45
  overWait: 0.6,
  overWindow: 0.5,
  overPower: 1.5,
  backfireDamage: 8,
});

/** Overcharge state after `fullSeconds` at full charge: 0 = not yet, 1 = in the window, 2 = backfired. */
export function overState(fullSeconds, c = CHARGE) {
  if (fullSeconds < c.overWait) return 0;
  return fullSeconds < c.overWait + c.overWindow ? 1 : 2;
}

/** Damage keys an overcharged cast multiplies (every spell's hits read one of these). */
export const POWER_KEYS = Object.freeze(['damage', 'dps', 'arcDps', 'burnDps', 'shockDamage']);

/** Spells that charge (the Glacial Crown is ice's top levels, not a spell of its own here). */
export const CHARGED = Object.freeze(['ice', 'thunder', 'beam', 'meteor', 'snare']);

/** The first level a hold starts from (a tap casts it). */
export const FIRST_LEVEL = 1;

const isHeld = (element, level) => {
  const form = levelValue(element, level, 'form');
  return form === 'arc' || form === 'lance';
};

const stepCache = new Map();

/** The levels a hold climbs through for this spell, weakest first: every built level from FIRST_LEVEL, held casts skipped. */
export function stepLevels(element) {
  let list = stepCache.get(element);
  if (!list) {
    list = [];
    if (CHARGED.includes(element)) {
      for (let l = FIRST_LEVEL; l <= maxLevel(element); l++) {
        if (isBuilt(element, l) && !isHeld(element, l)) list.push(l);
      }
    }
    stepCache.set(element, list);
  }
  return list;
}

/** True when this spell charges at this ceiling (the first step is open, and the ceiling isn't a held cast). */
export function charges(element, ceiling) {
  return CHARGED.includes(element) && !isHeld(element, ceiling) && tierLevel(element, 0, ceiling) >= 0;
}

/** The level step `tier` casts: the tier-th step level, if the ceiling reaches it. -1 = not open. */
export function tierLevel(element, tier, ceiling) {
  const l = stepLevels(element)[tier];
  return l !== undefined && l <= ceiling ? l : -1;
}

/** How many steps this ceiling opens (0 = none; 1 = a tap only, no charging). */
export function openTiers(element, ceiling) {
  const list = stepLevels(element);
  let n = 0;
  while (n < list.length && list[n] <= ceiling) n++;
  return n;
}

/** The step reached after holding `seconds` (before any cooldown limit). */
export function tierAfter(element, seconds, ceiling, stepTime = CHARGE.stepTime) {
  const open = openTiers(element, ceiling);
  if (open === 0) return -1;
  return Math.min(open - 1, Math.floor(Math.max(0, seconds) / stepTime));
}

/** How far up the hold is, 0 (first step) to 1 (the top open step). */
export function tierFraction(tier, open) {
  return open > 1 ? Math.min(1, Math.max(0, tier / (open - 1))) : 1;
}
