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
  /** After a hit nothing can hurt you for this long (seconds), so a crowd
   *  can't take all your health in one frame. Donor `playerInvuln` 0.45. */
  safeWindow: 0.45,
  /** Red glow at the edges of your view when hit: seconds, and strength. */
  hurtFlashTime: 0.35,
  hurtFlashStrength: 0.85,
  /** Game over: how long before a trigger pull restarts (so the pull you
   *  were making as you died doesn't restart at once). */
  restartDelay: 1.5,
});
