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
  /** They walk up to this far from the player (Phase 11: then they hit you). */
  stopDistance: 0.9,
  /** Phase 11: an imp is never shoved closer than this to the player. Less
   *  than `blockReach`, so walking at imps never pushes them aside. */
  personalSpace: 0.6,
  /** Phase 11 solid imps: your stick can't take your head closer than this
   *  to an imp's centre (your body ~0.35 + the imp's 0.25 + 0.1). */
  blockReach: 0.7,
  /** ...and closes in on one no faster than it could stop in this many
   *  seconds (the locomotor worker keeps the last movement through a slow
   *  frame, so a slow frame up to this long can't carry you in). */
  blockLead: 0.15,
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
  /** Phase 11 G6, snare combo (donor game.ts:811): any other spell hitting a
   *  held (rooted) imp does this many times its damage, and it bursts. */
  comboDamage: 1.75,
  /** Seconds of the combo burst (a teal swell). */
  comboTime: 0.35,
});
