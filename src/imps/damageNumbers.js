/**
 * Phase 18 (owner 2026-12-17): a small number floats up from an enemy each
 * time a spell hurts it, showing how much health that attack took.
 *
 * `hurtImp` notes every hit in a short queue on the pool (`noteDamage`);
 * `DamageNumbers` drains it once a frame and keeps the numbers that are
 * floating now. Pure (no three.js, no allocation after start-up): node-tested.
 * Drawn by `DamageText.ts`.
 */

export const DMG = Object.freeze({
  /** Numbers floating at once (the oldest gives way), and digits in one. */
  max: 24,
  digits: 4,
  /** Hits one frame can queue (more still hurt, without a number). */
  queue: 32,
  /** Seconds a number lives, metres it rises in that time, seconds of its
   *  pop at the start and of its fade at the end. */
  life: 0.95,
  rise: 0.55,
  pop: 0.09,
  fade: 0.3,
  /** Hits on one enemy this close together (seconds) add into one number:
   *  a shard and the shatter burst it sets off read as one attack. A steady
   *  drain (`tick`) adds up for longer, so it counts up instead of spraying. */
  merge: 0.15,
  tickMerge: 0.6,
  /** Metres above the enemy's head where it starts (clear of the health bar),
   *  and how far successive numbers step sideways so they don't stack. */
  above: 0.42,
  side: 0.28,
  /** Height of a digit: this much per metre from your head (so it reads the
   *  same near and far), between `minSize` and `maxSize` metres. A big hit
   *  (shatter, combo) is `critSize` × and gold. */
  perMetre: 0.034,
  minSize: 0.16,
  maxSize: 0.85,
  critSize: 1.4,
  color: '#ffffff',
  critColor: '#ffd23a',
});

/**
 * `hurtImp` calls this for every hit that took health. Hits on the same enemy
 * in the same frame add into one entry. Does nothing on a pool without the
 * queue (old tests) or once the queue is full.
 */
export function noteDamage(p, i, amount, crit, tick) {
  if (!p.dmgSlot || !(amount > 0)) return;
  for (let q = 0; q < p.dmgN; q++) {
    if (p.dmgSlot[q] !== i) continue;
    p.dmgAmount[q] += amount;
    if (crit) p.dmgCrit[q] = 1;
    if (!tick) p.dmgTick[q] = 0;
    return;
  }
  if (p.dmgN >= p.dmgSlot.length) return;
  const q = p.dmgN++;
  p.dmgSlot[q] = i;
  p.dmgAmount[q] = amount;
  p.dmgCrit[q] = crit ? 1 : 0;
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

/** Metres risen at `age`: fast at first, easing to a stop. */
export function riseAt(age, c = DMG) {
  const t = Math.min(1, Math.max(0, age / c.life));
  return c.rise * (1 - (1 - t) * (1 - t));
}

/** Size at `age`, × its resting size: pops to 1.4, settles to 1. */
export function popAt(age, c = DMG) {
  if (age < c.pop) return 0.5 + 0.9 * (age / c.pop);
  if (age < 2 * c.pop) return 1.4 - 0.4 * ((age - c.pop) / c.pop);
  return 1;
}

/** Opacity at `age`: solid, then fading out over the last `fade` seconds. */
export function alphaAt(age, c = DMG) {
  const left = c.life - age;
  return left <= 0 ? 0 : left >= c.fade ? 1 : left / c.fade;
}

export class DamageNumbers {
  constructor(c = DMG) {
    this.c = c;
    const n = c.max;
    this.live = new Uint8Array(n);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.z = new Float32Array(n);
    this.amount = new Float32Array(n);
    this.age = new Float32Array(n);
    this.slot = new Int16Array(n);
    this.crit = new Uint8Array(n);
    /** Sideways step, metres (to the viewer's right). */
    this.side = new Float32Array(n);
    /** Numbers started since made (merged hits don't count). */
    this.shown = 0;
  }

  reset() {
    this.live.fill(0);
  }

  /** How many are floating now. */
  count() {
    let n = 0;
    for (let k = 0; k < this.live.length; k++) n += this.live[k];
    return n;
  }

  /**
   * A hit of `amount` on the enemy in pool slot `slot`, whose head-top point is (x, y, z).
   * @returns {number} the number's index
   */
  add(slot, x, y, z, amount, crit = false, tick = false) {
    const c = this.c;
    const window = tick ? c.tickMerge : c.merge;
    let free = -1, oldest = 0;
    for (let k = 0; k < this.live.length; k++) {
      if (!this.live[k]) { if (free < 0) free = k; continue; }
      if (this.slot[k] === slot && this.age[k] < window) {
        this.amount[k] += amount;
        if (crit) this.crit[k] = 1;
        this.age[k] = 0; // pops again with the new total
        return k;
      }
      if (this.age[k] > this.age[oldest] || !this.live[oldest]) oldest = k;
    }
    const k = free >= 0 ? free : oldest;
    this.live[k] = 1;
    this.slot[k] = slot;
    this.x[k] = x; this.y[k] = y + c.above; this.z[k] = z;
    this.amount[k] = amount;
    this.crit[k] = crit ? 1 : 0;
    this.age[k] = 0;
    this.side[k] = ((this.shown % 3) - 1) * c.side;
    this.shown++;
    return k;
  }

  /** Take every hit `hurtImp` queued on the pool since the last call. `groundAt(x, z)` = floor height. */
  drain(p, groundAt) {
    for (let q = 0; q < p.dmgN; q++) {
      const i = p.dmgSlot[q];
      const x = p.x[i], z = p.z[i];
      this.add(i, x, groundAt(x, z) + p.lift[i] + p.height[i], z, p.dmgAmount[q], p.dmgCrit[q] === 1, p.dmgTick[q] === 1);
    }
    p.dmgN = 0;
  }

  step(dt) {
    for (let k = 0; k < this.live.length; k++) {
      if (!this.live[k]) continue;
      this.age[k] += dt;
      if (this.age[k] >= this.c.life) this.live[k] = 0;
    }
  }
}
