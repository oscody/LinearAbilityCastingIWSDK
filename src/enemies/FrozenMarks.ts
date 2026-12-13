/**
 * Ice 10× items 2 and 5 (devlog/Phase_13_StartScreens/Ice10x.md): what a
 * frozen enemy looks like.
 *  - A shell of ice round its body, sized to its kind. In the last
 *    `CRACK` s before it thaws the shell flickers and shrinks: it's breaking.
 *  - A ring on the floor that shrinks from its full size to nothing as the
 *    freeze runs out (`freeze / freezeMax`), so you can time a shatter.
 * Two instanced meshes, hidden while nobody is frozen (no draw calls then).
 * No allocation per frame.
 */
import { AdditiveBlending, Color, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D, RingGeometry } from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { KINDS } from './enemyKinds.js';
import type { ImpPool } from '../imps/ImpPool.js';

/** Seconds before the thaw that the shell starts to crack. */
export const CRACK = 0.6;
const SHELL = '#9fe8ff';
const RING = '#57f0ff';
const _o = new Object3D();
const _c = new Color();
const _shell = new Color(SHELL);
const _ring = new Color(RING);

export class FrozenMarks {
  readonly shell: InstancedMesh;
  readonly ring: InstancedMesh;
  /** Frames left drawing one invisible shell and ring, so their shaders build when VR starts, not at the first freeze. */
  warm = 0;

  constructor(parent: Object3D, max: number) {
    const shell = new IcosahedronGeometry(1, 1);
    const ring = new RingGeometry(0.86, 1, 40);
    ring.rotateX(-Math.PI / 2);
    const mat = (opacity: number) => new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    this.shell = new InstancedMesh(shell, mat(0.42), max);
    this.ring = new InstancedMesh(ring, mat(0.9), max);
    this.shell.name = 'Frozen shells';
    this.ring.name = 'Thaw rings';
    for (const m of [this.shell, this.ring]) {
      m.layers.set(LAYER.WORLD);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.renderOrder = 2;
      for (let i = 0; i < max; i++) m.setColorAt(i, _c.set(0xffffff));
      parent.add(m);
    }
  }

  update(p: ImpPool, groundAt: (x: number, z: number) => number, time: number): void {
    let n = 0;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i] || p.dying[i] > 0 || !(p.freeze[i] > 0)) continue;
      const def = KINDS[p.kind[i]];
      const left = p.freeze[i];
      const k = p.freezeMax[i] > 0 ? Math.min(1, left / p.freezeMax[i]) : 1;
      const x = p.x[i], z = p.z[i];
      const y = groundAt(x, z) + p.lift[i];
      const r = def.radius, h = def.height;
      // Shell: an ice blob over the body; cracking, it flickers and shrinks.
      const crack = left < CRACK ? 1 - left / CRACK : 0;
      const flick = crack > 0 ? 0.55 + 0.45 * Math.abs(Math.sin(time * 38 + i)) : 1;
      _o.position.set(x, y + h * 0.5, z);
      _o.rotation.set(0, i * 1.7, 0);
      _o.scale.set(r * 1.45 * (1 - 0.12 * crack), h * 0.62 * (1 - 0.12 * crack), r * 1.45 * (1 - 0.12 * crack));
      _o.updateMatrix();
      this.shell.setMatrixAt(n, _o.matrix);
      this.shell.setColorAt(n, _c.copy(_shell).multiplyScalar(flick));
      // Ring: full while freshly frozen, shrinking to the body as it thaws.
      _o.position.set(x, groundAt(x, z) + 0.025, z);
      _o.rotation.set(0, 0, 0);
      _o.scale.setScalar(r * (1.1 + 1.4 * k));
      _o.updateMatrix();
      this.ring.setMatrixAt(n, _o.matrix);
      this.ring.setColorAt(n, _c.copy(_ring).multiplyScalar(crack > 0 ? flick : 1));
      n++;
    }
    if (n === 0 && this.warm > 0) {
      this.warm--;
      _o.position.set(0, -50, 0); _o.scale.setScalar(0.001); _o.updateMatrix();
      this.shell.setMatrixAt(0, _o.matrix); this.ring.setMatrixAt(0, _o.matrix);
      n = 1;
    }
    for (const m of [this.shell, this.ring]) {
      m.count = n;
      m.visible = n > 0;
      if (n > 0) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const m of [this.shell, this.ring]) {
      m.geometry.dispose();
      (m.material as MeshBasicMaterial).dispose();
      m.removeFromParent();
      m.dispose();
    }
  }
}
