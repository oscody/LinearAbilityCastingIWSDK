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
/**
 * Stacking test (owner, 2026-12-13: how many casts fit before the frame rate
 * drops, to choose shorter cooldowns). `?debug=nocool`: no cooldowns, and up
 * to `NOCOOL_MAX_SPELLS` spells on screen at once instead of 2.
 */
export const DEBUG_NO_COOLDOWN = debug.includes('nocool');
export const NOCOOL_MAX_SPELLS = 10;
/**
 * Phase 14: hold-to-charge is on (hold the trigger longer for a stronger
 * step). `?debug=nocharge` turns it off: every cast uses the X/Y level, as
 * before Phase 14.
 */
export const DEBUG_NO_CHARGE = debug.includes('nocharge');
/**
 * Phase 14 earning: a game starts with ice at level 1 and you earn the rest at
 * the altar. `?debug=unlocked` starts every spell fully unlocked (levels to 10),
 * the test setup from before earning.
 */
export const DEBUG_UNLOCKED = debug.includes('unlocked');
/**
 * Phase 21 (devlog/Phase_21_Validation): `?debug=log` writes one row a frame
 * (where you and your hands are, the triggers, casts, hits, frame time) to
 * the dev server's `devlog/playlogs/` folder. Off by default.
 */
export const DEBUG_LOG = debug.includes('log');
