/**
 * Phase 12 E1 (devlog/Phase_12_Enemies/Plan.md): every kind of enemy. They
 * all live in the imp pool (`ImpPool.kind`), so hits, solid blocking, walls,
 * waves, score and health bars work for all of them. Numbers are the plan's
 * "assumed numbers" table, to tune after playing. Pure data, no three.js.
 */

import { IMPS } from '../imps/impSettings.js';

/** Kind numbers, as stored in `ImpPool.kind`. */
export const KIND = Object.freeze({ imp: 0, stalker: 1, bruiser: 2, boss: 3 });

/** By kind number. `health` is × an imp's health on that wave (100 on wave 1);
 *  `speed` 0 = the wave's imp speed; `knock` scales how far spells push it.
 *  Phase 12 E3: `smash` s to break ice it walks into (0 = it goes round);
 *  `rootShare` of a root it takes, and `rootSlows` (a root slows it, not
 *  stops it); `windup` s of warning before its swing (0 = none), and how far
 *  past its reach you must be by then to dodge it is `GAME.dodge`.
 *  Owner 2026-12-13: `iceWeak` × how long ice pillars and crowns freeze it
 *  (stalkers are thin and freeze longest; the big ones shake it off).
 *  Ice 10× item 4: `breakout` (a hit that isn't ice frees it at once: the
 *  bruiser); `refreezeGap` s after a freeze ends before it can freeze again,
 *  and `chill` s it stays slowed when it thaws (the boss: it can't be held
 *  in ice forever, but each freeze leaves it slow).
 *  The boss's `health` (2026-12-19): 15. A bot that never misses and shoots only
 *  the boss with level 1 ice on wave 3 took 23 s at 25 (the donor's number), 14 s
 *  at 15 and 5.5 s at the test value 5. A person misses and has the rest of the
 *  wave to deal with, so 15 is roughly a 30 to 40 s fight. */
export const KINDS = Object.freeze([
  Object.freeze({ name: 'imp', radius: IMPS.radius, height: IMPS.height, health: 1, speed: 0, damage: 9, points: 10, knock: 1, smash: 0, rootShare: 1, rootSlows: false, windup: 0, iceWeak: 1, breakout: false, refreezeGap: 0, chill: 0 }),
  Object.freeze({ name: 'stalker', radius: 0.35, height: 1.6, health: 1.8, speed: 3.6, damage: 14, points: 30, knock: 0.8, smash: 0, rootShare: 1, rootSlows: false, windup: 0, iceWeak: 1.5, breakout: false, refreezeGap: 0, chill: 0 }),
  Object.freeze({ name: 'bruiser', radius: 0.65, height: 2.2, health: 5, speed: 1.6, damage: 22, points: 50, knock: 0.24, smash: 0.9, rootShare: 0.5, rootSlows: true, windup: 0.55, iceWeak: 0.5, breakout: true, refreezeGap: 0, chill: 0 }),
  Object.freeze({ name: 'boss', radius: 1.1, height: 3.6, health: 15, speed: 1.5, damage: 25, points: 200, knock: 0.08, smash: 0.6, rootShare: 0.25, rootSlows: true, windup: 0.55, iceWeak: 0.2, breakout: false, refreezeGap: 4, chill: 4 }),
]);

/** Kind number from its name ('imp' for anything unknown). */
export function kindOf(name) {
  const k = KIND[name];
  return k === undefined ? KIND.imp : k;
}
