// Meteor ladder: grows through forms like ice and thunder v2 (Ember -> Boulder -> Meteor).
// Proposal only (Phase 9, pass K, 2026-12-06). Level 10 is the ported Cinder Fall.
// Each sketch shows the throw's path (dotted), the rock in flight, and where it lands.
// Run: node devlog/Phase_6_OtherSpells/concept/meteor/make-sketches-meteor.mjs
import { FLOOR, HAND, PX, m, rnd, rr, reseed, form, light, spray, puffs, motes, floorPatch, floorRing, note, shake, render } from '../sketch-lib.mjs';

reseed(37);
const out = new URL('./', import.meta.url).pathname;
const theme = { titleColor: '#ffd9b0', glows: { fire: '#ff7a1a', hot: '#ffd27a', ember: '#ff3d10' } };

// The arc from the hand to floor metre `at`, `peak` px above the straight line.
const arc = (at, peak) => ({ x0: HAND.x, y0: HAND.y, cx: (HAND.x + m(at)) / 2, cy: Math.min(HAND.y, FLOOR) - peak, x1: m(at), y1: FLOOR - 6 });
const pt = (a, t) => ({ x: (1 - t) ** 2 * a.x0 + 2 * (1 - t) * t * a.cx + t * t * a.x1, y: (1 - t) ** 2 * a.y0 + 2 * (1 - t) * t * a.cy + t * t * a.y1 });
const pathOf = (a, t0, t1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const p = pt(a, t0 + (t1 - t0) * (i / n)); return `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ');
const dotted = (a) => `<path d="${pathOf(a, 0, 1)}" stroke="#ffcf5f" stroke-width="1.2" stroke-dasharray="2 6" fill="none" opacity="0.6"/>`;

// A glowing ember (levels 0-3) at a point.
const ember = (p, r) => `<circle cx="${p.x}" cy="${p.y}" r="${r * 2.6}" fill="url(#fire)"/><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="#fff3d0"/>`;
// A lumpy rock with glowing seams.
function rock(p, r, seams = 0) {
  const n = 9; let pts = '';
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = r * rr(0.78, 1.1); pts += `${(p.x + Math.cos(a) * k).toFixed(1)},${(p.y + Math.sin(a) * k).toFixed(1)} `; }
  let s = `<polygon points="${pts}" fill="#4a443e" stroke="#17130f" stroke-width="1.5"/>`;
  for (let i = 0; i < seams; i++) { const a = rnd() * 6.28, b = a + rr(1, 2.4); s += `<path d="M${(p.x + Math.cos(a) * r * 0.8).toFixed(1)},${(p.y + Math.sin(a) * r * 0.8).toFixed(1)} L${(p.x + rr(-0.3, 0.3) * r).toFixed(1)},${(p.y + rr(-0.3, 0.3) * r).toFixed(1)} L${(p.x + Math.cos(b) * r * 0.8).toFixed(1)},${(p.y + Math.sin(b) * r * 0.8).toFixed(1)}" stroke="#ff6a12" stroke-width="1.6" fill="none"/>`; }
  return s;
}
// A trail behind the head at arc parameter `t`, `len` of the arc long.
function trail(a, t, len, w, fire = false) {
  const d = pathOf(a, Math.max(0, t - len), t, 24);
  return fire
    ? `<path d="${d}" stroke="#ff3d10" stroke-width="${w * 2.2}" fill="none" opacity="0.5" filter="url(#blur2)" stroke-linecap="round"/><path d="${d}" stroke="#ffb02e" stroke-width="${w * 1.1}" fill="none" opacity="0.8" filter="url(#blur)" stroke-linecap="round"/><path d="${d}" stroke="#fff3d0" stroke-width="${w * 0.35}" fill="none" opacity="0.9" stroke-linecap="round"/>`
    : `<path d="${d}" stroke="#ff7a1a" stroke-width="${w}" fill="none" opacity="0.6" filter="url(#blur)" stroke-linecap="round"/><path d="${d}" stroke="#ffd27a" stroke-width="${w * 0.3}" fill="none" opacity="0.8" stroke-linecap="round"/>`;
}
// Where it lands.
const pop = (at, r) => light('fire', at, 1.4 * r, 0.9, FLOOR - 10) + spray(at, Math.round(10 * r), '#ffd27a', 20 * r);
const crater = (at, r) => floorPatch(at, r * 1.3, '#05070b', 0.9) + floorPatch(at, r * 0.6, '#ff6a12', 0.6) + `<path d="M${m(at) - r * PX},${FLOOR} q${r * PX},${-r * 6} ${r * PX * 2},0" stroke="#2a221c" stroke-width="3" fill="none"/>`;
// Molten cracks tearing out from the crater along the floor.
function fissures(at, n, len) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1, l = len * rr(0.6, 1); let x = m(at), d = `M${x},${FLOOR + 3}`;
    for (let k = 1; k <= 7; k++) { x += dir * (l * PX) / 7; d += ` L${x.toFixed(1)},${(FLOOR + 3 + rr(-4, 4) + (i > 1 ? 4 : 0)).toFixed(1)}`; }
    s += `<path d="${d}" stroke="#ff3d10" stroke-width="5" fill="none" opacity="0.5" filter="url(#blur)"/><path d="${d}" stroke="#ffd27a" stroke-width="1.5" fill="none"/>`;
  }
  return s;
}
// Chunks of rock skidding on from the landing spot.
const chunks = (at, n) => Array.from({ length: n }, (_, i) => { const x = m(at + 0.8 + i * 0.9 + rr(0, 0.5)), y = FLOOR - 5, s = 4 + rnd() * 4; return `<line x1="${x - 18}" y1="${y}" x2="${x - 6}" y2="${y}" stroke="#ffcf5f" stroke-width="1" opacity="0.5"/><polygon points="${x},${y - s} ${x + s},${y} ${x},${y + s * 0.7} ${x - s * 0.8},${y}" fill="#4a443e" stroke="#ff6a12" stroke-width="0.8"/>`; }).join('');

// One whole throw: path, rock in flight at t, trail, and what happens on landing.
function throwAt(at, peak, o) {
  const a = arc(at, peak), t = o.t ?? 0.62, p = pt(a, t);
  let s = dotted(a);
  if (o.glowSky) s += light('fire', at, o.glowSky, 0.35, FLOOR - 60);
  if (o.smoke) s += puffs('smoke', at - 3, at + 3, o.smoke, 90, 1.3);
  if (o.crater) s += crater(at, o.crater);
  if (o.fissures) s += fissures(at, o.fissures, o.fissureLen ?? 3);
  if (o.ring) s += floorRing(at, o.ring, '#ffd27a', 3, 0.75);
  s += pop(at, o.pop ?? 1);
  if (o.chunks) s += chunks(at, o.chunks);
  if (o.embers) s += motes(at - 3, at + 3, o.embers, '#ffb02e');
  if (o.trail) s += trail(a, t, o.trail, o.trailW ?? 10, o.fire);
  s += o.rock ? `<circle cx="${p.x}" cy="${p.y}" r="${o.rock * 2.4}" fill="url(#fire)"/>` + rock(p, o.rock, o.seams ?? 0) : ember(p, o.ember ?? 4);
  return s;
}

const EMBER = form('EMBER'), BOULDER = form('BOULDER', true), METEOR = form('METEOR', true), METEOR_ = form('METEOR');
const L = [
  [0, EMBER + 'Ember', 'A hot ember lobbed on a low arc; a small pop where it lands.', 8,
    throwAt(7, 40, { ember: 3.5, pop: 0.6 })],
  [1, EMBER + 'Fire tail', 'A short fire trail streams behind it.', 9,
    throwAt(8, 50, { ember: 4, pop: 0.7, trail: 0.25, trailW: 8 })],
  [2, EMBER + 'Scorch', 'Bigger; it leaves a scorch mark and a puff of smoke.', 10,
    throwAt(9, 60, { ember: 5, pop: 0.9, trail: 0.3, trailW: 10, crater: 0.5, smoke: 3 })],
  [3, EMBER + 'Embers', 'Embers spray and hang in the air where it lands.', 11,
    throwAt(10, 70, { ember: 6, pop: 1, trail: 0.35, trailW: 12, crater: 0.6, smoke: 4, embers: 14 })],
  [4, BOULDER + 'Boulder', 'A real rock now, with glowing seams, on a high arc; it breaks and the chunks skid on.', 12,
    throwAt(11, 110, { rock: 10, seams: 2, pop: 1.2, trail: 0.3, trailW: 12, crater: 0.8, smoke: 5, embers: 10, chunks: 4 })],
  [5, METEOR + 'Cinder Fall', 'The rock comes in wrapped in fire; a crater with molten cracks tearing out of it.', 13,
    throwAt(12, 120, { rock: 11, seams: 3, pop: 1.4, trail: 0.45, trailW: 18, fire: true, crater: 1, fissures: 2, fissureLen: 2, smoke: 6, embers: 16, glowSky: 3 })],
  [6, METEOR_ + 'Smoke', 'Smoke and embers rise from the crater and keep burning.', 14,
    throwAt(13, 130, { rock: 12, seams: 3, pop: 1.5, trail: 0.5, trailW: 20, fire: true, crater: 1.1, fissures: 2, fissureLen: 2.4, smoke: 12, embers: 26, glowSky: 3.5 })],
  [7, METEOR_ + 'Shockwave', 'A ring of dust and heat bursts out where it hits.', 16,
    throwAt(15, 140, { rock: 13, seams: 4, pop: 1.7, trail: 0.5, trailW: 22, fire: true, crater: 1.2, fissures: 3, fissureLen: 2.8, smoke: 12, embers: 28, ring: 3, glowSky: 4 })],
  [8, METEOR_ + 'Heavy', 'A bigger rock on a higher arc; a deeper crater, longer cracks.', 17,
    throwAt(16, 160, { rock: 15, seams: 4, pop: 1.9, trail: 0.55, trailW: 25, fire: true, crater: 1.4, fissures: 3, fissureLen: 3.2, smoke: 14, embers: 32, ring: 3.6, glowSky: 4.5 })],
  [9, METEOR_ + 'Quake', 'The ground shakes; four cracks, the fire trail at full length.', 18,
    throwAt(17, 170, { rock: 16, seams: 5, pop: 2.1, trail: 0.65, trailW: 27, fire: true, crater: 1.5, fissures: 4, fissureLen: 3.6, smoke: 16, embers: 36, ring: 4, glowSky: 5 }) + shake('#ff7a1a')],
  [10, METEOR_ + 'Cinder Fall', 'Everything, as the source has it: 20 m, the full fire trail, crater, cracks, shockwave.', 20,
    throwAt(19, 180, { rock: 17, seams: 5, pop: 2.3, trail: 0.7, trailW: 30, fire: true, crater: 1.6, fissures: 4, fissureLen: 4, smoke: 18, embers: 40, ring: 4.5, glowSky: 5.5 }) + shake('#ff7a1a')],
];

await render(L, theme, out, 'Meteor: Ember &rarr; Boulder &rarr; Meteor, levels 0-10 (proposal)');
