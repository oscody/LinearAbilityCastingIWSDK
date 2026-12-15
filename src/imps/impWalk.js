/**
 * Phase 10 pass I2: how imps walk. Pure functions over an `ImpPool`, with no
 * three.js and no allocation per frame, so node tests can run a whole crowd.
 *
 *   1. head for the player, steering sideways round pillars ahead;
 *   2. slow (×`slowFactor`) while slowed, stand still while rooted;
 *   3. stop `stopDistance` from the player, never shoved inside `personalSpace`;
 *   4. push apart from each other, out of pillars, inside the wall.
 *
 * 64 imps make 2,016 pairs, a few microseconds, so separation checks every
 * pair instead of keeping a grid.
 *
 * Phase 12 E2: standing ice is a wall (`iceWalls.js`): an imp whose way to
 * the player is blocked heads round the nearer end, and is never inside one.
 */
import { pushOut, wayRound, wallTouching } from './iceWalls.js';
import { KIND, KINDS } from '../enemies/enemyKinds.js';
import { LEAP } from '../enemies/stalkerLeap.js';

/** Scratch for the wall helpers (no allocation per frame). */
const _round = new Float32Array(2);
const _out = new Float32Array(2);

/**
 * Every round obstacle on the floor as packed [x, z, radius] triples.
 * @param {{pillars: Array<{x:number,z:number,footprint:number}>, cover: Array<{x:number,z:number,footprint:number}>,
 *   gateposts: Array<{x:number,z:number,footprint:number}>, rubble: Array<{x:number,z:number,footprint:number}>,
 *   ruins?: Array<{x:number,z:number,footprint:number}>,
 *   braziers: Array<{x:number,z:number}>}} layout `arenaLayout()`
 * @param {number} brazierFootprint
 * @returns {Float32Array}
 */
export function buildObstacles(layout, brazierFootprint) {
  const list = [];
  for (const group of [layout.pillars, layout.cover, layout.gateposts, layout.rubble, layout.ruins ?? []]) {
    for (const o of group) list.push(o.x, o.z, o.footprint);
  }
  for (const b of layout.braziers) list.push(b.x, b.z, brazierFootprint);
  return new Float32Array(list);
}

/**
 * Advance every live imp by `dt` seconds toward (tx, tz).
 * @param {import('./ImpPool.js').ImpPool} p
 * @param {number} dt
 * @param {number} tx player x
 * @param {number} tz player z
 * @param {Float32Array} obs from `buildObstacles`
 * @param {typeof import('./impSettings.js').IMPS} c
 * @param {import('./iceWalls.js').Walls | null} [walls] standing ice
 */
export function stepImps(p, dt, tx, tz, obs, c, walls = null, hurry = 1) {
  const nObs = obs.length / 3;
  const maxTurn = c.turnRate * dt;

  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i]) continue;
    p.age[i] += dt;
    if (p.slow[i] > 0) p.slow[i] = Math.max(0, p.slow[i] - dt);
    if (p.root[i] > 0) p.root[i] = Math.max(0, p.root[i] - dt);
    if (p.freeze[i] > 0) p.freeze[i] = Math.max(0, p.freeze[i] - dt);
    if (p.iceImmune[i] > 0) p.iceImmune[i] = Math.max(0, p.iceImmune[i] - dt);
    if (p.flash[i] > 0) p.flash[i] = Math.max(0, p.flash[i] - dt);
    if (p.combo[i] > 0) p.combo[i] = Math.max(0, p.combo[i] - dt);
    if (p.dying[i] > 0) {
      // The death pop: stands still, then the slot is freed.
      p.dying[i] -= dt;
      if (p.dying[i] <= 0) { p.dying[i] = 0; p.kill(i); }
      continue;
    }

    const R = p.radius[i] || c.radius;
    const big = R - c.radius; // bigger kinds stop (and swing) further out
    let stop = c.stopDistance + big;
    // Phase 12 E4: a stalker waiting on its leap keeps its distance.
    const lurk = p.kind[i] === KIND.stalker && p.leapCd[i] > 0;
    if (lurk) stop = LEAP.hold;
    if (p.leap[i] || p.atk[i]) continue; // Phase 12 E4/E5: a leaping stalker or an attacking boss moves itself
    const x = p.x[i], z = p.z[i];
    let dx = tx - x, dz = tz - z;
    const d = Math.hypot(dx, dz) || 1e-6;
    dx /= d; dz /= d;

    let face = Math.atan2(dx, dz);
    const def = KINDS[p.kind[i]] ?? KINDS[0];
    // Phase 12 E3: a root holds an imp still; a bruiser or the boss only slows.
    // Phase 12 E3: winding up a swing, it plants its feet, so stepping back
    // dodges it (it followed you before, and the dodge never worked: Quest).
    const held = (p.root[i] > 0 && !def.rootSlows) || p.windup[i] > 0 || p.freeze[i] > 0;
    // Phase 12 E3: pressed against ice, a smasher stops and breaks it.
    let smashing = false;
    if (def.smash > 0 && !(p.freeze[i] > 0) && walls && walls.count > 0) { // frozen, it can't smash (review 2026-12-13)
      const w = wallTouching(walls, x, z, R);
      if (w >= 0) {
        smashing = true;
        p.smash[i] += dt;
        if (p.smash[i] >= def.smash) { walls.smash(w); p.smash[i] = 0; }
      } else p.smash[i] = 0;
    } else if (p.smash[i] > 0) p.smash[i] = 0;
    if (lurk && !held && d < LEAP.hold - 0.4) {
      // Too close: back away, still facing you.
      const back = (p.speed[i] > 0 ? p.speed[i] : c.speed) * LEAP.backSpeed * (p.slow[i] > 0 ? c.slowFactor : 1) * dt;
      p.x[i] = x - dx * back;
      p.z[i] = z - dz * back;
    } else if (!held && !smashing && d > stop) {
      // Ice in the way: head for the way round instead of straight at you
      // (a smasher walks straight at it instead).
      if (def.smash <= 0 && walls && wayRound(walls, x, z, tx, tz, R, _round)) {
        const rx = _round[0] - x, rz = _round[1] - z;
        const rl = Math.hypot(rx, rz) || 1e-6;
        dx = rx / rl; dz = rz / rl;
      }
      // Steer: for each pillar ahead and in the way, lean sideways off it.
      let sx = dx, sz = dz;
      for (let k = 0; k < nObs; k++) {
        const ox = obs[k * 3] - x, oz = obs[k * 3 + 1] - z;
        const rr = obs[k * 3 + 2] + R + c.clearance;
        const ahead = ox * dx + oz * dz;
        if (ahead <= -rr * 0.5 || ahead > c.lookAhead + rr) continue;
        const lat = ox * -dz + oz * dx; // + = obstacle to the left
        const off = Math.abs(lat);
        if (off >= rr) continue;
        const side = lat > 0.01 ? -1 : lat < -0.01 ? 1 : (i & 1 ? 1 : -1);
        const w = 2.5 * (1 - off / rr) * (1 - Math.max(0, ahead) / (c.lookAhead + rr));
        sx += -dz * side * w;
        sz += dx * side * w;
      }
      const sl = Math.hypot(sx, sz) || 1;
      sx /= sl; sz /= sl;
      const slowed = p.slow[i] > 0 || p.root[i] > 0; // (only a rootSlows kind walks while rooted)
      // `hurry`: Phase 14, they rush you while you carry the ice core.
      const speed = (p.speed[i] > 0 ? p.speed[i] : c.speed) * (slowed ? c.slowFactor : 1) * hurry;
      const step = Math.min(speed * dt, d - stop);
      p.x[i] = x + sx * step;
      p.z[i] = z + sz * step;
      face = Math.atan2(sx, sz);
    }
    // Turn toward where it is going (or the player when standing), at most `turnRate`.
    let dh = face - p.heading[i];
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    p.heading[i] += Math.max(-maxTurn, Math.min(maxTurn, dh));
  }

  // Apart from each other: each overlapping pair is pushed half the overlap each.
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i] || p.dying[i] > 0 || p.lift[i] > 0) continue;
    const Ri = p.radius[i] || c.radius;
    for (let j = i + 1; j < p.max; j++) {
      if (!p.alive[j] || p.dying[j] > 0 || p.lift[j] > 0) continue;
      const minGap = Ri + (p.radius[j] || c.radius) + c.gap;
      let ex = p.x[j] - p.x[i], ez = p.z[j] - p.z[i];
      const dd = ex * ex + ez * ez;
      if (dd >= minGap * minGap) continue;
      let e = Math.sqrt(dd);
      if (e < 1e-4) { ex = (i & 1) ? 1 : -1; ez = 0.3; e = Math.hypot(ex, ez); }
      const push = (minGap - e) * 0.5 / e;
      // A rooted imp holds its ground; the other takes the whole push.
      // Phase 12: so does the heavier one (bruiser, boss) against a lighter one.
      const ri = p.root[i] > 0 || p.freeze[i] > 0 || p.radius[i] > p.radius[j] + 0.1;
      const rj = p.root[j] > 0 || p.freeze[j] > 0 || p.radius[j] > p.radius[i] + 0.1;
      const wi = ri ? 0 : rj ? 2 : 1, wj = rj ? 0 : ri ? 2 : 1;
      p.x[i] -= ex * push * wi; p.z[i] -= ez * push * wi;
      p.x[j] += ex * push * wj; p.z[j] += ez * push * wj;
    }
  }

  // Hard limits: out of pillars, inside the wall, not into the player.
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i]) continue;
    const R = p.radius[i] || c.radius;
    let x = p.x[i], z = p.z[i];
    for (let k = 0; k < nObs; k++) {
      const ox = x - obs[k * 3], oz = z - obs[k * 3 + 1];
      const rr = obs[k * 3 + 2] + R;
      const dd = ox * ox + oz * oz;
      if (dd >= rr * rr) continue;
      const e = Math.sqrt(dd) || 1e-4;
      x = obs[k * 3] + (ox / e) * rr;
      z = obs[k * 3 + 1] + (oz / e) * rr;
    }
    // Frozen into the ice it was caught in (owner 2026-12-13): it stays put until it thaws.
    if (walls && !(p.freeze[i] > 0) && pushOut(walls, x, z, R, _out)) { x = _out[0]; z = _out[1]; }
    const fromCentre = Math.hypot(x, z);
    if (fromCentre > c.wallRadius) { x *= c.wallRadius / fromCentre; z *= c.wallRadius / fromCentre; }
    const px = x - tx, pz = z - tz;
    const pd = Math.hypot(px, pz);
    const keep = c.personalSpace;
    if (pd < keep) {
      const e = pd || 1e-4;
      x = tx + (pd ? px / e : 1) * keep;
      z = tz + (pd ? pz / e : 0) * keep;
    }
    p.x[i] = x; p.z[i] = z;
  }
}
