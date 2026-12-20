/**
 * Phase 21: numbers out of a play log (`playLog.js`). Pure and node-tested;
 * used by `scripts/playlog-report.mjs`.
 *
 * A log here is `{ rows: Float32Array, cols: string[] }`: `rows.length / cols.length` rows.
 */

/** The trigger counts as pulled above this (as the game's own press point). */
export const PULLED = 0.5;
/** Hands count as apart again once the gap is this much over the limit (so a gap sitting on the limit is one meeting, not many). */
export const APART_EXTRA = 0.03;
/** The left stick counts as pushed past this. */
export const STICK_PUSHED = 0.3;

function index(cols) {
  const at = {};
  cols.forEach((name, i) => { at[name] = i; });
  return at;
}

/** Is row `r` a frame of fighting in the headset? (A wave is on, not a break, not game over.) */
function fighting(rows, w, r, at) {
  const o = r * w;
  return rows[o + at.vr] > 0 && rows[o + at.wave] > 0 && rows[o + at.onBreak] === 0 && rows[o + at.over] === 0;
}

/**
 * How often the hands come within `limit` metres of each other while fighting.
 * `meetings`: every time; `whileRight`: with the right trigger pulled at some
 * frame of it (today's cast hand); `whileBoth`: with both triggers pulled in
 * the same frame (what the two-hand gesture would read as a cast).
 * @returns {{ meetings: number, whileRight: number, whileBoth: number, longest: number }}
 */
export function handMeetings(log, limit) {
  const { rows, cols } = log, w = cols.length, at = index(cols), n = rows.length / w;
  const out = { meetings: 0, whileRight: 0, whileBoth: 0, longest: 0 };
  let inside = false, right = false, both = false, started = 0;
  const close = (t) => {
    out.meetings++;
    if (right) out.whileRight++;
    if (both) out.whileBoth++;
    out.longest = Math.max(out.longest, t - started);
    inside = false;
  };
  for (let r = 0; r < n; r++) {
    const o = r * w, t = rows[o + at.t];
    if (!fighting(rows, w, r, at)) { if (inside) close(t); continue; }
    const gap = rows[o + at.handGap];
    if (!inside && gap < limit) { inside = true; right = false; both = false; started = t; }
    if (inside) {
      if (gap > limit + APART_EXTRA) { close(t); continue; }
      const rt = rows[o + at.rightTrigger] > PULLED, lt = rows[o + at.leftTrigger] > PULLED;
      if (rt) right = true;
      if (rt && lt) both = true;
    }
  }
  if (inside) close(rows[(n - 1) * w + at.t]);
  return out;
}

/** The value at fraction `q` (0..1) of a sorted array. */
export function quantile(sorted, q) {
  if (sorted.length === 0) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
}

/**
 * Of the left trigger's pulls while fighting, the share made with the left
 * stick pushed at that frame (casting while moving).
 * @returns {{ pulls: number, moving: number }}
 */
export function leftPulls(log) {
  const { rows, cols } = log, w = cols.length, at = index(cols), n = rows.length / w;
  let pulls = 0, moving = 0, down = false;
  for (let r = 0; r < n; r++) {
    const o = r * w, lt = rows[o + at.leftTrigger] > PULLED;
    if (lt && !down && fighting(rows, w, r, at)) {
      pulls++;
      if (Math.hypot(rows[o + at.leftStickX], rows[o + at.leftStickY]) > STICK_PUSHED) moving++;
    }
    down = lt;
  }
  return { pulls, moving };
}

/**
 * One run in numbers.
 * @returns {{ seconds: number, fightSeconds: number, frames: number, vrShare: number, wave: number,
 *   casts: number, spellHits: number, kills: number, hurts: number, deaths: number, dashes: number,
 *   frameMean: number, frameP95: number, frameWorst: number, over139: number,
 *   gapP05: number, gapP50: number, gapMin: number, moved: number }}
 */
export function summary(log) {
  const { rows, cols } = log, w = cols.length, at = index(cols), n = rows.length / w;
  if (n === 0) return null;
  const col = (r, name) => rows[r * w + at[name]];
  const frames = [], gaps = [];
  let fightSeconds = 0, vr = 0, moved = 0, wave = 0;
  for (let r = 0; r < n; r++) {
    if (col(r, 'vr') > 0) vr++;
    wave = Math.max(wave, col(r, 'wave'));
    if (!fighting(rows, w, r, at)) continue;
    const ms = col(r, 'frameMs');
    if (ms > 0) { frames.push(ms); fightSeconds += ms / 1000; }
    gaps.push(col(r, 'handGap'));
    if (r > 0) moved += Math.hypot(col(r, 'headX') - col(r - 1, 'headX'), col(r, 'headZ') - col(r - 1, 'headZ'));
  }
  frames.sort((a, b) => a - b);
  gaps.sort((a, b) => a - b);
  const span = (name) => col(n - 1, name) - col(0, name);
  return {
    seconds: col(n - 1, 't') - col(0, 't'), fightSeconds, frames: n, vrShare: vr / n, wave,
    casts: span('casts'), spellHits: span('spellHits'), kills: span('kills'), hurts: span('hurts'),
    deaths: span('deaths'), dashes: span('dashes'),
    frameMean: frames.reduce((a, b) => a + b, 0) / (frames.length || 1),
    frameP95: quantile(frames, 0.95), frameWorst: frames[frames.length - 1] ?? NaN,
    over139: frames.filter((f) => f > 13.9).length / (frames.length || 1),
    gapP05: quantile(gaps, 0.05), gapP50: quantile(gaps, 0.5), gapMin: gaps[0] ?? NaN, moved,
  };
}
