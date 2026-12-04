import {
  AdditiveBlending, BufferGeometry, Color, CylinderGeometry, createSystem, Mesh, Object3D,
  ShaderMaterial, Vector3,
} from '@iwsdk/core';
import { CastSystem } from '../abilities/CastSystem.js';
import { createCrystalGeometry } from '../assets/ProceduralGeometry.js';
import { DecalType } from '../effects/GroundDecals.js';
import { BurstMode } from '../effects/BurstSphere.js';
import { LAYER } from '../core/Layers.js';
import { settings } from '../config/settings.js';
import { getColor } from '../utils/color.js';

/**
 * The ice spell's Shard form (levels 0-3, owner's v2 ladder).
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
};

const MAX_SHARDS = 6;
const MAX_SPIKES = 24;
const SHARD_LENGTH = 0.5; // metres
const SHARD_RADIUS = 0.07;
const TRAIL_MAX = 2.4; // metres of streak behind a shard
const SPIKES_PER_HIT = 6;
const SPIKE_RISE = 0.12, SPIKE_STAND = 0.9, SPIKE_SINK = 0.45;
const IMPACT_FROST_LIFE = 1.4, TRAIL_FROST_LIFE = 2.2, TRAIL_FROST_STEP = 0.7;
const SPREAD = 0.16; // metres between the two shards of a pair

type Shard = {
  mesh: Mesh; trail: Mesh; alive: boolean;
  pos: Vector3; dir: Vector3; speed: number; range: number; travelled: number;
  shatter: boolean; frostTrail: boolean; nextFrost: number; size: number;
};
type Spike = { mesh: Mesh; alive: boolean; age: number; height: number };

const ICE_VERTEX = /* glsl */ `
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
// Cheap ice: deep body, bright fresnel rim, a little self-glow. No lights.
const ICE_FRAGMENT = /* glsl */ `
  uniform vec3 uDeep, uIce, uRim;
  uniform float uGlow;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.2);
    vec3 col = mix(uDeep, uIce, 0.35 + 0.65 * f) + uRim * f * 0.9;
    gl_FragColor = vec4(col * (0.75 + uGlow), 1.0);
  }`;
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

export class ShardSystem extends createSystem({}) {
  private shards: Shard[] = [];
  private spikes: Spike[] = [];
  private root!: Object3D;
  private cast?: CastSystem;
  private shardGeometry!: BufferGeometry;
  private spikeGeometry!: BufferGeometry;
  private iceMaterial!: ShaderMaterial;
  private trailMaterials: ShaderMaterial[] = [];

  init(): void {
    this.cast = this.world.getSystem(CastSystem);
    const c = settings.ice;
    this.root = new Object3D();
    this.root.name = 'Ice shards';
    const rootEntity = this.world.createTransformEntity(this.root);

    // Crystal: base on y = 0, apex at y = 1. Shard: centred, apex pointing -Z.
    this.shardGeometry = createCrystalGeometry({ seed: 3.1, sides: 6, taper: 0.08, roughness: 0.2, bend: 0 });
    this.shardGeometry.translate(0, -0.45, 0);
    this.shardGeometry.rotateX(-Math.PI / 2);
    this.spikeGeometry = createCrystalGeometry({ seed: 9.4, sides: 5, taper: 0.1, roughness: 0.3, bend: 0.2 });

    this.iceMaterial = new ShaderMaterial({
      uniforms: {
        uDeep: { value: new Color(c.colorDeep) },
        uIce: { value: new Color(c.colorIce) },
        uRim: { value: new Color(c.colorRim) },
        uGlow: { value: 0.35 },
      },
      vertexShader: ICE_VERTEX,
      fragmentShader: ICE_FRAGMENT,
    });
    // Unit cylinder along +Y from 0 to 1, turned to run along +Z (behind a shard).
    const trailGeometry = new CylinderGeometry(1, 1, 1, 6, 1, true);
    trailGeometry.translate(0, 0.5, 0);
    trailGeometry.rotateX(Math.PI / 2);

    for (let i = 0; i < MAX_SHARDS; i++) {
      const mesh = new Mesh(this.shardGeometry, this.iceMaterial);
      mesh.layers.set(LAYER.WORLD);
      mesh.visible = false;
      mesh.frustumCulled = false;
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
      this.root.add(mesh, trail);
      this.shards.push({
        mesh, trail, alive: false, pos: new Vector3(), dir: new Vector3(), speed: 0, range: 0,
        travelled: 0, shatter: false, frostTrail: false, nextFrost: 0, size: 1,
      });
    }
    for (let i = 0; i < MAX_SPIKES; i++) {
      const mesh = new Mesh(this.spikeGeometry, this.iceMaterial);
      mesh.layers.set(LAYER.WORLD);
      mesh.visible = false;
      this.root.add(mesh);
      this.spikes.push({ mesh, alive: false, age: 0, height: 0 });
    }
    // Compile now so the first shot doesn't hitch (VR_BEST_PRACTICES: precompile).
    // (compile skips hidden objects, so show one of each for the call.)
    const sample = [this.shards[0].mesh, this.shards[0].trail, this.spikes[0].mesh];
    for (const o of sample) o.visible = true;
    this.renderer.compile(this.scene, this.camera);
    for (const o of sample) o.visible = false;

    this.cleanupFuncs.push(() => {
      rootEntity.dispose();
      this.shardGeometry.dispose();
      this.spikeGeometry.dispose();
      trailGeometry.dispose();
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

  update(delta: number): void {
    const dt = Math.min(delta, 0.05);
    for (const shard of this.shards) {
      if (!shard.alive) continue;
      const step = shard.speed * dt;
      shard.pos.addScaledVector(shard.dir, step);
      shard.travelled += step;
      if (shard.frostTrail) this.layTrail(shard);
      if (shard.pos.y <= 0 && shard.dir.y < 0) {
        // Back up onto the floor so the impact sits exactly where it crossed.
        shard.pos.addScaledVector(shard.dir, -shard.pos.y / shard.dir.y);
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
      const w = 0.14 + Math.random() * 0.1;
      spike.height = 0.25 + Math.random() * 0.4;
      spike.mesh.scale.set(w, 0.001, w);
      spike.age = 0;
      spike.alive = true;
      spike.mesh.visible = true;
    }
  }
}
