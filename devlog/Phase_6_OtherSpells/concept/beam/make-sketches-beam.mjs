// Beam ladder: grows through forms like ice and thunder v2 (Ray -> Lance -> Nova).
// Proposal only (Phase 9, pass K, 2026-12-06). Level 10 is the ported Nova Beam.
// Run: node devlog/Phase_6_OtherSpells/concept/beam/make-sketches-beam.mjs
import { FLOOR, HAND, PX, m, rnd, reseed, form, glowPath, light, spray, puffs, motes, floorPatch, floorRing, note, label, shake, render } from '../sketch-lib.mjs';

reseed(23);
const out = new URL('./', import.meta.url).pathname;
const theme = { titleColor: '#bfeaff', glows: { beamGlow: '#3ec6ff', hot: '#ffb347', orbGlow: '#d3f4ff' } };
const END = (at) => ({ x: m(at), y: FLOOR - 10 }); // the beam ends just above the floor

// A thin ray from the hand to metre `at`.
const ray = (at, w = 1) => { const e = END(at); return glowPath(`M${HAND.x},${HAND.y} L${e.x},${e.y}`, '#3ec6ff', '#ffffff', w); };
// The charge orb in the hand.
const orb = (r = 1) => `<circle cx="${HAND.x + 6}" cy="${HAND.y - 4}" r="${22 * r}" fill="url(#orbGlow)"/><circle cx="${HAND.x + 6}" cy="${HAND.y - 4}" r="${7 * r}" fill="#ffffff" opacity="0.95"/>` +
  Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + rnd(); return `<path d="M${HAND.x + 6},${HAND.y - 4} q${(Math.cos(a) * 9 * r).toFixed(1)},${(Math.sin(a) * 14 * r).toFixed(1)} ${(Math.cos(a + 0.6) * 15 * r).toFixed(1)},${(Math.sin(a + 0.6) * 15 * r).toFixed(1)}" stroke="#d3f4ff" stroke-width="1" fill="none" opacity="0.8"/>`; }).join('');
// The Nova column: a tapered band, narrow at the hand, `r` metres half-width at the target.
function column(at, r, o = 1) {
  const e = END(at), hw = r * PX, h0 = 3;
  const band = (k, fill, op, f = '') => `<polygon points="${HAND.x},${HAND.y - h0 * k} ${e.x},${e.y - hw * k} ${e.x + hw * 0.4 * k},${e.y} ${e.x},${Math.min(FLOOR + 4, e.y + hw * k)} ${HAND.x},${HAND.y + h0 * k}" fill="${fill}" opacity="${op * o}" ${f}/>`;
  return band(1.8, '#0d3ce0', 0.5, 'filter="url(#blur2)"') + band(1, '#3ec6ff', 0.55, 'filter="url(#blur)"') + band(0.55, '#d3f4ff', 0.75) +
    glowPath(`M${HAND.x},${HAND.y} L${e.x},${e.y}`, '#ffffff', '#ffffff', 1.4 * o);
}
// Coils winding round the beam (a sine along it), `turns` across its length.
function coils(at, r, turns, o = 1) {
  const e = END(at); let d1 = '', d2 = '';
  for (let i = 0; i <= 120; i++) {
    const t = i / 120, x = HAND.x + (e.x - HAND.x) * t, y = HAND.y + (e.y - HAND.y) * t, amp = (4 + r * PX * 1.2 * t);
    d1 += `${i ? 'L' : 'M'}${x.toFixed(1)},${(y + Math.sin(t * turns * Math.PI * 2) * amp).toFixed(1)}`;
    d2 += `${i ? 'L' : 'M'}${x.toFixed(1)},${(y - Math.sin(t * turns * Math.PI * 2) * amp).toFixed(1)}`;
  }
  return glowPath(d1, '#ff6a12', '#ffdc8c', 0.8, o) + glowPath(d2, '#ff6a12', '#ffdc8c', 0.6, 0.7 * o);
}
// Shock discs racing down the beam: rings across it at a few points.
const discs = (at, r, n) => Array.from({ length: n }, (_, i) => {
  const e = END(at), t = (i + 0.6) / (n + 0.4), x = HAND.x + (e.x - HAND.x) * t, y = HAND.y + (e.y - HAND.y) * t, ry = (5 + r * PX * 1.6 * t);
  return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(ry * 0.25).toFixed(1)}" ry="${ry.toFixed(1)}" fill="none" stroke="#d3f4ff" stroke-width="2" opacity="0.8"/>`;
}).join('');
// Where it hits: a hot spot, and with `burn` a scorched patch.
const hit = (at, r = 1, burn = true) => light('beamGlow', at, 1.6 * r, 0.8, FLOOR - 14) + (burn ? floorPatch(at, 0.7 * r, '#05070b', 0.9) + floorPatch(at, 0.45 * r, '#ff8a2a', 0.75) : '') + spray(at, Math.round(8 * r), '#d3f4ff', 22 * r);
// A burn line scorched along the floor from metre a to b (the source's scorch trail).
const burnLine = (a, b, w = 1) => `<rect x="${m(a)}" y="${FLOOR - 1}" width="${(b - a) * PX}" height="${6 * w}" fill="#05070b" opacity="0.85" filter="url(#soft)"/><rect x="${m(a)}" y="${FLOOR + 1}" width="${(b - a) * PX}" height="${2 * w}" fill="#ff8a2a" opacity="0.7"/>`;
// The floor glowing molten round the target.
const molten = (at, r) => light('hot', at, r, 0.9, FLOOR + 2) + floorPatch(at, r * 0.6, '#ffb347', 0.5);
// The held lance swept from metre a to b, with fading ghosts.
function lance(a, b) {
  let s = burnLine(a, b, 1.1);
  for (let x = a; x < b; x += 1.2) s += ray(x, 0.6).replace(/opacity="([\d.]+)"/g, (_, o) => `opacity="${(o * (0.15 + 0.3 * (x - a) / (b - a))).toFixed(2)}"`);
  return s + column(b, 0.25) + hit(b, 1.1) + orb(0.7) + note(a, b, 'hold the trigger and sweep');
}

const RAY = form('RAY'), LANCE = form('LANCE', true), NOVA = form('NOVA', true), NOVA_ = form('NOVA');
const L = [
  [0, RAY + 'Flash', 'A thin ray of light from your hand to where you point, for a moment.', 8,
    ray(7) + hit(7, 0.6, false)],
  [1, RAY + 'Charge', 'An orb of light gathers in your hand first, then the ray fires.', 9,
    orb(0.7) + ray(8, 1.2) + hit(8, 0.7, false)],
  [2, RAY + 'Burn', 'It burns a hot spot into the floor where it lands.', 10,
    orb(0.8) + ray(9, 1.4) + hit(9, 0.9)],
  [3, RAY + 'Coils', 'Golden coils wind round the ray.', 12,
    orb(0.9) + coils(11, 0.1, 5) + ray(11, 1.6) + hit(11, 1)],
  [4, LANCE + 'Held beam', 'Hold the trigger: the beam stays on. Sweep it to drag a burn across the floor.', 10,
    lance(4, 10)],
  [5, NOVA + 'Nova column', 'The full column: wide, bright, coils round it (the Nova Beam, smaller).', 14,
    orb(1) + light('beamGlow', 12, 4, 0.35, FLOOR - 70) + column(14, 0.45) + coils(14, 0.45, 6) + hit(14, 1.2)],
  [6, NOVA_ + 'Shock discs', 'Rings of force race down the beam.', 16,
    orb(1) + light('beamGlow', 13, 4.5, 0.4, FLOOR - 70) + column(16, 0.5) + coils(16, 0.5, 7) + discs(16, 0.5, 4) + hit(16, 1.3)],
  [7, NOVA_ + 'Scorch line', 'A burn line scorched along the floor under the beam; steam off it.', 18,
    orb(1) + burnLine(3, 18) + puffs('mist', 6, 18, 10, 30) + light('beamGlow', 14, 5, 0.45, FLOOR - 70) + column(18, 0.6) + coils(18, 0.6, 8) + discs(18, 0.6, 5) + hit(18, 1.4)],
  [8, NOVA_ + 'Molten', 'Wider at the target; the floor there glows molten, sparks fly.', 20,
    orb(1.1) + burnLine(3, 20) + puffs('mist', 6, 20, 12, 34) + molten(20, 2.2) + light('beamGlow', 15, 5.5, 0.5, FLOOR - 70) + column(20, 0.7) + coils(20, 0.7, 9) + discs(20, 0.7, 5) + hit(20, 1.6) + spray(20, 20, '#ffdc8c', 40)],
  [9, NOVA_ + 'Blinding', 'Brighter, more discs, a dust ring kicked up where it lands.', 23,
    orb(1.2) + burnLine(3, 23, 1.2) + puffs('mist', 6, 23, 14, 38) + molten(23, 2.4) + floorRing(23, 2.4, '#d3f4ff', 2, 0.6) + light('beamGlow', 16, 6.5, 0.6, FLOOR - 70) + column(23, 0.77) + coils(23, 0.77, 10) + discs(23, 0.77, 7) + hit(23, 1.8) + spray(23, 26, '#ffdc8c', 46) + motes(3, 23, 30, '#d3f4ff')],
  [10, NOVA_ + 'Nova Beam', 'Everything, as the source has it: 26 m, the full column, discs, coils, scorch and steam.', 26,
    orb(1.3) + burnLine(3, 26, 1.3) + puffs('mist', 6, 26, 16, 42) + molten(26, 2.6) + floorRing(26, 2.6, '#d3f4ff', 2.5, 0.7) + light('beamGlow', 17, 8, 0.7, FLOOR - 70) + column(26, 0.77) + coils(26, 0.77, 11) + discs(26, 0.77, 8) + hit(26, 2) + spray(26, 30, '#ffdc8c', 50) + motes(3, 26, 40, '#d3f4ff') + shake('#3ec6ff')],
];

await render(L, theme, out, 'Beam: Ray &rarr; Lance &rarr; Nova, levels 0-10 (proposal)');
