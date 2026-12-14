/**
 * The floor: a flat paved disc at y = 0 (the aim plane) out to the courtyard
 * wall, plus the darker ground ring from there out to the back of the cliffs.
 *
 * Phase 8: the paving carries the painted flagstone texture (`textures.ts`),
 * with world-space UVs (one tile = `FLOOR_TILE_METRES`), and large soft light
 * and dark patches in its vertex colours so the tile doesn't read as a grid
 * from far away. Still one texture read per pixel (Plan rule 2).
 */

import { BufferAttribute, BufferGeometry, Matrix4, Mesh, RingGeometry } from '@iwsdk/core';
import { BRAZIER, compassToXZ, FLOOR_RADIUS, FLOOR_SEGMENTS, GROUND_RADIUS, PAVED_RADIUS, PAVING } from './layout.js';
import { darkMaterial, floorMaterial } from './palette.js';
import { FLOOR_TILE_METRES } from './textures.js';
import { Batch, noise2 } from './util.js';


/** Circle and Ring lie in XY facing +Z; this turns them to face +Y (VR_BEST_PRACTICES 5.3). */
const FACE_UP = new Matrix4().makeRotationX(-Math.PI / 2);

/** Brightness of the paving at (x, z): soft patches, a darker band near the wall. */
export function pavingShade(x: number, z: number): number {
  // Offsets only decorrelate the two noise layers.
  const big = noise2(x / PAVING.patchSize + 0.31, z / PAVING.patchSize + 0.17);
  const small = noise2(x / PAVING.detailSize + 0.92, z / PAVING.detailSize + 0.44);
  const n = big * 0.65 + small * 0.35;
  const r = Math.hypot(x, z);
  const beyondFight = r > FLOOR_RADIUS ? PAVING.beyondFight : 1;
  const nearWall = PAVING.wallDark + (1 - PAVING.wallDark) * Math.min(1, (PAVED_RADIUS - r) / PAVING.wallBand);
  return (PAVING.base + PAVING.spread * n) * beyondFight * nearWall;
}

const BRAZIER_XZ = BRAZIER.angles.map((deg) => compassToXZ((deg * Math.PI) / 180, BRAZIER.radius));
const _rgb: [number, number, number] = [0, 0, 0];

/**
 * Phase 15 round 4: the paving's colour at (x, z): `pavingShade`, then worn
 * gate lanes, moss near the wall and scorch round the braziers.
 */
export function pavingColor(x: number, z: number): [number, number, number] {
  let k = pavingShade(x, z);
  const r = Math.hypot(x, z);
  // Worn lanes: the gates sit on the axes, so the lane is near x = 0 or z = 0.
  const lane = Math.min(Math.abs(x), Math.abs(z));
  const wobble = (noise2(x * 0.35 + 3.1, z * 0.35 + 7.7) - 0.5) * 1.2;
  const inLane = Math.max(0, 1 - Math.max(0, lane + wobble - PAVING.laneHalfWidth * 0.5) / (PAVING.laneHalfWidth * 0.5));
  const along = Math.min(1, Math.max(0, (r - PAVING.laneFrom) / PAVING.laneFadeIn));
  k *= 1 + PAVING.laneLift * inLane * along * (0.6 + 0.4 * noise2(x * 1.3, z * 1.3));
  // Scorch: darkest just outside the bowl, fading by `scorchRadius`.
  for (const [bx, bz] of BRAZIER_XZ) {
    const d = Math.hypot(x - bx, z - bz);
    if (d < PAVING.scorchRadius) k *= 1 - (1 - PAVING.scorchDark) * (1 - d / PAVING.scorchRadius) ** PAVING.scorchFalloff;
  }
  // Moss: patches within `mossBand` of the wall.
  const nearWall = Math.max(0, 1 - (PAVED_RADIUS - r) / PAVING.mossBand);
  const moss = nearWall * Math.max(0, noise2(x * 0.22 + 11.3, z * 0.22 + 5.9) * 1.6 - 0.45);
  const m = Math.min(1, moss);
  _rgb[0] = k * (1 + (PAVING.mossTint[0] - 1) * m);
  _rgb[1] = k * (1 + (PAVING.mossTint[1] - 1) * m);
  _rgb[2] = k * 0.97 * (1 + (PAVING.mossTint[2] - 1) * m);
  return _rgb;
}

/** The paved floor, its own mesh (textured, vertex-coloured). */
export function buildFloor(): Mesh {
  const geometry: BufferGeometry = new RingGeometry(0, PAVED_RADIUS, PAVING.segments, PAVING.rings);
  geometry.applyMatrix4(FACE_UP);
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  // Same layout as position: one RGB triple per vertex.
  const color = new BufferAttribute(new Float32Array(pos.array.length), pos.itemSize);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / FLOOR_TILE_METRES, z / FLOOR_TILE_METRES);
    const [r, g, b] = pavingColor(x, z);
    color.setXYZ(i, r, g, b);
  }
  geometry.setAttribute('color', color);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const floor = new Mesh(geometry, floorMaterial);
  floor.name = 'Arena floor';
  return floor;
}

/** The ground between the fighting floor and the back of the cliffs. */
export function addOuterGround(batch: Batch): void {
  const ring = new RingGeometry(PAVED_RADIUS, GROUND_RADIUS, FLOOR_SEGMENTS, 1);
  batch.add(ring, darkMaterial, FACE_UP);
}
