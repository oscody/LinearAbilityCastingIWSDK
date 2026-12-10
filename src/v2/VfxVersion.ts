/** Opt-in only. Plain URLs continue using the untouched original effects. */
const params = new URLSearchParams(location.search);
export const V2_ENABLED = params.get('vfx') === 'v2'
  || params.get('bench') === 'v2' || params.get('bench') === 'remaining';
/** The normal game: you cast, and the head-locked readout (FPS, spell, level,
 *  countdown) shows. A plain URL is the game (owner, 2026-12-10: it used to
 *  start the Phase 4-5 ice benchmark, which cast ice by itself); a benchmark
 *  suite runs only when asked for: `?bench=on` (the original ice suite),
 *  `?bench=frost`, `?bench=v2`, `?bench=remaining`. */
const bench = params.get('bench');
export const V2_MANUAL = !bench || bench === 'off';
export const V2_FROST_GRID = V2_ENABLED && params.get('work') === 'grid';
export const V2_FROST_CACHE = V2_ENABLED && params.get('work') === 'cache';
