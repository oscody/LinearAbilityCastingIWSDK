/**
 * Phase 21 (devlog/Phase_21_Validation): a play log for the baseline runs.
 * One row of numbers a frame in a fixed buffer, so logging allocates nothing
 * per frame. Pure, no three.js, no DOM: node-tested, and the report script
 * (`scripts/playlog-report.mjs`) reads the same column list.
 *
 * On only with `?debug=log`. Rows go to the dev server this page came from
 * (`/__playlog`, see `vite.config.ts`) and nowhere else.
 */

/** Every column, in order. Add new ones at the end: each run saves its own list beside its rows. */
export const COLS = Object.freeze([
  't', // seconds since the page loaded
  'frameMs', // real time since the last frame
  'headX', 'headY', 'headZ', 'headYaw',
  'leftX', 'leftY', 'leftZ',
  'rightX', 'rightY', 'rightZ',
  'handGap', // metres between the two controllers
  'leftTrigger', 'rightTrigger', 'leftGrip', 'rightGrip', // 0..1
  'leftStickX', 'leftStickY', 'rightStickX', 'rightStickY',
  'vr', // 1 in the headset, 0 in the browser game
  'health', 'wave', 'onBreak', 'over', 'enemiesLeft',
  'casts', 'spellHits', 'kills', 'freezes', 'shatters', // running counts
  'hurts', 'deaths', 'dashes', 'dodges', // running counts
  'level', 'chargeTier', 'aiming',
]);

/** Column name -> index. */
export const COL = Object.freeze(Object.fromEntries(COLS.map((name, i) => [name, i])));

export class PlayLog {
  /** @param {number} rows rows held before they must be taken */
  constructor(rows = 600) {
    this.rows = rows;
    this.buf = new Float32Array(rows * COLS.length);
    /** Rows waiting to be taken. */
    this.n = 0;
    /** Rows dropped because nobody took them in time. */
    this.dropped = 0;
  }

  /** True when the next row would not fit. */
  get full() { return this.n >= this.rows; }

  /**
   * Where the next row starts in `buf`; write `COLS.length` numbers from there.
   * A full log starts again from the top (and counts what it lost).
   * @returns {number}
   */
  next() {
    if (this.n >= this.rows) { this.dropped += this.n; this.n = 0; }
    return this.n++ * COLS.length;
  }

  /**
   * A copy of the waiting rows (to send), and empty the log.
   * @returns {Float32Array | null}
   */
  take() {
    if (this.n === 0) return null;
    const out = this.buf.slice(0, this.n * COLS.length);
    this.n = 0;
    return out;
  }
}

/** A run's name: when it started, `YYYYMMDD-HHMMSS` (nothing about the player or the device). */
export function runName(date) {
  const p = (v) => String(v).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}
