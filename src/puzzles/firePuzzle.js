/**
 * Phase 14 puzzle 1, "freeze the braziers" (devlog/Phase_14_EarnPower/concept/
 * ice-puzzles/). Pure rules, no three.js, so tests can drive it.
 *
 * The altar is sealed by fire. Hit a brazier with ice and it freezes for
 * `FIRE_PUZZLE.thaw` seconds. Freeze all of them at once and the seal goes
 * out: the altar opens, but its power waits for the wave to be cleared (owner
 * 2026-12-14: "you open the altar but it only activates at the end of the
 * round"). Then touch its crystal to claim the power. The fire relights
 * `relight` seconds after the claim, or when the next wave starts if that is
 * sooner (owner 2026-12-18: "in between round 1 and 2 the fire doesn't reset":
 * it used to wait for the next wave, and with a 4 s break the claim usually
 * came after that wave had begun, so the fires stayed out for a whole round).
 * Dying (a restart) loses an open altar.
 *
 *   sealed --all frozen--> open --wave cleared--> ready --claim--> spent
 *     ^                                                              |
 *     +---------- `relight` s later, or the next wave starts --------+
 *
 * Once you have pillar ice (level 5+, `needsCore`), the fires are no longer
 * enough on their own (owner 2026-12-14: "doing puzzle 1 ... open the center
 * with no crystal and doing puzzle 2 adding the crystal completes it"):
 *
 *   sealed --all frozen--> empty --core set in--> open
 *
 * The ice core (puzzle 2) opens a sealed or an empty altar, so freezing the
 * fires first never blocks the core. On a sealed altar it breaks only the
 * altar's own seal (`byCore`): the four fires keep burning, since puzzle 1
 * was not done (owner 2026-12-14), until the next wave lights them afresh.
 */

export const FIRE_PUZZLE = Object.freeze({
  /** Seconds a frozen brazier stays frozen after a level 1 tap... */
  thaw: 20,
  /** ...plus this much per shard level above 1 (charging), and for an overcharge. */
  perLevel: 5,
  /** Shard levels stop at this one (5+ are pillars). */
  topShardLevel: 4,
  /** A shard landing on the floor this close (m, flat) to a brazier freezes it. */
  floorReach: 1.3,
  /** A shard flying through the fire: this close to the brazier's axis (m)... */
  flameRadius: 0.8,
  /** ...between these heights (m). The bowl is at 1.5 m, the flames reach ~3.2 m. */
  flameBottom: 1.0,
  flameTop: 3.3,
  /** The last seconds of a thaw, when the fire starts to come back. */
  warn: 3,
  /** The first pillar level: from here on the fires leave the altar empty. */
  pillarLevel: 5,
  /** Seconds after a claim before the fires light again (time for the crush and its blast). */
  relight: 3,
});

/**
 * Owner 2026-12-14 (charge for longer ice): seconds a shard of `level` freezes
 * a brazier for. L1 20 s, L2 25, L3 30, L4 35, an overcharge +5 (up to 40).
 */
export function freezeSeconds(level = 1, overcharged = false) {
  const l = Math.max(1, Math.min(FIRE_PUZZLE.topShardLevel, Math.round(level)));
  return FIRE_PUZZLE.thaw + FIRE_PUZZLE.perLevel * (l - 1 + (overcharged ? 1 : 0));
}

export const ALTAR_STATE = Object.freeze({ sealed: 'sealed', empty: 'empty', open: 'open', ready: 'ready', spent: 'spent' });

export class FirePuzzle {
  /** @param {ReadonlyArray<{x: number, z: number}>} spots the braziers */
  constructor(spots = []) {
    /** You have pillar ice: freezing the fires opens an empty altar (it needs the ice core). */
    this.needsCore = false;
    this.setSpots(spots);
  }

  /** @param {ReadonlyArray<{x: number, z: number}>} spots */
  setSpots(spots) {
    this.spots = spots;
    /** Seconds of frozen left per brazier (0 = burning). */
    this.left = new Float32Array(spots.length);
    /** Seconds each brazier was frozen for (the steam shows left / full). */
    this.full = new Float32Array(spots.length).fill(FIRE_PUZZLE.thaw);
    this.reset();
  }

  /** A fresh game: every fire lit, the altar sealed. */
  reset() {
    this.left.fill(0);
    this.state = ALTAR_STATE.sealed;
    /** The empty stone persists across waves. Its bonus window lasts one wave. */
    this.emptiedThisWave = false;
    /** Both puzzles this wave: the fires left it empty and the core filled it (Deep Frost). */
    this.both = false;
    /** The core alone opened it: the fires were never put out, so they keep burning. */
    this.byCore = false;
    /** Seconds until a spent altar's fire lights again. */
    this.relightIn = 0;
    /** Claimed since the last wave started (the claiming hand glows until then). */
    this.fresh = false;
    /** Counters for sounds and tests (only ever go up). */
    this.freezes = this.freezes ?? 0;
    this.opens = this.opens ?? 0;
    this.claims = this.claims ?? 0;
    this.relights = this.relights ?? 0;
  }

  /** Braziers frozen now. */
  get frozenCount() {
    let n = 0;
    for (let i = 0; i < this.left.length; i++) if (this.left[i] > 0) n++;
    return n;
  }

  /** The braziers still burn (or thaw): sealed, or opened by the core alone. */
  get firesBurn() {
    return this.state === ALTAR_STATE.sealed || this.byCore;
  }

  /** 0 = burning .. 1 = frozen, easing back to 0 over the last `warn` seconds. */
  frozenAmount(i) {
    if (!this.firesBurn) return 1;
    return Math.min(1, this.left[i] / FIRE_PUZZLE.warn);
  }

  /** Time left as a share: 1 = just frozen .. 0 = the fire is back. */
  timeLeft(i) {
    return this.full[i] > 0 ? this.left[i] / this.full[i] : 0;
  }

  /**
   * Freeze brazier `i` for `seconds` (if the fire still matters).
   * @param {number} i @param {number} [seconds] @returns {boolean} it froze now
   */
  freeze(i, seconds = FIRE_PUZZLE.thaw) {
    // Review 2026-12-14: after the core alone the fires still burn, so ice still
    // puts one out for a while; it just no longer opens anything.
    if (!this.firesBurn || i < 0) return false;
    const was = this.left[i] > 0;
    // Hit again: its timer starts over, but a weak hit never shortens a strong one.
    if (seconds >= this.left[i]) { this.left[i] = seconds; this.full[i] = seconds; }
    if (!was) this.freezes++;
    if (this.state === ALTAR_STATE.sealed && this.frozenCount === this.left.length) {
      this.state = this.needsCore ? ALTAR_STATE.empty : ALTAR_STATE.open;
      this.emptiedThisWave = this.needsCore;
      this.opens++;
    }
    return !was;
  }

  /**
   * A shard landed on the floor at (x, z).
   * @param {number} x @param {number} z @param {number} [seconds] @returns {number} the brazier frozen, or -1
   */
  landedAt(x, z, seconds = FIRE_PUZZLE.thaw) {
    const i = this.nearest(x, z, FIRE_PUZZLE.floorReach);
    if (i >= 0) this.freeze(i, seconds);
    return i;
  }

  /**
   * A flying shard is at (x, y, z).
   * @param {number} x @param {number} y @param {number} z @param {number} [seconds] @returns {number} the brazier whose fire it is in, or -1
   */
  inFire(x, y, z, seconds = FIRE_PUZZLE.thaw) {
    if (y < FIRE_PUZZLE.flameBottom || y > FIRE_PUZZLE.flameTop) return -1;
    const i = this.nearest(x, z, FIRE_PUZZLE.flameRadius);
    if (i >= 0) this.freeze(i, seconds);
    return i;
  }

  /** @returns {number} the brazier within `reach` (flat) of (x, z), or -1 */
  nearest(x, z, reach) {
    let best = -1, bestD = reach * reach;
    for (let i = 0; i < this.spots.length; i++) {
      const dx = x - this.spots[i].x, dz = z - this.spots[i].z, d = dx * dx + dz * dz;
      if (d <= bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /** Time passes: frozen braziers thaw while the altar is still sealed; a spent altar relights. */
  step(dt) {
    if (this.state === ALTAR_STATE.spent) {
      this.relightIn -= dt;
      if (this.relightIn <= 0) this.relight();
      return;
    }
    if (!this.firesBurn) return;
    for (let i = 0; i < this.left.length; i++) {
      if (this.left[i] <= 0) continue;
      this.left[i] = Math.max(0, this.left[i] - dt);
      if (this.left[i] === 0) this.thaws = (this.thaws ?? 0) + 1; // a frozen fire came back (the coach's card)
    }
  }

  /** The wave was cleared: an open altar becomes ready to claim. */
  waveCleared() {
    if (this.state === ALTAR_STATE.open) this.state = ALTAR_STATE.ready;
  }

  /** The altar takes the ice core: still sealed, or opened by the fires with no crystal. */
  get takesCore() {
    return this.state === ALTAR_STATE.sealed || this.state === ALTAR_STATE.empty;
  }

  /**
   * Phase 14 puzzle 2: the ice core was set on the altar. On a sealed altar it
   * puts the seal out like four frozen braziers do; on an empty one it is the
   * missing crystal. @returns {boolean} opened now
   */
  openWithCore() {
    if (!this.takesCore) return false;
    this.both = this.state === ALTAR_STATE.empty && this.emptiedThisWave;
    this.byCore = this.state === ALTAR_STATE.sealed;
    this.state = ALTAR_STATE.open;
    this.opens++;
    return true;
  }

  /** The fire is lit again: every brazier burning, the altar sealed. */
  relight() {
    this.left.fill(0);
    this.state = ALTAR_STATE.sealed;
    this.both = false;
    this.byCore = false;
    this.relightIn = 0;
    this.relights++;
  }

  /** A new wave starts: after a claim the fire is lit again (if it isn't already). */
  waveStarted() {
    // A completed pair keeps its bonus until claimed, even if the player waits.
    this.emptiedThisWave = false;
    this.fresh = false;
    if (this.state === ALTAR_STATE.spent) this.relight();
  }

  /** Touch the crystal. @returns {boolean} the power was claimed now */
  claim() {
    if (this.state !== ALTAR_STATE.ready) return false;
    this.state = ALTAR_STATE.spent;
    this.relightIn = FIRE_PUZZLE.relight;
    this.fresh = true;
    this.claims++;
    return true;
  }
}

/** The one puzzle the game runs (`AltarSystem` gives it the braziers). */
export const firePuzzle = new FirePuzzle();
