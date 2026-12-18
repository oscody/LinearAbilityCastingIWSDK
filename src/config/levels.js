import { settings } from './settings.js';

/**
 * Spell levels (Phase 5). The top level of each spell is its `settings` block,
 * unchanged; every lower level is a short list of overrides laid over it.
 * Levels are data: add a row to add a level.
 *
 * Ice follows the owner's v2 ladder (devlog/Phase_5_SpellLevels/concept/v2):
 *   Shard   0-3  one shard, shatter on hit, two shards, frost trail
 *   Spray   4    a fan of five shards from the hand (owner 2026-12-13; was a
 *                cone of frost)
 *   Glacier 5-8  first pillar, the wave, shockwave, all (full ice); 6-8 can
 *                be laid across as a wall with the wrist turned
 *   Crown   9-10 the Glacial Crown at glacier levels 9 and 10 (owner 2026-12-13:
 *                Ice and Glacier as one branch, see `borrowedSpell`)
 * Thunder follows the owner's v2 ladder (devlog/Phase_6_OtherSpells/concept/thunder/v2):
 *   Spark 0-3  zap, crackle, fork, chain -- from the hand where it points
 *   Arc   4    a live wire held from the hand
 *   Storm 5-10 the ground bolt, heavier, sky strike, thunderclap, rolling storm, all
 * Thunder's `form`, `fork` and `chain` are level-only keys too.
 * Rows that are `null` are not built yet and can't be selected. `form` and
 * `shard` is a level-only key (not in `settings.ice`).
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
    // 0-4 Shard: fired from the hand where it points (src/shards/ShardSystem.ts).
    // `cooldown` counts from the moment you fire (owner 2026-12-18, faster
    // fire: it counted from when the shard landed, so long shots fired
    // slower), and is about half what it was (0.5, 0.5, 0.6, 0.7, 0.9).
    // 0 Shard: one ice shard, like a bullet.
    { form: 'shard', range: 8, cooldown: 0.25, shard: { count: 1, speed: 32, shatter: false, frostTrail: false, size: 1, damage: 34, splash: 0, slow: 1.2 } },
    // 1 Shard: shatters into small ice spikes where it hits the floor.
    { form: 'shard', range: 8.5, cooldown: 0.25, shard: { count: 1, speed: 32, shatter: true, frostTrail: false, size: 1.1, damage: 40, splash: 1.0, slow: 1.6 } },
    // 2 Shard: two shards.
    { form: 'shard', range: 9, cooldown: 0.3, shard: { count: 2, speed: 32, shatter: true, frostTrail: false, size: 1.1, damage: 40, splash: 1.0, slow: 1.6 } },
    // 3 Shard: + a frost trail on the floor under the path.
    { form: 'shard', range: 9.5, cooldown: 0.35, shard: { count: 2, speed: 30, shatter: true, frostTrail: true, size: 1.15, damage: 48, splash: 1.3, slow: 2.4 } },
    // 4 Shard spray (owner 2026-12-13): five shards fanned out from the hand, each
    // shattering where it lands. (Was a cone of frost; that code was removed, owner 2026-12-13.)
    { form: 'shard', range: 10, cooldown: 0.5, shard: { count: 5, fan: 0.5, speed: 34, shatter: true, frostTrail: false, size: 0.9, damage: 40, splash: 0.8, slow: 2.0 } },
    // 5 Glacier, evolution: one pillar bursts out of the frozen floor at the end.
    {
      range: 10, cooldown: 1, damage: 60, lifetime: 2.8, freezeTime: 1.0,
      spikeCount: 1, frontBias: 0.02, rubble: 0, scatter: 0,
      widthNear: 0.3, width: 0.5, height: 2.0, peak: 1.15, radius: 0.6,
      frostSpread: 1.0, frostRate: 3.0, frostLife: 5.0, frostIntensity: 0.75,
      mistRate: 0, shardRate: 40, sparkleRate: 30,
      burstSize: 1.2, burstIntensity: 0.3, burstShards: 25,
      impactShake: 0.25, impactFlash: 0.03, shockRadius: NO_SHOCKWAVE, rumble: 0.02,
      lightIntensity: 4, glow: 0.7, edgeGlow: 0.9, birthGlow: 1.2,
    },
    // (Cut on 2026-12-13 when the crown took levels 9-10: old 6 "a few pillars"
    // and old 9 "denser and brighter". Levels 6, 7, 8 are the old 7, 8, 10.)
    // 6 Glacier: the wave. A slow front, so the pillars visibly rise one after another.
    {
      range: 12, cooldown: 1, damage: 75, lifetime: 3.2, speed: 9, freezeTime: 1.3,
      spikeCount: 40, rubble: 0.25,
      widthNear: 0.45, width: 1.4, heightNear: 0.5, height: 2.7, peak: 1.3,
      frostSpread: 1.2, frostRate: 3.3, frostLife: 6.0,
      mistRate: 100, shardRate: 100, sparkleRate: 70,
      burstSize: 2.2, burstIntensity: 0.5, burstShards: 50,
      impactShake: 0.4, impactFlash: 0.06, shockRadius: NO_SHOCKWAVE, rumble: 0.05,
      lightIntensity: 6, glow: 0.8, edgeGlow: 1.0, birthGlow: 1.4,
    },
    // 7 Glacier: + the shockwave ring at the end (push / slow in duels, later).
    {
      range: 13, cooldown: 1, damage: 85, lifetime: 3.4, speed: 14, freezeTime: 1.6,
      spikeCount: 90,
      width: 2.0, height: 2.9, peak: 1.35,
      frostSpread: 1.3, frostRate: 3.5, frostLife: 6.5,
      mistRate: 180, shardRate: 120, sparkleRate: 100,
      burstSize: 3.0, burstIntensity: 0.65, burstShards: 70,
      impactShake: 0.55, impactFlash: 0.08, shockRadius: 5.0, rumble: 0.05,
      lightIntensity: 7.5, glow: 0.85, edgeGlow: 1.05, birthGlow: 1.5,
    },
    // 8 Glacier: everything, exactly `settings.ice` (the full ice blast).
    {},
    // 9-10 Crown: cast the Glacial Crown (circle aim, its own range, cooldown and
    // look) at glacier level `castLevel` (default its top). `cast`/`castLevel`
    // are read by `borrowedSpell`, never as ice settings.
    // 9 Crown: glacier 9, bigger, frost spreading far past the ring.
    { cast: 'glacier', castLevel: 9 },
    // 10 Glacial Crown (full): glacier 10.
    { cast: 'glacier' },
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
      form: 'spark', range: 6, cooldown: 0.3, damage: 30, hitWidth: 0.3, hitRadius: 0.6, speed: 80, lifetime: 0.15, fadeTime: 0.2,
      strands: 1, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.03, spreadNear: 0.01, width: 0.014, glow: 1.4,
      sparkRate: 20, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.5, scorchIntensity: 0, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 14, burstDebris: 0, lightIntensity: 6, impactFlash: 0.03, castFlash: 0.02, impactShake: 0.1, rumble: 0,
    },
    // 1 Crackle: hits harder -- a burn mark and a spray of sparks where it lands.
    {
      form: 'spark', range: 7, cooldown: 0.3, damage: 40, hitWidth: 0.3, hitRadius: 0.8, speed: 80, lifetime: 0.2, fadeTime: 0.25,
      strands: 1, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.04, spreadNear: 0.01, width: 0.018, glow: 1.6,
      sparkRate: 40, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.8, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 45, burstDebris: 0, lightIntensity: 9, impactFlash: 0.06, castFlash: 0.03, impactShake: 0.2, rumble: 0,
    },
    // 2 Fork: the spark splits and hits two spots.
    {
      form: 'spark', fork: 1, range: 7, cooldown: 0.35, damage: 40, hitWidth: 0.3, hitRadius: 0.8, speed: 80, lifetime: 0.2, fadeTime: 0.25,
      strands: 1, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.04, spreadNear: 0.01, width: 0.018, glow: 1.6,
      sparkRate: 40, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.8, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 45, burstDebris: 0, lightIntensity: 10, impactFlash: 0.07, castFlash: 0.03, impactShake: 0.25, rumble: 0,
    },
    // 3 Chain: after it hits, it jumps on to a second and a third spot.
    {
      form: 'spark', chain: 2, range: 9, cooldown: 0.4, damage: 45, hitWidth: 0.35, hitRadius: 0.8, speed: 80, lifetime: 0.2, fadeTime: 0.25,
      strands: 2, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.06, spreadNear: 0.01, width: 0.019, glow: 1.7,
      sparkRate: 50, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.05, arcRadius: 0.9, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 50, burstDebris: 0, lightIntensity: 11, impactFlash: 0.08, castFlash: 0.03, impactShake: 0.3, rumble: 0,
    },
    // 4 Arc (evolution): a live wire held between the hand and the floor; sweep it.
    {
      form: 'arc', range: 7, cooldown: 0.5, damage: 30, hitWidth: 0.3, hitRadius: 0.9, arcDps: 80, speed: 80, lifetime: 2.0, fadeTime: 0.3,
      strands: 2, sag: 0, jitter: 0.18, pinch: 0.3, spread: 0.12, spreadNear: 0.02, width: 0.02, glow: 1.8,
      sparkRate: 80, moteRate: 20, smokeRate: 0, debrisRate: 0,
      arcRate: 2.0, arcRadius: 0.9, scorchIntensity: 0.3, scorchRadius: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 30, burstDebris: 0, lightIntensity: 12, impactFlash: 0.05, castFlash: 0.04, impactShake: 0.2, rumble: 0.05,
    },
    // 5-10 Storm (evolution): the ground bolt, then lightning from the sky.
    // 5 Storm Lance: today's bolt along the ground, three filaments.
    {
      range: 12, cooldown: 0.5, damage: 55, hitWidth: 0.6, hitRadius: 0.9, strands: 3, spread: 0.45, width: 0.02, glow: 1.9,
      sparkRate: 120, moteRate: 0, smokeRate: 0, debrisRate: 0,
      arcRate: 0.65, arcRadius: 1.1, scorchIntensity: 0, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 60, burstDebris: 0, lightIntensity: 13, impactFlash: 0.1, castFlash: 0.05, impactShake: 0.35,
    },
    // 6 Heavier: six filaments, scorch stays, motes hang in the air.
    {
      range: 14, cooldown: 0.5, damage: 60, hitWidth: 0.7, hitRadius: 0.9, strands: 6, spread: 0.65, glow: 2.1,
      sparkRate: 180, moteRate: 60, smokeRate: 0, debrisRate: 0,
      arcRate: 0.8, arcRadius: 1.3, scorchIntensity: 0.35, shockRadius: NO_SHOCKWAVE, skyStrikes: 0,
      burstSparks: 100, burstDebris: 0, lightIntensity: 17, impactFlash: 0.15, castFlash: 0.07, impactShake: 0.5,
    },
    // 7 Sky strike: a bolt from the sky slams the end point.
    {
      range: 16, cooldown: 0.5, damage: 65, hitWidth: 0.75, hitRadius: 1.0, strands: 6, spread: 0.65,
      sparkRate: 200, moteRate: 70, smokeRate: 30, debrisRate: 0,
      arcRate: 0.85, arcRadius: 1.4, scorchIntensity: 0.4, shockRadius: NO_SHOCKWAVE, skyStrikes: 1,
      burstSparks: 130, burstDebris: 0, lightIntensity: 20, impactFlash: 0.2, castFlash: 0.08, impactShake: 0.6,
    },
    // 8 Thunderclap: + the shockwave ring where it lands, debris.
    {
      range: 18, cooldown: 0.5, damage: 70, hitWidth: 0.8, hitRadius: 1.0, strands: 7, spread: 0.7,
      sparkRate: 215, moteRate: 80, smokeRate: 40, debrisRate: 16,
      shockRadius: 5.5, skyStrikes: 1,
      burstSparks: 150, burstDebris: 30, lightIntensity: 23, impactFlash: 0.23, impactShake: 0.65,
    },
    // 9 Rolling storm: sky strikes rain down one after another along the line.
    {
      range: 20, cooldown: 0.5, damage: 75, hitWidth: 0.85, hitRadius: 1.0, strands: 8,
      sparkRate: 225, moteRate: 85, smokeRate: 45, debrisRate: 20,
      shockRadius: 6.0, skyStrikes: 4,
      burstSparks: 160, burstDebris: 35, lightIntensity: 24, impactFlash: 0.25, impactShake: 0.7,
    },
    // 10 The storm (full): exactly `settings.thunder`.
    {},
  ],

  // Beam (Nova Beam), Phase 9. Ladder: devlog/Phase_6_OtherSpells/concept/beam
  //   Ray   0-3  a thin ray from the hand: flash, charge orb, hot spot, coils
  //   Lance 4    held: the beam stays on and follows the hand, dragging a burn
  //   Nova  5-10 the column: coils, discs, scorch line + steam, molten, rings, all
  // Level-only keys: `form` ('lance'), `burstSmoke`. `coils: 0`, `rings: 0`,
  // `orbSize: 0` hide those parts; `dustRadius: 0`, `shockRadius: 0`,
  // `scorchIntensity: 0` skip those floor marks; `scorchRate: 0` no burn line.
  // Cooldowns count from when the beam has gone (`visibleDuration`).
  beam: [
    // 0-3 Ray: a thin ray from the real hand to the arrow's end, touching the floor.
    // 0 Flash: a thin ray for a moment.
    {
      range: 8, cooldown: 0.2, damage: 25, dps: 40, hitWidth: 0.25, charge: 0.08, speed: 120, lifetime: 0.25, fadeTime: 0.2, endHeight: 0.12,
      radiusNear: 0.025, radius: 0.05, flare: 0.6, glow: 0.6, haloOpacity: 0.06,
      coils: 0, rings: 0, orbSize: 0,
      scorchRate: 0, scorchIntensity: 0, dustRadius: 0, shockRadius: 0,
      sparkRate: 0, moteRate: 0, intakeRate: 0, smokeRate: 0, debrisRate: 0, splashRate: 30, pulseRate: 0,
      burstSparks: 10, burstDebris: 0, burstSmoke: 0, lightIntensity: 5, muzzleLightIntensity: 3,
      castFlash: 0.03, impactFlash: 0.03, impactShake: 0.05, burnShake: 0, chargeShake: 0, rumble: 0,
    },
    // 1 Charge: the orb gathers in the hand first, then the ray fires.
    {
      range: 9, cooldown: 0.25, damage: 30, dps: 40, hitWidth: 0.25, charge: 0.25, speed: 120, lifetime: 0.3, fadeTime: 0.2, endHeight: 0.12,
      radiusNear: 0.03, radius: 0.06, flare: 0.6, glow: 0.65, haloOpacity: 0.07,
      coils: 0, rings: 0, orbSize: 0.14,
      scorchRate: 0, scorchIntensity: 0, dustRadius: 0, shockRadius: 0,
      sparkRate: 0, moteRate: 0, intakeRate: 60, smokeRate: 0, debrisRate: 0, splashRate: 40, pulseRate: 0,
      burstSparks: 14, burstDebris: 0, burstSmoke: 0, lightIntensity: 7, muzzleLightIntensity: 5,
      castFlash: 0.05, impactFlash: 0.04, impactShake: 0.08, burnShake: 0, chargeShake: 0.01, rumble: 0,
    },
    // 2 Burn: it burns a hot spot into the floor where it lands.
    {
      range: 10, cooldown: 0.3, damage: 35, dps: 50, hitWidth: 0.3, charge: 0.25, speed: 120, lifetime: 0.45, fadeTime: 0.25, endHeight: 0.12,
      radiusNear: 0.035, radius: 0.075, flare: 0.8, glow: 0.68, haloOpacity: 0.08,
      coils: 0, rings: 0, orbSize: 0.17,
      scorchRate: 0, scorchRadius: 0.18, scorchIntensity: 0.5, dustRadius: 0, shockRadius: 0,
      sparkRate: 0, moteRate: 0, intakeRate: 80, smokeRate: 0, debrisRate: 0, splashRate: 70, pulseRate: 0,
      burstSparks: 30, burstDebris: 6, burstSmoke: 2, lightIntensity: 9, muzzleLightIntensity: 6,
      castFlash: 0.06, impactFlash: 0.06, impactShake: 0.12, burnShake: 0.01, chargeShake: 0.012, rumble: 0,
    },
    // 3 Coils: golden coils wind round the ray.
    {
      range: 12, cooldown: 0.35, damage: 40, dps: 50, hitWidth: 0.3, charge: 0.3, speed: 130, lifetime: 0.55, fadeTime: 0.25, endHeight: 0.12,
      radiusNear: 0.04, radius: 0.09, flare: 0.9, glow: 0.7, haloOpacity: 0.09, coilRadius: 2.6,
      coils: 2, rings: 0, orbSize: 0.2,
      scorchRate: 0, scorchRadius: 0.2, scorchIntensity: 0.5, dustRadius: 0, shockRadius: 0,
      sparkRate: 40, moteRate: 0, intakeRate: 100, smokeRate: 0, debrisRate: 0, splashRate: 90, pulseRate: 0,
      burstSparks: 40, burstDebris: 8, burstSmoke: 3, lightIntensity: 11, muzzleLightIntensity: 7,
      castFlash: 0.07, impactFlash: 0.07, impactShake: 0.15, burnShake: 0.015, chargeShake: 0.015, rumble: 0,
    },
    // 4 Lance (evolution): hold the trigger; the beam stays on and follows the
    // hand (up to `lifetime`), dragging a burn across the floor.
    {
      form: 'lance', range: 10, cooldown: 0.5, damage: 20, dps: 60, hitWidth: 0.35, charge: 0.2, speed: 130, lifetime: 2.5, fadeTime: 0.25, endHeight: 0.1,
      radiusNear: 0.05, radius: 0.13, flare: 1.0, glow: 0.72, haloOpacity: 0.1, coilRadius: 2.2,
      coils: 2, rings: 0, orbSize: 0.22,
      scorchRate: 3.0, scorchRadius: 0.3, scorchIntensity: 0.5, scorchLife: 4, dustRadius: 0, shockRadius: 0,
      sparkRate: 60, moteRate: 20, intakeRate: 100, smokeRate: 0, debrisRate: 6, splashRate: 120, pulseRate: 0,
      burstSparks: 40, burstDebris: 10, burstSmoke: 3, lightIntensity: 13, muzzleLightIntensity: 8,
      castFlash: 0.08, impactFlash: 0.06, impactShake: 0.15, burnShake: 0.03, chargeShake: 0.015, rumble: 0.03,
    },
    // 5-10 Nova (evolution): the column.
    // 5 Nova column: wide and bright, coils round it.
    {
      range: 14, cooldown: 0.5, damage: 45, dps: 50, hitWidth: 0.6, charge: 0.35, lifetime: 0.8, endHeight: 0.6,
      radiusNear: 0.1, radius: 0.45, flare: 1.2, haloOpacity: 0.11,
      coils: 3, rings: 0, orbSize: 0.3,
      scorchRate: 0, scorchRadius: 0.5, scorchIntensity: 0.45, dustRadius: 0, shockRadius: 0,
      sparkRate: 150, moteRate: 40, intakeRate: 180, smokeRate: 0, debrisRate: 12, splashRate: 150, pulseRate: 0,
      burstSparks: 90, burstDebris: 25, burstSmoke: 8, lightIntensity: 18, muzzleLightIntensity: 11,
      castFlash: 0.12, impactFlash: 0.14, impactShake: 0.4, burnShake: 0.04, chargeShake: 0.025, rumble: 0.02,
    },
    // 6 Shock discs: rings of force race down the beam.
    {
      range: 16, cooldown: 0.6, damage: 50, dps: 50, hitWidth: 0.65, charge: 0.38, lifetime: 0.9, endHeight: 0.7,
      radiusNear: 0.12, radius: 0.5, flare: 1.3, haloOpacity: 0.12,
      coils: 4, rings: 4, orbSize: 0.33,
      scorchRate: 0, scorchRadius: 0.55, scorchIntensity: 0.5, dustRadius: 0, shockRadius: 0,
      sparkRate: 190, moteRate: 60, intakeRate: 200, smokeRate: 0, debrisRate: 16, splashRate: 170, pulseRate: 0,
      burstSparks: 120, burstDebris: 35, burstSmoke: 10, lightIntensity: 21, muzzleLightIntensity: 12,
      castFlash: 0.15, impactFlash: 0.18, impactShake: 0.5, burnShake: 0.05, chargeShake: 0.03, rumble: 0.03,
    },
    // 7 Scorch line: a burn line along the floor under the beam, steam off it.
    {
      range: 18, cooldown: 0.7, damage: 55, dps: 50, hitWidth: 0.7, charge: 0.4, lifetime: 1.0, endHeight: 0.8,
      radiusNear: 0.13, radius: 0.6, flare: 1.4, haloOpacity: 0.13,
      coils: 4, rings: 6, orbSize: 0.35,
      scorchRate: 1.1, scorchRadius: 0.6, scorchIntensity: 0.5, dustRadius: 0, shockRadius: 0,
      sparkRate: 230, moteRate: 80, intakeRate: 220, smokeRate: 30, debrisRate: 22, splashRate: 200, pulseRate: 0,
      burstSparks: 150, burstDebris: 45, burstSmoke: 14, lightIntensity: 24, muzzleLightIntensity: 13,
      castFlash: 0.17, impactFlash: 0.22, impactShake: 0.6, burnShake: 0.06, chargeShake: 0.035, rumble: 0.04,
    },
    // 8 Molten: wider at the target, the floor there glows, sparks fly.
    {
      range: 20, cooldown: 0.8, damage: 55, dps: 55, hitWidth: 0.75, charge: 0.42, lifetime: 1.1, endHeight: 0.9,
      radiusNear: 0.15, radius: 0.7, haloOpacity: 0.13,
      coils: 4, rings: 8, orbSize: 0.37,
      scorchRate: 1.1, scorchRadius: 0.7, scorchIntensity: 0.55, dustRadius: 0, shockRadius: 0,
      sparkRate: 270, moteRate: 100, intakeRate: 240, smokeRate: 40, debrisRate: 28, splashRate: 240, pulseRate: 2.0,
      burstSparks: 190, burstDebris: 60, burstSmoke: 20, lightIntensity: 27, muzzleLightIntensity: 15,
      castFlash: 0.2, impactFlash: 0.26, impactShake: 0.75, burnShake: 0.08, chargeShake: 0.04, rumble: 0.045,
    },
    // 9 Blinding: brighter, all the discs, dust and shock rings where it lands.
    {
      range: 23, cooldown: 1.0, damage: 60, dps: 55, hitWidth: 0.8, lifetime: 1.15,
      rings: 10, dustRate: 5, shockRate: 2.5, shockRadius: 6.0, smokeRate: 45, burstSmoke: 24,
      sparkRate: 290, moteRate: 110, splashRate: 250, pulseRate: 2.4,
      burstSparks: 210, burstDebris: 65, lightIntensity: 29, impactFlash: 0.28, impactShake: 0.85,
    },
    // 10 Nova Beam (full): exactly `settings.beam`.
    {},
  ],

  // Meteor (Cinder Fall), Phase 9. Ladder: devlog/Phase_6_OtherSpells/concept/meteor
  //   Ember   0-3  a hot ember on a low arc: pop, fire tail, scorch + smoke, embers
  //   Boulder 4    a real rock on a high arc; it breaks and the chunks skid on
  //   Meteor  5-10 the fire trail, crater cracks, smoke, shockwave, heavy, quake, all
  // Level-only key: `fireTrail: false` keeps the ray-marched fire off (0-4).
  // `chunkCount: 0`, `fissureRadius: 0`, `shockRadius: 0`, `scorchIntensity: 0`
  // skip those parts. Cooldowns count from when it has gone (`visibleDuration`).
  meteor: [
    // 0 Ember: a small hot ember lobbed on a low arc, a small pop.
    {
      fireTrail: false, range: 8, cooldown: 0.2, damage: 30, blastRadius: 0.8, knock: 0.3, burnDps: 0, speed: 16, arc: 0.6, lifetime: 0.3, fadeTime: 0.3,
      radius: 0.1, crackGlow: 3.0, chunkCount: 0, fissureRadius: 0, shockRadius: 0, scorchIntensity: 0,
      emberRate: 0, sparkRate: 0, smokeRate: 0, burstSize: 0.5, burstIntensity: 0.6,
      burstEmbers: 12, burstSparks: 10, burstDebris: 0, burstSmoke: 0,
      lightIntensity: 4, castFlash: 0.02, impactFlash: 0.04, impactShake: 0.08, rumble: 0,
    },
    // 1 Fire tail: embers and sparks stream behind it.
    {
      fireTrail: false, range: 9, cooldown: 0.25, damage: 35, blastRadius: 0.9, knock: 0.3, burnDps: 0, speed: 16, arc: 0.8, lifetime: 0.35, fadeTime: 0.3,
      radius: 0.12, crackGlow: 3.0, chunkCount: 0, fissureRadius: 0, shockRadius: 0, scorchIntensity: 0,
      emberRate: 70, sparkRate: 30, smokeRate: 0, burstSize: 0.6, burstIntensity: 0.7,
      burstEmbers: 18, burstSparks: 14, burstDebris: 0, burstSmoke: 0,
      lightIntensity: 5, castFlash: 0.03, impactFlash: 0.05, impactShake: 0.1, rumble: 0,
    },
    // 2 Scorch: bigger; a scorch mark and a puff of smoke where it lands.
    {
      fireTrail: false, range: 10, cooldown: 0.3, damage: 40, blastRadius: 1.1, knock: 0.4, burnDps: 15, burnRadius: 0.8, speed: 17, arc: 1.0, lifetime: 0.6, fadeTime: 0.4,
      radius: 0.16, crackGlow: 2.8, chunkCount: 0, fissureRadius: 0, shockRadius: 0,
      scorchRadius: 0.7, scorchIntensity: 0.7, scorchLife: 4,
      emberRate: 80, sparkRate: 35, smokeRate: 0, burstSize: 0.8, burstIntensity: 0.8,
      burstEmbers: 24, burstSparks: 20, burstDebris: 6, burstSmoke: 3,
      lightIntensity: 7, castFlash: 0.03, impactFlash: 0.07, impactShake: 0.15, rumble: 0,
    },
    // 3 Embers: embers spray and hang in the air where it lands.
    {
      fireTrail: false, range: 11, cooldown: 0.35, damage: 45, blastRadius: 1.3, knock: 0.5, burnDps: 15, burnRadius: 0.9, speed: 17, arc: 1.2, lifetime: 0.9, fadeTime: 0.5,
      radius: 0.2, crackGlow: 2.6, chunkCount: 0, fissureRadius: 0, shockRadius: 0,
      scorchRadius: 0.9, scorchIntensity: 0.75, scorchLife: 5,
      emberRate: 100, sparkRate: 40, smokeRate: 0, burstSize: 1.0, burstIntensity: 0.85,
      burstEmbers: 70, burstSparks: 30, burstDebris: 10, burstSmoke: 4,
      lightIntensity: 8, castFlash: 0.04, impactFlash: 0.08, impactShake: 0.2, rumble: 0.01,
    },
    // 4 Boulder (evolution): a real rock on a high arc; it breaks and the chunks skid on.
    {
      fireTrail: false, range: 12, cooldown: 0.5, damage: 60, blastRadius: 1.8, knock: 1.2, burnDps: 0, speed: 18, arc: 2.2, lifetime: 1.2, fadeTime: 0.9,
      radius: 0.45, chunkCount: 7, chunkForward: 0.8, chunkLoft: 0.5, fissureRadius: 0, shockRadius: 0,
      scorchRadius: 1.4, scorchIntensity: 0.85, scorchLife: 6,
      emberRate: 110, sparkRate: 50, smokeRate: 8, burstSize: 1.6, burstIntensity: 0.9,
      burstEmbers: 90, burstSparks: 60, burstDebris: 30, burstSmoke: 8,
      lightIntensity: 10, castFlash: 0.05, impactFlash: 0.12, impactShake: 0.45, rumble: 0.02,
    },
    // 5-10 Meteor (evolution): wrapped in fire, molten cracks from the crater.
    // 5 Cinder Fall: the fire trail; a crater with two molten cracks.
    {
      range: 13, cooldown: 0.6, damage: 65, blastRadius: 2.0, knock: 1.0, burnDps: 20, burnRadius: 1.0, speed: 19, arc: 2.3, lifetime: 1.4, fadeTime: 1.0,
      radius: 0.55, trailWidth: 0.45, trailSpan: 4.5, chunkCount: 9,
      fissureRadius: 2.6, fissureArms: 2, fissureLife: 4, shockRadius: 0,
      scorchRadius: 1.8, scorchLife: 6,
      emberRate: 120, sparkRate: 60, smokeRate: 10, burstSize: 2.2, burstIntensity: 0.9,
      burstEmbers: 120, burstSparks: 80, burstDebris: 40, burstSmoke: 12,
      lightIntensity: 11, castFlash: 0.05, impactFlash: 0.16, impactShake: 0.55, rumble: 0.02,
    },
    // 6 Smoke: smoke and embers rise from the crater and keep burning.
    {
      range: 14, cooldown: 0.7, damage: 70, blastRadius: 2.2, knock: 1.1, burnDps: 25, burnRadius: 1.1, speed: 19, arc: 2.4, lifetime: 1.8, fadeTime: 1.2,
      radius: 0.6, trailWidth: 0.5, trailSpan: 5, chunkCount: 11,
      fissureRadius: 3.0, fissureArms: 3, fissureLife: 5, shockRadius: 0,
      scorchRadius: 2.0, scorchLife: 7,
      emberRate: 150, sparkRate: 75, smokeRate: 22, burstSize: 2.6, burstIntensity: 0.95,
      burstEmbers: 170, burstSparks: 110, burstDebris: 55, burstSmoke: 22,
      lightIntensity: 13, castFlash: 0.06, impactFlash: 0.2, impactShake: 0.65, rumble: 0.03,
    },
    // 7 Shockwave: a ring of dust and heat bursts out where it hits.
    {
      range: 16, cooldown: 0.8, damage: 80, blastRadius: 2.5, knock: 1.4, burnDps: 25, burnRadius: 1.2, speed: 20, arc: 2.5, lifetime: 2.0, fadeTime: 1.4,
      radius: 0.65, trailWidth: 0.55, trailSpan: 5.5, chunkCount: 13,
      fissureRadius: 3.6, fissureArms: 3, fissureLife: 5.5, shockRadius: 4.5,
      scorchRadius: 2.3, scorchLife: 7.5,
      emberRate: 160, sparkRate: 85, smokeRate: 26, burstSize: 3.0, burstIntensity: 0.95,
      burstEmbers: 200, burstSparks: 140, burstDebris: 65, burstSmoke: 26,
      lightIntensity: 14, castFlash: 0.07, impactFlash: 0.24, impactShake: 0.8, rumble: 0.035,
    },
    // 8 Heavy: a bigger rock on a higher arc, a deeper crater, longer cracks.
    {
      range: 17, cooldown: 0.8, damage: 90, blastRadius: 2.7, knock: 1.5, burnDps: 30, burnRadius: 1.3, arc: 2.6, lifetime: 2.2, fadeTime: 1.5,
      radius: 0.75, trailWidth: 0.62, trailSpan: 6.3, chunkCount: 16,
      fissureRadius: 4.4, fissureArms: 4, fissureLife: 6, shockRadius: 5.2,
      emberRate: 170, sparkRate: 100, smokeRate: 30, burstSize: 3.3,
      burstEmbers: 230, burstSparks: 160, burstDebris: 80, burstSmoke: 30,
      lightIntensity: 15, impactFlash: 0.27, impactShake: 0.9,
    },
    // 9 Quake: the ground shakes, the fire trail at full length.
    {
      range: 18, cooldown: 0.9, damage: 95, blastRadius: 2.9, knock: 1.6, burnDps: 30, burnRadius: 1.4,
      fissureRadius: 4.8, fissureArms: 5, shockRadius: 5.6,
      burstEmbers: 250, burstSparks: 170, burstDebris: 85, burstSmoke: 33,
    },
    // 10 Cinder Fall (full): exactly `settings.meteor`.
    {},
  ],

  // Snare (Voltaic Snare), Phase 9, circle-aimed. Ladder: devlog/Phase_6_OtherSpells/concept/snare
  //   Mark   0-3  a burnt circle, the leash, arcs round the rim, a thin column
  //   Tether 4    tendrils from the column to the rim
  //   Cage   5-10 the full cage, updraft, charged floor, the snap, storm cage, all
  // `zoneRadius` sizes the circle (the aim reads it per level). Level-only keys:
  // `snapOvershoot` (source 0.16), `burstSmoke` (source 40). `shockRadius: 0`,
  // `trailRate: 0` skip the ring and the leash burns. Cooldowns count from when
  // the trap has gone (`visibleDuration`).
  snare: [
    // 0 Brand: a burnt circle of current on the floor, sparks round its edge.
    {
      range: 8, cooldown: 0.2, dps: 15, root: false, zoneRadius: 1.4, lifetime: 1.0, fadeTime: 0.4, snapOvershoot: 0,
      leashStrands: 0, trailRate: 0, strands: 0, tendrils: 0, rimArcs: 0,
      fieldFill: 0.3, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 0.4, fieldBoundaryGlow: 1.8,
      arcRate: 1.5, arcRadius: 0.5, sparkRate: 40, updraftRate: 0, smokeRate: 0, debrisRate: 0, pulseRate: 0, ringRate: 0,
      shockRadius: 0, scorchRadius: 1.0, burstSize: 0.8, burstSparks: 20, burstDebris: 0, burstSmoke: 0,
      lightIntensity: 5, castFlash: 0.02, impactFlash: 0.04, impactShake: 0.1, holdShake: 0, rumble: 0,
    },
    // 1 Leash: a leash of current races from your hand along the floor and plants it.
    {
      range: 10, cooldown: 0.25, dps: 15, root: true, zoneRadius: 1.8, lifetime: 1.2, fadeTime: 0.45, snapOvershoot: 0,
      leashStrands: 1, trailRate: 0.6, strands: 0, tendrils: 0, rimArcs: 0,
      fieldFill: 0.3, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 0.4, fieldBoundaryGlow: 2.0,
      arcRate: 1.8, arcRadius: 0.6, sparkRate: 50, updraftRate: 0, smokeRate: 0, debrisRate: 0, pulseRate: 0, ringRate: 0,
      shockRadius: 0, scorchRadius: 1.2, burstSize: 0.9, burstSparks: 30, burstDebris: 0, burstSmoke: 0,
      lightIntensity: 6, castFlash: 0.03, impactFlash: 0.05, impactShake: 0.12, holdShake: 0, rumble: 0,
    },
    // 2 Live rim: arcs crawl round the rim.
    {
      range: 11, cooldown: 0.3, dps: 20, root: true, zoneRadius: 2.2, lifetime: 1.4, fadeTime: 0.5, snapOvershoot: 0,
      leashStrands: 1, trailRate: 0.7, strands: 0, tendrils: 0, rimArcs: 5,
      fieldFill: 0.32, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 0.5, fieldBoundaryGlow: 2.2,
      arcRate: 2.2, arcRadius: 0.7, sparkRate: 70, updraftRate: 0, smokeRate: 0, debrisRate: 0, pulseRate: 0, ringRate: 0,
      shockRadius: 0, scorchRadius: 1.3, burstSize: 1.1, burstSparks: 45, burstDebris: 5, burstSmoke: 0,
      lightIntensity: 8, castFlash: 0.04, impactFlash: 0.07, impactShake: 0.18, holdShake: 0.01, rumble: 0,
    },
    // 3 Spire: a thin column of current rises from the middle.
    {
      range: 12, cooldown: 0.4, dps: 20, root: true, zoneRadius: 2.5, lifetime: 1.6, fadeTime: 0.55, snapOvershoot: 0,
      leashStrands: 2, trailRate: 0.8, strands: 2, height: 2.6, columnSpread: 0.08, columnFlare: 0, columnWidth: 1.2,
      tendrils: 0, rimArcs: 6,
      fieldFill: 0.35, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 0.7, fieldBoundaryGlow: 2.3,
      arcRate: 2.6, arcRadius: 0.8, sparkRate: 100, updraftRate: 0, smokeRate: 0, debrisRate: 4, pulseRate: 0, ringRate: 0,
      shockRadius: 0, scorchRadius: 1.4, burstSize: 1.3, burstSparks: 60, burstDebris: 10, burstSmoke: 4,
      lightIntensity: 10, castFlash: 0.05, impactFlash: 0.09, impactShake: 0.25, holdShake: 0.015, rumble: 0.005,
    },
    // 4 Tether (evolution): tendrils lash from the column out to the rim.
    {
      range: 13, cooldown: 0.5, dps: 25, root: true, zoneRadius: 2.8, lifetime: 1.9, fadeTime: 0.6, snapOvershoot: 0,
      leashStrands: 2, trailRate: 0.9, strands: 3, height: 3.2, columnSpread: 0.1, columnFlare: 0, columnWidth: 1.4,
      tendrils: 8, rimArcs: 7,
      fieldFill: 0.4, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 0.9, fieldBoundaryGlow: 2.4,
      arcRate: 3.0, arcRadius: 0.9, sparkRate: 140, updraftRate: 0, smokeRate: 0, debrisRate: 8, pulseRate: 0, ringRate: 0,
      shockRadius: 0, scorchRadius: 1.4, burstSize: 1.6, burstSparks: 80, burstDebris: 20, burstSmoke: 8,
      lightIntensity: 12, castFlash: 0.06, impactFlash: 0.12, impactShake: 0.35, holdShake: 0.025, rumble: 0.01,
    },
    // 5-10 Cage (evolution).
    // 5 Cage: filaments arch from the top of the column down to the rim, re-striking.
    {
      range: 14, cooldown: 0.6, dps: 25, root: true, zoneRadius: 3.2, lifetime: 2.0, fadeTime: 0.65, snapOvershoot: 0,
      leashStrands: 3, trailRate: 1.0, strands: 9, height: 5.5, columnSpread: 0.2, columnFlare: 0.45,
      tendrils: 12, rimArcs: 9,
      fieldFill: 0.45, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 1.0, fieldBoundaryGlow: 2.6,
      arcRate: 3.5, arcRadius: 1.0, sparkRate: 190, updraftRate: 0, smokeRate: 20, debrisRate: 14, pulseRate: 0, ringRate: 0,
      shockRadius: 0, burstSize: 2.0, burstSparks: 110, burstDebris: 30, burstSmoke: 14,
      lightIntensity: 15, castFlash: 0.07, impactFlash: 0.15, impactShake: 0.5, holdShake: 0.035, rumble: 0.012,
    },
    // 6 Updraft: the air inside is pulled up into the pillar.
    {
      range: 15, cooldown: 0.7, dps: 25, root: true, zoneRadius: 3.4, lifetime: 2.2, fadeTime: 0.7, snapOvershoot: 0,
      strands: 10, height: 6.5, columnSpread: 0.22, columnFlare: 0.5, tendrils: 14, rimArcs: 10,
      fieldFill: 0.48, fieldVeins: 0, fieldRings: 0, fieldSpokes: 0, fieldCore: 1.1, fieldBoundaryGlow: 2.7,
      arcRate: 4.0, arcRadius: 1.05, sparkRate: 220, updraftRate: 150, smokeRate: 35, debrisRate: 18, pulseRate: 0, ringRate: 0,
      shockRadius: 0, burstSize: 2.2, burstSparks: 130, burstDebris: 38, burstSmoke: 20,
      lightIntensity: 17, castFlash: 0.07, impactFlash: 0.17, impactShake: 0.55, holdShake: 0.045, rumble: 0.015,
    },
    // 7 Charged floor: the floor inside glows, veins of current through it.
    {
      range: 16, cooldown: 0.8, dps: 30, root: true, zoneRadius: 3.8, lifetime: 2.3, fadeTime: 0.7, snapOvershoot: 0,
      strands: 11, height: 7.2, columnSpread: 0.23, columnFlare: 0.55, tendrils: 16, rimArcs: 11,
      fieldVeins: 2.98, fieldRings: 2.4, fieldSpokes: 12,
      arcRate: 4.4, arcRadius: 1.1, sparkRate: 250, updraftRate: 175, smokeRate: 50, debrisRate: 22, pulseRate: 0, ringRate: 0,
      shockRadius: 0, burstSize: 2.4, burstSparks: 150, burstDebris: 45, burstSmoke: 26,
      lightIntensity: 19, castFlash: 0.08, impactFlash: 0.2, impactShake: 0.65, holdShake: 0.05, rumble: 0.018,
    },
    // 8 Snap: the ring slams out past its edge and pulls back; shock rings.
    {
      range: 18, cooldown: 0.9, dps: 30, root: true, zoneRadius: 4.0, lifetime: 2.4, fadeTime: 0.72,
      strands: 12, height: 8.0, tendrils: 17, rimArcs: 12, fieldSpokes: 16,
      sparkRate: 280, updraftRate: 190, smokeRate: 60, debrisRate: 26, pulseRate: 1.0, ringRate: 1.0,
      shockRadius: 6.0, burstSize: 2.6, burstSparks: 175, burstDebris: 52, burstSmoke: 32,
      lightIntensity: 21, impactFlash: 0.23, impactShake: 0.75, holdShake: 0.06, rumble: 0.02,
    },
    // 9 Storm cage: bigger and brighter, more filaments.
    {
      range: 19, cooldown: 1.1, dps: 30, root: true, zoneRadius: 4.2, lifetime: 2.5,
      strands: 14, height: 8.8, tendrils: 19, rimArcs: 13,
      sparkRate: 300, updraftRate: 200, smokeRate: 65, debrisRate: 28, pulseRate: 1.3, ringRate: 1.2,
      shockRadius: 6.5, burstSparks: 190, burstDebris: 56, burstSmoke: 36,
      lightIntensity: 23, impactFlash: 0.25, impactShake: 0.8,
    },
    // 10 Voltaic Snare (full): exactly `settings.snare`.
    {},
  ],

  // Glacier (Glacial Crown), Phase 9, circle-aimed. Ladder: devlog/Phase_6_OtherSpells/concept/glacier
  //   Rime  0-3  a ring of frost, the frost path, thorns on the ring, the whole ring
  //   Wall  4    tall blades leaning out, rising as a wave (nearest first)
  //   Crown 5-10 the crown + skirt, light in the blades, cold air + snow, shatter, glacier, all
  // `zoneRadius` sizes the circle. `spikeCount: 0` = no blades; `shockRadius: 0`,
  // `trailFrostRate: 0` skip the ring and the frost path. Rates at 0 switch the
  // mist, snow, glitter and vapour off. Cooldowns count from when it has gone.
  glacier: [
    // 0 Frost ring: a ring of frost forms on the floor where you aim.
    {
      range: 8, minRange: 0, cooldown: 0.2, damage: 15, ringWidth: 0.6, knock: 0.2, slowTime: 1.5, freezeTime: 0.4, zoneRadius: 2.0, lifetime: 1.2, shatterDelay: 0.1, shatterStagger: 0.1, sinkTime: 0.4,
      spikeCount: 0, veil: 0, trailFrostRate: 0, rimeRate: 0.6, frostSpread: 1.1, frostCollarChance: 0,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 1.0, burstShards: 0, burstMist: 0, burstGlitter: 0, shatterShards: 0, breachShards: 0,
      lightIntensity: 4, castFlash: 0.02, impactFlash: 0.04, impactShake: 0.08, holdShake: 0, rumble: 0,
    },
    // 1 Frost path: frost races from your feet along the floor to the ring.
    {
      range: 9, minRange: 0, cooldown: 0.25, damage: 15, ringWidth: 0.6, knock: 0.2, slowTime: 1.8, freezeTime: 0.5, zoneRadius: 2.4, lifetime: 1.4, shatterDelay: 0.1, shatterStagger: 0.1, sinkTime: 0.4,
      spikeCount: 0, veil: 0, trailFrostRate: 0.6, rimeRate: 0.7, frostSpread: 1.1, frostCollarChance: 0,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 1.1, burstShards: 0, burstMist: 0, burstGlitter: 0, shatterShards: 0, breachShards: 0,
      lightIntensity: 5, castFlash: 0.03, impactFlash: 0.05, impactShake: 0.1, holdShake: 0, rumble: 0,
    },
    // 2 Thorns: short thorns of ice push up on the ring.
    {
      range: 10, minRange: 0, cooldown: 0.3, damage: 30, ringWidth: 0.7, knock: 0.5, slowTime: 2.0, freezeTime: 0.6, zoneRadius: 2.8, lifetime: 1.7, shatterDelay: 0.2, shatterStagger: 0.2, sinkTime: 0.6,
      spikeCount: 10, ringShare: 1, ringHeight: 0.35, ringLean: 0.1, radius: 0.16, tipGlow: 0.4, pipe: 0.6,
      veil: 0, trailFrostRate: 0.7, rimeRate: 0.8, frostSpread: 1.1, frostCollarChance: 0,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 1.3, burstShards: 15, burstMist: 0, burstGlitter: 0, shatterShards: 0, breachShards: 1,
      lightIntensity: 6, castFlash: 0.04, impactFlash: 0.06, impactShake: 0.15, holdShake: 0.005, rumble: 0,
    },
    // 3 Thorn ring: the whole ring bristles with thorns.
    {
      range: 11, minRange: 0, cooldown: 0.4, damage: 40, ringWidth: 0.8, knock: 0.6, slowTime: 2.0, freezeTime: 0.8, zoneRadius: 3.0, lifetime: 2.0, shatterDelay: 0.25, shatterStagger: 0.25, sinkTime: 0.7,
      spikeCount: 30, ringShare: 1, ringHeight: 0.5, ringLean: 0.15, radius: 0.18, tipGlow: 0.4, pipe: 0.6,
      veil: 0, trailFrostRate: 0.8, rimeRate: 0.9, frostSpread: 1.1, frostCollarChance: 0.05,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 1.6, burstShards: 30, burstMist: 0, burstGlitter: 0, shatterShards: 0, breachShards: 1,
      lightIntensity: 7, castFlash: 0.04, impactFlash: 0.08, impactShake: 0.2, holdShake: 0.01, rumble: 0.005,
    },
    // 4 Wall (evolution): tall blades leaning out, rising as a wave, nearest side first.
    {
      range: 12, minRange: 0, cooldown: 0.5, damage: 55, ringWidth: 1.0, knock: 1.0, slowTime: 2.4, freezeTime: 1.0, zoneRadius: 3.3, lifetime: 2.6, shatterDelay: 0.3, shatterStagger: 0.3, sinkTime: 0.85,
      spikeCount: 60, ringShare: 1, ringHeight: 1.0, ringLean: 0.3, radius: 0.28, tipGlow: 0.5, pipe: 0.7,
      veil: 0, trailFrostRate: 0.9, rimeRate: 1.0, frostSpread: 1.2, frostCollarChance: 0.1,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 2.2, burstShards: 50, burstMist: 0, burstGlitter: 0, shatterShards: 0, breachShards: 2,
      lightIntensity: 9, castFlash: 0.05, impactFlash: 0.11, impactShake: 0.35, holdShake: 0.02, rumble: 0.015,
    },
    // 5-10 Crown (evolution).
    // 5 Crown: the wall closes, broken ice banked against its foot (the skirt).
    {
      range: 13, minRange: 7, cooldown: 0.6, damage: 60, ringWidth: 1.1, knock: 1.0, slowTime: 2.4, freezeTime: 1.3, zoneRadius: 3.6, lifetime: 3.0, shatterDelay: 0.35, shatterStagger: 0.35, sinkTime: 0.95,
      spikeCount: 110, ringHeight: 1.2, skirtHeight: 1.3, tipGlow: 0.5, pipe: 0.7,
      veil: 0, frostSpread: 1.25, frostCollarChance: 0.12,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 2.8, burstShards: 70, burstMist: 0, burstGlitter: 0, shatterShards: 0, breachShards: 2,
      lightIntensity: 10, castFlash: 0.06, impactFlash: 0.13, impactShake: 0.5, holdShake: 0.03, rumble: 0.025,
    },
    // 6 Light: light runs up the blades; the tips burn white.
    {
      range: 14, minRange: 7, cooldown: 0.7, damage: 65, ringWidth: 1.2, knock: 1.1, slowTime: 2.6, freezeTime: 1.5, zoneRadius: 3.8, lifetime: 3.3, shatterDelay: 0.4, shatterStagger: 0.4, sinkTime: 1.0,
      spikeCount: 140, ringHeight: 1.3, skirtHeight: 1.5,
      veil: 0, frostSpread: 1.3,
      mistRate: 0, snowRate: 0, glitterRate: 0, vapourRate: 0, ringRate: 0, shockRadius: 0,
      burstSize: 3.2, burstShards: 85, burstMist: 0, burstGlitter: 0, shatterShards: 0,
      lightIntensity: 12, castFlash: 0.07, impactFlash: 0.15, impactShake: 0.6, holdShake: 0.035, rumble: 0.03,
    },
    // 7 Cold air: cold mist spills off the rim, the curtain rises, snow falls inside.
    {
      range: 15, minRange: 9, cooldown: 0.8, damage: 70, ringWidth: 1.2, knock: 1.2, slowTime: 2.8, freezeTime: 1.7, zoneRadius: 4.0, lifetime: 3.6, shatterDelay: 0.45, shatterStagger: 0.4, sinkTime: 1.05,
      spikeCount: 165, ringHeight: 1.35, skirtHeight: 1.6, frostSpread: 1.35,
      glitterRate: 0, vapourRate: 1.0, ringRate: 0, shockRadius: 0,
      burstSize: 3.5, burstShards: 100, burstGlitter: 0, shatterShards: 0,
      lightIntensity: 13, impactFlash: 0.17, impactShake: 0.7, holdShake: 0.04, rumble: 0.035,
    },
    // 8 Shatter: the blades break plate by plate and sink; a shock ring on landing.
    {
      range: 16, minRange: 9.5, cooldown: 1.0, damage: 80, ringWidth: 1.3, knock: 1.3, slowTime: 3.0, freezeTime: 1.9, zoneRadius: 4.2, lifetime: 3.9,
      spikeCount: 190, frostSpread: 1.4, glitterRate: 0, burstGlitter: 0, ringRate: 0.6, shockRadius: 6.5,
      burstShards: 110, lightIntensity: 13.5, impactFlash: 0.19, impactShake: 0.78,
    },
    // 9 Glacier: bigger, frost spreading far past the ring, glitter in the air.
    {
      range: 17, minRange: 10, cooldown: 1.3, damage: 85, ringWidth: 1.4, knock: 1.4, slowTime: 3.0, freezeTime: 2.2, zoneRadius: 4.4, lifetime: 4.1, spikeCount: 205,
    },
    // 10 Glacial Crown (full): exactly `settings.glacier`.
    {},
  ],
};

/** Highest level of a spell (0 if it has no levels). */
export function maxLevel(element) {
  return Math.max(0, (LEVELS[element]?.length ?? 1) - 1);
}

/**
 * A level that casts another spell (owner 2026-12-13: ice 10 is the Glacial
 * Crown, ice 9 a smaller one). Returns the spell and level actually cast: the row's `castLevel` or that spell's top level,
 * or the element and level themselves when nothing is borrowed.
 */
export function borrowedSpell(element, level, out = { element, level }) {
  const row = LEVELS[element]?.[level];
  const other = row?.cast;
  if (other && LEVELS[other]) { out.element = other; out.level = row.castLevel ?? maxLevel(other); }
  else { out.element = element; out.level = level; }
  return out;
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
