/**
 * Phase 12 E4 (devlog/Phase_12_Enemies/Plan.md): the purple mark on the
 * floor where a stalker will land. While it marks, a ring closes in from
 * twice its size onto the landing circle (`LEAP.hitRadius`), so the ring
 * shrinking is the countdown; a dot marks the centre. Two instanced meshes,
 * shown only while a stalker marks or is in the air. No allocation per frame.
 */
import { AdditiveBlending, CircleGeometry, InstancedMesh, MeshBasicMaterial, Object3D, RingGeometry } from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { LEAP, LEAP_MARK } from './stalkerLeap.js';
import type { ImpPool } from '../imps/ImpPool.js';

const MAX = 8;
const COLOR = '#c04dff';
const _o = new Object3D();

export class LeapMarks {
  readonly ring: InstancedMesh;
  readonly dot: InstancedMesh;

  constructor(parent: Object3D) {
    const ring = new RingGeometry(0.9, 1, 40);
    ring.rotateX(-Math.PI / 2);
    const dot = new CircleGeometry(1, 24);
    dot.rotateX(-Math.PI / 2);
    const mat = () => new MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.85, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    this.ring = new InstancedMesh(ring, mat(), MAX);
    this.dot = new InstancedMesh(dot, mat(), MAX);
    (this.dot.material as MeshBasicMaterial).opacity = 0.3;
    this.ring.name = 'Leap mark rings';
    this.dot.name = 'Leap mark discs';
    for (const m of [this.ring, this.dot]) {
      m.layers.set(LAYER.WORLD);
      m.frustumCulled = false;
      m.count = 0;
      m.renderOrder = 2;
      parent.add(m);
    }
  }

  update(p: ImpPool, groundAt: (x: number, z: number) => number): void {
    let n = 0;
    for (let i = 0; i < p.max && n < MAX; i++) {
      if (!p.alive[i] || !p.leap[i]) continue;
      const x = p.leapX[i], z = p.leapZ[i];
      const y = groundAt(x, z) + 0.02;
      const k = p.leap[i] === LEAP_MARK ? Math.min(1, p.leapT[i] / LEAP.markTime) : 1;
      _o.position.set(x, y, z);
      _o.rotation.set(0, 0, 0);
      _o.scale.setScalar(LEAP.hitRadius * (2 - k));
      _o.updateMatrix();
      this.ring.setMatrixAt(n, _o.matrix);
      _o.scale.setScalar(LEAP.hitRadius * (0.35 + 0.65 * k));
      _o.position.y = y - 0.005;
      _o.updateMatrix();
      this.dot.setMatrixAt(n, _o.matrix);
      n++;
    }
    this.ring.count = n; this.ring.instanceMatrix.needsUpdate = true;
    this.dot.count = n; this.dot.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.ring, this.dot]) {
      m.geometry.dispose();
      (m.material as MeshBasicMaterial).dispose();
      m.removeFromParent();
      m.dispose();
    }
  }
}
