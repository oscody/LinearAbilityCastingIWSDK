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
 *  `speed` 0 = the wave's imp speed; `knock` scales how far spells push it. */
export const KINDS = Object.freeze([
  Object.freeze({ name: 'imp', radius: IMPS.radius, height: IMPS.height, health: 1, speed: 0, damage: 9, points: 10, knock: 1 }),
  Object.freeze({ name: 'stalker', radius: 0.35, height: 1.6, health: 1.8, speed: 3.6, damage: 14, points: 30, knock: 0.8 }),
  Object.freeze({ name: 'bruiser', radius: 0.65, height: 2.2, health: 5, speed: 1.6, damage: 22, points: 50, knock: 0.24 }),
  Object.freeze({ name: 'boss', radius: 1.1, height: 3.6, health: 25, speed: 1.5, damage: 25, points: 200, knock: 0.08 }),
]);

/** Kind number from its name ('imp' for anything unknown). */
export function kindOf(name) {
  const k = KIND[name];
  return k === undefined ? KIND.imp : k;
}
