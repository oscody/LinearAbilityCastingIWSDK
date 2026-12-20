/**
 * Phase 21 (devlog/Phase_21_Validation): a headless fight, to compare pairs of
 * elements before anything is built. It runs the game's own rule files: the
 * enemy pool, walking, leaps, boss attacks, hits on you, the wave queue, the
 * hit shapes and every spell number from `levels.js`. What is NOT the game:
 *
 *  - The player is a bot (see `BOTS`): it picks the aim point that would do the
 *    most damage, with an aiming error, and either stands still or backs away.
 *  - Each spell is its hit code only (copied from the ability files, named
 *    below), with no art. Frost left on the floor, charging, the dash, the
 *    altar, crystals, runes and high ground are left out for every loadout.
 *  - Air's push, earth's block, blizzard, steam and rockslide do not exist in
 *    the game, so they are not here. Air is the beam as built; earth is the
 *    snare as built.
 *
 *   node scripts/sim/combat-sim.mjs                 the main run, a table
 *   node scripts/sim/combat-sim.mjs --json out.json also save every cell
 *   node scripts/sim/combat-sim.mjs --seeds 20 --pairLevel 8 --join 0
 */
import '../../tests/ts-loader.mjs';
import { writeFileSync } from 'node:fs';
import { LEVELS, levelValue } from '../../src/config/levels.js';
import { settings } from '../../src/config/settings.js';
import { KINDS, kindOf } from '../../src/enemies/enemyKinds.js';
import { Bolts, stepBoss } from '../../src/enemies/bossAttacks.js';
import { stepLeaps } from '../../src/enemies/stalkerLeap.js';
import { impAttacks, takeHits } from '../../src/game/gameRules.js';
import { GAME } from '../../src/game/gameSettings.js';
import { Waves } from '../../src/game/waveRules.js';
import { Walls } from '../../src/imps/iceWalls.js';
import { hitCircle, hitLine, hurtImp, impOnSegment, SHATTER } from '../../src/imps/impHits.js';
import { ImpPool } from '../../src/imps/ImpPool.js';
import { IMPS } from '../../src/imps/impSettings.js';
import { buildObstacles, stepImps } from '../../src/imps/impWalk.js';
import { ICE_WALL } from '../../src/config/iceWall.js';

const { arenaLayout, BRAZIER, GATES, GATE_HALF_WIDTH, compassToXZ } = await import('../../src/arena/layout.ts');
const OBS = buildObstacles(arenaLayout(), BRAZIER.footprint);

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const SEEDS = Number(arg('seeds', 60));
const PAIR_LEVEL = Number(arg('pairLevel', 5));
/** Seconds to bring the hands together before a two-hand cast. An assumption: nobody has measured it. */
const JOIN = Number(arg('join', 0.35));
const WAVES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const DT = 1 / 60;
/** A wave not cleared by now counts as lost. */
const TIME_LIMIT = 240;
/** You slide at this speed (the game's 5 m/s). */
const PLAYER_SPEED = 5;
const SHARD_REACH = 0.1;

/** The same players for every loadout. `speed`: how fast it backs away (a new player is slower
 *  than the fastest enemies; one that stood still lost every wave from 3 on with every loadout,
 *  which compares nothing). `think`: seconds it waits after a cast. 
 *  `aim`: radians of error (1 sd). `lead`: aims where a walking enemy will be. */
const BOTS = {
  new: { aim: (6 * Math.PI) / 180, lead: false, speed: 3, think: 0.35 },
  good: { aim: (2 * Math.PI) / 180, lead: true, speed: PLAYER_SPEED, think: 0 },
};

/* ---------------------------------------------------------------- spells */

const scale = settings.global?.speed ?? 1;
/** A spell's numbers at a level, as the game reads them. */
function spell(element, level, kind) {
  const v = (key, fallback) => levelValue(element, level, key) ?? fallback;
  const s = { element, level, kind, range: v('range'), cooldown: v('cooldown'), damage: v('damage', 0) };
  if (kind === 'shard') {
    Object.assign(s, v('shard'));
    s.linger = () => 0; // AimSystem: shards cool down from the cast
  } else if (kind === 'meteor') {
    Object.assign(s, { speed: v('speed') * scale, blast: v('blastRadius'), knock: v('knock'), burnDps: v('burnDps', 0), burnRadius: v('burnRadius', 0), lifetime: v('lifetime'), fade: v('fadeTime', 0) });
    s.delay = (d) => d / Math.max(1, s.speed);
    s.linger = (d) => s.delay(d) + s.lifetime + s.fade; // MeteorAbility.visibleDuration
  } else if (kind === 'beam') {
    Object.assign(s, { charge: v('charge', 0), speed: v('speed') * scale, dps: v('dps'), half: v('hitWidth'), lifetime: v('lifetime'), fade: v('fadeTime', 0) });
    s.delay = (d) => Math.max(0, s.charge) + d / Math.max(1, s.speed);
    s.linger = (d) => s.delay(d) + s.lifetime + s.fade; // BeamAbility.visibleDuration
  } else if (kind === 'snare') {
    Object.assign(s, { speed: v('speed') * scale, dps: v('dps'), root: v('root'), radius: v('zoneRadius'), lifetime: v('lifetime'), fade: v('fadeTime', 0) });
    s.delay = (d) => d / Math.max(1, s.speed);
    s.linger = (d) => s.delay(d) + s.lifetime + s.fade; // SnareAbility.visibleDuration
  } else if (kind === 'thunder') {
    Object.assign(s, { speed: v('speed') * scale, half: v('hitWidth'), radius: v('hitRadius'), shockRadius: v('shockRadius', 0), shockDamage: v('shockDamage', 0), shockKnock: v('shockKnock', 0) });
    s.delay = (d) => d / Math.max(1, s.speed);
    s.linger = () => 0; // ThunderAbility has no visibleDuration: it cools down from the cast
  } else if (kind === 'pillars') {
    Object.assign(s, { speed: v('speed') * scale, near: v('widthNear'), far: v('width'), curve: v('widthCurve', 1), slow: v('slowTime', 0), knock: v('knock', 0), freeze: v('freezeTime', 0), lifetime: v('lifetime'), fade: v('fadeTime', 0.6) });
    s.half = (t) => s.near + (s.far - s.near) * Math.pow(Math.min(1, Math.max(0, t)), s.curve);
    s.delay = (d) => d / Math.max(0.01, s.speed) + 0.04;
    s.linger = (d) => s.delay(d) + s.lifetime + s.fade; // IceAbility.visibleDuration
  }
  /** Seconds from one cast to the next (AimSystem: time on screen + cooldown). */
  s.cycle = (d) => s.linger(d) + s.cooldown;
  return s;
}

const ONE = {
  ice: spell('ice', 1, 'shard'),
  fire: spell('meteor', 1, 'meteor'),
  air: spell('beam', 1, 'beam'),
  earth: spell('snare', 1, 'snare'),
};
const PAIR = {
  glacier: spell('ice', Math.min(PAIR_LEVEL, 8), 'pillars'),
  meteor: spell('meteor', PAIR_LEVEL, 'meteor'),
  lightning: spell('thunder', PAIR_LEVEL, 'thunder'),
};

/** `pair: null` = that pair's spell (blizzard, steam, rockslide) is not built, so it cannot be simulated. */
const LOADOUTS = [
  { name: 'today (ice, one hand)', hands: ['ice'], pair: null },
  { name: 'ice + earth', hands: ['ice', 'earth'], pair: 'glacier' },
  { name: 'fire + earth', hands: ['fire', 'earth'], pair: 'meteor' },
  { name: 'fire + air', hands: ['fire', 'air'], pair: 'lightning' },
  { name: 'ice + air', hands: ['ice', 'air'], pair: null },
  { name: 'ice + fire', hands: ['ice', 'fire'], pair: null },
  { name: 'air + earth', hands: ['air', 'earth'], pair: null },
];
/** When the bot joins its hands: never, or when the two-hand spell would hit at least this many. */
const POLICIES = [{ name: 'apart', min: Infinity }, { name: 'join 1+', min: 1 }, { name: 'join 2+', min: 2 }, { name: 'join 3+', min: 3 }];

/* ------------------------------------------------------------------ dice */

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let rand = Math.random;
const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

/* ------------------------------------------------------------- one fight */

const mask = new Uint8Array(IMPS.max);
const _t = [0];
const BURST = { damage: SHATTER.burstDamage, slow: SHATTER.burstSlow, ice: true }; // ShardSystem.burstEffect

/** Where enemy `i` will be in `after` seconds if it keeps walking at the player. */
function ahead(p, i, px, pz, after, out) {
  out[0] = p.x[i]; out[1] = p.z[i];
  if (after <= 0 || p.freeze[i] > 0 || p.root[i] > 0) return out;
  const dx = px - p.x[i], dz = pz - p.z[i], d = Math.hypot(dx, dz);
  if (d < IMPS.stopDistance + 0.1) return out;
  const speed = (p.speed[i] || IMPS.speed) * (p.slow[i] > 0 ? IMPS.slowFactor : 1);
  const step = Math.min(speed * after, d - IMPS.stopDistance);
  out[0] += (dx / d) * step; out[1] += (dz / d) * step;
  return out;
}

/** How many live enemies a circle would cover (their bodies count). */
function inCircle(p, cx, cz, r) {
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    if (Math.hypot(p.x[i] - cx, p.z[i] - cz) <= r + p.radius[i]) n++;
  }
  return n;
}
function onLine(p, ox, oz, dx, dz, length, half) {
  let n = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0) continue;
    const rx = p.x[i] - ox, rz = p.z[i] - oz, along = rx * dx + rz * dz, R = p.radius[i];
    if (along < -R || along > length + R) continue;
    if (Math.abs(rx * -dz + rz * dx) <= half + R) n++;
  }
  return n;
}

const _at = [0, 0];
/**
 * The best enemy to aim `s` at from (px, pz): the one whose aim point covers
 * the most enemies; the nearest of equals. Returns its slot (or -1) and
 * leaves the count in `pick.n` and the aim point in `pick.x/z`.
 */
function choose(p, s, px, pz, bot, pick) {
  pick.slot = -1; pick.n = 0; pick.d = Infinity;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0 || p.lift[i] > 0) continue;
    const d0 = Math.hypot(p.x[i] - px, p.z[i] - pz);
    if (d0 > s.range + p.radius[i]) continue;
    ahead(p, i, px, pz, bot.lead && s.delay ? s.delay(d0) : 0, _at);
    let ax = _at[0], az = _at[1];
    let dx = ax - px, dz = az - pz, d = Math.hypot(dx, dz) || 1;
    if (d > s.range) { ax = px + (dx / d) * s.range; az = pz + (dz / d) * s.range; d = s.range; }
    dx /= d; dz /= d;
    let n;
    if (s.kind === 'shard') n = 1 + (s.splash > 0 ? inCircle(p, ax, az, s.splash) - 1 : 0) + (p.freeze[i] > 0 ? 1 : 0);
    else if (s.kind === 'meteor') n = inCircle(p, ax, az, s.blast);
    else if (s.kind === 'snare') n = inCircle(p, ax, az, s.radius);
    else if (s.kind === 'beam') n = onLine(p, px, pz, dx, dz, s.range, s.half);
    else if (s.kind === 'thunder') n = onLine(p, px, pz, dx, dz, d, s.half) + inCircle(p, ax, az, s.radius);
    else n = onLine(p, px, pz, dx, dz, d, s.half(0.5)) + inCircle(p, ax, az, s.half(1));
    if (n > pick.n || (n === pick.n && d0 < pick.d)) { pick.slot = i; pick.n = n; pick.d = d0; pick.x = ax; pick.z = az; }
  }
  return pick.slot;
}

/**
 * One wave from its first enemy to the last (or your death, or the time limit).
 * @returns {{ cleared: boolean, died: boolean, time: number, hurt: number, casts: number, joined: number }}
 */
function fight(wave, loadout, policy, bot, seed, bossOnly = false) {
  rand = mulberry(seed);
  const real = Math.random;
  Math.random = rand; // the rule files roll their own dice (leaps, the boss)
  try {
    const p = new ImpPool(IMPS.max), walls = new Walls(), bolts = new Bolts();
    const waves = new Waves({ ...GAME, startWave: wave, firstBreak: DT });
    let began = false;
    let gate = (rand() * 4) | 0;
    const spawn = (kindName, health, speed) => {
      if (p.count >= p.max) return false;
      const kind = kindOf(kindName), k = KINDS[kind];
      const g = GATES[gate++ % GATES.length]; // ImpSystem.spawnAtGate
      const [cx, cz] = compassToXZ(g.angle, IMPS.spawnRadius);
      const side = (rand() * 2 - 1) * (GATE_HALF_WIDTH - 0.6);
      const x = cx + Math.cos(g.angle) * side, z = cz + Math.sin(g.angle) * side;
      return p.spawn(x, z, Math.atan2(-x, -z), health * k.health, k.speed || speed, kind) >= 0;
    };
    const you = { health: GAME.maxHealth, safe: 0 };
    let px = 0, pz = 5, time = 0, hurt = 0, casts = 0, joined = 0, land0 = 0, boss0 = 0, thinkAt = 0, first = -1;
    const ready = [0, 0];
    /** Spells in flight or standing. */
    const live = [];
    const pickA = {}, pickB = {}, pickP = {};
    const hands = loadout.hands.map((h) => ONE[h]);
    const pair = loadout.pair ? PAIR[loadout.pair] : null;

    const cast = (s) => (pick) => {
      // The aim, with the bot's error: an angle, and 5% of the distance for a point on the floor.
      let dx = pick.x - px, dz = pick.z - pz;
      const d0 = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz) + gauss() * bot.aim;
      const d = s.kind === 'shard' || s.kind === 'beam' ? s.range : Math.min(s.range, Math.max(0.5, d0 * (1 + gauss() * 0.05)));
      dx = Math.sin(a); dz = Math.cos(a);
      casts++;
      if (first < 0) first = time;
      live.push({ s, ox: px, oz: pz, dx, dz, d, x: px, z: pz, t: 0, wait: s.delay ? s.delay(d) : 0, done: 0, tick: 0, wall: -1, mask: new Uint8Array(IMPS.max), landed: false });
      return s.cycle(d);
    };

    for (;;) {
      // `bossOnly` (the check against the real game): one boss of that wave, nothing else.
      let event = null;
      if (!bossOnly) event = waves.step(DT, p.count, spawn);
      else if (!began) { began = true; spawn('boss', 100 * (1 + GAME.healthGrowth * (wave - 1)), 0); }
      else if (p.count === 0) event = 'cleared';
      if (event === 'cleared') return { cleared: true, died: false, time, hurt, casts, joined, first };
      time += DT;
      if (time > TIME_LIMIT) return { cleared: false, died: false, time, hurt, casts, joined };

      // --- the enemies (ImpSystem.update, then GameSystem.update)
      stepLeaps(p, DT, px, pz, walls);
      stepBoss(p, bolts, DT, px, pz, walls, IMPS.wallRadius);
      stepImps(p, DT, px, pz, OBS, IMPS, walls, 1);
      let hits = impAttacks(p, DT, px, pz, GAME.impReach, GAME.impAttackEvery, GAME.dodge);
      if (p.landHits !== land0) { hits += p.landHits - land0; land0 = p.landHits; if (p.landDamage > p.hitDamage) p.hitDamage = p.landDamage; }
      p.landDamage = 0;
      if (p.bossKills !== boss0) { boss0 = p.bossKills; you.health = Math.min(GAME.maxHealth, you.health + GAME.bossHeal); }
      const before = you.health;
      if (takeHits(you, hits, DT, GAME, p.hitDamage)) hurt += before - you.health;
      if (bossOnly) you.health = GAME.maxHealth; // the game's check ran with health that never drops
      if (you.health <= 0) return { cleared: false, died: true, time, hurt, casts, joined };

      // --- you move: back away from what is close, and stay off the wall
      if (bot.speed > 0) {
        let ax = 0, az = 0;
        for (let i = 0; i < p.max; i++) {
          if (!p.alive[i] || p.dying[i] > 0 || p.freeze[i] > 0) continue;
          const ex = px - p.x[i], ez = pz - p.z[i], d = Math.hypot(ex, ez) || 0.01;
          if (d > 4.5 + p.radius[i]) continue;
          const w = 1 / (d * d);
          ax += (ex / d) * w; az += (ez / d) * w;
        }
        const r = Math.hypot(px, pz);
        if (r > 15 && (ax || az)) { const pull = (r - 15) / 4; ax -= (px / r) * pull * Math.hypot(ax, az); az -= (pz / r) * pull * Math.hypot(ax, az); }
        const m = Math.hypot(ax, az);
        if (m > 1e-6) { px += (ax / m) * bot.speed * DT; pz += (az / m) * bot.speed * DT; }
        const r2 = Math.hypot(px, pz);
        if (r2 > 21) { px *= 21 / r2; pz *= 21 / r2; }
      }

      // --- you cast
      if (time >= thinkAt) {
        const a = hands[0], b = hands[1];
        const aReady = time >= ready[0], bReady = !!b && time >= ready[1];
        if (pair && aReady && bReady && choose(p, pair, px, pz, bot, pickP) >= 0 && pickP.n >= policy.min) {
          const wait = JOIN + cast(pair)(pickP);
          ready[0] = ready[1] = time + wait;
          joined++;
          thinkAt = time + bot.think;
        } else {
          if (aReady && choose(p, a, px, pz, bot, pickA) >= 0) { ready[0] = time + cast(a)(pickA); thinkAt = time + bot.think; }
          if (bReady && choose(p, b, px, pz, bot, pickB) >= 0) { ready[1] = time + cast(b)(pickB); thinkAt = time + bot.think; }
        }
      }

      // --- the spells (each is its ability's hit code)
      for (let k = live.length - 1; k >= 0; k--) {
        const e = live[k], s = e.s;
        e.t += DT;
        let over = false;
        if (s.kind === 'shard') {
          // ShardSystem: fly, strike the first body on the step, splash; or land at the end of the range.
          const step = Math.min(s.speed * DT, s.range - e.done);
          const x1 = e.x + e.dx * step, z1 = e.z + e.dz * step;
          const struck = impOnSegment(p, e.x, 1, e.z, x1, 1, z1, SHARD_REACH, _t);
          const eff = { damage: s.damage, slow: s.slow, shatter: s.shatter, ice: true };
          if (struck >= 0) {
            const hx = e.x + e.dx * step * _t[0], hz = e.z + e.dz * step * _t[0];
            hurtImp(p, struck, eff, e.dx, e.dz);
            if (s.splash > 0) { mask.fill(0); mask[struck] = 1; hitCircle(p, hx, hz, s.splash, eff, mask); }
            over = true;
          } else {
            e.x = x1; e.z = z1; e.done += step;
            if (e.done >= s.range - 1e-6) { if (s.splash > 0) { mask.fill(0); hitCircle(p, e.x, e.z, s.splash, eff, mask); } over = true; }
          }
        } else if (e.t < e.wait && s.kind !== 'pillars') {
          // still on its way
        } else if (s.kind === 'meteor') {
          const cx = e.ox + e.dx * e.d, cz = e.oz + e.dz * e.d;
          if (!e.landed) { // MeteorAbility: full damage in the inner half, half at the edge
            e.landed = true;
            const eff = { damage: s.damage, knock: s.knock };
            hitCircle(p, cx, cz, s.blast * 0.5, eff, e.mask);
            eff.damage = s.damage * 0.5;
            hitCircle(p, cx, cz, s.blast, eff, e.mask);
          }
          if (s.burnDps > 0) { e.tick -= DT; if (e.tick <= 0) { e.tick = 0.25; hitCircle(p, cx, cz, s.burnRadius, { damage: s.burnDps * 0.25 }); } }
          over = s.burnDps <= 0 || e.t > e.wait + s.lifetime;
        } else if (s.kind === 'beam') {
          if (!e.landed) { e.landed = true; hitLine(p, e.ox, e.oz, e.dx, e.dz, e.d, s.half, { damage: s.damage, knock: 0.2 }, e.mask); }
          e.tick -= DT; // BeamAbility: `dps` in 0.1 s ticks while it burns
          if (e.tick <= 0) { e.tick = 0.1; hitLine(p, e.ox, e.oz, e.dx, e.dz, e.d, s.half, { damage: s.dps * 0.1 }); }
          over = e.t > e.wait + s.lifetime;
        } else if (s.kind === 'snare') {
          e.tick -= DT; // SnareAbility: held and drained in 0.25 s ticks
          if (e.tick <= 0) { e.tick = 0.25; hitCircle(p, e.ox + e.dx * e.d, e.oz + e.dz * e.d, s.radius, { damage: s.dps * 0.25, root: s.root ? 0.75 : 0, tick: true }); }
          over = e.t > e.wait + s.lifetime;
        } else if (s.kind === 'thunder') {
          // ThunderAbility.onImpact: the strip, a circle where it lands, the thunderclap.
          const cx = e.ox + e.dx * e.d, cz = e.oz + e.dz * e.d;
          hitLine(p, e.ox, e.oz, e.dx, e.dz, e.d, s.half, { damage: s.damage, knock: 0.3 }, e.mask);
          hitCircle(p, cx, cz, s.radius, { damage: s.damage, knock: 0.5 }, e.mask);
          if (s.shockRadius > 1) hitCircle(p, cx, cz, s.shockRadius * 0.6, { damage: s.shockDamage, knock: s.shockKnock });
          over = true;
        } else {
          // IceAbility: the front crosses the band, then the cluster at the end; solid while it stands.
          const eff = { damage: s.damage, slow: s.slow, knock: s.knock, freeze: s.freeze, ice: true };
          const front = Math.min(e.d, s.speed * e.t);
          if (front > e.done) { hitLine(p, e.ox + e.dx * e.done, e.oz + e.dz * e.done, e.dx, e.dz, front - e.done, s.half(front / e.d), eff, e.mask); e.done = front; }
          if (!e.landed && front >= e.d) {
            e.landed = true;
            const cx = e.ox + e.dx * e.d, cz = e.oz + e.dz * e.d;
            hitCircle(p, cx, cz, s.half(1), eff, e.mask);
            e.wall = walls.claim();
            // Level 5 is one tall pillar at the end; from 6 the whole line stands.
            const from = s.level >= ICE_WALL.acrossFrom ? 0.25 : 1;
            if (e.wall >= 0) walls.set(e.wall, e.ox + e.dx * e.d * from, e.oz + e.dz * e.d * from, cx, cz, s.half((from + 1) / 2) * ICE_WALL.solidShare);
          }
          if (e.wall >= 0 && walls.broken[e.wall]) { walls.free(e.wall); e.wall = -1; }
          over = e.t > e.wait + s.lifetime;
          if (over && e.wall >= 0) walls.free(e.wall);
        }
        if (over) { live[k] = live[live.length - 1]; live.pop(); }
      }
      // ShardSystem: every shatter this frame bursts.
      for (let k = 0; k < p.shatterN; k++) { mask.fill(0); mask[p.shatterSlot[k]] = 1; hitCircle(p, p.shatterX[k], p.shatterZ[k], SHATTER.burstRadius, BURST, mask); }
      p.shatterN = 0;
      p.dmgN = 0; // nobody draws the floating numbers here
    }
  } finally {
    Math.random = real;
  }
}

/* ------------------------------------------------------------------ runs */

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

if (process.argv.includes('--calibrate')) {
  // The game's own bot (enemyKinds.js, 2026-12-19): never misses, shoots only the boss with
  // level 1 ice on wave 3, and took 14 s at boss health 15.
  const perfect = { aim: 0, lead: true, speed: 0, think: 0 };
  const runs = [];
  for (let k = 0; k < 20; k++) runs.push(fight(3, LOADOUTS[0], POLICIES[0], perfect, 77 + k, true));
  const times = runs.filter((r) => r.cleared).map((r) => r.time - r.first);
  console.log(`CHECK AGAINST THE GAME: boss alone on wave 3, level 1 ice, a bot that never misses.`);
  console.log(`  measured in the game: 14 s.  simulated, from the first shot: ${mean(times).toFixed(1)} s (${times.length} of ${runs.length} fights won, ${Math.min(...times).toFixed(1)} to ${Math.max(...times).toFixed(1)} s)`);
  process.exit(0);
}
const cells = [];
for (const loadout of LOADOUTS) {
  for (const policy of POLICIES) {
    if (policy.min !== Infinity && !loadout.pair) continue;
    for (const botName of Object.keys(BOTS)) {
      for (const wave of WAVES) {
        const runs = [];
        for (let k = 0; k < SEEDS; k++) runs.push(fight(wave, loadout, policy, BOTS[botName], 1000 * wave + k + 1));
        cells.push({
          loadout: loadout.name, policy: policy.name, bot: botName, wave, n: runs.length,
          cleared: mean(runs.map((r) => (r.cleared ? 1 : 0))), died: mean(runs.map((r) => (r.died ? 1 : 0))),
          // A lost wave counts as the whole time limit, so losing never looks fast.
          time: mean(runs.map((r) => (r.cleared ? r.time : TIME_LIMIT))), hurt: mean(runs.map((r) => r.hurt)),
          casts: mean(runs.map((r) => r.casts)), joined: mean(runs.map((r) => r.joined)),
        });
      }
    }
  }
}

const out = arg('json', '');
if (out) writeFileSync(out, JSON.stringify({ seeds: SEEDS, pairLevel: PAIR_LEVEL, join: JOIN, spells: { ONE, PAIR }, cells }, null, 1));

const f = (v, d = 1) => v.toFixed(d);
const strategies = [...new Set(cells.map((c) => `${c.loadout} | ${c.policy}`))];
console.log(`COMBAT SIM: ${SEEDS} fights a cell, ${cells.reduce((a, c) => a + c.n, 0)} waves in all; two-hand spells at level ${PAIR_LEVEL}, ${JOIN} s to join hands`);
console.log('\nSECONDS BETWEEN CASTS at 8 m (time on screen + cooldown), and damage of one hit');
for (const [name, s] of [...Object.entries(ONE), ...Object.entries(PAIR)]) console.log(`  ${name.padEnd(10)} ${s.element} level ${s.level}: ${f(s.cycle(Math.min(8, s.range)), 2)} s, ${s.damage || s.dps + ' a second'}`);
for (const botName of Object.keys(BOTS)) {
  for (const key of ['time', 'hurt', 'cleared']) {
    console.log(`\n${key === 'time' ? 'SECONDS TO CLEAR (a lost wave = 240)' : key === 'hurt' ? 'HEALTH LOST' : 'SHARE OF WAVES CLEARED'}, the ${botName} player, by wave`);
    console.log(`${'strategy'.padEnd(34)} ${WAVES.map((w) => String(w).padStart(6)).join('')}`);
    for (const st of strategies) {
      const row = WAVES.map((w) => cells.find((c) => `${c.loadout} | ${c.policy}` === st && c.bot === botName && c.wave === w)[key]);
      console.log(`${st.padEnd(34)} ${row.map((v) => f(v, key === 'cleared' ? 2 : 1).padStart(6)).join('')}`);
    }
  }
}
