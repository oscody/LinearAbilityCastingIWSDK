/**
 * Phase 11: the game's numbers in one place (devlog/Phase_11_Game/Plan.md).
 * Source: PillowFort's Arcane Tempest Arena v2 (`config.ts`, `game.ts`).
 */
export const GAME = Object.freeze({
  /** Your health. Donor `PLAYER_MAX_HP`. */
  maxHealth: 100,
  /** One imp hit. Donor imp `damage` 9. */
  impDamage: 9,
  /** An imp hits at most this often (seconds). Donor `attackCd` 0.85. */
  impAttackEvery: 0.85,
  /** An imp hits you when its centre is this close to your head (metres). */
  impReach: 1.0,
  /** Standing on something this much above the floor (a ruin platform, a pillar top), enemies below
   *  reach this much further: high ground is not a safe spot (2026-12-19: on a ruin, imps and
   *  bruisers stopped 2.5 to 3 m away at its edge and never landed a hit in 20 s). */
  highGround: 0.4,
  highGroundReach: 1.7,
  /** Enemies stop at their line inside the courtyard wall (`IMPS.wallRadius`), but you can walk out
   *  through a gate to the cliffs. For melee, your head counts as at most this far past that line,
   *  so the ones crowding the line still hit: the gates and the back of the wall are not safe spots
   *  (review 2026-12-19: at 29.5 m, 0 hits in 60 s of waves 1 and 2). */
  wallReach: 0.5,
  /** Phase 12 E3: a bruiser's (or the boss's) wound-up swing still lands if
   *  you're within its reach + this when it comes down; further = dodged. */
  dodge: 0.3,
  /** After a hit nothing can hurt you for this long (seconds), so a crowd
   *  can't take all your health in one frame. Donor `playerInvuln` 0.45. */
  safeWindow: 0.45,
  /** Red glow at the edges of your view when hit: seconds, and strength. */
  hurtFlashTime: 0.35,
  hurtFlashStrength: 0.85,
  /** Phase 13 S10: the red edge kept on the view at low health (orange and red steps). */
  lowHealthOrange: 0.18,
  lowHealthRed: 0.38,

  /** A game starts at this wave, with every spell unlocked to this level.
   *  1 and 1 is the real game; raise them to test later waves. */
  startWave: 1,
  startLevel: 1,

  // G3 waves. Donor `startWave` and its spawn loop (game.ts:562, 2053).
  /** Imps in wave w: base + perWave × w (wave 1 = 10, wave 5 = 26). */
  waveBase: 6,
  wavePerWave: 4,
  /** This many walk in at once when a wave starts; the rest one at a time. */
  waveBurst: 4,
  /** Seconds between the rest: max(min, start − drop × w). */
  spawnGapStart: 1.05,
  spawnGapDrop: 0.07,
  spawnGapMin: 0.32,
  /** Imp health: 100 × (1 + healthGrowth × (w − 1)). Donor 52 + 6w, scaled to our 100. */
  healthGrowth: 0.115,
  /** Imp speed: start + growth × (w − 1), never above max (you slide at 5 m/s). */
  speedStart: 2.2,
  speedGrowth: 0.15,
  speedMax: 3.5,
  /** Between waves: this long a break, and this much health back. */
  breakTime: 4,
  breakHeal: 15,
  /** Before wave 1 (after entering VR or a restart). */
  firstBreak: 3,
  /** Points per kill. */
  pointsPerKill: 10,
  /** Phase 12 E3: bruisers join from this wave, floor(per × wave) of them,
   *  spread through the queue. (Plan: donor 0.9 a wave; ours start lower.) */
  bruiserFrom: 2,
  bruisersPerWave: 0.5,
  /** Phase 12 E4: stalkers join from this wave, floor(per × wave) of them.
   *  (Plan: donor 0.85 a wave + 1; ours start lower.) */
  stalkerFrom: 3,
  stalkersPerWave: 0.4,
  /** Phase 12 E5: every `bossEvery`th wave is a boss wave: the boss walks
   *  in first and the rest of the wave is × `bossWaveShare` (donor: "boss
   *  first, with fewer others"). Killing it gives `bossHeal` health back. */
  bossEvery: 3,
  bossWaveShare: 0.5,
  bossHeal: 25,
  /** Kinds that lead wave 1, for testing (owner, 2026-12-09: "for now make all
   *  enemies show on round 1"). Empty since 2026-12-19: every kind is built, so
   *  wave 1 is imps only, bruisers come from wave 2, stalkers from wave 3. */
  firstWaveExtras: Object.freeze([]),
});
