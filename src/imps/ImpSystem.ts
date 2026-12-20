import {
  CapsuleGeometry, Color, createSystem, type Entity, InstancedMesh, LocomotionSystem, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  SphereGeometry, Vector3,
} from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { arenaLayout, BRAZIER, compassToXZ, floorHeightAt, GATE_HALF_WIDTH, GATES } from '../arena/layout.js';
import { blockMove } from './impBlock.js';
import { buildObstacles, stepImps } from './impWalk.js';
import { DEATH_TIME, FLASH_TIME } from './impHits.js';
import { impField } from './impField.js';
import { frostField } from './frostField.js';
import { HealthBars } from './HealthBars.js';
import { damageNumbers } from './damageNumbers.js';
import { DamageText } from './DamageText.js';
import { KindMeshes } from '../enemies/KindMeshes.js';
import { KIND, KINDS } from '../enemies/enemyKinds.js';
import { stepBars } from './barRules.js';
import { stepLeaps, LEAP, LEAP_MARK } from '../enemies/stalkerLeap.js';
import { LeapMarks } from '../enemies/LeapMarks.js';
import { ATK_CHARGE, isAngry, stepBoss, warnTime } from '../enemies/bossAttacks.js';
import { BossMarks } from '../enemies/BossMarks.js';
import { FrozenMarks } from '../enemies/FrozenMarks.js';
import { ImpPool } from './ImpPool.js';
import { ImpState } from './ImpState.js';
import { IMPS } from './impSettings.js';

/** `?imps=N` keeps N imps on the field (test hook, Phase 10; turns the Phase 11 waves off). */
export const WANTED = Math.max(0, Math.min(IMPS.max, Number(new URLSearchParams(location.search).get('imps')) || 0));

/** Score for killing a kind (the damage numbers show it on the killing hit). */
const pointsOf = (kind: number): number => KINDS[kind]?.points ?? 0;

const _m = new Object3D();
const _c = new Color();
const _head = new Vector3();
const _slideHead = new Vector3();
const _move = new Float32Array(2);
// Tints (linear RGB): slowed, rooted, hit flash, death pop.
const SLOW = new Color(0.12, 0.35, 0.95);
const ROOT = new Color(0.1, 0.85, 0.45);
/** Frozen solid by ice (owner 2026-12-13): pale ice blue. */
const FROZEN = new Color(0.62, 0.9, 1.0);
const FLASH = new Color(1.6, 1.4, 1.2);
const POP = new Color(2.0, 1.1, 0.5);
/** G6 snare combo burst: bright teal (the donor's 0x5effd8, pushed past 1 to glow). */
const COMBO = new Color(0.6, 2.2, 1.7);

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
  /** Phase 12: a health bar over every hurt imp. */
  private bars!: HealthBars;
  /** Phase 18: a number floats up from each hit, showing the health it took. */
  public readonly damage = damageNumbers;
  private damageText!: DamageText;
  /** Phase 12: the stalker, bruiser and boss bodies. */
  private kindMeshes!: KindMeshes;
  /** Phase 12 E4: the floor marks where stalkers will land. */
  private marks!: LeapMarks;
  /** Phase 12 E5: the boss's floor warnings and bolts. */
  private bossMarks!: BossMarks;
  /** Ice 10×: the ice shell and thaw ring on frozen enemies. */
  private frozenMarks!: FrozenMarks;
  private angryShown = false;
  private time = 0;
  private bodyColor = new Color();
  private state!: Entity;
  private obstacles!: Float32Array;
  private spawnTimer = 0;
  /** The shared field (pool, walls), for tests: a fresh import can be a second copy (lesson 8.26). */
  public readonly field = impField;
  /** Phase 11 G1: the locomotor's `slide`, wrapped so imps are solid. */
  private solid = false;
  private blockedFrames = 0;

  init(): void {
    this.pool = new ImpPool(IMPS.max);
    impField.pool = this.pool;
    this.cleanupFuncs.push(() => { if (impField.pool === this.pool) impField.pool = null; });
    this.obstacles = buildObstacles(arenaLayout(), BRAZIER.footprint);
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
    this.kindMeshes = new KindMeshes(this.root);
    this.marks = new LeapMarks(this.root);
    this.cleanupFuncs.push(() => this.marks.dispose());
    this.bossMarks = new BossMarks(this.root, impField.bolts.max);
    this.cleanupFuncs.push(() => this.bossMarks.dispose());
    this.frozenMarks = new FrozenMarks(this.root, this.pool.max);
    this.cleanupFuncs.push(() => this.frozenMarks.dispose());
    const warmFrozen = () => { this.frozenMarks.warm = 3; this.damageText.warm = 3; };
    this.renderer.xr.addEventListener('sessionstart', warmFrozen);
    this.cleanupFuncs.push(() => this.renderer.xr.removeEventListener('sessionstart', warmFrozen));
    this.cleanupFuncs.push(() => this.kindMeshes.dispose());
    this.bars = new HealthBars(this.root, IMPS.max);
    this.cleanupFuncs.push(() => this.bars.dispose());
    this.damageText = new DamageText(this.root);
    this.cleanupFuncs.push(() => this.damageText.dispose());
  }

  /** One imp walks in at a gate (random if not given), somewhere across its
   *  corridor. Phase 11: waves give its health and speed (0 = default). */
  spawnAtGate(gateIndex = -1, health: number = IMPS.health, speed = 0, kind = 0): number {
    const gate = GATES[gateIndex >= 0 ? gateIndex % GATES.length : (Math.random() * GATES.length) | 0];
    const [cx, cz] = compassToXZ(gate.angle, IMPS.spawnRadius);
    const side = (Math.random() * 2 - 1) * (GATE_HALF_WIDTH - 0.6);
    const x = cx + Math.cos(gate.angle) * side;
    const z = cz + Math.sin(gate.angle) * side;
    const slot = this.pool.spawn(x, z, Math.atan2(-x, -z), health, speed, kind);
    if (slot >= 0) this.state.setValue(ImpState, 'spawned', (this.state.getValue(ImpState, 'spawned') ?? 0) + 1);
    return slot;
  }

  /**
   * Phase 11 G1, solid imps. The slide system hands the locomotor your stick
   * movement every frame you hold it; we clean that movement first (see
   * `impBlock.js`). Nothing moves you: we only refuse the step into an imp.
   * The locomotor is made when locomotion starts, so try until it exists.
   * Teleport is switched off here too (it would bypass all of this).
   */
  private makeSolid(): void {
    const locoSystem = this.world.getSystem(LocomotionSystem) as unknown as {
      locomotor?: { slide(v: Vector3): void; position: Vector3; targetPosition: Vector3 };
      inputProvider?: { getTeleportActive(...a: unknown[]): boolean };
    } | undefined;
    const loco = locoSystem?.locomotor;
    const input = locoSystem?.inputProvider;
    if (!loco || !input) return;
    // Owner 2026-12-09: no teleport, or it hops you out of a ring of imps.
    // The teleport system asks this every frame; "never aiming" means no arc
    // and no jump (IWSDK 0.5.3 has no switch for it).
    const teleportActive = input.getTeleportActive;
    input.getTeleportActive = () => false;
    this.cleanupFuncs.push(() => { input.getTeleportActive = teleportActive; });
    const slide = loco.slide.bind(loco);
    loco.slide = (v: Vector3) => {
      if (v.x !== 0 || v.z !== 0) {
        // The head where the physics has it (the drawn rig trails it a little).
        this.camera.getWorldPosition(_slideHead);
        _slideHead.x += loco.targetPosition.x - loco.position.x;
        _slideHead.z += loco.targetPosition.z - loco.position.z;
        _move[0] = v.x; _move[1] = v.z;
        if (blockMove(this.pool, _slideHead.x, _slideHead.z, _move, IMPS.blockReach, IMPS.blockLead)) {
          v.x = _move[0]; v.z = _move[1];
          this.blockedFrames++;
        }
      }
      slide(v);
    };
    this.cleanupFuncs.push(() => { loco.slide = slide; });
    this.solid = true;
  }

  update(delta: number): void {
    if (!this.solid) this.makeSolid();
    const dt = Math.min(delta, 0.1); // a long first VR frame must not fling them
    // Phase 18: last frame's hits become floating numbers (they finish floating at game over too).
    this.damage.drain(this.pool, floorHeightAt, pointsOf);
    this.damage.step(dt);
    if (impField.frozen) { this.draw(); return; } // game over: everyone stands still
    // Test hook: keep `wanted` alive, one walking in every `spawnEvery` seconds.
    // Off while the game's waves decide (Phase 11).
    if (!impField.waves) {
      const wanted = Math.min(IMPS.max, this.state.getValue(ImpState, 'wanted') ?? 0);
      this.spawnTimer -= dt;
      if (this.pool.count < wanted && this.spawnTimer <= 0) {
        this.spawnAtGate();
        this.spawnTimer = IMPS.spawnEvery;
      }
      if (this.pool.count > wanted) {
        for (let i = this.pool.max - 1; i >= 0 && this.pool.count > wanted; i--) this.pool.kill(i);
      }
    }
    // Owner 2026-12-13: imps standing on frost stay slowed while it lasts.
    frostField.step(dt);
    frostField.chill(this.pool);
    this.camera.getWorldPosition(_head);
    stepLeaps(this.pool, dt, _head.x, _head.z, impField.walls);
    stepBoss(this.pool, impField.bolts, dt, _head.x, _head.z, impField.walls, IMPS.wallRadius);
    this.time += dt;
    stepImps(this.pool, dt, _head.x, _head.z, this.obstacles, IMPS, impField.walls, impField.hurry);
    stepBars(this.pool, dt);
    this.draw();
    this.state.setValue(ImpState, 'alive', this.pool.count);
    this.state.setValue(ImpState, 'killed', this.pool.kills);
    this.state.setValue(ImpState, 'blocked', this.blockedFrames);
    let nearest = 0;
    for (let i = 0; i < this.pool.max; i++) {
      if (!this.pool.alive[i]) continue;
      const d = Math.hypot(this.pool.x[i] - _head.x, this.pool.z[i] - _head.z);
      if (nearest === 0 || d < nearest) nearest = d;
    }
    this.state.setValue(ImpState, 'nearest', nearest);
  }

  /** Redraw the damage numbers now. For the pause menu's switch: this system is stopped while paused. */
  refreshNumbers(): void {
    this.camera.getWorldPosition(_head);
    this.damageText.update(this.damage, _head);
  }

  /** Copy the live imps into the instance buffers, packed from slot 0. */
  private draw(): void {
    const p = this.pool;
    let n = 0;
    this.kindMeshes.begin();
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i]) continue;
      const x = p.x[i], z = p.z[i], h = p.heading[i];
      const y = floorHeightAt(x, z) + p.lift[i];
      const kind = p.kind[i];
      // Death pop: swells a quarter, then shrinks to nothing, glowing.
      let size = 1;
      _c.copy(kind ? this.kindMeshes.base(kind) : this.bodyColor);
      if (p.freeze[i] > 0) _c.lerp(FROZEN, 0.5);
      else if (p.root[i] > 0) _c.lerp(ROOT, 0.65);
      else if (p.slow[i] > 0) _c.lerp(SLOW, 0.6);
      if (p.flash[i] > 0) _c.lerp(FLASH, p.flash[i] / FLASH_TIME);
      if (p.combo[i] > 0) {
        // Swells 35% and back, glowing teal.
        const k = p.combo[i] / IMPS.comboTime;
        size = 1 + 0.35 * Math.sin(Math.PI * k);
        _c.lerp(COMBO, Math.min(1, k * 1.5));
      }
      if (p.dying[i] > 0) {
        const t = 1 - p.dying[i] / DEATH_TIME;
        size = t < 0.3 ? 1 + (t / 0.3) * 0.25 : 1.25 * (1 - (t - 0.3) / 0.7);
        _c.copy(POP);
      }
      // Phase 12 E3: winding up a swing or a smash, it leans back (arms up)
      // and its colour heats toward the glow: the warning to step away.
      let lean = 0;
      if (kind) {
        const def = KINDS[kind];
        if (p.windup[i] > 0 && def.windup > 0) lean = 1 - p.windup[i] / def.windup;
        else if (p.smash[i] > 0 && def.smash > 0) lean = p.smash[i] / def.smash;
        else if (p.leap[i] === LEAP_MARK) lean = -Math.min(1, p.leapT[i] / LEAP.markTime); // crouches forward
        else if (p.atk[i]) {
          // Phase 12 E5: the boss rears back for a slam or the bolts, and
          // hunches forward for a charge (and stays hunched as it runs).
          const k = Math.min(1, p.atkT[i] / warnTime(p, i, p.atk[i]));
          lean = p.atk[i] === ATK_CHARGE ? -k : k;
        }
        if (kind === KIND.boss && p.dying[i] <= 0 && isAngry(p, i)) _c.lerp(this.kindMeshes.glow(kind), 0.3); // angry: it glows
        if (lean !== 0 && p.dying[i] <= 0) _c.lerp(this.kindMeshes.glow(kind), 0.55 * Math.abs(lean));
      }
      _m.position.set(x, y, z);
      _m.rotation.set(-0.32 * lean, h, 0, 'YXZ');
      _m.scale.setScalar(Math.max(0.001, size));
      _m.updateMatrix();
      if (kind) { this.kindMeshes.add(kind, _m.matrix, _c); continue; }
      this.bodies.setMatrixAt(n, _m.matrix);
      this.bodies.setColorAt(n, _c);

      // Eyes on the front of the head: forward is (sin h, cos h).
      const fx = Math.sin(h), fz = Math.cos(h);
      const ey = y + IMPS.eyeHeight * size;
      const front = IMPS.radius * 0.92 * size;
      for (let e = 0; e < 2; e++) {
        const s = (e === 0 ? -IMPS.eyeGap : IMPS.eyeGap) * size;
        _m.position.set(x + fx * front + fz * s, ey, z + fz * front - fx * s);
        _m.updateMatrix();
        this.eyes.setMatrixAt(n * 2 + e, _m.matrix);
      }
      n++;
    }
    this.bodies.count = n;
    this.eyes.count = n * 2;
    this.kindMeshes.end();
    this.marks.update(p, floorHeightAt);
    let angry = false;
    for (let i = 0; i < p.max; i++) if (p.alive[i] && p.kind[i] === KIND.boss && isAngry(p, i)) { angry = true; break; }
    if (angry !== this.angryShown) { this.angryShown = angry; this.bossMarks.setAngry(angry); }
    this.bossMarks.update(p, impField.bolts, floorHeightAt, this.time);
    this.frozenMarks.update(p, floorHeightAt, this.time);
    this.camera.getWorldPosition(_head);
    this.bars.update(p, _head, floorHeightAt);
    this.damageText.update(this.damage, _head);
    this.bodies.instanceMatrix.needsUpdate = true;
    this.eyes.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
  }
}
