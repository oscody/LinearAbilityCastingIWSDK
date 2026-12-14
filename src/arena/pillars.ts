/**
 * Pillars (the ring, and Phase 8's cover pillars on the floor), gateposts with
 * their stone arches, and rubble. Positions come from `arenaLayout()`; this
 * file only turns them into geometry.
 *
 * Phase 8 pillar: plinth, base, shaft, collar, capital and a glowing rune
 * band; a broken one stops at a jagged top. Stone is box-UV'd in world space
 * and darkened at the foot (`STONE_AO`).
 */

import { BoxGeometry, CylinderGeometry, Matrix4 } from '@iwsdk/core';
import {
  BLOCKER_HEIGHT,
  COVER,
  GATES,
  LINTEL,
  PILLAR,
  PILLAR_PARTS,
  STONE_AO,
  type ArenaLayout,
  type BoxSpec,
  type PillarSpec,
} from './layout.js';
import { GLOW, glowMaterial, stoneMaterial } from './palette.js';
import { STONE_TILE_METRES } from './textures.js';
import { Batch, type BatchStyle, composeMatrix, makeRandom } from './util.js';

const UNIT_BOX = new BoxGeometry(1, 1, 1);
const STONE: BatchStyle = { uv: 'box', uvMetres: STONE_TILE_METRES, ao: STONE_AO };

/** A cylinder part standing on `y0`, `h` tall. */
function cylinder(top: number, bottom: number, h: number, y0: number, open = false, rows = 1): CylinderGeometry {
  const g = new CylinderGeometry(top, bottom, h, PILLAR.segments, rows, open);
  g.translate(0, y0 + h / 2, 0);
  return g;
}

function addPillar(batch: Batch, p: PillarSpec, scale: number): void {
  const P = PILLAR_PARTS;
  const r = PILLAR.radius * scale;
  const plinth = r * PILLAR.plinthScale;
  // Plinth sits flat; everything above leans from its top.
  batch.put(UNIT_BOX, stoneMaterial, [p.x, PILLAR.plinthHeight / 2, p.z], [0, p.yaw, 0], [plinth, PILLAR.plinthHeight, plinth], STONE);
  const lean = composeMatrix([p.x, PILLAR.plinthHeight, p.z], [p.tiltX, p.yaw, p.tiltZ]);

  batch.add(cylinder(r * P.baseTop, r * P.baseBottom, P.baseHeight, 0), stoneMaterial, lean, STONE);
  const crown = p.broken ? 0 : P.collarHeight + P.capitalHeight;
  const shaftH = Math.max(P.baseHeight, p.height - P.baseHeight - crown);
  const shaft = cylinder(r * P.shaftTop, r, shaftH, P.baseHeight, false, p.broken ? 1 : 2);
  if (p.broken) {
    // Jagged top: drop each top-ring vertex by a seeded amount.
    const rand = makeRandom(Math.round((p.x * 1000) ^ (p.z * 7919)));
    const pos = shaft.getAttribute('position');
    const topY = P.baseHeight + shaftH;
    const drops = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < topY - 1e-4) continue;
      const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`; // same corner, same drop
      if (!drops.has(key)) drops.set(key, rand() * P.jagged);
      pos.setY(i, topY - drops.get(key)!);
    }
    shaft.computeVertexNormals();
  }
  batch.add(shaft, stoneMaterial, lean, STONE);
  if (p.broken) return;

  const top = P.baseHeight + shaftH;
  batch.add(cylinder(r * P.collarRadius, r * P.collarRadius, P.collarHeight, top), stoneMaterial, lean, STONE);
  const cap = new BoxGeometry(r * P.capitalWidth, P.capitalHeight, r * P.capitalWidth);
  cap.translate(0, top + P.collarHeight + P.capitalHeight / 2, 0);
  batch.add(cap, stoneMaterial, lean, STONE);
  const rune = cylinder(r * P.runeRadius, r * P.runeRadius, P.runeHeight, P.baseHeight + shaftH * P.runeAt, true);
  batch.add(rune, glowMaterial, lean, { color: GLOW.rune });
}

/** The arch across a gate, resting on its two posts; `LINTEL.fallenGate` lies broken beside its gate. */
function addLintel(batch: Batch, a: BoxSpec, b: BoxSpec, fallen: boolean): void {
  const span = Math.hypot(b.x - a.x, b.z - a.z) + a.size[0];
  const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
  const mx = (a.x + b.x) / 2;
  const mz = (a.z + b.z) / 2;
  if (!fallen) {
    const top = Math.min(a.size[1], b.size[1]);
    batch.put(UNIT_BOX, stoneMaterial, [mx, top + LINTEL.height / 2, mz], [0, yaw, 0], [span, LINTEL.height, a.size[2]], STONE);
    return;
  }
  // Fallen: two broken halves on the ground just inside the gate.
  const r = Math.hypot(mx, mz);
  const ix = mx - (mx / r) * a.size[2] * 2;
  const iz = mz - (mz / r) * a.size[2] * 2;
  const dx = Math.cos(yaw);
  const dz = -Math.sin(yaw);
  for (const side of [-1, 1]) {
    const piece = span * LINTEL.fallenPieces[side < 0 ? 0 : 1];
    const off = side * span * LINTEL.fallenSpread;
    batch.put(
      UNIT_BOX,
      stoneMaterial,
      [ix + dx * off, LINTEL.height / 2, iz + dz * off],
      [0, yaw + side * LINTEL.fallenTurn, side * LINTEL.fallenRoll],
      [piece, LINTEL.height, a.size[2]],
      STONE,
    );
  }
}

export function addPillars(batch: Batch, layout: ArenaLayout): void {
  for (const p of layout.pillars) addPillar(batch, p, 1);
  for (const p of layout.cover) addPillar(batch, p, COVER.scale);
  for (const g of layout.gateposts) {
    batch.put(UNIT_BOX, stoneMaterial, [g.x, g.size[1] / 2, g.z], [0, g.yaw, 0], g.size, STONE);
  }
  // Gateposts come in pairs, one pair per gate, in `GATES` order.
  for (let i = 0; i < GATES.length; i++) {
    addLintel(batch, layout.gateposts[i * 2], layout.gateposts[i * 2 + 1], i === LINTEL.fallenGate);
  }
  for (const r of layout.rubble) {
    batch.put(UNIT_BOX, stoneMaterial, [r.x, r.size[1] / 2, r.z], [0, r.yaw, 0], r.size, STONE);
  }
}

/**
 * Invisible blockers for the collider: one upright box per pillar (ring and
 * cover) and post, so the locomotor's capsule can't walk through them. Rubble
 * is left out: it is low enough to step over, and catching on it would feel
 * like a bug.
 */
export function pillarBlockers(layout: ArenaLayout): Matrix4[] {
  const out: Matrix4[] = [];
  const blocker = (p: PillarSpec, scale: number) => {
    const plinth = PILLAR.radius * PILLAR.plinthScale * scale;
    const h = Math.min(BLOCKER_HEIGHT, p.height + PILLAR.plinthHeight);
    out.push(composeMatrix([p.x, h / 2, p.z], [0, p.yaw, 0], [plinth, h, plinth]));
  };
  for (const p of layout.pillars) blocker(p, 1);
  for (const p of layout.cover) {
    if (!p.broken) { blocker(p, COVER.scale); continue; }
    // Phase 14 puzzle 2: a broken cover pillar is climbed, so its top must be
    // the shaft, not the wide plinth square: a low box for the plinth and base
    // here, and the shaft itself in `brokenShaftBlockers`.
    const plinth = PILLAR.radius * PILLAR.plinthScale * COVER.scale;
    const h = PILLAR.plinthHeight + PILLAR_PARTS.baseHeight;
    out.push(composeMatrix([p.x, h / 2, p.z], [0, p.yaw, 0], [plinth, h, plinth]));
  }
  for (const g of layout.gateposts) {
    out.push(composeMatrix([g.x, BLOCKER_HEIGHT / 2, g.z], [0, g.yaw, 0], [g.size[0], BLOCKER_HEIGHT, g.size[2]]));
  }
  return out;
}

/** The shaft's walkable top sits this far under its highest jagged point (m). */
export const BROKEN_TOP_SINK = 0.1;

/**
 * Phase 14 puzzle 2: the shaft of each broken cover pillar, for a unit
 * 8-sided cylinder (`CylinderGeometry(1, 1, 1, PILLAR.segments)`, the visible
 * shaft's sides): its top is the ground you stand on up there.
 */
export function brokenShaftBlockers(layout: ArenaLayout): Matrix4[] {
  const out: Matrix4[] = [];
  for (const p of layout.cover) {
    if (!p.broken) continue;
    const r = PILLAR.radius * COVER.scale * PILLAR_PARTS.shaftTop;
    const bottom = PILLAR.plinthHeight;
    const h = brokenTopY(p) - bottom;
    out.push(composeMatrix([p.x, bottom + h / 2, p.z], [0, p.yaw, 0], [r, h, r]));
  }
  return out;
}

/** Height of the ground on top of a broken cover pillar (m). */
export function brokenTopY(p: PillarSpec): number {
  return PILLAR.plinthHeight + p.height - BROKEN_TOP_SINK;
}
