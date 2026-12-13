/**
 * Phase 12 E1 (devlog/Phase_12_Enemies/Plan.md): draws the bigger kinds
 * (stalker, bruiser, boss) that live in the imp pool. Per kind, two
 * instanced meshes: the body (lit, its colour tinted by hits and spells)
 * and the glow (unlit). Six draw calls for all of them; none while a kind
 * has nobody on the field. No allocation per frame.
 */
import { Color, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, type Matrix4 } from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { makeEnemyBody, type EnemyKind } from './enemyBodies.js';
import { KIND } from './enemyKinds.js';
import { IMPS } from '../imps/impSettings.js';

/** At most this many of one kind drawn at once: the whole pool, so none is
 *  ever invisible (review 2026-12-12: with 8, from about wave 18 the 9th
 *  bruiser walked and hit you with no body). Only `n` are drawn. */
export const PER_KIND = IMPS.max;

interface KindDraw { body: InstancedMesh; glow: InstancedMesh; base: Color; glowColor: Color; n: number }

export class KindMeshes {
  /** By kind number (imp = 0 is drawn by ImpSystem itself). */
  private kinds: (KindDraw | null)[] = [null, null, null, null];

  constructor(parent: Object3D) {
    const names: EnemyKind[] = ['stalker', 'bruiser', 'boss'];
    for (const name of names) {
      const b = makeEnemyBody(name);
      const body = new InstancedMesh(b.body,
        new MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, metalness: 0, flatShading: true }), PER_KIND);
      const glow = new InstancedMesh(b.glow, new MeshBasicMaterial({ color: b.glowColor, toneMapped: false }), PER_KIND);
      const base = new Color(b.bodyColor);
      body.name = `${name} bodies`;
      glow.name = `${name} glows`;
      for (const m of [body, glow]) {
        m.layers.set(LAYER.WORLD);
        m.frustumCulled = false;
        m.count = 0;
        parent.add(m);
      }
      for (let i = 0; i < PER_KIND; i++) body.setColorAt(i, base);
      this.kinds[KIND[name]] = { body, glow, base, glowColor: new Color(b.glowColor), n: 0 };
    }
  }

  /** The kind's body colour, for tinting. */
  base(kind: number): Color { return this.kinds[kind]!.base; }

  /** The kind's glow colour (a wind-up heats the body toward it). */
  glow(kind: number): Color { return this.kinds[kind]!.glowColor; }

  begin(): void { for (const k of this.kinds) if (k) k.n = 0; }

  /** Add one of `kind` this frame. False when that kind's meshes are full. */
  add(kind: number, matrix: Matrix4, color: Color): boolean {
    const k = this.kinds[kind];
    if (!k || k.n >= PER_KIND) return false;
    k.body.setMatrixAt(k.n, matrix);
    k.body.setColorAt(k.n, color);
    k.glow.setMatrixAt(k.n, matrix);
    k.n++;
    return true;
  }

  end(): void {
    for (const k of this.kinds) {
      if (!k) continue;
      k.body.count = k.glow.count = k.n;
      k.body.instanceMatrix.needsUpdate = true;
      k.glow.instanceMatrix.needsUpdate = true;
      if (k.body.instanceColor) k.body.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const k of this.kinds) {
      if (!k) continue;
      for (const m of [k.body, k.glow]) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
        m.removeFromParent();
        m.dispose();
      }
    }
  }
}
