/**
 * Arena helpers: seeded random, value noise, and `Batch` (merge by material).
 *
 * `makeRandom`, `noise2`, `fbm` and `Batch` are adapted from
 * felixtrz/chinese-garden `src/garden/util.ts`, used under its MIT licence:
 *
 *   MIT License
 *
 *   Copyright (c) 2026 The Garden of Lingering Clouds authors
 *
 *   Permission is hereby granted, free of charge, to any person obtaining a copy
 *   of this software and associated documentation files (the "Software"), to deal
 *   in the Software without restriction, including without limitation the rights
 *   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 *   copies of the Software, and to permit persons to whom the Software is
 *   furnished to do so, subject to the following conditions:
 *
 *   The above copyright notice and this permission notice shall be included in all
 *   copies or substantial portions of the Software.
 *
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 *   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 *   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 *   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 *   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 *   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 *   SOFTWARE.
 *
 * Changes from the donor: `Batch` concatenates geometry itself instead of using
 * `three/examples` `mergeGeometries`, defaults to *no* shadow casting (the arena
 * casts none, VR_BEST_PRACTICES 1.16), and freezes the built meshes' matrices.
 * `mergeIndexed` is new: the locomotion collider must stay indexed (see there).
 *
 * Everything here is deterministic. `src/assets.ts` is evaluated by both the
 * runtime and the editor, so no `Math.random()` (VR_BEST_PRACTICES 4.13).
 */

import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Material,
  Matrix3,
  Matrix4,
  Mesh,
  Object3D,
  Vector3,
} from '@iwsdk/core';
import type { EulerOrder } from '@iwsdk/core';

/** Deterministic mulberry32 PRNG. Returns numbers in [0, 1). */
export function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform number in [min, max) from a seeded generator. */
export function range(rand: () => number, min: number, max: number): number {
  return min + (max - min) * rand();
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth 2D value noise in [0, 1]. */
export function noise2(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Three octaves of `noise2`, still in [0, 1]. */
export function fbm(x: number, z: number): number {
  return noise2(x, z) * 0.55 + noise2(x * 2.1, z * 2.1) * 0.3 + noise2(x * 4.3, z * 4.3) * 0.15;
}

/**
 * A transform as position / Euler rotation (radians) / scale. With the default
 * 'XYZ' order the X turn happens last, about the world axis; pass 'YXZ' to yaw
 * first and then tip about the object's own X.
 */
export function composeMatrix(
  pos: readonly [number, number, number],
  rot: readonly [number, number, number] = [0, 0, 0],
  scale: readonly [number, number, number] | number = 1,
  order: EulerOrder = 'XYZ',
): Matrix4 {
  const o = new Object3D();
  o.position.set(pos[0], pos[1], pos[2]);
  o.rotation.set(rot[0], rot[1], rot[2], order);
  if (typeof scale === 'number') o.scale.setScalar(scale);
  else o.scale.set(scale[0], scale[1], scale[2]);
  o.updateMatrix();
  return o.matrix;
}

/** Freeze a static object so the renderer stops recomposing its local matrix. */
export function freeze(object: Object3D): void {
  object.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
}

// ---------------------------------------------------------------------------
// Batch: many transformed geometries per material, merged into one mesh each.
// ---------------------------------------------------------------------------

/**
 * How a part is dressed when it joins a batch (Phase 8 makeover).
 * - `uv: 'box'`: world-space box projection, `uvMetres` per texture tile, so
 *   stone blocks are the same size on every face of every part. `'keep'`
 *   (default) keeps the part's own UVs (or zeros).
 * - `ao`: fake contact shadow in the vertex colour, darkest at the floor
 *   (`min`) and fading out `depth` metres up (VR_BEST_PRACTICES 2.7).
 * - `color`: a flat vertex colour (multiplied by `ao` if both are given).
 */
export interface BatchStyle {
  uv?: 'keep' | 'box';
  uvMetres?: number;
  ao?: { depth: number; min: number };
  color?: readonly [number, number, number];
}

/** Non-indexed copy with position, normal and uv only, so every part concatenates. */
function normalizeGeometry(g: BufferGeometry): BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(ng.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') ng.deleteAttribute(name);
  }
  if (!ng.getAttribute('normal')) ng.computeVertexNormals();
  ng.clearGroups();
  return ng;
}

/** World-space box UVs: project each vertex along its normal's main axis. */
export function boxUV(g: BufferGeometry, metres: number): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = pos.getX(i);
      v = pos.getZ(i);
    } else if (ax >= az) {
      u = pos.getZ(i);
      v = pos.getY(i);
    } else {
      u = pos.getX(i);
      v = pos.getY(i);
    }
    uv[i * 2] = u / metres;
    uv[i * 2 + 1] = v / metres;
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
}

/** Vertex colours from a style: flat colour times the floor-contact darkening. */
function styleColors(g: BufferGeometry, style: BatchStyle): void {
  const pos = g.getAttribute('position');
  const c = style.color ?? [1, 1, 1];
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let k = 1;
    if (style.ao) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / style.ao.depth));
      k = style.ao.min + (1 - style.ao.min) * t;
    }
    col[i * 3] = c[0] * k;
    col[i * 3 + 1] = c[1] * k;
    col[i * 3 + 2] = c[2] * k;
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
}

/** Concatenate non-indexed position + normal + uv + color geometries. */
function concatGeometries(parts: BufferGeometry[]): BufferGeometry {
  let count = 0;
  for (const p of parts) count += p.getAttribute('position').count;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const color = new Float32Array(count * 3);
  let offset = 0;
  for (const p of parts) {
    const pos = p.getAttribute('position');
    const nor = p.getAttribute('normal');
    const tex = p.getAttribute('uv');
    const col = p.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      const o = (offset + i) * 3;
      position[o] = pos.getX(i);
      position[o + 1] = pos.getY(i);
      position[o + 2] = pos.getZ(i);
      normal[o] = nor.getX(i);
      normal[o + 1] = nor.getY(i);
      normal[o + 2] = nor.getZ(i);
      if (tex) {
        uv[(offset + i) * 2] = tex.getX(i);
        uv[(offset + i) * 2 + 1] = tex.getY(i);
      }
      color[o] = col.getX(i);
      color[o + 1] = col.getY(i);
      color[o + 2] = col.getZ(i);
    }
    offset += pos.count;
  }
  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(position, 3));
  merged.setAttribute('normal', new BufferAttribute(normal, 3));
  merged.setAttribute('uv', new BufferAttribute(uv, 2));
  merged.setAttribute('color', new BufferAttribute(color, 3));
  return merged;
}

interface BatchEntry {
  material: Material;
  geoms: BufferGeometry[];
}

export class Batch {
  private entries = new Map<Material, BatchEntry>();

  /** Add a copy of `geom`, moved by `matrix`, to `material`'s merged mesh. */
  add(geom: BufferGeometry, material: Material, matrix?: Matrix4, style: BatchStyle = {}): void {
    const g = normalizeGeometry(geom);
    if (matrix) g.applyMatrix4(matrix);
    if (style.uv === 'box') boxUV(g, style.uvMetres ?? 1);
    styleColors(g, style);
    let e = this.entries.get(material);
    if (!e) {
      e = { material, geoms: [] };
      this.entries.set(material, e);
    }
    e.geoms.push(g);
  }

  /** Convenience: position / Euler rotation (radians) / scale. */
  put(
    geom: BufferGeometry,
    material: Material,
    pos: readonly [number, number, number],
    rot: readonly [number, number, number] = [0, 0, 0],
    scale: readonly [number, number, number] | number = 1,
    style: BatchStyle = {},
  ): void {
    this.add(geom, material, composeMatrix(pos, rot, scale), style);
  }

  /** One mesh per material, in insertion order, with frozen matrices. */
  build(name: string): Group {
    const group = new Group();
    group.name = name;
    let i = 0;
    for (const e of this.entries.values()) {
      const merged = concatGeometries(e.geoms);
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new Mesh(merged, e.material);
      mesh.name = `${name}-${i++}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
    }
    freeze(group);
    return group;
  }
}

// ---------------------------------------------------------------------------
// Indexed merge for the locomotion collider.
// ---------------------------------------------------------------------------

/**
 * Merge indexed geometries (position, normal, uv + index) into one indexed
 * geometry, each moved by its matrix.
 *
 * Why not `Batch`: IWSDK 0.5.3's locomotor runs `mergeGeometries()` over every
 * mesh under a `LocomotionEnvironment` node and then reads `.index.array`, so a
 * non-indexed collider (which is what `Batch` makes) has no index and throws.
 * Box, Cylinder and Circle geometries are all indexed with these three attributes.
 */
export function mergeIndexed(parts: ReadonlyArray<{ geometry: BufferGeometry; matrix: Matrix4 }>): BufferGeometry {
  let vertexCount = 0;
  let indexCount = 0;
  for (const { geometry } of parts) {
    if (!geometry.index) throw new Error('mergeIndexed: every part must be indexed');
    vertexCount += geometry.getAttribute('position').count;
    indexCount += geometry.index.count;
  }
  const position = new Float32Array(vertexCount * 3);
  const normal = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const index = new Uint32Array(indexCount);
  const v = new Vector3();
  const normalMatrix = new Matrix3();
  let vOffset = 0;
  let iOffset = 0;
  for (const { geometry, matrix } of parts) {
    const pos = geometry.getAttribute('position');
    const nor = geometry.getAttribute('normal');
    const tex = geometry.getAttribute('uv');
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      const o = (vOffset + i) * 3;
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      position[o] = v.x;
      position[o + 1] = v.y;
      position[o + 2] = v.z;
      v.fromBufferAttribute(nor, i).applyMatrix3(normalMatrix).normalize();
      normal[o] = v.x;
      normal[o + 1] = v.y;
      normal[o + 2] = v.z;
      uv[(vOffset + i) * 2] = tex ? tex.getX(i) : 0;
      uv[(vOffset + i) * 2 + 1] = tex ? tex.getY(i) : 0;
    }
    const src = geometry.index!;
    for (let i = 0; i < src.count; i++) index[iOffset + i] = src.getX(i) + vOffset;
    vOffset += pos.count;
    iOffset += src.count;
  }
  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(position, 3));
  merged.setAttribute('normal', new BufferAttribute(normal, 3));
  merged.setAttribute('uv', new BufferAttribute(uv, 2));
  merged.setIndex(new BufferAttribute(index, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
