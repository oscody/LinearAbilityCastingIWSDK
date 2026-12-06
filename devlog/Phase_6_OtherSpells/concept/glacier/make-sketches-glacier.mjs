// Glacier ladder: grows through forms like ice and thunder v2 (Rime -> Wall -> Crown).
// Proposal only (Phase 9, pass K, 2026-12-06). Level 10 is the ported Glacial Crown.
// Circle-aimed: the blades erupt round a circle on the floor (seen edge-on here).
// Run: node devlog/Phase_6_OtherSpells/concept/glacier/make-sketches-glacier.mjs
import { FLOOR, PX, X0, m, rnd, rr, reseed, form, light, puffs, motes, floorPatch, floorRing, label, render } from '../sketch-lib.mjs';

reseed(71);
const out = new URL('./', import.meta.url).pathname;
const theme = { titleColor: '#c8f6ff', glows: { ice: '#57f0ff', cold: '#8f9bff' } };
const ry = (R) => Math.max(3, R * 4);

// The frost sheet under the circle.
const frost = (at, R, k = 1) => floorPatch(at, R * k, '#cfefff', 0.35) + floorRing(at, R * 0.94, '#ffffff', 1.5, 0.7) +
  Array.from({ length: Math.round(R * 5) }, () => { const x = m(at + rr(-R, R) * k * 0.9); return `<path d="M${x.toFixed(1)},${FLOOR + 3} l${rr(-6, 6).toFixed(1)},${rr(-2, 2).toFixed(1)} l${rr(-6, 6).toFixed(1)},${rr(-2, 2).toFixed(1)}" stroke="#ffffff" stroke-width="0.8" fill="none" opacity="0.7"/>`; }).join('');
// The frost front racing from your feet to the circle (the "streak").
const frostPath = (at, R) => `<rect x="${X0 + 14}" y="${FLOOR - 1}" width="${m(at - R) - X0 - 14}" height="6" fill="#cfefff" opacity="0.35" filter="url(#soft)"/>` +
  Array.from({ length: Math.round(at * 1.5) }, () => { const x = rr(X0 + 14, m(at - R)); return `<path d="M${x.toFixed(1)},${FLOOR + 2} l${rr(2, 6).toFixed(1)},${rr(-4, -1).toFixed(1)} l${rr(2, 5).toFixed(1)},${rr(1, 4).toFixed(1)}" stroke="#ffffff" stroke-width="0.9" fill="none" opacity="0.75"/>`; }).join('');
// One ice blade standing at angle `a` on the circle, `h` metres tall, leaning out by `lean`.
function blade(at, R, a, h, lean, w, o = 1, tip = false) {
  const bx = m(at) + Math.cos(a) * R * PX, by = FLOOR + 2 + Math.sin(a) * ry(R);
  const tx = bx + Math.cos(a) * lean * PX, ty = by - h * PX, hw = w * PX * 0.5;
  const back = Math.sin(a) < 0, op = (back ? 0.45 : 0.75) * o;
  return `<polygon points="${(bx - hw).toFixed(1)},${by.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)} ${(bx + hw).toFixed(1)},${by.toFixed(1)}" fill="${back ? '#2a7ea0' : '#57f0ff'}" opacity="${op}" stroke="#ffffff" stroke-width="${back ? 0.6 : 1.2}" stroke-opacity="${o}"/>` +
    `<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#a8f4ff" stroke-width="1" opacity="${0.7 * o}"/>` +
    (tip ? `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="5" fill="url(#ice)"/><circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="1.8" fill="#ffffff"/>` : '');
}
// A ring of `n` blades, back ones first. `rise(a)` scales each height (the wave).
function crown(at, R, n, h, lean, w, o = {}) {
  const list = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2 + rr(-0.08, 0.08)).sort((p, q) => Math.sin(p) - Math.sin(q));
  return list.map((a) => blade(at, R * rr(0.9, 1.02), a, h * rr(0.6, 1.05) * (o.rise ? o.rise(a) : 1), lean * rr(0.6, 1.2), w * rr(0.7, 1.2), 1, o.tips && rnd() < 0.5)).join('');
}
// The skirt: broken shards banked against the foot of the wall, inside and out.
const skirt = (at, R, n) => Array.from({ length: n }, () => { const a = rr(0, Math.PI * 2), r = R * rr(0.74, 1.16); return blade(at, r, a, rr(0.25, 0.6), rr(-0.3, 0.3), rr(0.15, 0.3), 0.9); }).join('');
// Snow drifting down inside.
const snow = (at, R, n) => Array.from({ length: n }, () => `<circle cx="${m(at + rr(-R, R)).toFixed(1)}" cy="${(FLOOR - rr(10, 170)).toFixed(1)}" r="${rr(0.8, 1.8).toFixed(1)}" fill="#ffffff" opacity="${rr(0.4, 0.9).toFixed(2)}"/>`).join('');
// The shatter: plates breaking off the blades and falling.
const shatter = (at, R, n) => Array.from({ length: n }, () => { const x = m(at + rr(-R, R) * 1.05), y = FLOOR - rr(10, 120), s = rr(3, 7); return `<polygon points="${x},${y - s} ${x + s * 0.7},${y} ${x},${y + s * 0.5} ${x - s * 0.6},${y}" fill="#a8f4ff" stroke="#ffffff" stroke-width="0.6" opacity="0.85"/><line x1="${x}" y1="${y + 3}" x2="${x}" y2="${y + 12}" stroke="#a8f4ff" stroke-width="0.8" opacity="0.4"/>`; }).join('');
const radiusNote = (at, R) => `<text x="${m(at)}" y="${FLOOR + 58}" fill="#7fa8bf" font-size="11" text-anchor="middle">circle ${R} m</text>`;

function glacier(at, R, o) {
  let s = light('ice', at, R * 1.1, o.glow ?? 0.3, FLOOR - 50) + light('cold', at, R * 1.6, (o.glow ?? 0.3) * 0.6, FLOOR - 60);
  s += frost(at, R, o.spread ?? 1);
  if (o.path) s += frostPath(at, R);
  if (o.mist) s += puffs('mist', at - R * 1.2, at + R * 1.2, o.mist, 30, 1.2);
  if (o.blades) s += crown(at, R, o.blades, o.h, o.lean ?? 0, o.w ?? 0.35, o);
  if (o.skirt) s += skirt(at, R, o.skirt);
  if (o.snow) s += snow(at, R * 0.8, o.snow);
  if (o.shatter) s += shatter(at, R, o.shatter) + label(m(at), FLOOR - (o.h + 0.6) * PX, 'shatters, sinks');
  if (o.motes) s += motes(at - R, at + R, o.motes, '#a8f4ff');
  return s + radiusNote(at, R);
}
// The wave at level 4: the near side (toward you) is up, the far side still rising.
const wave = (a) => (Math.cos(a) < 0 ? 1 : 1 - Math.cos(a) * 0.85);

const RIME = form('RIME'), WALL = form('WALL', true), CROWN = form('CROWN', true), CROWN_ = form('CROWN');
const L = [
  [0, RIME + 'Frost ring', 'A ring of frost forms on the floor where you aim.', 8,
    glacier(7, 2, { glow: 0.2 })],
  [1, RIME + 'Frost path', 'Frost races from your feet along the floor to the ring.', 9,
    glacier(7.5, 2.4, { glow: 0.25, path: true })],
  [2, RIME + 'Thorns', 'Short thorns of ice push up on part of the ring.', 10,
    glacier(8, 2.8, { glow: 0.3, path: true, blades: 7, h: 0.5, w: 0.25 })],
  [3, RIME + 'Thorn ring', 'The whole ring bristles with thorns.', 11,
    glacier(8.5, 3, { glow: 0.35, path: true, blades: 16, h: 0.7, w: 0.28 })],
  [4, WALL + 'Ice wall', 'Tall blades leaning out: the wall rises as a wave, nearest side first.', 12,
    glacier(9, 3.3, { glow: 0.45, path: true, blades: 20, h: 2.2, lean: 0.5, w: 0.4, rise: wave }) + label(m(10.5), FLOOR - 95, 'still rising →')],
  [5, CROWN + 'Crown', 'The full crown: the wall closes, broken ice banked against its foot.', 13,
    glacier(9.5, 3.6, { glow: 0.55, path: true, blades: 24, h: 2.6, lean: 0.6, w: 0.42, skirt: 14 })],
  [6, CROWN_ + 'Light', 'Light runs up the blades; the tips burn white.', 14,
    glacier(10, 3.8, { glow: 0.65, path: true, blades: 26, h: 2.9, lean: 0.65, w: 0.44, skirt: 16, tips: true })],
  [7, CROWN_ + 'Cold air', 'Cold mist spills off the rim; snow falls inside.', 15,
    glacier(10.5, 4, { glow: 0.7, path: true, mist: 10, blades: 28, h: 3.1, lean: 0.7, w: 0.45, skirt: 18, tips: true, snow: 26 })],
  [8, CROWN_ + 'Shatter', 'When it ends the blades break plate by plate and sink.', 16,
    glacier(11, 4.2, { glow: 0.75, path: true, mist: 10, blades: 28, h: 3.2, lean: 0.75, w: 0.46, skirt: 18, tips: true, snow: 26, shatter: 26 })],
  [9, CROWN_ + 'Glacier', 'Bigger: taller blades, frost spreading far past the ring, glitter in the air.', 17,
    glacier(11.5, 4.4, { glow: 0.85, spread: 1.4, path: true, mist: 12, blades: 32, h: 3.5, lean: 0.8, w: 0.48, skirt: 22, tips: true, snow: 30, shatter: 28, motes: 24 })],
  [10, CROWN_ + 'Glacial Crown', 'Everything, as the source has it: a 4.6 m circle, out to 18 m.', 18,
    glacier(12, 4.6, { glow: 1, spread: 1.5, path: true, mist: 14, blades: 36, h: 3.8, lean: 0.85, w: 0.5, skirt: 26, tips: true, snow: 34, shatter: 30, motes: 30 })],
];

await render(L, theme, out, 'Glacier: Rime &rarr; Wall &rarr; Crown, levels 0-10 (proposal)');
