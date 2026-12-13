/**
 * Phase 12 E2 (devlog/Phase_12_Enemies/Plan.md): ice as a wall. Owner,
 * 2026-12-09: ice pillars (levels 5-8) are solid to imps; at levels 6-8 a
 * twist of the wrist while aiming lays the line across in front of you (a
 * fence) instead of straight ahead (a lane).
 */
export const ICE_WALL = Object.freeze({
  /** First ice level whose line can be laid across. */
  acrossFrom: 6, // the wave (was 7 before the crown took ice 10, 2026-12-13)
  /** Length of the fence, metres (centred on where you aim). */
  acrossLength: 7,
  /** Half-width of the fence band, metres (the lane's flares out to 1.4-2.5). */
  acrossHalfWidth: 0.6,
  /** Wrist twist: "across" once the hand's sideways axis points this much up
   *  or down (0 = hand flat, 1 = hand fully on its side), back below `twistOff`. */
  twistOn: 0.6,
  twistOff: 0.45,
  /** How much of the band's half-width imps treat as solid (pillars stand
   *  across the band, with gaps at the edges). */
  solidShare: 0.8,
  /** Pillars shorter than this don't count (the ankle-high crystals near
   *  you in a lane: an imp would step over them). */
  minSolidHeight: 0.9,
});
