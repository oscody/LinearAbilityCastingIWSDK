/**
 * Phase 14 puzzle 2 test ("ice stairs", devlog/Phase_14_EarnPower/concept/
 * ice-puzzles/, frame 2): a frost mark on the floor. Lay an ice line (ice
 * pillars, level 5+) across it and a flat-topped ice step rises out of the
 * mark: ground you can stand on, jump from, and ride up. Pure rules, no
 * three.js, so tests can drive it.
 *
 * Owner 2026-12-15 ("should last as long as the ice spell is active"): it
 * stands only while the ice line's pillars stand over its mark. The system
 * raises it every frame they do (which starts its short `stay` over); when
 * they sink, it sinks with them a moment later.
 *
 *   down --ice crosses the mark--> rising --> up --(no ice for `stay`)--> sinking --> down
 */
import { closestT } from '../imps/iceWalls.js';

export const ICE_STEP = Object.freeze({
  /** The mark: where (m), and how close an ice line must pass to raise the step. */
  x: 0,
  z: -5,
  markRadius: 0.8,
  /** The step: flat top this high (m) and this wide (radius at the top). */
  height: 1.2,
  /** Owner 2026-12-15: a tall climb pillar's second step, nearer the pillar. */
  highHeight: 2.2,
  topRadius: 0.6,
  /** Seconds to rise; to stand once no ice crosses the mark (a short grace); to sink. */
  riseTime: 0.5,
  stay: 0.3,
  sinkTime: 1,
  /** The last seconds of its stay, when it cracks and warns you (0: it goes with the ice). */
  warn: 0,
});

export const STEP_STATE = Object.freeze({ down: 'down', rising: 'rising', up: 'up', sinking: 'sinking' });

export class IceStep {
  constructor(mark = ICE_STEP) {
    /** @type {Readonly<Omit<typeof ICE_STEP, 'x' | 'z'> & { x: number, z: number }>} where it is (the game moves it to the broken pillar) */
    this.mark = mark;
    this.reset();
    /** Times it rose (only goes up; for sounds and tests). */
    this.raises = 0;
  }

  reset() {
    this.state = STEP_STATE.down;
    /** Seconds into the current state. */
    this.t = 0;
    /** Extra standing seconds (the test hook's; 0 in play). */
    this.extra = 0;
  }

  /** How far up the step is: 0 = buried .. 1 = full height. */
  get lift() {
    const m = this.mark;
    if (this.state === STEP_STATE.up) return 1;
    if (this.state === STEP_STATE.rising) return Math.min(1, this.t / m.riseTime);
    if (this.state === STEP_STATE.sinking) return Math.max(0, 1 - this.t / m.sinkTime);
    return 0;
  }

  /** Seconds of standing left (0 unless it is up). */
  get left() {
    return this.state === STEP_STATE.up ? Math.max(0, this.mark.stay + this.extra - this.t) : 0;
  }

  /** Sink it now, from wherever it is (puzzle 2 moved to another pillar). */
  sinkNow() {
    if (this.state === STEP_STATE.up || this.state === STEP_STATE.rising) {
      const from = this.lift;
      this.extra = 0;
      this.state = STEP_STATE.sinking;
      this.t = (1 - from) * this.mark.sinkTime;
    }
  }

  /**
   * Raise it (or, while it is up, start its stay over). `hold`: extra seconds
   * it stands with no ice (test hook only). @returns {boolean} it started rising now
   */
  raise(hold = 0) {
    this.extra = Math.max(this.extra, hold);
    if (this.state === STEP_STATE.up) { this.t = 0; return false; }
    if (this.state === STEP_STATE.rising) return false;
    // Sinking: it turns round and rises from where it is.
    const from = this.state === STEP_STATE.sinking ? this.lift : 0;
    this.state = STEP_STATE.rising;
    this.t = from * this.mark.riseTime;
    this.raises++;
    return true;
  }

  /**
   * Does an ice line (segment A-B on the floor, `r` wide either side) cross
   * the mark? `seg` is `Walls.seg` (ax, az, bx, bz, r per slot), `on` its flags,
   * `broken` its smashed flags (a smashed wall holds nothing up; review 2026-12-15).
   * @returns {boolean}
   */
  crossedBy(seg, on, broken) {
    const m = this.mark;
    for (let i = 0; i < on.length; i++) {
      if (!on[i] || (broken && broken[i])) continue;
      const o = i * 5, ax = seg[o], az = seg[o + 1], bx = seg[o + 2], bz = seg[o + 3], r = seg[o + 4];
      if (ax === bx && az === bz && r === 0) continue; // nothing risen yet
      const t = closestT(ax, az, bx, bz, m.x, m.z);
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      const reach = m.markRadius + r;
      if ((px - m.x) ** 2 + (pz - m.z) ** 2 <= reach * reach) return true;
    }
    return false;
  }

  /** Time passes. */
  step(dt) {
    const m = this.mark;
    this.t += dt;
    if (this.state === STEP_STATE.rising && this.t >= m.riseTime) { this.state = STEP_STATE.up; this.t = 0; }
    else if (this.state === STEP_STATE.up && this.t >= m.stay + this.extra) { this.state = STEP_STATE.sinking; this.t = 0; this.extra = 0; }
    else if (this.state === STEP_STATE.sinking && this.t >= m.sinkTime) { this.state = STEP_STATE.down; this.t = 0; }
  }
}

/** The steps the game runs: the low one (every climb), and the high one (tall pillars only). */
export const iceSteps = [new IceStep(), new IceStep(Object.freeze({ ...ICE_STEP, height: ICE_STEP.highHeight }))];
/** The low step (the only one before tall pillars). */
export const iceStep = iceSteps[0];
