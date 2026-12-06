// Snare ladder: grows through forms like ice and thunder v2 (Mark -> Tether -> Cage).
// Proposal only (Phase 9, pass K, 2026-12-06). Level 10 is the ported Voltaic Snare.
// Circle-aimed: the trap is planted inside a circle on the floor (seen edge-on here).
// Run: node devlog/Phase_6_OtherSpells/concept/snare/make-sketches-snare.mjs
import { FLOOR, HAND, PX, m, rnd, rr, reseed, form, zig, glowPath, light, spray, puffs, motes, floorPatch, floorRing, note, label, shake, render } from '../sketch-lib.mjs';

reseed(53);
const out = new URL('./', import.meta.url).pathname;
const theme = { titleColor: '#dcd0ff', glows: { volt: '#8f6bff', halo: '#2a0e8c' } };
const zap = (d, w = 1, o = 1) => glowPath(d, '#8f6bff', '#ffffff', w, o);
const ry = (R) => Math.max(3, R * 4); // the circle's half-height seen edge-on

// The burnt circle on the floor, radius R metres, centred on metre `at`.
const mark = (at, R, o = 1) => floorPatch(at, R, '#05070b', 0.7 * o) + floorRing(at, R, '#8f6bff', 3, 0.8 * o) + floorRing(at, R * 0.97, '#ffffff', 1, 0.6 * o);
// Sparks popping round the rim.
const rimSparks = (at, R, n) => Array.from({ length: n }, () => { const a = rnd() * Math.PI * 2; return spray(at + Math.cos(a) * R, 1, '#dcd0ff', 14); }).join('');
// Arcs crawling round the front of the rim.
function rimArcs(at, R, n, w = 0.6) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a0 = rr(0, Math.PI), a1 = a0 + rr(0.4, 0.9);
    const p = (a) => ({ x: m(at) + Math.cos(a) * R * PX, y: FLOOR + 2 + Math.sin(a) * ry(R) - 3 });
    const P0 = p(a0), P1 = p(a1);
    s += zap(zig(P0.x, P0.y, P1.x, P1.y, 6, 10), w);
  }
  return s;
}
// The leash of current from the hand down to the floor and along it to the circle's edge.
function leash(at, R) {
  const fx = m(1.5), ex = m(at - R);
  return zap(zig(HAND.x, HAND.y, fx, FLOOR - 3, 8, 14), 0.8, 0.9) + zap(zig(fx, FLOOR - 3, ex, FLOOR - 3, Math.round((at - R) * 1.5) + 4, 8), 0.9) + spray(at - R, 6, '#dcd0ff', 16);
}
// The column of current in the middle: narrow at the floor, opening at the top.
function column(at, R, hM, o = 1) {
  const x = m(at), top = FLOOR - hM * PX, w0 = Math.max(4, 0.16 * R * PX), w1 = Math.max(8, 0.25 * R * PX);
  return `<polygon points="${x - w0},${FLOOR} ${x - w1},${top} ${x + w1},${top} ${x + w0},${FLOOR}" fill="#8f6bff" opacity="${0.25 * o}" filter="url(#blur)"/>` +
    [0, 1, 2].map(() => zap(zig(x + rr(-w0, w0), FLOOR - 2, x + rr(-w1, w1), top, 10, w0 * 1.6), 0.9, o)).join('');
}
// Tendrils from the column's foot out to the rim, along the floor.
const tendrils = (at, R, n) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2 + rr(0, 0.4), x1 = m(at) + Math.cos(a) * R * 1.07 * PX, y1 = FLOOR + 2 + Math.sin(a) * ry(R);
  return zap(zig(m(at), FLOOR - 6, x1, y1, 7, 12), 0.7);
}).join('');
// The cage: filaments arching from the top of the column down to the rim.
function cage(at, R, hM, n) {
  const x = m(at), top = FLOOR - hM * PX; let s = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rr(0, 0.3), x1 = x + Math.cos(a) * R * PX, y1 = FLOOR + 2 + Math.sin(a) * ry(R);
    const cx = x + Math.cos(a) * R * PX * 0.9, cy = top + 10;
    let d = `M${x + rr(-6, 6)},${top}`;
    for (let k = 1; k <= 12; k++) { const t = k / 12, bx = (1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t * t * x1, by = (1 - t) ** 2 * top + 2 * (1 - t) * t * cy + t * t * y1; d += ` L${(bx + (k < 12 ? rr(-6, 6) : 0)).toFixed(1)},${(by + (k < 12 ? rr(-6, 6) : 0)).toFixed(1)}`; }
    s += zap(d, Math.sin(a) > 0 ? 0.9 : 0.55, Math.sin(a) > 0 ? 1 : 0.55); // the back ones dimmer
  }
  return s;
}
// The field: the floor inside glows, veins of current running through it.
const field = (at, R) => floorPatch(at, R * 0.95, '#8f6bff', 0.35) + floorPatch(at, R * 0.22, '#ffffff', 0.5) +
  Array.from({ length: 6 }, () => { const x0 = m(at + rr(-R, R) * 0.8); return `<path d="${zig(x0, FLOOR + 2, x0 + rr(-40, 40), FLOOR + 2 + rr(-3, 3), 5, 4)}" stroke="#dcd0ff" stroke-width="1" fill="none" opacity="0.7"/>`; }).join('');
// The updraft: motes and streaks pulled up into the pillar.
const updraft = (at, R, hM, n) => Array.from({ length: n }, () => { const x = m(at + rr(-R, R) * 0.9), y = FLOOR - rr(0, hM * PX * 0.9), l = 10 + rnd() * 14, dx = (m(at) - x) * 0.08; return `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + dx).toFixed(1)}" y2="${(y - l).toFixed(1)}" stroke="#dcd0ff" stroke-width="1.2" opacity="${rr(0.3, 0.8).toFixed(2)}"/>`; }).join('');
// The snap: the ring slams out past its edge (ghost rings and arrows).
const snap = (at, R) => floorRing(at, R * 1.35, '#ffffff', 2.5, 0.75) + floorRing(at, R * 1.2, '#8f6bff', 2, 0.5) +
  `<path d="M${m(at + R * 1.02)},${FLOOR - 12} l${R * 0.28 * PX},0" stroke="#ffcf5f" stroke-width="1.5" marker-end="url(#arr)"/><path d="M${m(at - R * 1.02)},${FLOOR - 12} l${-R * 0.28 * PX},0" stroke="#ffcf5f" stroke-width="1.5" marker-end="url(#arr)"/>` + label(m(at + R * 1.2), FLOOR - 20, 'snap');
const glow = (at, R, o) => light('volt', at, R * 1.1, o, FLOOR - 50) + light('halo', at, R * 1.8, o * 0.8, FLOOR - 60);
const radiusNote = (at, R) => `<text x="${m(at)}" y="${FLOOR + 58}" fill="#8f7fbf" font-size="11" text-anchor="middle">circle ${R} m</text>`;

function trap(at, R, o) {
  let s = glow(at, R, o.glow ?? 0.4);
  if (o.field) s += field(at, R);
  s += mark(at, R);
  if (o.leash) s += leash(at, R);
  if (o.rimArcs) s += rimArcs(at, R, o.rimArcs, o.arcW ?? 0.6);
  if (o.updraft) s += updraft(at, R, o.h, o.updraft);
  if (o.tendrils) s += tendrils(at, R, o.tendrils);
  if (o.h) s += column(at, R, o.h, o.colO ?? 1);
  if (o.cage) s += cage(at, R, o.h, o.cage);
  if (o.snap) s += snap(at, R);
  if (o.motes) s += motes(at - R, at + R, o.motes, '#dcd0ff');
  s += rimSparks(at, R, o.sparks ?? 6) + radiusNote(at, R);
  return s;
}

const MARK = form('MARK'), TETHER = form('TETHER', true), CAGE = form('CAGE', true), CAGE_ = form('CAGE');
const L = [
  [0, MARK + 'Brand', 'A burnt circle of current on the floor where you aim, sparks round its edge.', 8,
    trap(7, 1.4, { glow: 0.25, sparks: 6 })],
  [1, MARK + 'Leash', 'A leash of current races from your hand along the floor and plants it.', 10,
    trap(8.5, 1.8, { glow: 0.3, leash: true, sparks: 8 })],
  [2, MARK + 'Live rim', 'Arcs crawl round the rim.', 11,
    trap(9, 2.2, { glow: 0.35, leash: true, rimArcs: 4, sparks: 10 })],
  [3, MARK + 'Spire', 'A thin column of current rises from the middle.', 12,
    trap(10, 2.5, { glow: 0.4, leash: true, rimArcs: 5, h: 2.2, colO: 0.8, sparks: 10 })],
  [4, TETHER + 'Tendrils', 'Tendrils lash from the column out to the rim: whatever is inside is held.', 13,
    trap(10.5, 2.8, { glow: 0.5, leash: true, rimArcs: 5, h: 2.6, tendrils: 7, sparks: 12 })],
  [5, CAGE + 'Cage', 'The full cage: filaments arch from the top of the column down to the rim, re-striking.', 14,
    trap(11, 3.2, { glow: 0.6, leash: true, rimArcs: 6, h: 3.2, tendrils: 6, cage: 8, sparks: 12 })],
  [6, CAGE_ + 'Updraft', 'The air inside is pulled up into the pillar.', 15,
    trap(11.5, 3.4, { glow: 0.65, leash: true, rimArcs: 6, h: 3.4, tendrils: 6, cage: 9, updraft: 26, sparks: 14 })],
  [7, CAGE_ + 'Charged floor', 'The floor inside glows, veins of current running through it.', 16,
    trap(12, 3.8, { glow: 0.7, field: true, leash: true, rimArcs: 7, h: 3.6, tendrils: 7, cage: 10, updraft: 28, sparks: 14 })],
  [8, CAGE_ + 'Snap', 'When it ends the ring slams out past its edge and pulls back.', 18,
    trap(13, 4, { glow: 0.8, field: true, leash: true, rimArcs: 8, h: 3.8, tendrils: 7, cage: 11, updraft: 30, snap: true, sparks: 16 })],
  [9, CAGE_ + 'Storm cage', 'Bigger and brighter, more filaments, motes hang in the air.', 19,
    trap(13.5, 4.2, { glow: 0.9, field: true, leash: true, rimArcs: 9, arcW: 0.7, h: 4, tendrils: 8, cage: 13, updraft: 34, snap: true, motes: 30, sparks: 18 })],
  [10, CAGE_ + 'Voltaic Snare', 'Everything, as the source has it: a 4.4 m circle, out to 20 m.', 20,
    trap(14, 4.4, { glow: 1, field: true, leash: true, rimArcs: 10, arcW: 0.8, h: 4.2, tendrils: 9, cage: 14, updraft: 38, snap: true, motes: 40, sparks: 20 }) + shake('#8f6bff')],
];

await render(L, theme, out, 'Snare: Mark &rarr; Tether &rarr; Cage, levels 0-10 (proposal)');
