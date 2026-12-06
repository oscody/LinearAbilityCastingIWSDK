/**
 * Phase 8 map makeover: the arena's stone textures, painted by code.
 *
 * Pure functions: a seed in, RGBA bytes (sRGB) out. No DOM, no canvas, no
 * `Math.random`, so the editor and the runtime paint the same pixels
 * (`assets.ts` runs in two realms, VR_BEST_PRACTICES 4.13). Every pattern
 * wraps at the edges, so a texture tiles with no seam.
 *
 * The look is hand-painted stone (the source game's courtyard, rebuilt, not
 * copied): slabs with a light top-left bevel and a dark bottom-right one,
 * mottled faces, cracks, chips, and moss in the joints. Depth is painted in, so
 * the material needs one texture read and no normal map (Plan.md rule 2).
 */

import { makeRandom } from './util.js';

/** One painted texture: `size` x `size` RGBA, rows top to bottom. */
export interface PaintedTexture {
  size: number;
  data: Uint8Array;
}

/** A floor slab or a wall block, in grid cells. Wraps at the tile edge. */
interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Face tone, about 1. */
  tone: number;
  /** Warm (+) or cool (-) tint. */
  warmth: number;
  cracks: number[]; // flat list of segments: x0, y0, x1, y1 in px, block-local
  seed: number;
}

// ---------------------------------------------------------------------------
// Tileable noise
// ---------------------------------------------------------------------------

function hashInt(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise in [0, 1] that repeats every `period` units in x and y. */
function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hashInt(x0, y0, seed);
  const b = hashInt(x1, y0, seed);
  const c = hashInt(x0, y1, seed);
  const d = hashInt(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Tileable fbm: `t` is 0..1 across the tile, `base` lattice cells per tile. */
function tileFbm(tx: number, ty: number, base: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = base;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(tx * period, ty * period, period, seed + o * 101);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------

/** Floor slabs: 1x1, 2x1, 1x2 and 2x2 cells packed on a wrapping grid. */
function packSlabs(cells: number, rand: () => number): Block[] {
  const taken = new Uint8Array(cells * cells);
  const free = (x: number, y: number) => taken[(y % cells) * cells + (x % cells)] === 0;
  const blocks: Block[] = [];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      if (!free(x, y)) continue;
      const roll = rand();
      let w = 1;
      let h = 1;
      if (roll < 0.22 && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1)) [w, h] = [2, 2];
      else if (roll < 0.5 && free(x + 1, y)) w = 2;
      else if (roll < 0.75 && free(x, y + 1)) h = 2;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken[((y + j) % cells) * cells + ((x + i) % cells)] = 1;
      blocks.push(newBlock(x, y, w, h, rand));
    }
  }
  return blocks;
}

/** Wall blocks: courses of bricks 1-3 cells long, each course offset. */
function layCourses(cols: number, rows: number, rand: () => number): Block[] {
  const blocks: Block[] = [];
  for (let y = 0; y < rows; y++) {
    let x = Math.floor(rand() * 3);
    const start = x;
    while (x < start + cols) {
      const left = start + cols - x;
      const w = Math.min(left, 1 + Math.floor(rand() * 3));
      blocks.push(newBlock(x % cols, y, w, 1, rand));
      x += w;
    }
  }
  return blocks;
}

function newBlock(x: number, y: number, w: number, h: number, rand: () => number): Block {
  return { x, y, w, h, tone: 0.86 + rand() * 0.28, warmth: rand() * 2 - 1, cracks: [], seed: Math.floor(rand() * 1e9) };
}

/** A crack: a jagged walk from one edge of the block inward. */
function addCracks(b: Block, cellPx: number, rand: () => number, chance: number): void {
  const W = b.w * cellPx;
  const H = b.h * cellPx;
  let n = 0;
  while (n < 3 && rand() < chance) {
    n++;
    const side = Math.floor(rand() * 4);
    let x = side === 0 ? 0 : side === 1 ? W : rand() * W;
    let y = side === 2 ? 0 : side === 3 ? H : rand() * H;
    let ang = Math.atan2(H / 2 - y, W / 2 - x) + (rand() - 0.5) * 1.2;
    const steps = 3 + Math.floor(rand() * 4);
    const len = Math.min(W, H) * (0.12 + rand() * 0.12);
    for (let s = 0; s < steps; s++) {
      ang += (rand() - 0.5) * 1.1;
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      b.cracks.push(x, y, nx, ny);
      x = nx;
      y = ny;
    }
  }
}

// ---------------------------------------------------------------------------
// Painting
// ---------------------------------------------------------------------------

export interface StonePalette {
  /** Face colour (sRGB 0..255) at tone 1. */
  face: readonly [number, number, number];
  /** Warm tint added at warmth +1. */
  warm: readonly [number, number, number];
  /** Joint colour. */
  joint: readonly [number, number, number];
  /** Moss colour, in joints and on faces. */
  moss: readonly [number, number, number];
  /** How much moss creeps onto faces, 0..1. */
  faceMoss: number;
  /** Joint half-width, px at 1024. */
  gap: number;
  /** Bevel width, px at 1024. */
  bevel: number;
  /** Corner rounding, px at 1024. */
  round: number;
}

/** Floor: cool grey slabs with rusty patches, dark mossy joints. Dark overall, so spells stay brightest. */
export const FLOOR_PALETTE: StonePalette = {
  face: [86, 90, 96],
  warm: [18, 8, -6],
  joint: [20, 24, 20],
  moss: [34, 52, 30],
  faceMoss: 0.12,
  gap: 7,
  bevel: 18,
  round: 14,
};

/** Walls and pillars: warmer, lighter grey-brown blocks with lichen. */
export const STONE_PALETTE: StonePalette = {
  face: [104, 100, 92],
  warm: [12, 8, -4],
  joint: [34, 31, 28],
  moss: [92, 100, 48],
  faceMoss: 0.16,
  gap: 6,
  bevel: 14,
  round: 8,
};

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Distance from p to segment ab. */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/**
 * Paint `blocks` laid on a grid of `cellPx` cells (cellsX x cellsY) into a
 * size x size tile.
 */
function paintBlocks(
  size: number,
  cellW: number,
  cellH: number,
  cellsX: number,
  cellsY: number,
  blocks: Block[],
  pal: StonePalette,
  seed: number,
): PaintedTexture {
  const k = size / 1024;
  const gap = pal.gap * k;
  const bevel = pal.bevel * k;
  const round = pal.round * k;
  // Which block owns each cell.
  const owner = new Int32Array(cellsX * cellsY);
  blocks.forEach((b, i) => {
    for (let j = 0; j < b.h; j++)
      for (let c = 0; c < b.w; c++) owner[((b.y + j) % cellsY) * cellsX + ((b.x + c) % cellsX)] = i;
  });

  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const ty = py / size;
    for (let px = 0; px < size; px++) {
      const tx = px / size;
      const b = blocks[owner[Math.floor(py / cellH) * cellsX + Math.floor(px / cellW)]];
      // Block-local position, with wrap.
      const lx = (((px - b.x * cellW) % size) + size) % size;
      const ly = (((py - b.y * cellH) % size) + size) % size;
      const hw = (b.w * cellW) / 2;
      const hh = (b.h * cellH) / 2;
      // Signed distance to the rounded block (negative inside), edges chipped by noise.
      const qx = Math.abs(lx - hw) - (hw - gap - round);
      const qy = Math.abs(ly - hh) - (hh - gap - round);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const chip = (tileFbm(tx, ty, 24, 3, seed + 7) - 0.5) * 9 * k;
      const d = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - round + chip;
      // Direction to the nearest edge: light comes from the top left.
      let nx = 0;
      let ny = 0;
      if (qx > 0 || qy > 0) {
        const len = Math.hypot(ox, oy) || 1;
        nx = (ox / len) * Math.sign(lx - hw);
        ny = (oy / len) * Math.sign(ly - hh);
      } else if (qx > qy) nx = Math.sign(lx - hw);
      else ny = Math.sign(ly - hh);
      const facing = -(nx + ny) * 0.7071; // +1 = edge faces the light

      const mottle = tileFbm(tx, ty, 6, 4, seed + 1);
      const fine = tileFbm(tx, ty, 48, 2, seed + 2);
      const mossN = tileFbm(tx, ty, 10, 3, seed + 3);
      const rust = smooth(0.55, 0.8, tileFbm(tx, ty, 5, 3, seed + 4 + (b.seed % 97)));

      let r: number;
      let g: number;
      let bl: number;
      if (d > 0) {
        // Joint: dark, mossy, with a soft shadow just outside each block.
        const m = smooth(0.35, 0.75, mossN);
        r = pal.joint[0] + (pal.moss[0] - pal.joint[0]) * m;
        g = pal.joint[1] + (pal.moss[1] - pal.joint[1]) * m;
        bl = pal.joint[2] + (pal.moss[2] - pal.joint[2]) * m;
        const deep = smooth(0, gap * 1.2, d);
        const s = 0.75 + 0.25 * deep;
        r *= s;
        g *= s;
        bl *= s;
      } else {
        const tone = b.tone * (0.82 + 0.36 * mottle) * (0.94 + 0.12 * fine);
        r = pal.face[0] * tone + pal.warm[0] * (b.warmth * 0.5 + rust);
        g = pal.face[1] * tone + pal.warm[1] * (b.warmth * 0.5 + rust);
        bl = pal.face[2] * tone + pal.warm[2] * (b.warmth * 0.5 + rust);
        // Painted bevel: bright on edges facing the light, dark on the others.
        const edge = 1 - smooth(0, bevel, -d); // 1 on the edge, 0 inside
        // Gentle dome: each block a little lighter towards its top-left.
        const dome = (0.5 - lx / (2 * hw) + 0.5 - ly / (2 * hh)) * 0.09;
        const lift = edge * facing * 0.5 + dome;
        r *= 1 + lift;
        g *= 1 + lift;
        bl *= 1 + lift;
        // Thin bright rim right on the lit edge, like a brush highlight.
        const rim = (1 - smooth(0, bevel * 0.35, -d)) * Math.max(0, facing) * 0.25;
        r += 255 * rim * 0.35;
        g += 255 * rim * 0.35;
        bl += 255 * rim * 0.35;
        // Cracks: dark line with a light lip on one side.
        let cd = 1e9;
        for (let i = 0; i < b.cracks.length; i += 4) {
          cd = Math.min(cd, segDist(lx, ly, b.cracks[i], b.cracks[i + 1], b.cracks[i + 2], b.cracks[i + 3]));
        }
        const crack = 1 - smooth(0.6 * k, 2.4 * k, cd);
        const lip = (1 - smooth(2.4 * k, 4.5 * k, cd)) * (1 - crack) * 0.12;
        r = r * (1 - 0.65 * crack) * (1 + lip);
        g = g * (1 - 0.65 * crack) * (1 + lip);
        bl = bl * (1 - 0.65 * crack) * (1 + lip);
        // Moss creeping onto the face near joints.
        const m = smooth(0.62, 0.8, mossN + 0.25 * smooth(-bevel * 2.5, 0, d)) * pal.faceMoss * 3;
        const mm = Math.min(1, m) * (0.6 + 0.4 * fine);
        r += (pal.moss[0] - r) * mm;
        g += (pal.moss[1] - g) * mm;
        bl += (pal.moss[2] - bl) * mm;
      }
      const o = (py * size + px) * 4;
      data[o] = clamp255(r);
      data[o + 1] = clamp255(g);
      data[o + 2] = clamp255(bl);
      data[o + 3] = 255;
    }
  }
  return { size, data };
}

/** Floor tile covering `FLOOR_TILE_METRES`: 8 x 8 cells of 0.5 m, slabs 1-2 cells. */
export const FLOOR_TILE_METRES = 4;

export function paintFloorTexture(seed: number, size = 1024): PaintedTexture {
  const rand = makeRandom(seed);
  const cells = 8;
  const cell = size / cells;
  const blocks = packSlabs(cells, rand);
  for (const b of blocks) addCracks(b, cell, rand, 0.45);
  return paintBlocks(size, cell, cell, cells, cells, blocks, FLOOR_PALETTE, seed);
}

/** Stone tile covering `STONE_TILE_METRES`: 8 courses of 0.25 m, blocks 0.25-0.75 m long. */
export const STONE_TILE_METRES = 2;

export function paintStoneTexture(seed: number, size = 1024): PaintedTexture {
  const rand = makeRandom(seed);
  const cols = 8;
  const rows = 8;
  const blocks = layCourses(cols, rows, rand);
  for (const b of blocks) addCracks(b, size / cols, rand, 0.3);
  return paintBlocks(size, size / cols, size / rows, cols, rows, blocks, STONE_PALETTE, seed);
}
