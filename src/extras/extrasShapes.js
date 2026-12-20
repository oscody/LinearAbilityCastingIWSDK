/**
 * Phase 18: the shapes of the rune tiles and the crystal shards, as plain
 * number arrays (no three.js, node-tested). `ArenaExtrasSystem` wraps them in
 * geometries.
 *
 * A rune tile is flat triangles at y = 0 that face UP (a floor guide whose
 * triangles faced down was invisible from above: Phase 17 review), in the
 * order they should appear as a spent rune fills again: the outer ring round
 * like a clock, the inner ring, the ticks, then the glyph stroke by stroke.
 */
import { RUNE, RUNE_KIND } from './arenaExtras.js';

export const RUNE_LOOK = Object.freeze({
  outerWidth: 0.1,
  inner: 1.72,
  innerWidth: 0.045,
  ticks: 12,
  tickLength: 0.22,
  stroke: 0.1,
  ringSegments: 48,
});

/** Add a flat quad along (x0, z0)-(x1, z1), `width` wide, facing up. */
function stroke(out, x0, z0, x1, z1, width) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * width / 2, nz = (dx / len) * width / 2;
  tri(out, x0 - nx, z0 - nz, x0 + nx, z0 + nz, x1 + nx, z1 + nz);
  tri(out, x0 - nx, z0 - nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz);
}

/** One triangle on the floor, wound so its normal is +Y. */
function tri(out, ax, az, bx, bz, cx, cz) {
  const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
  if (up >= 0) out.push(ax, 0, az, bx, 0, bz, cx, 0, cz);
  else out.push(ax, 0, az, cx, 0, cz, bx, 0, bz);
}

/** A ring as short strokes, from angle `from` clockwise seen from above. */
function ring(out, radius, width, segments, from = 0, sweep = Math.PI * 2) {
  for (let i = 0; i < segments; i++) {
    const a0 = from + (i / segments) * sweep, a1 = from + ((i + 1) / segments) * sweep;
    stroke(out, Math.sin(a0) * radius, -Math.cos(a0) * radius, Math.sin(a1) * radius, -Math.cos(a1) * radius, width);
  }
}

/** Frost: a six-armed snowflake, each arm with two barbs. */
function frostGlyph(out) {
  const w = RUNE_LOOK.stroke, L = 1.32;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, sx = Math.sin(a), sz = -Math.cos(a);
    stroke(out, 0, 0, sx * L, sz * L, w);
    for (const side of [-1, 1]) {
      const b = a + side * (Math.PI / 3.4);
      stroke(out, sx * L * 0.62, sz * L * 0.62, sx * L * 0.62 + Math.sin(b) * 0.42, sz * L * 0.62 - Math.cos(b) * 0.42, w * 0.8);
    }
  }
}

/** Storm: a lightning bolt between two arcs. */
function stormGlyph(out) {
  const w = RUNE_LOOK.stroke;
  const bolt = [[0.28, -1.3], [-0.4, -0.12], [0.36, 0.06], [-0.3, 1.3]];
  for (let i = 0; i + 1 < bolt.length; i++) stroke(out, bolt[i][0], bolt[i][1], bolt[i + 1][0], bolt[i + 1][1], w * 1.25);
  ring(out, 1.12, w * 0.8, 7, Math.PI / 2 - 0.62, 1.24);
  ring(out, 1.12, w * 0.8, 7, -Math.PI / 2 - 0.62, 1.24);
  ring(out, 0.78, w * 0.7, 5, Math.PI / 2 - 0.5, 1.0);
  ring(out, 0.78, w * 0.7, 5, -Math.PI / 2 - 0.5, 1.0);
}

/**
 * @param {number} kind `RUNE_KIND`
 * @returns {Float32Array} xyz per vertex, three vertices a triangle, all facing up
 */
export function runeTilePositions(kind) {
  const out = [];
  ring(out, RUNE.radius - RUNE_LOOK.outerWidth / 2, RUNE_LOOK.outerWidth, RUNE_LOOK.ringSegments);
  ring(out, RUNE_LOOK.inner, RUNE_LOOK.innerWidth, RUNE_LOOK.ringSegments);
  for (let k = 0; k < RUNE_LOOK.ticks; k++) {
    const a = (k / RUNE_LOOK.ticks) * Math.PI * 2, s = Math.sin(a), c = -Math.cos(a);
    const r0 = RUNE_LOOK.inner + 0.08, r1 = r0 + RUNE_LOOK.tickLength;
    stroke(out, s * r0, c * r0, s * r1, c * r1, RUNE_LOOK.innerWidth * 1.4);
  }
  if (kind === RUNE_KIND.storm) stormGlyph(out); else frostGlyph(out);
  return new Float32Array(out);
}

/** Sides of a crystal shard. */
const SIDES = 6;
/** Where the light comes from, for the shade baked into its faces. */
const LIGHT = [0.42, 0.78, 0.46];

/**
 * One crystal shard: a six-sided column, base at y = 0 (radius 0.72), widest
 * at y = 0.7 (radius 1), a point at y = 1. Faces carry a baked shade, darker
 * toward the foot, so an unlit material still reads as cut crystal.
 * @returns {{ positions: Float32Array, colors: Float32Array }}
 */
export function crystalShard() {
  const pos = [], col = [];
  const face = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const lit = 0.5 + 0.5 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    for (const p of [a, b, c]) {
      pos.push(p[0], p[1], p[2]);
      const shade = lit * (0.55 + 0.45 * p[1]);
      col.push(shade, shade, shade);
    }
  };
  for (let k = 0; k < SIDES; k++) {
    const a0 = (k / SIDES) * Math.PI * 2, a1 = ((k + 1) / SIDES) * Math.PI * 2;
    const b0 = [Math.sin(a0) * 0.72, 0, Math.cos(a0) * 0.72], b1 = [Math.sin(a1) * 0.72, 0, Math.cos(a1) * 0.72];
    const m0 = [Math.sin(a0), 0.7, Math.cos(a0)], m1 = [Math.sin(a1), 0.7, Math.cos(a1)];
    const tip = [0, 1, 0];
    face(b0, b1, m1);
    face(b0, m1, m0);
    face(m0, m1, tip);
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col) };
}
