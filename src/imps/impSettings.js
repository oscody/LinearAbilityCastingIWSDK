/**
 * Phase 10 imps: every number in one place (devlog/Phase_10_Imps/Plan.md).
 * Placeholder look: a capsule with two glowing eye dots.
 */
export const IMPS = Object.freeze({
  /** Slots made at start-up; never more imps than this. */
  max: 64,
  /** Body: capsule radius and total height, metres. */
  radius: 0.25,
  height: 1.0,
  /** Eyes: dot radius, height on the body, half the gap between them. */
  eyeSize: 0.045,
  eyeHeight: 0.78,
  eyeGap: 0.09,
  /** Body colour (linear RGB) and eye colour. */
  bodyColor: [0.42, 0.07, 0.04],
  eyeColor: '#ffd23a',
  /** Full health. */
  health: 100,
  /** Walking speed, metres a second. */
  speed: 2.2,
  /** Where they appear: this far from the centre, in a gate's corridor. */
  spawnRadius: 26.5,
  /** Pass I2, walking. Speed while slowed is ×`slowFactor`. */
  slowFactor: 0.45,
  /** They stop this far from the player (no biting this phase). */
  stopDistance: 1.2,
  /** Steering: look this far ahead for pillars, and pass them this much wider. */
  lookAhead: 2.5,
  clearance: 0.15,
  /** Turning speed, radians a second. */
  turnRate: 7,
  /** Extra gap kept between two imps, metres. */
  gap: 0.08,
  /** Never further from the centre than this (inside the courtyard wall). */
  wallRadius: 27.5,
  /** Keeping `wanted` alive: one walks in this often (seconds) until there are enough. */
  spawnEvery: 0.15,
});
