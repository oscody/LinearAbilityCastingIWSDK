import { settings } from './settings.js';

/**
 * Spell levels (Phase 5). The top level of each spell is its `settings` block,
 * unchanged; every lower level is a short list of overrides laid over it.
 * Levels are data: add a row to add a level.
 *
 * Owner's direction (2026-12-03): level 0 has a short range and a short
 * cooldown, and the spell grows into the full effect as it levels up. The
 * mist is invisible for now (parked in Phase 3), so `mistRate` only saves the
 * particle work at low levels.
 *
 * Shape controls that rebuild geometry (facets, taper, roughness, bend) are
 * left alone on purpose: changing them per cast would rebuild the meshes.
 */
export const LEVELS = {
  ice: [
    // Level 0: shards. A short, narrow line of small crystals.
    {
      range: 6, cooldown: 1, lifetime: 2.5,
      spikeCount: 40, widthNear: 0.35, width: 0.9,
      heightNear: 0.35, height: 1.2, peak: 1.1, rubble: 0.3,
      frostSpread: 0.8, frostRate: 2.0, frostLife: 3.5, frostIntensity: 0.6,
      mistRate: 0, shardRate: 30, sparkleRate: 25,
      burstSize: 1.2, burstIntensity: 0.2, burstShards: 15,
      impactShake: 0.15, impactFlash: 0, shockRadius: 2.0, rumble: 0.02,
      lightIntensity: 3, glow: 0.55, edgeGlow: 0.7, birthGlow: 1.0,
    },
    // Level 1: crystal field. Wider and taller, with a real impact.
    {
      range: 10, cooldown: 3, lifetime: 3.0,
      spikeCount: 110, widthNear: 0.45, width: 1.7,
      heightNear: 0.45, height: 2.2, peak: 1.3,
      frostSpread: 1.1, frostRate: 3.0, frostLife: 5.5,
      mistRate: 130, shardRate: 90, sparkleRate: 70,
      burstSize: 2.4, burstIntensity: 0.5, burstShards: 45,
      impactShake: 0.4, impactFlash: 0.06, shockRadius: 3.8, rumble: 0.04,
      lightIntensity: 6, glow: 0.7, edgeGlow: 0.9, birthGlow: 1.3,
    },
    // Level 2: the full ice blast, exactly `settings.ice`.
    {},
  ],
};

/** Highest level of a spell (0 if it has no levels). */
export function maxLevel(element) {
  return Math.max(0, (LEVELS[element]?.length ?? 1) - 1);
}

/** The overrides for a level, or null at the top level / for unlevelled spells. */
export function levelOverrides(element, level) {
  const rows = LEVELS[element];
  if (!rows || level < 0 || level >= rows.length - 1) return null;
  return rows[level];
}

/** One setting of a spell at a level, without building a merged object. */
export function levelValue(element, level, key) {
  const over = levelOverrides(element, level);
  return over && key in over ? over[key] : settings[element][key];
}
