import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, createSystem, InstancedBufferAttribute,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Points, ShaderMaterial, Vector3,
} from '@iwsdk/core';
import { createIceMaterial } from '../materials/IceMaterial.js';
import { upgradeIceMaterialV2 } from '../v2/IceCrystalsV2.js';
import { V2_ENABLED } from '../v2/VfxVersion.js';
import { CastSystem } from '../abilities/CastSystem.js';
import { frame } from '../core/FrameUniforms.js';
import { createCrystalGeometry } from '../assets/ProceduralGeometry.js';
import { DecalType } from '../effects/GroundDecals.js';
import { BurstMode } from '../effects/BurstSphere.js';
import { LAYER } from '../core/Layers.js';
import { settings } from '../config/settings.js';
import { getColor } from '../utils/color.js';
import { hitCircle, hitCone, hurtImp, impField, impOnSegment } from '../imps/impField.js';
import { IMPS } from '../imps/impSettings.js';

/**
 * The ice spell's Shard form (levels 0-3) and Frost form (level 4, the
 * spray), owner's v2 ladder.
 *
 * A shard is a small crystal fired from the right hand along where it points.
 * There is no flying physics object: each frame it moves along a straight line
 * until it reaches the floor or its range (target-practice's "the visuals are
 * decoration on a simple line" idea).
 *
 *   level 0  one shard
 *   level 1  + shatters into small ice spikes where it hits the floor
 *   level 2  two shards
 *   level 3  + a frost trail on the floor under the path
 *
 * Everything is pooled and made at start-up; firing allocates nothing.
 * Frost patches and the impact puff reuse the ice spell's decal and burst
 * systems (`CastSystem.ctx`).
 */
export type ShardOptions = {
  count: number; speed: number; shatter: boolean; frostTrail: boolean; size: number;
  /** Phase 10: damage to the imp it strikes and to imps within `splash` metres; seconds slowed. */
  damage?: number; splash?: number; slow?: number;
};
/** Level 4, the Frost form: a cone of frost sprayed from the hand. */
export type SprayOptions = {
  duration: number; rate: number; speed: number; cone: number; frostLife: number;
  /** Phase 10: damage a second to imps in the cone, and seconds slowed. */
  dps?: number; slow?: number;
};

const SPRAY_MAX = 160; // particles alive at once
const SPRAY_LIFE = 0.55; // seconds per particle
const SPRAY_FROST_STEP = 0.45; // metres between frost patches on the floor
const SPRAY_SHADER_VERTEX = /* glsl */ `
  attribute float aFade;
  attribute float aSize;
  varying float vFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFade = aFade;
    // Size in metres, turned into pixels for this view (projectionMatrix[1][1] = 1 / tan(fov/2)).
    gl_PointSize = aFade <= 0.0 ? 0.0 : aSize * projectionMatrix[1][1] * 600.0 / max(0.2, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const SPRAY_SHADER_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.2, d) * vFade * 0.5;
    if (a <= 0.003) discard;
    gl_FragColor = vec4(uColor, a);
  }`;

const MAX_SHARDS = 6;
const MAX_SPIKES = 24;
// A shard is a small copy of a glacier pillar (settings.ice: radius 0.41 m,
// height 3.1 m), a bit stouter so it still reads at a distance.
const PILLAR_RATIO = (settings.ice.radius / settings.ice.height) * 1.5;
const SHARD_LENGTH = 0.5; // metres
const SHARD_RADIUS = SHARD_LENGTH * PILLAR_RATIO * 0.5;
const SHARD_GLOW = 0.55; // the pillars' "just erupted" inner glow, held while flying
const TRAIL_MAX = 2.4; // metres of streak behind a shard
const SPIKES_PER_HIT = 6;
const SPIKE_RISE = 0.12, SPIKE_STAND = 0.9, SPIKE_SINK = 0.45;
const IMPACT_FROST_LIFE = 1.4, TRAIL_FROST_LIFE = 2.2, TRAIL_FROST_STEP = 0.7;
const SPREAD = 0.16; // metres between the two shards of a pair

// `mesh` is a transform only (never rendered); update() copies it into the
// instanced mesh that draws every shard (or spike) with the pillar material.
type Shard = {
  mesh: Object3D; trail: Mesh; alive: boolean;
  pos: Vector3; dir: Vector3; speed: number; range: number; travelled: number;
  shatter: boolean; frostTrail: boolean; nextFrost: number; size: number;
  damage: number; splash: number; slow: number;
};
type Spike = { mesh: Object3D; alive: boolean; age: number; height: number };

const TRAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    // CylinderGeometry's v is 1 at its top (the tail here), 0 at the shard.
    float t = 1.0 - vUv.y;
    gl_FragColor = vec4(uColor, uOpacity * t * t);
  }`;

const _up = new Vector3(0, 1, 0);
const _fwd = new Vector3(0, 0, -1);
const _side = new Vector3();
const _p = new Vector3();
const _from = new Vector3(); // Phase 10: where a shard was at the start of this frame
const _t = new Float32Array(1);

export class ShardSystem extends createSystem({}) {
  private shards: Shard[] = [];
  private spikes: Spike[] = [];
  private root!: Object3D;
  private cast?: CastSystem;
  private shardGeometry!: BufferGeometry;
  private spikeGeometry!: BufferGeometry;
  private iceMaterial!: MeshStandardMaterial;
  private shardDraw!: InstancedMesh;
  private spikeDraw!: InstancedMesh;
  private shardBirth!: InstancedBufferAttribute;
  private spikeBirth!: InstancedBufferAttribute;
  private trailMaterials: ShaderMaterial[] = [];
  /** Frames left of the VR warm-up (see init). */
  private xrWarm = 0;
  // Spray particles: positions/velocities/ages in flat arrays, one Points draw.
  private sprayPoints!: Points;
  private sprayPos!: Float32Array;
  private sprayVel!: Float32Array;
  private sprayAge!: Float32Array;
  private sprayFade!: Float32Array;
  private spraySize!: Float32Array;
  private sprayNext = 0;
  private sprayAlive = 0;
  private sprayEmit = 0; // seconds left to emit
  private sprayCarry = 0; // fractional particles owed
  private sprayOpts: SprayOptions | null = null;
  private sprayOrigin = new Vector3();
  private sprayDir = new Vector3();
  private sprayFlat = new Vector3();
  private sprayRange = 0;
  private sprayFront = 0;
  private sprayNextFrost = 0;
  /** Phase 10: imps hit by one shard's splash; and the spray's hit clock. */
  private splashMask = new Uint8Array(IMPS.max);
  private sprayTick = 0;

  init(): void {
    this.cast = this.world.getSystem(CastSystem);
    const c = settings.ice;
    this.root = new Object3D();
    this.root.name = 'Ice shards';
    const rootEntity = this.world.createTransformEntity(this.root);

    // The glacier pillars' own recipe: the same crystal shape settings as
    // IceAbility._buildGeometry() and the same material, with the same V2
    // shader upgrade, so shards look like small pillars and share their program.
    const shape = { sides: c.facets, taper: c.taper, roughness: c.roughness, bend: c.bend };
    // Crystal: base on y = 0, apex at y = 1. Shard: centred, apex pointing -Z.
    this.shardGeometry = createCrystalGeometry({ seed: 7.3, ...shape });
    this.shardGeometry.translate(0, -0.45, 0);
    this.shardGeometry.rotateX(-Math.PI / 2);
    this.spikeGeometry = createCrystalGeometry({ seed: 29.0, ...shape });

    this.iceMaterial = createIceMaterial(this.cast!.ctx.environment) as MeshStandardMaterial;
    if (V2_ENABLED) upgradeIceMaterialV2(this.iceMaterial);
    const draw = (geometry: BufferGeometry, count: number, name: string) => {
      const seeds = new InstancedBufferAttribute(new Float32Array(count), 1);
      for (let i = 0; i < count; i++) seeds.array[i] = Math.random() * 10;
      const births = new InstancedBufferAttribute(new Float32Array(count), 1);
      geometry.setAttribute('aSeed', seeds);
      geometry.setAttribute('aBirth', births);
      const mesh = new InstancedMesh(geometry, this.iceMaterial, count);
      mesh.name = name;
      mesh.layers.set(LAYER.WORLD);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2; // as the pillars
      mesh.count = 0;
      this.root.add(mesh);
      return { mesh, births };
    };
    const shardDraw = draw(this.shardGeometry, MAX_SHARDS, 'Shard crystals');
    this.shardDraw = shardDraw.mesh; this.shardBirth = shardDraw.births;
    const spikeDraw = draw(this.spikeGeometry, MAX_SPIKES, 'Shard spikes');
    this.spikeDraw = spikeDraw.mesh; this.spikeBirth = spikeDraw.births;
    // Unit cylinder along +Y from 0 to 1, turned to run along +Z (behind a shard).
    const trailGeometry = new CylinderGeometry(1, 1, 1, 6, 1, true);
    trailGeometry.translate(0, 0.5, 0);
    trailGeometry.rotateX(Math.PI / 2);

    for (let i = 0; i < MAX_SHARDS; i++) {
      const mesh = new Object3D();
      mesh.visible = false;
      const trailMaterial = new ShaderMaterial({
        uniforms: { uColor: { value: new Color(c.colorRim) }, uOpacity: { value: 0.55 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: TRAIL_FRAGMENT,
        transparent: true, depthWrite: false, blending: AdditiveBlending,
      });
      this.trailMaterials.push(trailMaterial);
      const trail = new Mesh(trailGeometry, trailMaterial);
      trail.layers.set(LAYER.WORLD);
      trail.visible = false;
      trail.frustumCulled = false;
      this.root.add(trail);
      this.shards.push({
        mesh, trail, alive: false, pos: new Vector3(), dir: new Vector3(), speed: 0, range: 0,
        travelled: 0, shatter: false, frostTrail: false, nextFrost: 0, size: 1, damage: 0, splash: 0, slow: 0,
      });
    }
    for (let i = 0; i < MAX_SPIKES; i++) {
      const mesh = new Object3D();
      mesh.visible = false;
      this.spikes.push({ mesh, alive: false, age: 0, height: 0 });
    }
    // Frost spray (level 4): one Points object, every particle made now.
    const sprayGeometry = new BufferGeometry();
    this.sprayPos = new Float32Array(SPRAY_MAX * 3);
    this.sprayVel = new Float32Array(SPRAY_MAX * 3);
    this.sprayAge = new Float32Array(SPRAY_MAX).fill(SPRAY_LIFE);
    this.sprayFade = new Float32Array(SPRAY_MAX);
    this.spraySize = new Float32Array(SPRAY_MAX);
    sprayGeometry.setAttribute('position', new BufferAttribute(this.sprayPos, 3));
    sprayGeometry.setAttribute('aFade', new BufferAttribute(this.sprayFade, 1));
    sprayGeometry.setAttribute('aSize', new BufferAttribute(this.spraySize, 1));
    const sprayMaterial = new ShaderMaterial({
      uniforms: { uColor: { value: new Color(c.colorMistA) } },
      vertexShader: SPRAY_SHADER_VERTEX, fragmentShader: SPRAY_SHADER_FRAGMENT,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    this.sprayPoints = new Points(sprayGeometry, sprayMaterial);
    this.sprayPoints.name = 'Frost spray';
    this.sprayPoints.frustumCulled = false;
    this.sprayPoints.layers.set(LAYER.WORLD);
    this.sprayPoints.visible = false;
    this.root.add(this.sprayPoints);

    // Compile now so the first shot doesn't hitch (VR_BEST_PRACTICES: precompile).
    // (compile skips hidden objects, so show one of each for the call.)
    const sample = [this.shards[0].trail, this.sprayPoints];
    this.shardDraw.count = 1; this.spikeDraw.count = 1;
    for (const o of sample) o.visible = true;
    this.renderer.compile(this.scene, this.camera);
    for (const o of sample) o.visible = false;
    this.shardDraw.count = 0; this.spikeDraw.count = 0;
    // VR draws both eyes with its own program, so compile() above isn't the one
    // used in VR: the first shard shot built it mid-game (127 ms frame on the
    // Quest, 2026-12-12). Draw the trail and spray at zero strength for a few
    // frames when a session starts (see update).
    const onXRStart = () => { this.xrWarm = 3; };
    this.renderer.xr.addEventListener('sessionstart', onXRStart);
    this.cleanupFuncs.push(() => this.renderer.xr.removeEventListener('sessionstart', onXRStart));

    this.cleanupFuncs.push(() => {
      rootEntity.dispose();
      this.shardGeometry.dispose();
      this.spikeGeometry.dispose();
      trailGeometry.dispose();
      sprayGeometry.dispose();
      sprayMaterial.dispose();
      this.iceMaterial.dispose();
      for (const m of this.trailMaterials) m.dispose();
    });
  }

  /**
   * Fire the shards of one cast.
   * @returns how long the cast stays on screen (seconds), for the cooldown
   */
  fire(origin: Vector3, direction: Vector3, range: number, o: ShardOptions): { visibleDuration: number } {
    _side.crossVectors(direction, _up);
    if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
    _side.normalize();
    for (let n = 0; n < o.count; n++) {
      const shard = this.shards.find((s) => !s.alive) ?? this.shards[0];
      const offset = o.count > 1 ? (n - (o.count - 1) / 2) * SPREAD : 0;
      shard.pos.copy(origin).addScaledVector(_side, offset);
      shard.dir.copy(direction).normalize();
      shard.speed = o.speed;
      shard.range = range;
      shard.travelled = 0;
      shard.shatter = o.shatter;
      shard.frostTrail = o.frostTrail;
      shard.nextFrost = 1.0; // start the trail a little away from the feet
      shard.size = o.size;
      shard.damage = o.damage ?? 0;
      shard.splash = o.splash ?? 0;
      shard.slow = o.slow ?? 0;
      shard.alive = true;
      shard.mesh.visible = true;
      shard.trail.visible = true;
      shard.mesh.scale.set(SHARD_RADIUS * 2 * o.size, SHARD_RADIUS * 2 * o.size, SHARD_LENGTH * o.size);
      shard.mesh.quaternion.setFromUnitVectors(_fwd, shard.dir);
      shard.trail.quaternion.copy(shard.mesh.quaternion);
      this.place(shard);
    }
    const flight = range / Math.max(1, o.speed);
    const after = Math.max(
      IMPACT_FROST_LIFE,
      o.shatter ? SPIKE_RISE + SPIKE_STAND + SPIKE_SINK : 0,
      o.frostTrail ? TRAIL_FROST_LIFE : 0,
    );
    return { visibleDuration: flight + after };
  }

  /**
   * Level 4: spray frost from the hand for `duration` seconds. The floor ices
   * over along the path, out to `range`, widening with distance.
   * @returns how long it stays on screen (seconds), for the cooldown
   */
  spray(origin: Vector3, direction: Vector3, range: number, o: SprayOptions): { visibleDuration: number } {
    this.sprayOpts = o;
    this.sprayOrigin.copy(origin);
    this.sprayDir.copy(direction).normalize();
    // The frost follows the hand's heading along the floor, whatever its pitch.
    this.sprayFlat.set(this.sprayDir.x, 0, this.sprayDir.z);
    if (this.sprayFlat.lengthSq() < 1e-6) this.sprayFlat.set(0, 0, -1);
    this.sprayFlat.normalize();
    this.sprayRange = range;
    this.sprayEmit = o.duration;
    this.sprayCarry = 0;
    this.sprayFront = 0;
    this.sprayTick = 0;
    this.sprayNextFrost = 0.8;
    this.sprayPoints.visible = true;
    return { visibleDuration: o.duration + Math.max(SPRAY_LIFE, o.frostLife) };
  }

  /** Trail and spray drawn invisibly (opacity 0, no puffs) so VR compiles them. */
  private warmInXR(): void {
    this.xrWarm--;
    const shard = this.shards[0];
    if (shard.alive) { this.xrWarm = 0; return; } // a real shot is already drawing them
    const m = this.trailMaterials[0];
    if (this.xrWarm > 0) {
      m.uniforms.uOpacity.value = 0;
      shard.trail.visible = true;
      if (this.sprayEmit <= 0) this.sprayPoints.visible = true;
    } else {
      m.uniforms.uOpacity.value = 0.55;
      shard.trail.visible = false;
      if (this.sprayEmit <= 0) this.sprayPoints.visible = false;
    }
  }

  /** Everything gone at once (a restart or the title screen). */
  clear(): void {
    for (const shard of this.shards) { shard.alive = false; shard.mesh.visible = false; shard.trail.visible = false; }
    for (const spike of this.spikes) { spike.alive = false; spike.mesh.visible = false; }
    this.sprayEmit = 0;
    this.sprayAlive = 0;
    this.sprayAge.fill(SPRAY_LIFE); // old puffs don't come back with the next spray
    this.sprayPoints.visible = false;
  }

  update(_delta: number): void {
    // The game clock, like every other spell (review 2026-12-12: real time kept
    // the spray hurting imps with the headset off, while other spells froze).
    const dt = Math.min(frame.uDelta.value, 0.05);
    if (this.sprayPoints.visible) this.updateSpray(dt);
    if (this.xrWarm > 0) this.warmInXR(); // after the spray update, which hides an empty spray
    for (const shard of this.shards) {
      if (!shard.alive) continue;
      const step = shard.speed * dt;
      _from.copy(shard.pos);
      shard.pos.addScaledVector(shard.dir, step);
      shard.travelled += step;
      if (shard.frostTrail) this.layTrail(shard);
      // Phase 10: it bursts on the first imp it touches.
      const pool = impField.pool;
      const struck = pool && shard.damage > 0
        ? impOnSegment(pool, _from.x, _from.y, _from.z, shard.pos.x, shard.pos.y, shard.pos.z, SHARD_RADIUS * shard.size, _t)
        : -1;
      if (struck >= 0) {
        // Back up to where it touched.
        shard.pos.lerpVectors(_from, shard.pos, _t[0]);
        this.hurtImps(shard, struck);
        this.impact(shard, false);
      } else if (shard.pos.y <= 0 && shard.dir.y < 0) {
        // Back up onto the floor so the impact sits exactly where it crossed.
        shard.pos.addScaledVector(shard.dir, -shard.pos.y / shard.dir.y);
        this.hurtImps(shard, -1);
        this.impact(shard, true);
      } else if (shard.travelled >= shard.range) {
        this.impact(shard, false);
      } else {
        this.place(shard);
      }
    }
    for (const spike of this.spikes) {
      if (!spike.alive) continue;
      spike.age += dt;
      const a = spike.age;
      const grow = a < SPIKE_RISE ? a / SPIKE_RISE
        : a < SPIKE_RISE + SPIKE_STAND ? 1
          : 1 - (a - SPIKE_RISE - SPIKE_STAND) / SPIKE_SINK;
      if (grow <= 0) { spike.alive = false; spike.mesh.visible = false; continue; }
      spike.mesh.scale.y = spike.height * grow;
    }
    this.syncDraws();
  }

  /** Copy the live shards and spikes into their instanced meshes (no allocation). */
  private syncDraws(): void {
    let n = 0;
    for (const shard of this.shards) {
      if (!shard.alive || !shard.mesh.visible) continue;
      shard.mesh.updateMatrix();
      this.shardDraw.setMatrixAt(n, shard.mesh.matrix);
      this.shardBirth.array[n] = SHARD_GLOW;
      n++;
    }
    this.shardDraw.count = n;
    if (n > 0) { this.shardDraw.instanceMatrix.needsUpdate = true; this.shardBirth.needsUpdate = true; }
    n = 0;
    const fade = Math.max(0.01, settings.ice.birthFade);
    for (const spike of this.spikes) {
      if (!spike.alive) continue;
      spike.mesh.updateMatrix();
      this.spikeDraw.setMatrixAt(n, spike.mesh.matrix);
      // As a pillar: lit from within as it erupts, fading over `birthFade`.
      this.spikeBirth.array[n] = Math.max(0, 1 - spike.age / fade);
      n++;
    }
    this.spikeDraw.count = n;
    if (n > 0) { this.spikeDraw.instanceMatrix.needsUpdate = true; this.spikeBirth.needsUpdate = true; }
  }

  private updateSpray(dt: number): void {
    const o = this.sprayOpts;
    if (o && this.sprayEmit > 0) {
      this.sprayEmit -= dt;
      this.sprayCarry += o.rate * dt;
      _side.crossVectors(this.sprayDir, _up);
      if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
      _side.normalize();
      _p.crossVectors(_side, this.sprayDir).normalize(); // "up" across the cone
      while (this.sprayCarry >= 1) {
        this.sprayCarry -= 1;
        const i = this.sprayNext;
        this.sprayNext = (this.sprayNext + 1) % SPRAY_MAX;
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * o.cone;
        const sx = Math.cos(a) * r, sy = Math.sin(a) * r, v = o.speed * (0.8 + Math.random() * 0.4);
        const k = i * 3;
        this.sprayPos[k] = this.sprayOrigin.x; this.sprayPos[k + 1] = this.sprayOrigin.y; this.sprayPos[k + 2] = this.sprayOrigin.z;
        this.sprayVel[k] = (this.sprayDir.x + _side.x * sx + _p.x * sy) * v;
        this.sprayVel[k + 1] = (this.sprayDir.y + _side.y * sx + _p.y * sy) * v;
        this.sprayVel[k + 2] = (this.sprayDir.z + _side.z * sx + _p.z * sy) * v;
        this.sprayAge[i] = 0;
      }
      // The icy floor spreads out with the spray's front.
      this.sprayFront = Math.min(this.sprayRange, this.sprayFront + o.speed * 0.75 * dt);
      // Phase 10: imps in the cone, out to the front, take a hit every 0.1 s.
      this.sprayTick -= dt;
      if (impField.pool && (o.dps ?? 0) > 0 && this.sprayTick <= 0) {
        this.sprayTick = 0.1;
        hitCone(impField.pool, this.sprayOrigin.x, this.sprayOrigin.z, this.sprayFlat.x, this.sprayFlat.z,
          this.sprayFront, Math.atan(o.cone) + 0.05, { damage: (o.dps ?? 0) * 0.1, slow: o.slow ?? 0 });
      }
      this.layFrostTo(this.sprayFront, o.frostLife);
    }
    let alive = 0;
    const drag = Math.exp(-2.2 * dt);
    for (let i = 0; i < SPRAY_MAX; i++) {
      if (this.sprayAge[i] >= SPRAY_LIFE) { this.sprayFade[i] = 0; continue; }
      alive++;
      this.sprayAge[i] += dt;
      const k = i * 3, t = Math.min(1, this.sprayAge[i] / SPRAY_LIFE);
      this.sprayVel[k] *= drag; this.sprayVel[k + 1] = this.sprayVel[k + 1] * drag - 2.5 * dt; this.sprayVel[k + 2] *= drag;
      this.sprayPos[k] += this.sprayVel[k] * dt;
      this.sprayPos[k + 1] = Math.max(0.02, this.sprayPos[k + 1] + this.sprayVel[k + 1] * dt);
      this.sprayPos[k + 2] += this.sprayVel[k + 2] * dt;
      this.sprayFade[i] = (1 - t) * Math.min(1, this.sprayAge[i] * 12);
      this.spraySize[i] = 0.06 + 0.45 * t; // puffs swell as they slow
    }
    const g = this.sprayPoints.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aFade.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    this.sprayAlive = alive;
    if (alive === 0 && this.sprayEmit <= 0) this.sprayPoints.visible = false;
  }

  /** Lay frost on the floor along the spray's heading, out to `front` metres. */
  private layFrostTo(front: number, life: number): void {
    const decals = this.cast?.ctx?.decals as { spawn: (t: number, p: Vector3, o: object) => void } | undefined;
    if (!decals) return;
    while (this.sprayNextFrost <= front) {
      const d = this.sprayNextFrost;
      this.sprayNextFrost += SPRAY_FROST_STEP;
      const width = 0.35 + 0.12 * d; // the cone widens with distance
      _p.set(this.sprayOrigin.x + this.sprayFlat.x * d, 0, this.sprayOrigin.z + this.sprayFlat.z * d);
      _p.x += this.sprayFlat.z * (Math.random() - 0.5) * width * 0.6;
      _p.z -= this.sprayFlat.x * (Math.random() - 0.5) * width * 0.6;
      decals.spawn(DecalType.FROST, _p, {
        radius: width * (0.9 + Math.random() * 0.3), life, width: settings.ice.frostCrystals,
        intensity: 0.85, colorA: getColor(settings.ice.colorFrost), colorB: getColor(settings.ice.colorFrostEdge),
      });
    }
  }

  private place(shard: Shard): void {
    shard.mesh.position.copy(shard.pos);
    // The streak runs back from the shard, as long as the distance flown.
    const length = Math.min(TRAIL_MAX, shard.travelled);
    const r = 0.012 * shard.size;
    shard.trail.position.copy(shard.pos);
    shard.trail.scale.set(r, r, Math.max(0.001, length));
    shard.trail.quaternion.copy(shard.mesh.quaternion);
    // The cylinder runs along local +Z; the shard flies along local -Z, so +Z is behind it.
  }

  private layTrail(shard: Shard): void {
    const decals = this.cast?.ctx?.decals as { spawn: (t: number, p: Vector3, o: object) => void } | undefined;
    if (!decals) return;
    while (shard.travelled >= shard.nextFrost) {
      _p.copy(shard.pos).addScaledVector(shard.dir, shard.nextFrost - shard.travelled);
      shard.nextFrost += TRAIL_FROST_STEP;
      if (_p.y > 2.5) continue; // too high above the floor to frost it
      _p.y = 0;
      decals.spawn(DecalType.FROST, _p, {
        radius: 0.45 + Math.random() * 0.2, life: TRAIL_FROST_LIFE, width: settings.ice.frostCrystals,
        intensity: 0.7, colorA: getColor(settings.ice.colorFrost), colorB: getColor(settings.ice.colorFrostEdge),
      });
    }
  }

  /** Phase 10: the struck imp (if any) and every imp in the splash. */
  private hurtImps(shard: Shard, struck: number): void {
    const pool = impField.pool;
    if (!pool || shard.damage <= 0) return;
    const effect = { damage: shard.damage, slow: shard.slow };
    if (struck >= 0) hurtImp(pool, struck, effect, shard.dir.x, shard.dir.z);
    if (shard.splash > 0) {
      this.splashMask.fill(0);
      if (struck >= 0) this.splashMask[struck] = 1;
      hitCircle(pool, shard.pos.x, shard.pos.z, shard.splash, effect, this.splashMask);
    }
  }

  private impact(shard: Shard, onFloor: boolean): void {
    shard.alive = false;
    shard.mesh.visible = false;
    shard.trail.visible = false;
    const ctx = this.cast?.ctx as { decals?: { spawn: (t: number, p: Vector3, o: object) => void }; bursts?: { spawn: (m: number, p: Vector3, o: object) => void } } | undefined;
    const c = settings.ice;
    _p.copy(shard.pos);
    ctx?.bursts?.spawn(BurstMode.FROST, _p, {
      radius: 0.12 * shard.size, endRadius: 0.7 * shard.size, life: 0.45, intensity: 0.5, opacity: 0.8,
      fresnel: 1.3, displace: 0.4, squash: onFloor ? 0.6 : 1,
      colorA: getColor(c.colorBurstA), colorB: getColor(c.colorBurstB), colorC: getColor(c.colorBurstC),
    });
    if (!onFloor) return;
    _p.y = 0;
    ctx?.decals?.spawn(DecalType.FROST, _p, {
      radius: shard.shatter ? 0.9 : 0.45, life: IMPACT_FROST_LIFE, width: c.frostCrystals,
      intensity: 0.8, colorA: getColor(c.colorFrost), colorB: getColor(c.colorFrostEdge),
    });
    if (shard.shatter) this.shatterAt(_p, shard.dir);
  }

  /** A small ring of ice spikes leaning out from the hit point. */
  private shatterAt(at: Vector3, dir: Vector3): void {
    const heading = Math.atan2(dir.x, dir.z);
    for (let i = 0; i < SPIKES_PER_HIT; i++) {
      const spike = this.spikes.find((s) => !s.alive);
      if (!spike) return;
      const angle = heading + (i / SPIKES_PER_HIT) * Math.PI * 2 + Math.random() * 0.6;
      const r = 0.12 + Math.random() * 0.3;
      spike.mesh.position.set(at.x + Math.sin(angle) * r, 0, at.z + Math.cos(angle) * r);
      // Lean away from the centre.
      spike.mesh.rotation.set(Math.cos(angle) * 0.45, Math.random() * Math.PI, -Math.sin(angle) * 0.45, 'YXZ');
      // Small pillars: the glacier's slim proportions, a little stouter.
      spike.height = 0.35 + Math.random() * 0.4;
      const w = spike.height * PILLAR_RATIO * (0.9 + Math.random() * 0.3);
      spike.mesh.scale.set(w, 0.001, w);
      spike.age = 0;
      spike.alive = true;
      spike.mesh.visible = true;
    }
  }
}
