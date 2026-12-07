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
  /** Where they stand in the test layout (`?imps=N` before walking exists). */
  standRadius: 21,
});
