import {
  CapsuleGeometry, Color, createSystem, type Entity, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry,
} from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { compassToXZ, GATE_HALF_WIDTH, GATES, groundHeightAt } from '../arena/layout.js';
import { ImpPool } from './ImpPool.js';
import { ImpState } from './ImpState.js';
import { IMPS } from './impSettings.js';

/** `?imps=N` keeps N imps on the field (test hook, Phase 10). */
const WANTED = Math.max(0, Math.min(IMPS.max, Number(new URLSearchParams(location.search).get('imps')) || 0));

const _m = new Object3D();
const _c = new Color();

/**
 * Phase 10 imps (devlog/Phase_10_Imps/Plan.md). The imps are rows in an
 * `ImpPool`, not entities; this system draws all of them with two instanced
 * meshes (bodies, eyes) under one transform entity, so the count costs one
 * loop, not one object each (VR_BEST_PRACTICES rule 3).
 */
export class ImpSystem extends createSystem({}) {
  public pool!: ImpPool;
  private root!: Object3D;
  private bodies!: InstancedMesh;
  private eyes!: InstancedMesh;
  private bodyColor = new Color();
  private state!: Entity;
  private standing = -1;

  init(): void {
    this.pool = new ImpPool(IMPS.max);
    this.root = new Object3D();
    this.root.name = 'Imps';
    this.state = this.world.createTransformEntity(this.root);
    this.state.addComponent(ImpState, { wanted: WANTED });

    // Base on the floor (y = 0), top at `height`.
    const body = new CapsuleGeometry(IMPS.radius, IMPS.height - 2 * IMPS.radius, 4, 10);
    body.translate(0, IMPS.height / 2, 0);
    const bodyMaterial = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0, flatShading: true });
    this.bodies = new InstancedMesh(body, bodyMaterial, IMPS.max);
    this.bodies.name = 'Imp bodies';

    const eye = new SphereGeometry(IMPS.eyeSize, 6, 4);
    const eyeMaterial = new MeshBasicMaterial({ color: IMPS.eyeColor, toneMapped: false });
    this.eyes = new InstancedMesh(eye, eyeMaterial, IMPS.max * 2);
    this.eyes.name = 'Imp eyes';

    this.bodyColor.setRGB(IMPS.bodyColor[0], IMPS.bodyColor[1], IMPS.bodyColor[2]);
    for (const mesh of [this.bodies, this.eyes]) {
      mesh.layers.set(LAYER.WORLD);
      mesh.frustumCulled = false; // instances spread over the whole arena
      mesh.count = 0;
      this.root.add(mesh);
    }
    // Make the colour attribute now, so the shader is the same from the first frame.
    for (let i = 0; i < IMPS.max; i++) this.bodies.setColorAt(i, this.bodyColor);
  }

  /**
   * Test layout (pass I1): `n` imps standing in the four gate mouths, facing
   * the centre, in rows of five.
   */
  debugStand(n: number): void {
    this.pool.clear();
    for (let k = 0; k < Math.min(n, IMPS.max); k++) {
      const gate = GATES[k % GATES.length];
      const slot = (k / GATES.length) | 0;
      const column = (slot % 5) - 2;
      const row = (slot / 5) | 0;
      const [cx, cz] = compassToXZ(gate.angle, IMPS.standRadius + row * 0.9);
      // Sideways across the gate, kept inside its corridor.
      const side = Math.min(GATE_HALF_WIDTH - 0.5, 0.7 * Math.abs(column)) * Math.sign(column);
      const x = cx + Math.cos(gate.angle) * side;
      const z = cz + Math.sin(gate.angle) * side;
      this.pool.spawn(x, z, Math.atan2(-x, -z), IMPS.health);
    }
  }

  update(): void {
    // Pass I1: the test hook stands `wanted` imps in the gates.
    const wanted = this.state.getValue(ImpState, 'wanted') ?? 0;
    if (wanted !== this.standing) {
      this.standing = wanted;
      this.debugStand(wanted);
      this.state.setValue(ImpState, 'spawned', (this.state.getValue(ImpState, 'spawned') ?? 0) + this.pool.count);
    }
    this.draw();
    this.state.setValue(ImpState, 'alive', this.pool.count);
  }

  /** Copy the live imps into the instance buffers, packed from slot 0. */
  private draw(): void {
    const p = this.pool;
    let n = 0;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i]) continue;
      const x = p.x[i], z = p.z[i], h = p.heading[i];
      const y = groundHeightAt(x, z);
      _m.position.set(x, y, z);
      _m.rotation.set(0, h, 0);
      _m.scale.setScalar(1);
      _m.updateMatrix();
      this.bodies.setMatrixAt(n, _m.matrix);
      this.bodies.setColorAt(n, _c.copy(this.bodyColor));

      // Eyes on the front of the head: forward is (sin h, cos h).
      const fx = Math.sin(h), fz = Math.cos(h);
      const ey = y + IMPS.eyeHeight;
      const front = IMPS.radius * 0.92;
      for (let e = 0; e < 2; e++) {
        const s = e === 0 ? -IMPS.eyeGap : IMPS.eyeGap;
        _m.position.set(x + fx * front + fz * s, ey, z + fz * front - fx * s);
        _m.updateMatrix();
        this.eyes.setMatrixAt(n * 2 + e, _m.matrix);
      }
      n++;
    }
    this.bodies.count = n;
    this.eyes.count = n * 2;
    this.bodies.instanceMatrix.needsUpdate = true;
    this.eyes.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
  }
}
