/**
 * Phase 12 E1b (devlog/Phase_12_Enemies/Plan.md): draws a health bar over
 * every hurt enemy (rules in `barRules.js`). Three instanced meshes (the
 * dark back, the lighter trailing chunk, the fill), so every bar on the
 * field costs three draw calls. Each bar turns to face your head (yaw only,
 * so it stays upright). No allocation per frame.
 */
import { Color, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, type Vector3 } from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { BARS, barFill, barShown } from './barRules.js';
import type { ImpPool } from './ImpPool.js';

const _o = new Object3D();

/** How far the chunk and the fill sit in front of the back, metres (no z-fighting). */
const LIFT = 0.004;

export class HealthBars {
  readonly back: InstancedMesh;
  readonly chunk: InstancedMesh;
  readonly fill: InstancedMesh;
  /** By kind number: fill and chunk colours, and the bar's scale. */
  private fills: Color[] = [];
  private chunks: Color[] = [];
  private scales: number[] = [];

  constructor(parent: Object3D, max: number) {
    // A 1 × 1 plane facing +Z, left edge at x = 0, so scaling x grows it rightward.
    const plane = new PlaneGeometry(1, 1);
    plane.translate(0.5, 0, 0);
    const make = (name: string, color: string | null) => {
      const m = new InstancedMesh(plane, new MeshBasicMaterial({ color: color ?? '#ffffff', toneMapped: false }), max);
      m.name = name;
      m.layers.set(LAYER.WORLD);
      m.frustumCulled = false;
      m.count = 0;
      parent.add(m);
      return m;
    };
    this.back = make('Health bar backs', BARS.backColor);
    this.chunk = make('Health bar chunks', null);
    this.fill = make('Health bar fills', null);
    const white = new Color('#ffffff');
    for (const k of [BARS.kinds.imp, BARS.kinds.stalker, BARS.kinds.bruiser, BARS.kinds.boss]) { // KIND order
      const f = new Color(k.color);
      this.fills.push(f);
      this.chunks.push(f.clone().lerp(white, BARS.chunkLighten));
      this.scales.push(k.scale);
    }
    // Colour attributes from the first frame (the shader never changes later).
    for (let i = 0; i < max; i++) { this.chunk.setColorAt(i, this.chunks[0]); this.fill.setColorAt(i, this.fills[0]); }
  }

  /**
   * Place a bar over every hurt enemy, `BARS.gap` above its head, sized
   * and coloured by its kind. `groundAt` gives the floor height.
   */
  update(p: ImpPool, head: Vector3, groundAt: (x: number, z: number) => number): void {
    let n = 0;
    for (let i = 0; i < p.max; i++) {
      if (!barShown(p, i)) continue;
      const kind = p.kind[i] < this.scales.length ? p.kind[i] : 0;
      const sc = this.scales[kind];
      const W = BARS.width * sc, H = BARS.height * Math.sqrt(sc);
      const x = p.x[i], z = p.z[i];
      const y = groundAt(x, z) + p.lift[i] + p.height[i] + BARS.gap * Math.sqrt(sc);
      const yaw = Math.atan2(head.x - x, head.z - z);
      const fill = barFill(p, i), trail = Math.max(fill, p.trail[i]);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      // The bar's left end: half its width to the left of centre, as seen from you.
      const lx = x - cos * W / 2, lz = z + sin * W / 2;
      this.put(this.back, n, lx, y, lz, yaw, W, H, 0, sin, cos);
      this.put(this.chunk, n, lx, y, lz, yaw, W * trail, H, LIFT, sin, cos);
      this.put(this.fill, n, lx, y, lz, yaw, W * fill, H, LIFT * 2, sin, cos);
      this.chunk.setColorAt(n, this.chunks[kind]);
      this.fill.setColorAt(n, this.fills[kind]);
      n++;
    }
    // No array per frame (review 2026-12-12).
    this.back.count = n; this.back.instanceMatrix.needsUpdate = true;
    this.chunk.count = n; this.chunk.instanceMatrix.needsUpdate = true;
    this.fill.count = n; this.fill.instanceMatrix.needsUpdate = true;
    if (this.chunk.instanceColor) this.chunk.instanceColor.needsUpdate = true;
    if (this.fill.instanceColor) this.fill.instanceColor.needsUpdate = true;
  }

  /** One layer of one bar: left end at (lx, y, lz), `lift` toward you. */
  private put(m: InstancedMesh, n: number, lx: number, y: number, lz: number, yaw: number,
    w: number, h: number, lift: number, sin: number, cos: number): void {
    _o.position.set(lx + sin * lift, y, lz + cos * lift);
    _o.rotation.set(0, yaw, 0);
    _o.scale.set(Math.max(0.0001, w), h, 1);
    _o.updateMatrix();
    m.setMatrixAt(n, _o.matrix);
  }

  dispose(): void {
    this.back.geometry.dispose();
    for (const m of [this.back, this.chunk, this.fill]) { (m.material as MeshBasicMaterial).dispose(); m.removeFromParent(); m.dispose(); }
  }
}
