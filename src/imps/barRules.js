/**
 * Phase 12 E1b (devlog/Phase_12_Enemies/Plan.md): health bars over enemies.
 * Owner, 2026-12-09: every enemy, shown once it has been hit; the bar drops
 * at once and a lighter chunk shows the damage, then shrinks away; each
 * kind its own colour. Pure (no three.js): node-tested.
 */

export const BARS = Object.freeze({
  /** The trailing chunk waits while the hit flash is on (0.12 s), then
   *  shrinks at `trailSpeed` (of the full bar) a second. */
  trailSpeed: 1.6,
  /** Bar size, metres, and its gap above the head. */
  width: 0.6,
  height: 0.085,
  gap: 0.22,
  /** Colours: the empty part, and per kind the fill (the chunk is the fill lightened). */
  backColor: '#3a3440', // light enough to read against the night sky
  chunkLighten: 0.55,
  kinds: Object.freeze({
    imp: Object.freeze({ color: '#ff3b2e', scale: 1 }),
    stalker: Object.freeze({ color: '#b84dff', scale: 1.15 }),
    bruiser: Object.freeze({ color: '#ff9420', scale: 1.6 }),
    boss: Object.freeze({ color: '#e04dff', scale: 2.6 }),
  }),
});

/** Is imp `i`'s bar shown? Hurt, alive, and not in its death pop. */
export function barShown(p, i) {
  return p.alive[i] === 1 && p.dying[i] <= 0 && p.maxHp[i] > 0 && p.hp[i] < p.maxHp[i];
}

/** Health left, 0..1. */
export function barFill(p, i) {
  return p.maxHp[i] > 0 ? Math.max(0, Math.min(1, p.hp[i] / p.maxHp[i])) : 1;
}

/**
 * Move every trailing chunk toward its fill: it holds while the hit flash
 * is on (set on every hit, so each new hit holds it again), then shrinks.
 * Never below the fill.
 */
export function stepBars(p, dt, c = BARS) {
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i]) continue;
    const fill = barFill(p, i);
    if (p.trail[i] < fill) { p.trail[i] = fill; continue; }
    if (p.flash[i] <= 0) p.trail[i] = Math.max(fill, p.trail[i] - c.trailSpeed * dt);
  }
}
