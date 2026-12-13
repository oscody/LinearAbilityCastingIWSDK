const params = new URLSearchParams(location.search);
const bench = params.get('bench');
const vfx = params.get('vfx');
/** The normal game: you cast. The head-locked FPS readout shows only with
 *  `?debug=panel` (src/debug/DebugFlags.ts). A plain URL is the game (owner, 2026-12-10: it used to
 *  start the Phase 4-5 ice benchmark, which cast ice by itself); a benchmark
 *  suite runs only when asked for: `?bench=on` (the original ice suite),
 *  `?bench=frost`, `?bench=v2`, `?bench=remaining`. */
export const V2_MANUAL = !bench || bench === 'off';
/** V2 effects. The game uses them by default (owner, 2026-12-10: play what we
 *  measure); `?vfx=original` brings back the untouched originals. The
 *  `on`/`frost` benchmark suites keep the originals unless `?vfx=v2`. */
export const V2_ENABLED = vfx === 'v2'
  || bench === 'v2' || bench === 'remaining'
  || (V2_MANUAL && vfx !== 'original');
export const V2_FROST_GRID = V2_ENABLED && params.get('work') === 'grid';
export const V2_FROST_CACHE = V2_ENABLED && params.get('work') === 'cache';
