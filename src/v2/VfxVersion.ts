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
/** Cached frost: each patch's noise baked once into a texture, then read back.
 *  The default since Ice 10× item 3 (2026-12-13): every measurement since
 *  Phase 3 used it (`work=cache`), but the plain game URL drew live frost,
 *  which cost a level 8 cast 18-39 ms a frame (14 ms cached) and grew from
 *  cast to cast. `?work=live` brings the live frost back (`work=grid` the grid). */
export const V2_FROST_CACHE = V2_ENABLED && params.get('work') !== 'live' && params.get('work') !== 'grid';
