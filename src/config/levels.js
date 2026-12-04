import { settings } from './settings.js';

/**
 * Spell levels (Phase 5). The top level of each spell is its `settings` block,
 * unchanged; every lower level is a short list of overrides laid over it.
 * Levels are data: add a row to add a level.
 *
 * Ice follows the owner's v2 ladder (devlog/Phase_5_SpellLevels/concept/v2):
 *   Shard   0-3  one shard, shatter on hit, two shards, frost trail
 *   Frost   4    a spray from the hand that ices the floor
 *   Glacier 5-10 first pillar, a few, the wave, shockwave, (shards return), all
 * Rows that are `null` are not built yet and can't be selected. `form` and
 * `shard` / `spray` are level-only keys (not in `settings.ice`).
 *
 * Shape controls that rebuild geometry (facets, taper, roughness, bend) are
 * left alone on purpose: changing them per cast would rebuild the meshes. The
 * mist is invisible for now (parked in Phase 3), so `mistRate` only saves the
 * particle work at low levels. `shockRadius: 0.01` hides the shockwave ring
 * until level 8 introduces it.
 */
const NO_SHOCKWAVE = 0.01;

export const LEVELS = {
  ice: [
    // 0-3 Shard: fired from the hand where it points (src/shards/ShardSystem.ts).
    // `cooldown` counts from when the shard and its frost have gone, as for ice.
    // 0 Shard: one ice shard, like a bullet.
    { form: 'shard', range: 8, cooldown: 0.3, shard: { count: 1, speed: 32, shatter: false, frostTrail: false, size: 1 } },
    // 1 Shard: shatters into small ice spikes where it hits the floor.
    { form: 'shard', range: 8.5, cooldown: 0.3, shard: { count: 1, speed: 32, shatter: true, frostTrail: false, size: 1.1 } },
    // 2 Shard: two shards.
    { form: 'shard', range: 9, cooldown: 0.4, shard: { count: 2, speed: 32, shatter: true, frostTrail: false, size: 1.1 } },
    // 3 Shard: + a frost trail on the floor under the path.
    { form: 'shard', range: 9.5, cooldown: 0.5, shard: { count: 2, speed: 30, shatter: true, frostTrail: true, size: 1.15 } },
    // 4 Frost (evolution): a cone of frost sprayed from the hand ices the floor.
    { form: 'frost', range: 6, cooldown: 0.6, spray: { duration: 0.55, rate: 240, speed: 11, cone: 0.28, frostLife: 3.5 } },
    // 5 Glacier, evolution: one pillar bursts out of the frozen floor at the end.
    {
      range: 10, cooldown: 2, lifetime: 2.8,
      spikeCount: 1, frontBias: 0.02, rubble: 0, scatter: 0,
      widthNear: 0.3, width: 0.5, height: 2.0, peak: 1.15, radius: 0.6,
      frostSpread: 1.0, frostRate: 3.0, frostLife: 5.0, frostIntensity: 0.75,
      mistRate: 0, shardRate: 40, sparkleRate: 30,
      burstSize: 1.2, burstIntensity: 0.3, burstShards: 25,
      impactShake: 0.25, impactFlash: 0.03, shockRadius: NO_SHOCKWAVE, rumble: 0.02,
      lightIntensity: 4, glow: 0.7, edgeGlow: 0.9, birthGlow: 1.2,
    },
    // 6 Glacier: a few pillars, small near you, tall at the end.
    {
      range: 11, cooldown: 3, lifetime: 3.0,
      spikeCount: 6, frontBias: 0.35, rubble: 0.1,
      widthNear: 0.4, width: 1.0, heightNear: 0.6, height: 2.4, peak: 1.2,
      frostSpread: 1.1, frostRate: 3.0, frostLife: 5.5,
      mistRate: 0, shardRate: 70, sparkleRate: 50,
      burstSize: 1.6, burstIntensity: 0.4, burstShards: 35,
      impactShake: 0.3, impactFlash: 0.04, shockRadius: NO_SHOCKWAVE, rumble: 0.03,
      lightIntensity: 5, glow: 0.75, edgeGlow: 0.95, birthGlow: 1.3,
    },
    // 7 Glacier: the wave. A slow front, so the pillars visibly rise one after another.
    {
      range: 12, cooldown: 4, lifetime: 3.2, speed: 9,
      spikeCount: 40, rubble: 0.25,
      widthNear: 0.45, width: 1.4, heightNear: 0.5, height: 2.7, peak: 1.3,
      frostSpread: 1.2, frostRate: 3.3, frostLife: 6.0,
      mistRate: 100, shardRate: 100, sparkleRate: 70,
      burstSize: 2.2, burstIntensity: 0.5, burstShards: 50,
      impactShake: 0.4, impactFlash: 0.06, shockRadius: NO_SHOCKWAVE, rumble: 0.05,
      lightIntensity: 6, glow: 0.8, edgeGlow: 1.0, birthGlow: 1.4,
    },
    // 8 Glacier: + the shockwave ring at the end (push / slow in duels, later).
    {
      range: 13, cooldown: 4.5, lifetime: 3.4, speed: 14,
      spikeCount: 90,
      width: 2.0, height: 2.9, peak: 1.35,
      frostSpread: 1.3, frostRate: 3.5, frostLife: 6.5,
      mistRate: 180, shardRate: 120, sparkleRate: 100,
      burstSize: 3.0, burstIntensity: 0.65, burstShards: 70,
      impactShake: 0.55, impactFlash: 0.08, shockRadius: 5.0, rumble: 0.05,
      lightIntensity: 7.5, glow: 0.85, edgeGlow: 1.05, birthGlow: 1.5,
    },
    // 9 Glacier: denser and brighter. The tallest pillars shattering into
    // flying shards comes once the Shard form exists.
    {
      range: 14, cooldown: 5, lifetime: 3.5, speed: 20,
      spikeCount: 140,
      width: 2.3, height: 3.0, peak: 1.4,
      frostLife: 6.8,
      mistRate: 220, shardRate: 140, sparkleRate: 120,
      burstSize: 3.4, burstIntensity: 0.7, burstShards: 85,
      impactShake: 0.7, impactFlash: 0.1, shockRadius: 5.3,
      lightIntensity: 9, glow: 0.9, edgeGlow: 1.1,
    },
    // 10 Glacier: everything, exactly `settings.ice` (today's full ice blast).
    {},
  ],
};

/** Highest level of a spell (0 if it has no levels). */
export function maxLevel(element) {
  return Math.max(0, (LEVELS[element]?.length ?? 1) - 1);
}

/** Lowest level that is built (rows before it are `null`). */
export function minLevel(element) {
  const rows = LEVELS[element];
  if (!rows) return 0;
  const first = rows.findIndex((row) => row !== null);
  return first < 0 ? maxLevel(element) : first;
}

/** True if this level exists and is built (not a `null` row). */
export function isBuilt(element, level) {
  const rows = LEVELS[element];
  if (!rows) return level === 0;
  return level >= 0 && level < rows.length && rows[level] !== null;
}

/** The overrides for a level, or null at the top level / for unlevelled or unbuilt rows. */
export function levelOverrides(element, level) {
  const rows = LEVELS[element];
  if (!rows || level < 0 || level >= rows.length - 1) return null;
  return rows[level];
}

/** One setting of a spell at a level, without building a merged object. */
export function levelValue(element, level, key) {
  const over = levelOverrides(element, level);
  return over && key in over ? over[key] : settings[element]?.[key];
}
