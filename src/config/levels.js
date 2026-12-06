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
 * Thunder follows the owner's v2 ladder (devlog/Phase_6_OtherSpells/concept/thunder/v2):
 *   Spark 0-3  zap, crackle, fork, chain -- from the hand where it points
 *   Arc   4    a live wire held from the hand
 *   Storm 5-10 the ground bolt, heavier, sky strike, thunderclap, rolling storm, all
 * Thunder's `form`, `fork` and `chain` are level-only keys too.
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

  // Thunder (Storm Lance), Phase 6. Settings only, no new forms: each level adds
  // filaments, reach and one more effect. Proposed ladder, owner to change
  // (devlog/Phase_6_OtherSpells/Plan.md, step 3). Burst spheres are skipped while
  // there is no scene depth texture, so burstSize etc. are not laddered yet.
  thunder: [
    // v2 ladder (devlog/Phase_6_OtherSpells/concept/thunder/v2): Spark -> Arc -> Storm.
    // 0-3 Spark: a short bolt from the real hand to where it points (aimed like ice's shard).
    // 0 Zap: one thin spark.
    {
      form: 'spark', range: 6, cooldown: 0.3, speed: 80, lifetime: 0.15, fadeTime: 0.2,
      strands: 1, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.03, spreadNear: 0.01, width: 0.014, glow: 1.4,
      sparkRate: 20, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.5, scorchIntensity: 0, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 14, burstDebris: 0, lightIntensity: 6, impactFlash: 0.03, castFlash: 0.02, impactShake: 0.1, rumble: 0,
    },
    // 1 Crackle: hits harder -- a burn mark and a spray of sparks where it lands.
    {
      form: 'spark', range: 7, cooldown: 0.3, speed: 80, lifetime: 0.2, fadeTime: 0.25,
      strands: 1, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.04, spreadNear: 0.01, width: 0.018, glow: 1.6,
      sparkRate: 40, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.8, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 45, burstDebris: 0, lightIntensity: 9, impactFlash: 0.06, castFlash: 0.03, impactShake: 0.2, rumble: 0,
    },
    // 2 Fork: the spark splits and hits two spots.
    {
      form: 'spark', fork: 1, range: 7, cooldown: 0.35, speed: 80, lifetime: 0.2, fadeTime: 0.25,
      strands: 1, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.04, spreadNear: 0.01, width: 0.018, glow: 1.6,
      sparkRate: 40, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.8, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 45, burstDebris: 0, lightIntensity: 10, impactFlash: 0.07, castFlash: 0.03, impactShake: 0.25, rumble: 0,
    },
    // 3 Chain: after it hits, it jumps on to a second and a third spot.
    {
      form: 'spark', chain: 2, range: 9, cooldown: 0.4, speed: 80, lifetime: 0.2, fadeTime: 0.25,
      strands: 2, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.06, spreadNear: 0.01, width: 0.019, glow: 1.7,
      sparkRate: 50, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.9, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 50, burstDebris: 0, lightIntensity: 11, impactFlash: 0.08, castFlash: 0.03, impactShake: 0.3, rumble: 0,
    },
    // 4 Arc (evolution): a live wire held between the hand and the floor; sweep it.
    {
      form: 'arc', range: 7, cooldown: 0.5, speed: 80, lifetime: 2.0, fadeTime: 0.3,
      strands: 2, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.12, spreadNear: 0.02, width: 0.02, glow: 1.8,
      sparkRate: 80, moteRate: 20, smokeRate: 0, debrisRate: 0,
      arcRate: 2.0, arcRadius: 0.9, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 30, burstDebris: 0, lightIntensity: 12, impactFlash: 0.05, castFlash: 0.04, impactShake: 0.2, rumble: 0.05,
    },
    // 5-10 Storm (evolution): the ground bolt, then lightning from the sky.
    // 5 Storm Lance: today's bolt along the ground, three filaments.
    {
      range: 12, cooldown: 0.5, strands: 3, spread: 0.45, width: 0.02, glow: 1.9,
      sparkRate: 120, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.65, arcRadius: 1.1, scorchIntensity: 0, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 60, burstDebris: 0, lightIntensity: 13, impactFlash: 0.1, castFlash: 0.05, impactShake: 0.35,
    },
    // 6 Heavier: six filaments, scorch stays, motes hang in the air.
    {
      range: 14, cooldown: 0.5, strands: 6, spread: 0.65, glow: 2.1,
      sparkRate: 180, moteRate: 60, smokeRate: 0, debrisRate: 0,
      arcRate: 0.8, arcRadius: 1.3, scorchIntensity: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 100, burstDebris: 0, lightIntensity: 17, impactFlash: 0.15, castFlash: 0.07, impactShake: 0.5,
    },
    // 7 Sky strike: a bolt from the sky slams the end point.
    {
      range: 16, cooldown: 0.5, strands: 6, spread: 0.65,
      sparkRate: 200, moteRate: 70, smokeRate: 30, debrisRate: 0,
      arcRate: 0.85, arcRadius: 1.4, scorchIntensity: 0.4, shockRadius: NO_SHOCKWAVE, skyStrikes: 1,
      burstSparks: 130, burstDebris: 0, lightIntensity: 20, impactFlash: 0.2, castFlash: 0.08, impactShake: 0.6,
    },
    // 8 Thunderclap: + the shockwave ring where it lands, debris.
    {
      range: 18, cooldown: 0.5, strands: 7, spread: 0.7,
      sparkRate: 215, moteRate: 80, smokeRate: 40, debrisRate: 16,
      shockRadius: 5.5, skyStrikes: 1,
      burstSparks: 150, burstDebris: 30, lightIntensity: 23, impactFlash: 0.23, impactShake: 0.65,
    },
    // 9 Rolling storm: sky strikes rain down one after another along the line.
    {
      range: 20, cooldown: 0.5, strands: 8,
      sparkRate: 225, moteRate: 85, smokeRate: 45, debrisRate: 20,
      shockRadius: 6.0, skyStrikes: 4,
      burstSparks: 160, burstDebris: 35, lightIntensity: 24, impactFlash: 0.25, impactShake: 0.7,
    },
    // 10 The storm (full): exactly `settings.thunder`.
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
