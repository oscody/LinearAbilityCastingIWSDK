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
