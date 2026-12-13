/**
 * Debug switches read once from the page URL, e.g. `?debug=cycle`.
 * Several can be combined: `?debug=cycle,foo`.
 */
const debug = new URLSearchParams(location.search).get('debug')?.split(',') ?? [];

/**
 * The Phase 3 automatic test spell (one isolated cast at a time, for headset
 * inspection). Off by default since Phase 4: the player fires spells by aiming,
 * and the measuring scripts fire their own casts.
 */
export const DEBUG_CYCLE = debug.includes('cycle');
/**
 * The head-locked test readout (FPS, the 5-second average, p95 and worst
 * frame). Off by default so players don't see it (owner, 2026-12-12). Turn it
 * on with the "Debug panel" button on the title or pause menu (remembered on
 * this device), or open the game with `?debug=panel`. The `[perf]` console
 * reports and `window.__perf` run either way.
 */
export const DEBUG_PANEL = debug.includes('panel');
