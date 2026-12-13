/**
 * Phase 12 E5 (devlog/Phase_12_Enemies/Plan.md): what you see of the boss's
 * attacks. On the floor: the slam's ring with a disc filling it from the
 * middle (when it reaches the ring, it lands), and the charge's lane with a
 * fill running down it toward you. In the air: the barrage's bolts. Four
 * instanced meshes, drawn only while something is up (count 0 otherwise).
 * No allocation per frame.
 */
import {
  AdditiveBlending, CircleGeometry, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, RingGeometry,
} from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { ATK_BARRAGE, ATK_CHARGE, ATK_SLAM, BOSS, type Bolts, warnTime } from './bossAttacks.js';
import type { ImpPool } from '../imps/ImpPool.js';

const MAX = 4;
const COLOR = '#ff4dd2';
const ANGRY = '#ff3030';
const _o = new Object3D();

export class BossMarks {
  readonly ring: InstancedMesh;
  readonly fill: InstancedMesh;
  readonly lane: InstancedMesh;
  readonly bolts: InstancedMesh;

  constructor(parent: Object3D, maxBolts: number) {
    const ring = new RingGeometry(0.94, 1, 56);
    ring.rotateX(-Math.PI / 2);
    const disc = new CircleGeometry(1, 40);
    disc.rotateX(-Math.PI / 2);
    // A 1 × 1 strip on the floor, from z = 0 to z = 1 (forward), centred in x.
    const lane = new PlaneGeometry(1, 1);
    lane.rotateX(-Math.PI / 2);
    lane.translate(0, 0, 0.5);
    const bolt = new IcosahedronGeometry(0.16, 0);
    const mat = (opacity: number) => new MeshBasicMaterial({
      color: COLOR, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    });
    this.ring = new InstancedMesh(ring, mat(0.95), MAX);
    this.fill = new InstancedMesh(disc, mat(0.28), MAX * 2);
    this.lane = new InstancedMesh(lane, mat(0.3), MAX * 2);
    const boltMat = new MeshBasicMaterial({ color: '#ffb8f0', toneMapped: false });
    this.bolts = new InstancedMesh(bolt, boltMat, maxBolts);
    this.ring.name = 'Boss slam rings';
    this.fill.name = 'Boss slam fills';
    this.lane.name = 'Boss charge lanes';
    this.bolts.name = 'Boss bolts';
    for (const m of [this.ring, this.fill, this.lane, this.bolts]) {
      m.layers.set(LAYER.WORLD);
      m.frustumCulled = false;
      m.count = 0;
      m.renderOrder = 2;
      parent.add(m);
    }
    for (const m of [this.ring, this.fill, this.lane]) (m.material as MeshBasicMaterial).color.set(COLOR);
  }

  /** Angry: the warnings turn red. */
  setAngry(angry: boolean): void {
    const c = angry ? ANGRY : COLOR;
    for (const m of [this.ring, this.fill, this.lane]) (m.material as MeshBasicMaterial).color.set(c);
  }

  update(p: ImpPool, b: Bolts, groundAt: (x: number, z: number) => number, time: number): void {
    let nr = 0, nf = 0, nl = 0;
    for (let i = 0; i < p.max && nr < MAX; i++) {
      const atk = p.atk[i];
      if (!p.alive[i] || !atk) continue;
      const warn = warnTime(p, i, atk);
      const k = Math.min(1, p.atkT[i] / warn);
      if (atk === ATK_SLAM) {
        const x = p.x[i], z = p.z[i], y = groundAt(x, z) + 0.03;
        const r = BOSS.slam.radius;
        _o.rotation.set(0, 0, 0);
        _o.position.set(x, y, z);
        _o.scale.setScalar(r);
        _o.updateMatrix();
        this.ring.setMatrixAt(nr++, _o.matrix);
        // A faint full disc, and the bright one growing to the ring.
        _o.position.y = y - 0.01;
        _o.updateMatrix();
        this.fill.setMatrixAt(nf++, _o.matrix);
        _o.scale.setScalar(Math.max(0.01, r * k));
        _o.position.y = y - 0.005;
        _o.updateMatrix();
        this.fill.setMatrixAt(nf++, _o.matrix);
      } else if (atk === ATK_CHARGE && p.atkT[i] < warn) {
        const x = p.atkX[i], z = p.atkZ[i], y = groundAt(x, z) + 0.03;
        const w = p.radius[i] * 2 + BOSS.charge.hitPad * 2;
        _o.position.set(x, y, z);
        _o.rotation.set(0, Math.atan2(p.atkDX[i], p.atkDZ[i]), 0);
        _o.scale.set(w, 1, p.atkLen[i]);
        _o.updateMatrix();
        this.lane.setMatrixAt(nl++, _o.matrix);
        _o.position.y = y + 0.005;
        _o.scale.set(w, 1, Math.max(0.01, p.atkLen[i] * k));
        _o.updateMatrix();
        this.lane.setMatrixAt(nl++, _o.matrix);
      } else if (atk === ATK_BARRAGE) {
        // Its warning is on the body (it glows); a small ring at its feet too.
        const x = p.x[i], z = p.z[i], y = groundAt(x, z) + 0.03;
        _o.rotation.set(0, 0, 0);
        _o.position.set(x, y, z);
        _o.scale.setScalar(p.radius[i] * (1.9 - 0.6 * k));
        _o.updateMatrix();
        this.ring.setMatrixAt(nr++, _o.matrix);
      }
    }
    let nb = 0;
    if (b.count > 0) {
      const spin = time * 9;
      for (let k = 0; k < b.max; k++) {
        if (!b.alive[k]) continue;
        _o.position.set(b.x[k], groundAt(b.x[k], b.z[k]) + BOSS.barrage.height, b.z[k]);
        _o.rotation.set(spin, spin * 0.7, 0);
        _o.scale.setScalar(1);
        _o.updateMatrix();
        this.bolts.setMatrixAt(nb++, _o.matrix);
      }
    }
    this.ring.count = nr; this.fill.count = nf; this.lane.count = nl; this.bolts.count = nb;
    this.ring.instanceMatrix.needsUpdate = true; this.fill.instanceMatrix.needsUpdate = true;
    this.lane.instanceMatrix.needsUpdate = true; this.bolts.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.ring, this.fill, this.lane, this.bolts]) {
      m.geometry.dispose();
      (m.material as MeshBasicMaterial).dispose();
      m.removeFromParent();
      m.dispose();
    }
  }
}
