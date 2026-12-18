/**
 * Phase 18 (owner 2026-12-17): a small number floats up from an enemy each
 * time a spell hurts it, showing how much health that attack took.
 *
 * `hurtImp` notes every hit in a short queue on the pool (`noteDamage`);
 * `DamageNumbers` drains it once a frame and keeps the numbers that are
 * floating now. Pure (no three.js, no allocation after start-up): node-tested.
 * Drawn by `DamageText.ts`.
 *
 * "10x" pass (owner 2026-12-17, "all go"):
 *  1. Colour says what did it: ice pale blue, storm rune yellow, crystal
 *     purple, a shatter or combo gold.
 *  2. A word over the number on the big moments: SHATTER!, COMBO!, FROZEN,
 *     KILL +points; CHAIN x3 where crystals and runes set each other off.
 *  3. Size by how hard it hit: a 7 is small, a 600 is big and stays longer.
 *  4. A red number in front of you when an enemy hurts you.
 *  5. The hit that kills doesn't drift: it swells where it is and is gone.
 *  6. One burst that hits `totalMin` or more enemies ends with TOTAL n.
 *  7. Numbers fly off sideways in a small arc, so a crowd of hits spreads out.
 *  8. `enabled` is the pause menu's "Numbers" switch.
 */

/** What did the damage: picks the number's colour. An effect can name its own (`effect.tint`). */
export const TINT = Object.freeze({ plain: 0, ice: 1, storm: 2, crystal: 3, gold: 4, hurt: 5 });
/** By `TINT` number. */
export const TINT_COLORS = Object.freeze(['#ffffff', '#9fe4ff', '#fff04a', '#c58bff', '#ffb020', '#ff4a3a']);

/** What a hit did besides take health (bits). */
export const HIT = Object.freeze({ shatter: 1, combo: 2, kill: 4, froze: 8 });

/** The words a number can carry, and what joins a word to its value. */
export const WORD = Object.freeze({ none: 0, shatter: 1, combo: 2, kill: 3, frozen: 4, chain: 5, total: 6, dodge: 7 });
export const WORDS = Object.freeze(['', 'SHATTER!', 'COMBO!', 'KILL', 'FROZEN', 'CHAIN', 'TOTAL', 'DODGE!']);
export const SEP = Object.freeze({ none: 0, plus: 1, times: 2 });

export const DMG = Object.freeze({
  /** Numbers floating at once (the oldest gives way), and digits in one. */
  max: 32,
  digits: 4,
  /** Hits one frame can queue (more still hurt, without a number). */
  queue: 32,
  /** Seconds a plain number lives, metres it rises, seconds of its pop at
   *  the start, and the last share of its life over which it fades. */
  life: 0.95,
  rise: 0.55,
  pop: 0.09,
  fadeShare: 0.32,
  /** A killing hit: seconds it lasts, and how much it swells by the end. */
  killLife: 0.85,
  killSwell: 0.6,
  /** Hits on one enemy this close together (seconds) add into one number:
   *  a shard and the shatter burst it sets off read as one attack. A steady
   *  drain (`tick`) adds up for longer, so it counts up instead of spraying. */
  merge: 0.15,
  tickMerge: 0.6,
  /** Metres above the enemy's head where it starts (clear of the health bar). */
  above: 0.42,
  /** Sideways, in digit heights: where it starts (up to this either side)
   *  and how far it flies (between `driftMin` and `driftMax`, left or right). */
  side: 0.5,
  driftMin: 0.9,
  driftMax: 2,
  /** Height of a digit: this much per metre from your head (so it reads the
   *  same near and far), between `minSize` and `maxSize` metres. */
  perMetre: 0.034,
  minSize: 0.16,
  maxSize: 0.85,
  /** Size by damage: `sizeBase` health is × 1, each 10 × as much adds
   *  `sizePerTen`, kept between `sizeMin` and `sizeMax`. A bigger number
   *  lives longer by the same factor, up to `lifeMax` ×. */
  sizeBase: 25,
  sizePerTen: 0.5,
  sizeMin: 0.75,
  sizeMax: 1.8,
  lifeMax: 1.6,
  /** TOTAL: hits no more than `totalGap` s apart are one burst, and a burst
   *  is never longer than `totalMax` s (Quest 2026-12-17: in a steady fight
   *  the hits never paused, so the total never came). It shows when the
   *  burst ends if it hurt `totalMin` enemies or more, this far above them,
   *  for `totalLife` s. */
  totalGap: 0.45,
  totalMax: 1.2,
  totalMin: 3,
  totalAbove: 1,
  totalLife: 1.7,
  /** CHAIN and other loose labels: seconds. */
  labelLife: 1.4,
  /** Your own damage: digit height (metres), how far in front of your eyes
   *  and how far below them it starts, and its seconds. */
  hurtSize: 0.075,
  hurtAhead: 1.3,
  hurtBelow: 0.34,
  hurtLife: 1.1,
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** A steady 0..1 from a whole number (no Math.random: tests repeat). */
const scatter = (n) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };

/**
 * `hurtImp` calls this for every hit that took health, froze or killed. Hits
 * on the same enemy in the same frame add into one entry. Does nothing on a
 * pool without the queue (old tests) or once the queue is full.
 * @param {number} flags `HIT` bits  @param {number} tint `TINT`
 */
export function noteDamage(p, i, amount, flags = 0, tint = 0, tick = false) {
  if (!p.dmgSlot || !(amount > 0 || flags)) return;
  for (let q = 0; q < p.dmgN; q++) {
    if (p.dmgSlot[q] !== i) continue;
    p.dmgAmount[q] += amount;
    p.dmgFlags[q] |= flags;
    if (tint) p.dmgTint[q] = tint;
    if (!tick) p.dmgTick[q] = 0;
    return;
  }
  if (p.dmgN >= p.dmgSlot.length) return;
  const q = p.dmgN++;
  p.dmgSlot[q] = i;
  p.dmgAmount[q] = amount;
  p.dmgFlags[q] = flags;
  p.dmgTint[q] = tint;
  p.dmgTick[q] = tick ? 1 : 0;
}

/** The whole number shown for `amount` of health: never 0, never more digits than fit. */
export function shownAmount(amount, c = DMG) {
  return Math.max(1, Math.min(10 ** c.digits - 1, Math.round(amount)));
}

/** Fill `out` with the digits of whole number `n`, most significant first. @returns {number} how many */
export function digitsOf(n, out) {
  let count = 1;
  for (let v = n; v >= 10; v = Math.floor(v / 10)) count++;
  count = Math.min(count, out.length);
  for (let k = count - 1, v = n; k >= 0; k--, v = Math.floor(v / 10)) out[k] = v % 10;
  return count;
}

/** How big a number of `amount` is drawn, × the plain size. */
export function sizeOf(amount, c = DMG) {
  if (!(amount > 0)) return 1;
  return clamp(1 + c.sizePerTen * Math.log10(amount / c.sizeBase), c.sizeMin, c.sizeMax);
}

/** The word a hit with these `HIT` flags carries (the biggest thing it did). */
export function wordOf(flags) {
  if (flags & HIT.shatter) return WORD.shatter;
  if (flags & HIT.combo) return WORD.combo;
  if (flags & HIT.kill) return WORD.kill;
  if (flags & HIT.froze) return WORD.frozen;
  return WORD.none;
}

/** Share of its rise at `t` (0..1 of its life): up fast, over the top, a little way back down. */
export function arcAt(t) {
  const u = clamp(t, 0, 1);
  return 2 * u - 1.25 * u * u;
}

/** Share of its sideways flight at `t`: fast at first, easing to a stop. */
export function driftAt(t) {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) * (1 - u);
}

/** Size at `age`, × its resting size: pops to 1.4, settles to 1. */
export function popAt(age, c = DMG) {
  if (age < c.pop) return 0.5 + 0.9 * (age / c.pop);
  if (age < 2 * c.pop) return 1.4 - 0.4 * ((age - c.pop) / c.pop);
  return 1;
}

/** Opacity at `t` (0..1 of its life): solid, then fading out over the last `fadeShare`. */
export function alphaAt(t, c = DMG) {
  const left = 1 - t;
  return left <= 0 ? 0 : left >= c.fadeShare ? 1 : left / c.fadeShare;
}

export class DamageNumbers {
  constructor(c = DMG) {
    this.c = c;
    const n = c.max;
    /** The pause menu's switch: off = nothing new is shown. */
    this.enabled = true;
    this.live = new Uint8Array(n);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.z = new Float32Array(n);
    /** Health taken (0 = a label with no number under it). */
    this.amount = new Float32Array(n);
    this.flags = new Uint8Array(n);
    this.tint = new Uint8Array(n);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);
    /** Pool slot of the enemy (-1 = not an enemy's number). */
    this.slot = new Int16Array(n);
    /** Sideways start and flight, in digit heights (to the viewer's right). */
    this.side = new Float32Array(n);
    this.drift = new Float32Array(n);
    /** Metres it rises; size × the plain size; a fixed digit height in metres (0 = by distance). */
    this.rise = new Float32Array(n);
    this.scale = new Float32Array(n);
    this.fixed = new Float32Array(n);
    /** 1 = a killing hit: it swells where it is instead of flying. */
    this.still = new Uint8Array(n);
    /** The label: `WORD`, `SEP` and the value after it (0 = none). */
    this.word = new Uint8Array(n);
    this.sep = new Uint8Array(n);
    this.value = new Float32Array(n);
    /** Numbers started since made (merged hits don't count). */
    this.shown = 0;
    /** The burst being added up for TOTAL: enemies in it (each once), its
     *  health, where, and seconds since its last hit. */
    this.totalSeen = new Uint8Array(256);
    this.totalN = 0;
    this.totalSum = 0;
    this.totalX = 0; this.totalY = 0; this.totalZ = 0;
    this.totalT = 0;
    this.totalAge = 0;
    /** TOTALs and loose labels shown since made (for tests). */
    this.totals = 0;
    this.labels = 0;
  }

  reset() {
    this.live.fill(0);
    this.endBurst(false);
  }

  /** How many are floating now. */
  count() {
    let n = 0;
    for (let k = 0; k < this.live.length; k++) n += this.live[k];
    return n;
  }

  /** A free record, or the oldest (nearest its end). Cleared to a plain rising number. */
  take() {
    let k = -1, most = -1;
    for (let j = 0; j < this.live.length; j++) {
      if (!this.live[j]) { k = j; break; }
      const t = this.age[j] / this.life[j];
      if (t > most) { most = t; k = j; }
    }
    const c = this.c, n = this.shown++;
    this.live[k] = 1;
    this.age[k] = 0;
    this.life[k] = c.life;
    this.amount[k] = 0; this.flags[k] = 0; this.tint[k] = TINT.plain;
    this.slot[k] = -1;
    this.side[k] = (scatter(n) * 2 - 1) * c.side;
    this.drift[k] = (n % 2 ? 1 : -1) * (c.driftMin + (c.driftMax - c.driftMin) * scatter(n + 0.5));
    this.rise[k] = c.rise;
    this.scale[k] = 1;
    this.fixed[k] = 0;
    this.still[k] = 0;
    this.word[k] = WORD.none; this.sep[k] = SEP.none; this.value[k] = 0;
    return k;
  }

  /** Work out record `k`'s word, colour, size and life from its amount and flags. */
  dress(k, tint, points) {
    const c = this.c, f = this.flags[k];
    this.word[k] = wordOf(f);
    if (f & HIT.kill && points > 0) { this.sep[k] = SEP.plus; this.value[k] = points; }
    if (tint) this.tint[k] = tint;
    if (f & (HIT.shatter | HIT.combo)) this.tint[k] = TINT.gold;
    const s = sizeOf(this.amount[k], c);
    this.scale[k] = s;
    if (f & HIT.kill) { this.still[k] = 1; this.life[k] = c.killLife; }
    else this.life[k] = c.life * clamp(s, 1, c.lifeMax);
  }

  /**
   * A hit of `amount` on the enemy in pool slot `slot`, whose head-top point is (x, y, z).
   * @param {number} flags `HIT` bits  @param {number} tint `TINT`  @param {number} points score if it killed
   * @returns {number} the number's index, or -1 while switched off
   */
  add(slot, x, y, z, amount, flags = 0, tint = TINT.plain, tick = false, points = 0) {
    if (!this.enabled) return -1;
    const c = this.c;
    const window = tick ? c.tickMerge : c.merge;
    for (let k = 0; k < this.live.length; k++) {
      if (!this.live[k] || this.slot[k] !== slot || this.age[k] >= window) continue;
      this.amount[k] += amount;
      this.flags[k] |= flags;
      this.age[k] = 0; // pops again with the new total
      this.dress(k, tint, points);
      return k;
    }
    const k = this.take();
    this.slot[k] = slot;
    this.x[k] = x; this.y[k] = y + c.above; this.z[k] = z;
    this.amount[k] = amount;
    this.flags[k] = flags;
    this.dress(k, tint, points);
    return k;
  }

  /**
   * A word (and a value after it) on its own at (x, y, z): CHAIN x3, TOTAL 340.
   * @param {number} word `WORD`  @param {number} sep `SEP`  @param {number} value  @param {number} tint `TINT`
   * @param {number} scale  @param {number} life
   */
  label(x, y, z, word, sep = SEP.none, value = 0, tint = TINT.plain, scale = 1, life = this.c.labelLife) {
    if (!this.enabled) return -1;
    const k = this.take();
    this.x[k] = x; this.y[k] = y; this.z[k] = z;
    this.word[k] = word; this.sep[k] = sep; this.value[k] = value;
    this.tint[k] = tint;
    this.scale[k] = scale;
    this.life[k] = life;
    this.side[k] = 0; this.drift[k] = 0;
    this.labels++;
    return k;
  }

  /** You dodged an attack: DODGE! in front of your eyes, at (x, y, z). */
  dodged(x, y, z) {
    const k = this.label(x, y, z, WORD.dodge, SEP.none, 0, TINT.gold, 1, this.c.hurtLife);
    if (k >= 0) { this.fixed[k] = this.c.hurtSize * 1.6; this.rise[k] = this.c.hurtSize * 2.5; }
    return k;
  }

  /** An enemy took `amount` of YOUR health: a red number starting at (x, y, z), in front of your eyes. */
  hurt(x, y, z, amount) {
    if (!this.enabled || !(amount > 0)) return -1;
    const c = this.c, k = this.take();
    this.x[k] = x; this.y[k] = y; this.z[k] = z;
    this.amount[k] = amount;
    this.tint[k] = TINT.hurt;
    this.fixed[k] = c.hurtSize;
    this.rise[k] = c.hurtSize * 2.5;
    this.life[k] = c.hurtLife;
    this.side[k] *= 2;
    return k;
  }

  /**
   * Take every hit `hurtImp` queued on the pool since the last call.
   * `groundAt(x, z)` = floor height; `pointsOf(kind)` = score for killing that kind.
   */
  drain(p, groundAt, pointsOf) {
    for (let q = 0; q < p.dmgN; q++) {
      const i = p.dmgSlot[q];
      const x = p.x[i], z = p.z[i];
      const y = groundAt(x, z) + p.lift[i] + p.height[i];
      const amount = p.dmgAmount[q], flags = p.dmgFlags[q], tick = p.dmgTick[q] === 1;
      const points = flags & HIT.kill && pointsOf ? pointsOf(p.kind[i]) : 0;
      if (this.add(i, x, y, z, amount, flags, p.dmgTint[q], tick, points) < 0) continue;
      if (tick || !(amount > 0)) continue;
      // The burst for TOTAL: each enemy once, all the health.
      if (!this.totalSeen[i & 255]) { this.totalSeen[i & 255] = 1; this.totalN++; this.totalX += x; this.totalY += y; this.totalZ += z; }
      this.totalSum += amount;
      this.totalT = 0;
    }
    p.dmgN = 0;
  }

  /** The burst is over: show its TOTAL if it was big enough, and start afresh. */
  endBurst(show = true) {
    const c = this.c, n = this.totalN;
    if (show && n >= c.totalMin) {
      this.label(this.totalX / n, this.totalY / n + c.totalAbove, this.totalZ / n, WORD.total, SEP.none, this.totalSum,
        TINT.plain, sizeOf(this.totalSum, c) * 1.15, c.totalLife);
      this.totals++;
    }
    if (n > 0) this.totalSeen.fill(0);
    this.totalN = 0; this.totalSum = 0; this.totalX = 0; this.totalY = 0; this.totalZ = 0; this.totalT = 0; this.totalAge = 0;
  }

  step(dt) {
    for (let k = 0; k < this.live.length; k++) {
      if (!this.live[k]) continue;
      this.age[k] += dt;
      if (this.age[k] >= this.life[k]) this.live[k] = 0;
    }
    if (this.totalN > 0) {
      this.totalT += dt;
      this.totalAge += dt;
      if (this.totalT > this.c.totalGap || this.totalAge > this.c.totalMax) this.endBurst();
    }
  }
}

/** The one set of numbers the game shows: enemies' hits (ImpSystem), yours (GameSystem), chains (ArenaExtrasSystem). */
export const damageNumbers = new DamageNumbers();
