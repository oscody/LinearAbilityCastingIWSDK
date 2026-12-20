/**
 * Phase 18 arena extras (devlog/Phase_18_ArenaExtras/Plan.md): the mana
 * crystals round the outer pillars and the rune tiles in the gate lanes.
 * The rules are `arenaExtras.js`; this draws them, steps them on the game
 * clock and plays their sounds.
 *
 * Draw calls: one instanced mesh for every crystal shard, one flat mesh per
 * rune tile (4). A light column per armed rune and a blast dome per crystal
 * or rune are only drawn while they show. Built in code; nothing is made per
 * frame. No colliders: the crystals hug pillars the imps already walk round,
 * and a tile is paint on the floor.
 *
 * VR_BEST_PRACTICES 2.4: a flat mark on the floor is hard to see from head
 * height, so an awake rune also stands up as a column of light.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, createSystem, CylinderGeometry, DoubleSide, DynamicDrawUsage,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, SphereGeometry, Vector3,
} from '@iwsdk/core';
import { ARENA_SEED, floorHeightAt } from '../arena/layout.js';
import { makeRandom, range } from '../arena/util.js';
import { frame } from '../core/FrameUniforms.js';
import { GameSystem } from '../game/GameSystem.js';
import { impField } from '../imps/impField.js';
import { CRYSTAL, CRYSTAL_STATE, RUNE, RUNE_KIND, RUNE_STATE } from './arenaExtras.js';
import { arenaExtras, CRYSTAL_SPOTS, RUNE_SPOTS } from './extrasSpots.js';
import { crystalShard, runeTilePositions } from './extrasShapes.js';
import { damageNumbers, SEP, TINT, WORD } from '../imps/damageNumbers.js';

/** Seconds between two going off that still counts as a chain (a crystal's fuse is 0.5 s), and how high the word hangs. */
const CHAIN_GAP = 1.6;
const CHAIN_HEIGHT = 3;

/** Shards in one cluster: the first `BIG` are tall, the rest fill in round them. */
const SHARDS = 7, BIG = 3;
/** A broken cluster is stumps this share of its height. */
const STUMP = 0.16;
const MANA = new Color(0.62, 0.34, 1.0);
const MANA_HOT = new Color(1.0, 0.92, 1.0);
const RUNE_COLOURS = [new Color(0.45, 0.82, 1.0), new Color(0.78, 0.5, 1.0)];
/** Seconds a blast dome takes to spread and fade. */
const DOME_TIME = 0.45;
/** Height of an armed rune's column of light. */
const BEAM_HEIGHT = 1.7;
const TILE_LIFT = 0.035;

const _dummy = new Object3D();
const _axis = new Vector3();
const _colour = new Color();

interface Dome { mesh: Mesh; material: MeshBasicMaterial; age: number; radius: number }

export class ArenaExtrasSystem extends createSystem({}) {
  private game?: GameSystem;
  private clock = 0;
  private shards!: InstancedMesh;
  /** Per shard: angle round the pillar, distance out, lean, height, radius, spin. */
  private shardLook = new Float32Array(CRYSTAL_SPOTS.length * SHARDS * 6);
  /** The growth each cluster's matrices were last written for (-1: never). */
  private drawnGrowth = new Float32Array(CRYSTAL_SPOTS.length).fill(-1);
  private crystalDomes: Dome[] = [];
  private tiles: Mesh[] = [];
  private tileMaterials: MeshBasicMaterial[] = [];
  /** Vertices in each tile (a spent one draws only the first part, filling up). */
  private tileCounts: number[] = [];
  private beams: Mesh[] = [];
  private beamMaterials: MeshBasicMaterial[] = [];
  private runeDomes: Dome[] = [];
  private blasts0 = new Uint16Array(CRYSTAL_SPOTS.length);
  private novas0 = new Uint16Array(RUNE_SPOTS.length);
  private lights0 = 0;
  private arms0 = 0;
  private regrows0 = 0;

  init(): void {
    this.game = this.world.getSystem(GameSystem);
    const root = new Group();
    root.name = 'Arena extras';
    this.buildCrystals(root);
    this.buildRunes(root);
    const entity = this.world.createTransformEntity(root);
    this.cleanupFuncs.push(() => {
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      });
      entity.dispose();
    });
    arenaExtras.reset();
    this.sync();
  }

  private buildCrystals(root: Group): void {
    const shape = crystalShard();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(shape.positions, 3));
    geometry.setAttribute('color', new BufferAttribute(shape.colors, 3));
    const material = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const count = CRYSTAL_SPOTS.length * SHARDS;
    this.shards = new InstancedMesh(geometry, material, count);
    this.shards.name = 'Mana crystals';
    this.shards.instanceMatrix.setUsage(DynamicDrawUsage);
    // Instances stand all round the arena: one bounding sphere at the origin would cull them wrongly.
    this.shards.frustumCulled = false;
    for (let i = 0; i < count; i++) this.shards.setColorAt(i, MANA);
    this.shards.instanceColor!.setUsage(DynamicDrawUsage);
    root.add(this.shards);

    const rand = makeRandom(ARENA_SEED + 1818);
    const look = this.shardLook;
    for (let c = 0; c < CRYSTAL_SPOTS.length; c++) {
      const turn = rand() * Math.PI * 2;
      for (let k = 0; k < SHARDS; k++) {
        const o = (c * SHARDS + k) * 6, big = k < BIG;
        look[o] = turn + (k / SHARDS) * Math.PI * 2 + range(rand, -0.25, 0.25);
        look[o + 1] = range(rand, 1.2, 1.5);
        look[o + 2] = range(rand, 0.22, 0.55);
        look[o + 3] = big ? range(rand, 1.25, 1.75) : range(rand, 0.55, 0.95);
        look[o + 4] = big ? range(rand, 0.24, 0.32) : range(rand, 0.14, 0.22);
        look[o + 5] = rand() * Math.PI;
      }
      this.crystalDomes.push(this.makeDome(root, CRYSTAL_SPOTS[c].x, CRYSTAL_SPOTS[c].z, MANA, CRYSTAL.blast));
    }
  }

  private buildRunes(root: Group): void {
    const tileGeometries = [RUNE_KIND.frost, RUNE_KIND.storm].map((kind) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(runeTilePositions(kind), 3));
      return g;
    });
    // The column: bright at the floor, nothing at the top (additive: black adds nothing).
    const beamGeometry = new CylinderGeometry(RUNE.radius * 0.98, RUNE.radius * 0.98, BEAM_HEIGHT, 40, 1, true);
    beamGeometry.translate(0, BEAM_HEIGHT / 2, 0);
    const y = beamGeometry.getAttribute('position');
    const fade = new Float32Array(y.count * 3);
    for (let i = 0; i < y.count; i++) {
      const v = Math.pow(1 - y.getY(i) / BEAM_HEIGHT, 2);
      fade[i * 3] = v; fade[i * 3 + 1] = v; fade[i * 3 + 2] = v;
    }
    beamGeometry.setAttribute('color', new BufferAttribute(fade, 3));

    for (const spot of RUNE_SPOTS) {
      const colour = RUNE_COLOURS[spot.kind] ?? RUNE_COLOURS[0];
      const floor = floorHeightAt(spot.x, spot.z);
      const tileMaterial = new MeshBasicMaterial({
        color: colour, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      const geometry = tileGeometries[spot.kind] ?? tileGeometries[0];
      // Its own geometry object: each tile has its own draw range while it fills.
      const tile = new Mesh(geometry.clone(), tileMaterial);
      tile.name = spot.kind === RUNE_KIND.storm ? 'Storm rune' : 'Frost rune';
      tile.position.set(spot.x, floor + TILE_LIFT, spot.z);
      tile.rotation.y = -spot.angle; // the glyph reads from the centre
      root.add(tile);
      this.tiles.push(tile);
      this.tileMaterials.push(tileMaterial);
      this.tileCounts.push(geometry.getAttribute('position').count);

      // VR_BEST_PRACTICES 1.10: see-through and two-sided draws twice unless forced to one pass.
      const beamMaterial = new MeshBasicMaterial({
        color: colour, vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false,
        toneMapped: false, side: DoubleSide, forceSinglePass: true,
      });
      const beam = new Mesh(beamGeometry, beamMaterial);
      beam.name = 'Rune light';
      beam.position.set(spot.x, floor + TILE_LIFT, spot.z);
      beam.visible = false;
      root.add(beam);
      this.beams.push(beam);
      this.beamMaterials.push(beamMaterial);
      this.runeDomes.push(this.makeDome(root, spot.x, spot.z, colour, RUNE.nova));
    }
    for (const g of tileGeometries) g.dispose(); // the tiles hold clones
  }

  private domeGeometry?: SphereGeometry;
  private makeDome(root: Group, x: number, z: number, colour: Color, radius: number): Dome {
    this.domeGeometry ??= new SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const material = new MeshBasicMaterial({
      color: colour, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
      side: DoubleSide, forceSinglePass: true,
    });
    const mesh = new Mesh(this.domeGeometry, material);
    mesh.name = 'Blast';
    mesh.position.set(x, floorHeightAt(x, z), z);
    mesh.visible = false;
    root.add(mesh);
    return { mesh, material, age: DOME_TIME, radius };
  }

  /** Forget what has already been played (start-up, and after a new game's reset). */
  private sync(): void {
    this.blasts0.set(arenaExtras.cBlasts);
    this.novas0.set(arenaExtras.rNovas);
    this.lights0 = arenaExtras.lights;
    this.arms0 = arenaExtras.arms;
    this.regrows0 = arenaExtras.regrows;
  }

  /** Phase 18 damage numbers: how many have gone off in a row, and when the last one did. */
  private chainN = 0;
  private resets0 = 0;
  private chainAt = -99;
  private ringN = 0;

  update(): void {
    const dt = Math.min(frame.uDelta.value, 0.05); // the game clock: 0 while paused
    this.clock += dt;
    // Game over: the enemies stand still, so nothing here goes off either.
    const ring = impField.ring;
    if (ring.n !== this.ringN) { this.ringN = ring.n; if (!impField.frozen) arenaExtras.iceRing(ring.x, ring.z, ring.r); }
    if (!impField.frozen) arenaExtras.step(dt, impField.pool, impField.walls);
    this.feedback();
    this.drawCrystals();
    this.drawRunes();
    this.drawDomes(this.crystalDomes, dt);
    this.drawDomes(this.runeDomes, dt);
  }

  /**
   * A crystal or a rune went off at (x, z). When they set each other off (one
   * within `CHAIN_GAP` s of the last), the second and later ones show CHAIN x2, x3...
   */
  private chain(x: number, z: number): void {
    if (this.clock - this.chainAt > CHAIN_GAP) this.chainN = 0;
    this.chainAt = this.clock;
    this.chainN++;
    if (this.chainN >= 2) damageNumbers.label(x, CHAIN_HEIGHT, z, WORD.chain, SEP.times, this.chainN, TINT.crystal, 1.3);
  }

  private feedback(): void {
    const audio = this.game?.audio, x = arenaExtras;
    if (x.resets !== this.resets0) {
      // A new game: no blast still spreading, no chain carried over (review 2026-12-18).
      this.resets0 = x.resets;
      this.chainN = 0; this.chainAt = -99;
      for (const d of this.crystalDomes) d.age = DOME_TIME;
      for (const d of this.runeDomes) d.age = DOME_TIME;
    }
    if (x.lights !== this.lights0) { this.lights0 = x.lights; audio?.play('chargeStep', 1.6, 1.5); }
    if (x.arms !== this.arms0) { this.arms0 = x.arms; audio?.play('uiConfirm', 2.2, 0.7); }
    if (x.regrows !== this.regrows0) { this.regrows0 = x.regrows; audio?.play('chargeStep', 0.8, 0.8); }
    for (let i = 0; i < this.blasts0.length; i++) {
      if (x.cBlasts[i] === this.blasts0[i]) continue;
      this.blasts0[i] = x.cBlasts[i];
      this.crystalDomes[i].age = 0;
      this.chain(CRYSTAL_SPOTS[i].x, CRYSTAL_SPOTS[i].z);
      audio?.play('backfire', 1.1, 0.75);
      audio?.play('iceSmash', 1, 0.6);
    }
    for (let i = 0; i < this.novas0.length; i++) {
      if (x.rNovas[i] === this.novas0[i]) continue;
      this.novas0[i] = x.rNovas[i];
      this.runeDomes[i].age = 0;
      this.chain(RUNE_SPOTS[i].x, RUNE_SPOTS[i].z);
      if (RUNE_SPOTS[i].kind === RUNE_KIND.storm) { audio?.play('bossBolts', 1.4, 1.2); audio?.play('heavyStep', 1.3, 0.7); }
      else { audio?.play('iceFreeze', 1.6, 0.8); audio?.play('iceShatter', 0.8, 1.3); }
    }
  }

  private drawCrystals(): void {
    const x = arenaExtras, look = this.shardLook;
    let moved = false;
    for (let c = 0; c < CRYSTAL_SPOTS.length; c++) {
      const state = x.cState[c];
      const grown = x.grown(c);
      // Stumps, then growing: slow at first, so "nearly back" is easy to read.
      const growth = state === CRYSTAL_STATE.broken ? STUMP + (1 - STUMP) * grown * grown : 1;
      if (growth !== this.drawnGrowth[c]) {
        this.drawnGrowth[c] = growth;
        moved = true;
        const spot = CRYSTAL_SPOTS[c], floor = floorHeightAt(spot.x, spot.z);
        for (let k = 0; k < SHARDS; k++) {
          const i = c * SHARDS + k, o = i * 6;
          const a = look[o], s = Math.sin(a), co = Math.cos(a);
          _dummy.position.set(spot.x + s * look[o + 1], floor - 0.04, spot.z + co * look[o + 1]);
          // Lean outward: turn about the tangent.
          _axis.set(co, 0, -s);
          _dummy.quaternion.setFromAxisAngle(_axis, look[o + 2]);
          _dummy.rotateY(look[o + 5]);
          _dummy.scale.set(look[o + 4], look[o + 3] * growth, look[o + 4]);
          _dummy.updateMatrix();
          this.shards.setMatrixAt(i, _dummy.matrix);
        }
      }
      // Grown: a slow breath. Lit: racing to white. Broken: dull, warming as it grows.
      let heat = 0, bright = 0.82 + 0.18 * Math.sin(this.clock * 1.7 + c * 1.9);
      if (state === CRYSTAL_STATE.lit) {
        const f = x.fuse(c);
        heat = 0.35 + 0.65 * f * (0.6 + 0.4 * Math.sin(this.clock * 55));
        bright = 1.2 + 0.8 * f;
      } else if (state === CRYSTAL_STATE.broken) {
        bright = 0.3 + 0.5 * grown;
      }
      _colour.copy(MANA).lerp(MANA_HOT, heat).multiplyScalar(bright);
      for (let k = 0; k < SHARDS; k++) this.shards.setColorAt(c * SHARDS + k, _colour);
    }
    if (moved) this.shards.instanceMatrix.needsUpdate = true;
    this.shards.instanceColor!.needsUpdate = true;
  }

  private drawRunes(): void {
    const x = arenaExtras;
    for (let i = 0; i < RUNE_SPOTS.length; i++) {
      const state = x.rState[i], tile = this.tiles[i], material = this.tileMaterials[i], count = this.tileCounts[i];
      const beam = this.beams[i];
      if (state === RUNE_STATE.armed) {
        const left = x.armedLeft(i);
        // Its last seconds awake it flickers: "use me or lose me".
        const flick = left < RUNE.fading ? 0.55 + 0.45 * Math.sin(this.clock * (9 + 10 * (1 - left / RUNE.fading))) : 1;
        material.opacity = (0.85 + 0.15 * Math.sin(this.clock * 6)) * flick;
        tile.geometry.setDrawRange(0, count);
        beam.visible = true;
        this.beamMaterials[i].opacity = (0.3 + 0.1 * Math.sin(this.clock * 4 + i)) * flick;
        beam.rotation.y = this.clock * 0.4;
      } else {
        beam.visible = false;
        if (state === RUNE_STATE.spent) {
          // Dark, and drawn back stroke by stroke: how full it is IS the countdown.
          material.opacity = 0.16;
          tile.geometry.setDrawRange(0, Math.floor((x.charge(i) * count) / 3) * 3);
        } else {
          material.opacity = 0.3 + 0.1 * Math.sin(this.clock * 1.6 + i * 1.3);
          tile.geometry.setDrawRange(0, count);
        }
      }
    }
  }

  private drawDomes(domes: Dome[], dt: number): void {
    for (const d of domes) {
      if (d.age >= DOME_TIME) { if (d.mesh.visible) d.mesh.visible = false; continue; }
      d.age += dt;
      const t = Math.min(1, d.age / DOME_TIME);
      const out = 1 - (1 - t) * (1 - t) * (1 - t);
      d.mesh.visible = true;
      d.mesh.scale.setScalar(Math.max(0.01, d.radius * out));
      d.material.opacity = 0.75 * (1 - t) * (1 - t);
    }
  }
}
