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
const _c = new Color();

/** How far the chunk and the fill sit in front of the back, metres (no z-fighting). */
const LIFT = 0.004;

export class HealthBars {
  readonly back: InstancedMesh;
  readonly chunk: InstancedMesh;
  readonly fill: InstancedMesh;
  private fillColor = new Color(BARS.kinds.imp.color);
  private chunkColor = new Color();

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
    // Colour attributes from the first frame (the shader never changes later).
    this.chunkColor.copy(this.fillColor).lerp(_c.set('#ffffff'), BARS.chunkLighten);
    for (let i = 0; i < max; i++) { this.chunk.setColorAt(i, this.chunkColor); this.fill.setColorAt(i, this.fillColor); }
  }

  /**
   * Place a bar over every hurt imp. `groundAt` gives the floor height;
   * `height` is how tall the body is (the bar floats `BARS.gap` above it).
   */
  update(p: ImpPool, head: Vector3, groundAt: (x: number, z: number) => number, height: number): void {
    const k = BARS.kinds.imp;
    const W = BARS.width * k.scale, H = BARS.height * Math.sqrt(k.scale);
    let n = 0;
    for (let i = 0; i < p.max; i++) {
      if (!barShown(p, i)) continue;
      const x = p.x[i], z = p.z[i];
      const y = groundAt(x, z) + height + BARS.gap;
      const yaw = Math.atan2(head.x - x, head.z - z);
      const fill = barFill(p, i), trail = Math.max(fill, p.trail[i]);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      // The bar's left end: half its width to the left of centre, as seen from you.
      const lx = x - cos * W / 2, lz = z + sin * W / 2;
      this.put(this.back, n, lx, y, lz, yaw, W, H, 0, sin, cos);
      this.put(this.chunk, n, lx, y, lz, yaw, W * trail, H, LIFT, sin, cos);
      this.put(this.fill, n, lx, y, lz, yaw, W * fill, H, LIFT * 2, sin, cos);
      n++;
    }
    for (const m of [this.back, this.chunk, this.fill]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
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
