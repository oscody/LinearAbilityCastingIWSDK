import { Mesh, Vector3 } from '@iwsdk/core';
import { Ability, AbilityPhase } from './Ability.js';
import { createLightningMaterial, BoltPass } from '../materials/LightningMaterial.js';
import { createBoltRibbonGeometry } from '../assets/ProceduralGeometry.js';
import { ParticleShape } from '../particles/ParticleSystem.js';
import { RateEmitter } from '../particles/ParticleEngine.js';
import { DecalType } from '../effects/GroundDecals.js';
import { BurstMode } from '../effects/BurstSphere.js';
import { LAYER } from '../core/Layers.js';
import { frame } from '../core/FrameUniforms.js';
import { settings } from '../config/settings.js';
import { impField, hitCircle, nearestImps } from '../imps/impField.js';
import { getColor } from '../utils/color.js';
import { saturate, lerp, Easing, randRange } from '../utils/math.js';

/** Hard ceiling on filaments per bolt. The editor's `strands` slider clamps here. */
const MAX_STRANDS = 24;
/**
 * Samples along one filament. This is the ceiling on how fine a kink can be:
 * anything higher-frequency than one kink per two nodes just aliases, so
 * `jitterScale` above roughly `nodes / (2 × range)` stops adding detail.
 */
const NODES = 72;
/**
 * How many points along the bolt one frame's sparks are split between. Anything
 * lower and each batch reads as a starburst pinned to a single spot.
 */
const SPARK_BATCHES = 6;

/**
 * PORT NOTE: each particle system's soft edge, in metres (the source's values).
 * Applied only while a scene depth texture exists: without one (today, D2) the
 * soft edge hides every particle, so they use 0 = no soft edge instead.
 */
/**
 * PORT NOTE (Phase 6, v2 ladder): short extra bolts per cast -- the fork's
 * second spark, the chain's hops and the storm's sky strikes. Each slot is its
 * own small ribbon (glow + core, same shader: no new programs) and is only
 * drawn while in use. Three is enough: strikes roll one after another.
 */
const EXTRA_SLOTS = 3;
const EXTRA_STRANDS = 4;
/** Up to this many queued extra bolts per cast (more than slots: they take turns). */
const EXTRA_QUEUE = 8;
/** Metres above the floor a sky strike starts. */
const SKY_HEIGHT = 12;

const SOFT_FADE = { sparks: 0.25, motes: 0.4, smoke: 1.1, debris: 0.25 };

const _emit = {};
const _pos = new Vector3();
const _dir = new Vector3();
const _origin = new Vector3();
const _target = new Vector3();
const _axisA = new Vector3();
const _axisB = new Vector3();
const _extraA = new Vector3();
const _extraB = new Vector3();
const _up = new Vector3(0, 1, 0);
const _chainTo = new Int32Array(1); // Phase 10: the imp a chain hop jumps to

/**
 * THUNDER — a bolt thrown from the hand along the aimed line.
 *
 * One beat, short: a strike front races out from the caster's hand at `speed`
 * and a bundle of lightning filaments is drawn behind it; the bundle then holds
 * for `lifetime`, guttering and re-striking, and blows out over `fadeTime`.
 * Sparks come off it the whole way, the floor underneath takes a branching
 * electric burn and a dark scorch, and the far end gets a shell of ionised air.
 *
 * Everything is generated: the bolt is a strip of camera-facing ribbon whose
 * every vertex is placed by the vertex shader, the burns are shaders on quads,
 * and the sparks, motes, smoke and debris are GPU particles. Nothing is loaded
 * from disk and nothing is a texture.
 *
 * **The rule that makes the editor work.** `IceAbility` keeps a pool of spike
 * records holding nothing but dice rolls; this ability does not even need that,
 * because the *entire* path lives in the shader. A cast captures exactly one
 * number — `_seed`, so two casts do not draw the identical bolt — and resolves
 * every metre, radian and second against `settings.thunder` each frame, on a
 * zero-length frame included. Dragging `jitter` re-kinks a bolt that is already
 * in the air; dragging `spread` re-fans it; dragging `handHeight` lifts the end
 * that leaves the caster. That is the point of pausing with **P** mid-strike.
 *
 * The only other things a cast captures are timestamps. Those are events.
 */
export class ThunderAbility extends Ability {
  constructor(context) {
    super('thunder', context);
  }

  /* ------------------------------------------------------------------ */
  /* Construction                                                        */
  /* ------------------------------------------------------------------ */

  createShaders() {
    this.geometry = createBoltRibbonGeometry(NODES, MAX_STRANDS);

    // Two passes over the same filaments: a wide, soft halo underneath and the
    // hot core on top. Drawing the halo as real ribbon rather than faking it
    // with bloom is what keeps the glow *attached* to every kink.
    this.glowMaterial = createLightningMaterial(BoltPass.GLOW);
    this.coreMaterial = createLightningMaterial(BoltPass.CORE);
    this.boltMaterials = [this.glowMaterial, this.coreMaterial];

    this.meshes = [];
    for (const [index, material] of this.boltMaterials.entries()) {
      const mesh = new Mesh(this.geometry, material);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.layers.set(LAYER.VFX);
      // Halo first so the core adds on top of it.
      mesh.renderOrder = 11 + index * 2;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }

    // Extra bolts (fork, chain hops, sky strikes): slots that draw, and a queue
    // of bolts waiting for one. All allocated here, none per cast.
    this.extraSlots = [];
    for (let i = 0; i < EXTRA_SLOTS; i++) {
      const geometry = createBoltRibbonGeometry(NODES, EXTRA_STRANDS);
      const materials = [createLightningMaterial(BoltPass.GLOW), createLightningMaterial(BoltPass.CORE)];
      const meshes = materials.map((material, index) => {
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.layers.set(LAYER.VFX);
        mesh.renderOrder = 11 + index * 2;
        mesh.visible = false;
        this.group.add(mesh);
        return mesh;
      });
      this.extraSlots.push({
        geometry, materials, meshes, bolt: null,
        state: { origin: new Vector3(), target: new Vector3(), side: new Vector3(), progress: 0, fade: 1, seed: 0, strands: 1, config: null }
      });
    }
    this.extraQueue = [];
    for (let i = 0; i < EXTRA_QUEUE; i++) {
      this.extraQueue.push({
        used: false, slot: null, start: 0, grow: 0.05, life: 0.2, fadeOut: 0.2,
        from: new Vector3(), to: new Vector3(), sag: 0, spread: 0.05, strands: 1,
        seed: 0, popped: false, pop: 1, grounded: true, shake: false
      });
    }
    /** Seconds after impact the last extra bolt is gone; the cast lives that long. */
    this._extraEnd = 0;

    /** Re-rolled per cast so no two bolts draw the same shape. */
    this._seed = 0;
    this._strandCount = 1;
    /** Metres of front travel already paid out in ground burns. */
    this._burnDistance = 0;

    // PORT NOTE (Phase 6, v2 ladder): Spark and Arc fire from the real hand to
    // a 3D point instead of the fixed hand offsets over the floor line.
    this._posed = false;
    this._poseHand = new Vector3();
    this._poseTarget = new Vector3();
    /** False when a posed spark ends in the air: no floor marks under it. */
    this._grounded = true;
    // Arc (level 4): held while the trigger is down, steered by the hand.
    this._held = false;
    /** Seconds after impact the hand let go (null = still holding). */
    this._releasedAt = null;
    this._arcTimer = 0;
    this._arcLast = new Vector3();
    /** Bumped per cast, so a holder can tell its cast from a recycled one. */
    this.castSerial = 0;

    // Scratch state handed to both materials each frame. One object, reused —
    // syncing the bolt allocates nothing.
    this._state = {
      origin: new Vector3(),
      target: new Vector3(),
      side: new Vector3(),
      progress: 0,
      fade: 1,
      seed: 0,
      strands: 1,
      config: null
    };
  }

  createParticles() {
    const particles = this.ctx.particles;

    // Sparks: velocity-stretched streaks under gravity. The signature of the
    // reference frame, and the reason this system asks for `stretch`.
    this.sparks = particles.get('thunder.sparks', {
      capacity: 4000,
      shape: ParticleShape.STREAK,
      additive: true,
      stretch: true,
      softFade: 0.25
    });
    this.sparks.uniforms.uDrag.value = 1.4;
    this.sparks.uniforms.uEndSize.value = 0.25;
    this.sparks.uniforms.uSizeIn.value = 0.02;
    this.sparks.uniforms.uFadeIn.value = 0.03;
    this.sparks.uniforms.uFadeOut.value = 0.45;

    // The slow ionised motes that hang in the air around the bolt.
    this.motes = particles.get('thunder.motes', {
      capacity: 2400,
      shape: ParticleShape.SOFT,
      additive: true,
      curl: true,
      softFade: 0.4
    });
    this.motes.uniforms.uDrag.value = 1.6;
    this.motes.uniforms.uEndSize.value = 0.15;
    this.motes.uniforms.uSizeIn.value = 0.06;
    this.motes.uniforms.uFadeIn.value = 0.08;
    this.motes.uniforms.uFadeOut.value = 0.4;

    // Haze off the scorched floor. Non-additive so it genuinely occludes.
    this.smoke = particles.get('thunder.smoke', {
      capacity: 2000,
      shape: ParticleShape.SMOKE,
      additive: false,
      curl: true,
      cheapSmoke: true, // PORT NOTE: one noise octave on the Quest (Phase 6 step 2)
      softFade: 1.1
    });
    this.smoke.uniforms.uDrag.value = 1.8;
    this.smoke.uniforms.uEndSize.value = 3.0;
    this.smoke.uniforms.uSizeIn.value = 0.12;
    this.smoke.uniforms.uFadeIn.value = 0.16;
    this.smoke.uniforms.uFadeOut.value = 0.3;

    // Chips blown off the floor under the strike.
    this.debris = particles.get('thunder.debris', {
      capacity: 1600,
      shape: ParticleShape.CHIP,
      additive: false,
      lit: true,
      softFade: 0.25
    });
    this.debris.uniforms.uDrag.value = 0.25;
    this.debris.uniforms.uEndSize.value = 0.8;
    this.debris.uniforms.uFadeOut.value = 0.7;

    this.sparkEmitter = new RateEmitter();
    this.moteEmitter = new RateEmitter();
    this.smokeEmitter = new RateEmitter();
    this.debrisEmitter = new RateEmitter();
  }

  /* ------------------------------------------------------------------ */
  /* Timing                                                              */
  /* ------------------------------------------------------------------ */

  get instanceCount() {
    // Two passes over the same filaments.
    let extra = 0;
    for (const slot of this.extraSlots) if (slot.meshes[0].visible) extra += slot.geometry.instanceCount * 2;
    return this._strandCount * this.meshes.length + extra;
  }

  /** The bolt holds after it lands, then blows out. */
  get impactDuration() {
    // PORT NOTE (Phase 6): held open until the last extra bolt has gone; the
    // main bolt keeps its own timing (`_mainFade`).
    return Math.max(this._mainHold, this._extraEnd);
  }

  /** Seconds the main bolt holds after it lands. */
  get _mainHold() {
    const hold = Math.max(0.05, this.config.lifetime * settings.global.lifetime);
    // A held arc lasts until the hand lets go, up to `lifetime`.
    return this._held && this._releasedAt !== null ? Math.max(0.05, Math.min(hold, this._releasedAt)) : hold;
  }

  /** 1 while the main bolt holds, then down to 0 over `fadeTime` (the source's curve). */
  _mainFade() {
    if (this.phase === AbilityPhase.TRAVEL) return 1;
    const since = this.phase === AbilityPhase.IMPACT ? this.impactTime : this.impactDuration + this.fadeTime;
    const over = since - this._mainHold;
    return over <= 0 ? 1 : 1 - Easing.inCubic(saturate(over / Math.max(0.05, this.config.fadeTime)));
  }

  get fadeDuration() {
    // PORT NOTE (Phase 6): if the extras held the cast open past the main
    // bolt's own fade, there is nothing left to fade.
    const left = this._mainHold + this.config.fadeTime - this.impactDuration;
    return Math.max(0.05, left);
  }

  /** Lightning gutters where ice glints — a hard, quantised stutter. */
  lightShimmer() {
    const c = this.config;
    const step = Math.floor(this.age * Math.max(1, c.lightFlickerSpeed));
    // Deterministic hash of the step index: the light snaps between levels on
    // the same clock the bolt's own flicker runs on.
    const noise = Math.abs(Math.sin(step * 127.1) * 43758.5453) % 1;
    return 1 - saturate(c.lightFlicker) * noise;
  }

  /* ------------------------------------------------------------------ */
  /* Geometry of the bolt — every metre resolved from live settings       */
  /* ------------------------------------------------------------------ */

  /**
   * Where the bolt leaves the caster, in world space.
   *
   * The base class puts `origin` on the floor because that is what the aim
   * indicator targets; a bolt comes out of a hand, so the offsets are applied
   * here rather than baked into the cast.
   */
  _handPoint(out) {
    if (this._posed) return out.copy(this._poseHand);
    const c = this.config;
    out
      .copy(this.origin)
      .addScaledVector(this.direction, c.handForward)
      .addScaledVector(this.side, c.handSide);
    out.y = c.handHeight + this.casterY; // above the ground the caster stands on
    return out;
  }

  /** Where it lands. */
  _impactPoint(out) {
    if (this._posed) {
      out.copy(this._poseTarget);
      // Storm (no `form`) aims at the floor arrow and lands just above it, as
      // the source's bolt does; Spark and Arc land exactly where the hand points.
      if (!this.config.form && this._grounded) out.y = this.config.endHeight;
      return out;
    }
    this.pointAt(1, out);
    out.y = this.config.endHeight;
    return out;
  }

  /**
   * A point on the bolt's *axis* at `s` along it, 0..1.
   *
   * This mirrors the first stage of the vertex shader exactly — the same lerp,
   * the same sag — so the sparks and burns the CPU spawns sit on the bolt the
   * GPU actually draws instead of near it.
   */
  _axisPoint(s, out) {
    const t = saturate(s);
    // PORT NOTE (Phase 6): a plain lerp between the two ends, so it also holds
    // for a posed (hand-fired) bolt. Identical to the source's version otherwise,
    // including Phase 7's lift by `casterY` (it is in `_handPoint`).
    out.lerpVectors(this._handPoint(_axisA), this._impactPoint(_axisB), t);
    out.y += this.config.sag * Math.sin(t * Math.PI);
    return out;
  }

  /**
   * PORT NOTE (Phase 6): aim the next cast from a real hand (every thunder
   * form since the owner's call, 2026-12-06; Storm's target is the floor arrow).
   * Called by AbilityManager before `spawn()`; `null` = the source's bolt.
   * @param {{hand: Vector3, target: Vector3}|null} pose
   */
  setPose(pose) {
    this._posed = !!pose;
    if (!pose) return;
    this._poseHand.copy(pose.hand);
    this._poseTarget.copy(pose.target);
    // On the ground (the arena floor or the raised platform), not in the air.
    this._grounded = pose.target.y < this.floorY(pose.target.x, pose.target.z) + 0.05;
  }

  /**
   * PORT NOTE (Phase 6): move a held arc (level 4) to follow the hand. Also
   * moves the floor line under it, so burns and the light follow.
   */
  steer(pose, origin, direction, distance) {
    if (!this._held || this._releasedAt !== null) return;
    this.setPose(pose);
    this.origin.set(origin.x, 0, origin.z);
    this.direction.copy(direction).setY(0).normalize();
    this.side.crossVectors(this.direction, _up).normalize();
    this.length = Math.max(0.1, distance);
    if (this.phase !== AbilityPhase.TRAVEL) { this.front = this.length; this.u = 1; }
  }

  /** The hand let go of a held arc: it blows out now. */
  letGo() {
    if (!this._held || this._releasedAt !== null) return;
    this._releasedAt = this.phase === AbilityPhase.TRAVEL ? 0 : this.impactTime;
  }

  /** True while a held arc is still following the hand. */
  get holding() {
    return this.isActive && this._held && this._releasedAt === null && this._mainFade() >= 1;
  }

  /** While an arc is held: burns where it touches the floor, sparks, a rumble. */
  _arcFx(dt) {
    const c = this.config;
    const g = settings.global;
    this._arcTimer -= dt;
    this._impactPoint(_pos);
    // Phase 10: the held arc hurts what it touches, in 0.1 s ticks.
    this._impTick -= dt;
    if (this._impTick <= 0 && impField.pool) {
      this._impTick = 0.1;
      hitCircle(impField.pool, _pos.x, _pos.z, c.hitRadius, { damage: c.arcDps * 0.1 });
    }
    const moved = Math.hypot(_pos.x - this._arcLast.x, _pos.z - this._arcLast.z);
    if (this._arcTimer <= 0 || moved > 1 / Math.max(0.05, c.arcRate)) {
      this._arcTimer = 0.25;
      this._arcLast.copy(_pos);
      if (this._grounded) {
        _target.set(_pos.x, this.floorY(_pos.x, _pos.z), _pos.z);
        this.ctx.decals.spawn(DecalType.ARC, _target, {
          radius: c.arcRadius * randRange(0.8, 1.2),
          life: c.arcLife,
          width: c.arcBranches,
          intensity: c.arcIntensity,
          colorA: getColor(c.colorEmber),
          colorB: getColor(c.colorArc)
        });
        if (c.scorchIntensity > 0) {
          this.ctx.decals.spawn(DecalType.SCORCH, _target, {
            radius: c.scorchRadius * randRange(0.8, 1.3),
            life: c.scorchLife,
            intensity: c.scorchIntensity,
            colorA: getColor(c.colorScorch),
            colorB: getColor(c.colorEmber),
            height: 0.015
          });
        }
      }
      _emit.position = _pos;
      _emit.radius = 0.12;
      _emit.direction = _dir.set(0, 1, 0);
      _emit.speed = c.sparkSpeed * 1.6;
      _emit.speedVariance = 0.85;
      _emit.spread = 1.0;
      _emit.inherit = null;
      _emit.anchor = null;
      _emit.size = 0.18;
      _emit.sizeVariance = 0.8;
      _emit.life = c.sparkLifetime;
      _emit.lifeVariance = 0.6;
      _emit.spin = 0;
      _emit.tint = null;
      _emit.time = frame.uTime.value;
      this.sparks.emit(Math.round(c.burstSparks * 0.4 * g.particleCount), _emit);
    }
    this.ctx.shake.rumble(c.rumble * g.cameraShake, dt);
  }

  /** Half-width of the bundle at `s`, metres — how far sparks may be thrown. */
  _bundleRadius(s) {
    const c = this.config;
    return lerp(c.spreadNear, c.spread, Math.pow(saturate(s), Math.max(0.01, c.spreadCurve)));
  }

  /* ------------------------------------------------------------------ */
  /* Casting                                                             */
  /* ------------------------------------------------------------------ */

  onSpawn() {
    this.sparkEmitter.reset();
    this.moteEmitter.reset();
    this.smokeEmitter.reset();
    this.debrisEmitter.reset();
    this._burnDistance = 0;

    // The one thing a cast captures. Everything else is resolved per frame.
    this._seed = Math.random() * 100;

    this._resetExtras();
    this.castSerial++;
    this._held = this._posed && this.config.form === 'arc';
    this._releasedAt = null;
    this._arcTimer = 0;
    this._impTick = 0;
    this._arcLast.set(1e9, 0, 1e9);
    this._syncUniforms(1);
    this._muzzleFx();

    // Fork (level 2): a second spark from the hand, beside the first.
    const c = this.config;
    if ((c.fork ?? 0) > 0) {
      this._handPoint(_extraA);
      this._impactPoint(_extraB);
      const flat = Math.hypot(_extraB.x - _extraA.x, _extraB.z - _extraA.z);
      const sideways = (Math.random() < 0.5 ? -1 : 1) * flat * 0.22;
      _extraB.addScaledVector(this.side, sideways).addScaledVector(this.direction, -flat * 0.12);
      const travel = flat / Math.max(1, c.speed * settings.global.speed);
      this._queueExtra(_extraA, _extraB, 0, {
        grow: Math.max(0.03, travel), life: this._mainHold, fadeOut: c.fadeTime,
        sag: 0, spread: c.spread, strands: c.strands, pop: 0.7, grounded: this._grounded
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Extra bolts (Phase 6 v2): fork, chain hops, sky strikes              */
  /* ------------------------------------------------------------------ */

  _resetExtras() {
    for (const bolt of this.extraQueue) { bolt.used = false; bolt.slot = null; }
    for (const slot of this.extraSlots) {
      slot.bolt = null;
      slot.geometry.instanceCount = 1;
      for (const mesh of slot.meshes) mesh.visible = false;
    }
    this._extraEnd = 0;
  }

  /**
   * Queue an extra bolt from `from` to `to`, starting `delay` seconds after
   * now. Timings are in seconds; `pop` scales the hit at `to` (0 = none).
   */
  _queueExtra(from, to, delay, o) {
    const bolt = this.extraQueue.find((b) => !b.used);
    if (!bolt) return;
    bolt.used = true;
    bolt.slot = null;
    bolt.popped = false;
    bolt.start = this.age + delay;
    bolt.from.copy(from);
    bolt.to.copy(to);
    bolt.grow = o.grow; bolt.life = o.life; bolt.fadeOut = o.fadeOut;
    bolt.sag = o.sag; bolt.spread = o.spread; bolt.strands = o.strands;
    bolt.pop = o.pop; bolt.grounded = o.grounded; bolt.shake = !!o.shake;
    bolt.seed = Math.random() * 100;
    // Keep the cast alive until it is gone (seconds after impact).
    const end = bolt.start + bolt.grow + bolt.life + bolt.fadeOut;
    const impactAge = this.phase === AbilityPhase.TRAVEL ? this.age + (this.length - this.front) / Math.max(1, this.config.speed * settings.global.speed) : this.age - this.impactTime;
    this._extraEnd = Math.max(this._extraEnd, end - impactAge);
  }

  /** Draw, pop and retire the queued extra bolts. */
  _updateExtras() {
    const c = this.config;
    for (const bolt of this.extraQueue) {
      if (!bolt.used) continue;
      const local = this.age - bolt.start;
      if (local < 0) continue;
      const total = bolt.grow + bolt.life + bolt.fadeOut;
      if (local >= total) {
        if (bolt.slot) { for (const mesh of bolt.slot.meshes) mesh.visible = false; bolt.slot.bolt = null; }
        bolt.used = false;
        bolt.slot = null;
        continue;
      }
      if (!bolt.slot) {
        bolt.slot = this.extraSlots.find((slot) => !slot.bolt) ?? null;
        if (!bolt.slot) continue; // all busy: wait for one (it starts a little late)
        bolt.slot.bolt = bolt;
      }
      const progress = saturate(local / Math.max(0.001, bolt.grow));
      if (progress >= 1 && !bolt.popped) { bolt.popped = true; this._extraPop(bolt); }
      const over = local - bolt.grow - bolt.life;
      const fade = over <= 0 ? 1 : 1 - Easing.inCubic(saturate(over / Math.max(0.01, bolt.fadeOut)));

      const slot = bolt.slot;
      const st = slot.state;
      st.origin.copy(bolt.from);
      st.target.copy(bolt.to);
      st.side.copy(this.side);
      st.progress = progress;
      st.fade = fade;
      st.seed = bolt.seed;
      st.strands = Math.max(1, Math.min(EXTRA_STRANDS, Math.round(bolt.strands)));
      st.config = c;
      slot.geometry.instanceCount = st.strands;
      for (const material of slot.materials) {
        material.userData.sync(st);
        material.uniforms.uSag.value = bolt.sag;
        material.uniforms.uSpread.value = bolt.spread;
        material.uniforms.uSpreadNear.value = Math.min(c.spreadNear, bolt.spread);
      }
      for (const mesh of slot.meshes) mesh.visible = true;
    }
  }

  /** The hit where an extra bolt lands: sparks, a burn, a light punch. */
  _extraPop(bolt) {
    if (bolt.pop <= 0) return;
    const c = this.config;
    const g = settings.global;
    // Phase 10: a fork, chain hop or sky strike hurts where it lands.
    if (impField.pool) {
      hitCircle(impField.pool, bolt.to.x, bolt.to.z, c.hitRadius * bolt.pop, { damage: c.damage * 0.6 * bolt.pop, knock: 0.3 });
    }
    // Sky strikes land on the main bolt's line, which is already burnt: their
    // own decals were invisible extra overdraw (~2 ms at level 9 on the Quest).
    if (bolt.grounded && !bolt.shake) {
      _extraA.set(bolt.to.x, this.floorY(bolt.to.x, bolt.to.z), bolt.to.z);
      this.ctx.decals.spawn(DecalType.ARC, _extraA, {
        radius: c.arcRadius * 1.6 * bolt.pop,
        life: c.arcLife,
        width: c.arcBranches,
        intensity: c.arcIntensity,
        colorA: getColor(c.colorEmber),
        colorB: getColor(c.colorArc)
      });
      if (c.scorchIntensity > 0) {
        this.ctx.decals.spawn(DecalType.SCORCH, _extraA, {
          radius: c.scorchRadius * 2 * bolt.pop,
          life: c.scorchLife,
          intensity: c.scorchIntensity,
          colorA: getColor(c.colorScorch),
          colorB: getColor(c.colorEmber),
          height: 0.015
        });
      }
    }
    _emit.position = bolt.to;
    _emit.radius = 0.2;
    _emit.direction = _dir.set(0, 1, 0);
    _emit.speed = c.sparkSpeed * 2;
    _emit.speedVariance = 0.85;
    _emit.spread = 1.0;
    _emit.inherit = null;
    _emit.anchor = null;
    _emit.size = 0.2;
    _emit.sizeVariance = 0.8;
    _emit.life = c.sparkLifetime * 1.3;
    _emit.lifeVariance = 0.6;
    _emit.spin = 0;
    _emit.tint = null;
    _emit.time = frame.uTime.value;
    this.sparks.emit(Math.round(c.burstSparks * 0.6 * bolt.pop * g.particleCount), _emit);
    this.lightBoost += c.lightIntensity * 0.6 * bolt.pop * g.explosionIntensity;
    if (bolt.shake) {
      // A sky strike lands like a small impact: a jolt and a flash.
      this.ctx.shake.add(c.impactShake * 0.5 * bolt.pop * g.explosionIntensity * g.cameraShake, 1 / Math.max(0.1, c.shakeDuration), 26);
      this.ctx.flash.trigger(getColor(c.colorFlash), c.impactFlash * 0.5 * bolt.pop * g.explosionIntensity);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Feedback                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * Push the live settings and the current cast state into both bolt passes.
   * @param {number} fade 1 while the bolt is lit, ramping to 0 as it blows out
   */
  _syncUniforms(fade) {
    const c = this.config;
    const g = settings.global;
    const state = this._state;

    const hasDepth = !!frame.uSceneDepth.value;
    this.sparks.uniforms.uSoftFade.value = hasDepth ? SOFT_FADE.sparks : 0;
    this.motes.uniforms.uSoftFade.value = hasDepth ? SOFT_FADE.motes : 0;
    this.smoke.uniforms.uSoftFade.value = hasDepth ? SOFT_FADE.smoke : 0;
    this.debris.uniforms.uSoftFade.value = hasDepth ? SOFT_FADE.debris : 0;

    this._handPoint(state.origin);
    this._impactPoint(state.target);
    state.side.copy(this.side);
    state.progress = this.phase === AbilityPhase.TRAVEL ? this.u : 1;
    state.fade = fade;
    state.seed = this._seed;
    // PORT NOTE (Phase 6): the level-merged settings, so the bolt's shape and
    // colours follow the spell level (the source read settings.thunder).
    state.config = c;

    this._strandCount = Math.max(1, Math.min(MAX_STRANDS, Math.round(c.strands)));
    state.strands = this._strandCount;
    this.geometry.instanceCount = this._strandCount;

    for (const material of this.boltMaterials) material.userData.sync(state);

    /* --- the particle systems, all four of them --- */
    this.sparks.setGradient(
      getColor(c.colorSparkA),
      getColor(c.colorSparkB),
      getColor(c.colorSparkC),
      getColor(c.colorSparkD)
    );
    this.sparks.uniforms.uGravity.value.set(0, c.sparkGravity, 0);
    this.sparks.uniforms.uSizeScale.value = c.sparkSize * g.particleSize * 7;
    this.sparks.uniforms.uLifeScale.value = c.sparkLifetime * 0.5 * g.particleLifetime;
    this.sparks.uniforms.uSpeedScale.value = g.particleSpeed;
    this.sparks.uniforms.uOpacity.value = g.opacity;
    this.sparks.uniforms.uGlow.value = c.glow * 0.6 * g.glow;
    this.sparks.uniforms.uStretch.value = c.sparkStretch;
    this.sparks.uniforms.uTurbulence.value = 0.25 * g.turbulence;

    this.motes.setGradient(
      getColor(c.colorMoteA),
      getColor(c.colorMoteB),
      getColor(c.colorMoteC),
      getColor(c.colorMoteD)
    );
    this.motes.uniforms.uGravity.value.set(0, c.moteRise, 0);
    this.motes.uniforms.uSizeScale.value = c.moteSize * g.particleSize * 7;
    this.motes.uniforms.uLifeScale.value = c.moteLifetime * 0.5 * g.particleLifetime;
    this.motes.uniforms.uSpeedScale.value = g.particleSpeed;
    this.motes.uniforms.uOpacity.value = g.opacity;
    this.motes.uniforms.uGlow.value = 0.9 * g.glow;
    this.motes.uniforms.uTurbulence.value = c.moteTurbulence * g.turbulence;

    this.smoke.setGradient(
      getColor(c.colorSmokeA),
      getColor(c.colorSmokeB),
      getColor(c.colorSmokeC),
      getColor(c.colorSmokeD)
    );
    this.smoke.uniforms.uGravity.value.set(0, c.smokeRise, 0);
    this.smoke.uniforms.uSizeScale.value = c.smokeSize * g.particleSize;
    this.smoke.uniforms.uLifeScale.value = c.smokeLifetime * 0.5 * g.particleLifetime;
    this.smoke.uniforms.uSpeedScale.value = c.smokeSpeed * g.particleSpeed;
    this.smoke.uniforms.uOpacity.value = c.smokeOpacity * g.opacity;
    this.smoke.uniforms.uTurbulence.value = 0.35 * g.turbulence;

    this.debris.setGradient(
      getColor(c.colorDebrisA),
      getColor(c.colorDebrisB),
      getColor(c.colorDebrisC),
      getColor(c.colorDebrisD)
    );
    this.debris.uniforms.uGravity.value.set(0, c.debrisGravity, 0);
    this.debris.uniforms.uSizeScale.value = c.debrisSize * g.particleSize * 7;
    this.debris.uniforms.uLifeScale.value = g.particleLifetime;
    this.debris.uniforms.uSpeedScale.value = g.particleSpeed;
    this.debris.uniforms.uOpacity.value = g.opacity;
  }

  /** The flash at the caster's hand as the bolt leaves it. */
  _muzzleFx() {
    const c = this.config;
    const g = settings.global;

    this._handPoint(_pos);

    this.ctx.bursts.spawn(BurstMode.STORM, _pos, {
      radius: c.muzzleSize * 0.2,
      endRadius: c.muzzleSize * g.explosionIntensity,
      life: 0.3,
      intensity: c.muzzleIntensity,
      opacity: 0.9,
      fresnel: 1.5,
      displace: 0.5,
      colorA: getColor(c.colorMuzzleA),
      colorB: getColor(c.colorMuzzleB),
      colorC: getColor(c.colorMuzzleC)
    });

    _emit.position = _pos;
    _emit.radius = 0.18;
    _emit.direction = _dir.copy(this.direction);
    _emit.speed = c.sparkSpeed * 1.5;
    _emit.speedVariance = 0.8;
    _emit.spread = 0.85;
    _emit.inherit = null;
    _emit.anchor = null;
    _emit.size = 0.2;
    _emit.sizeVariance = 0.7;
    _emit.life = c.sparkLifetime;
    _emit.lifeVariance = 0.5;
    _emit.spin = 0;
    _emit.tint = null;
    _emit.time = frame.uTime.value;
    this.sparks.emit(Math.round(40 * g.particleCount), _emit);

    this.ctx.flash.trigger(getColor(c.colorCastFlash), c.castFlash * g.explosionIntensity);
    this.lightBoost = c.lightIntensity * 0.8 * g.explosionIntensity;
  }

  /**
   * Sparks, motes, smoke and debris shed along the length of the bolt.
   * @param {number} scale 0..1 — thinned out once the bolt is only holding
   */
  _boltFx(dt, scale) {
    const c = this.config;
    const g = settings.global;
    const time = frame.uTime.value;
    // Only the drawn part of the bolt is allowed to throw anything.
    const reach = this.phase === AbilityPhase.TRAVEL ? Math.max(0.02, this.u) : 1;

    let sparkCount = Math.round(this.sparkEmitter.tick(dt, c.sparkRate * scale) * g.particleCount);
    if (sparkCount > 0) {
      _emit.direction = _dir.copy(this.direction).multiplyScalar(0.45).setY(0.55).normalize();
      _emit.speed = c.sparkSpeed;
      _emit.speedVariance = 0.85;
      _emit.spread = 1.0;
      _emit.inherit = null;
      _emit.anchor = null;
      _emit.size = 0.16;
      _emit.sizeVariance = 0.7;
      _emit.life = c.sparkLifetime;
      _emit.lifeVariance = 0.55;
      _emit.spin = 0;
      _emit.tint = null;
      _emit.time = time;

      // Spread the frame's sparks over several points along the bolt rather
      // than firing them all from one. A beam sheds along its whole length, and
      // a single origin makes every batch read as a starburst — which is very
      // obviously wrong once you look at it.
      const batches = Math.min(sparkCount, SPARK_BATCHES);
      const per = Math.ceil(sparkCount / batches);
      while (sparkCount > 0) {
        // PORT NOTE (Phase 6): a bolt from the player's own hand sheds nothing
        // in its first third -- streaks that close to the eye read as wedges.
        const s = randRange(this._posed ? 0.35 : 0.05, 1) * reach;
        this._axisPoint(s, _pos);
        _emit.position = _pos;
        _emit.radius = this._bundleRadius(s) * 1.1 + 0.05;
        this.sparks.emit(Math.min(per, sparkCount), _emit);
        sparkCount -= per;
      }
    }

    const moteCount = Math.round(this.moteEmitter.tick(dt, c.moteRate * scale) * g.particleCount);
    if (moteCount > 0) {
      const s = Math.random() * reach;
      this._axisPoint(s, _pos);
      _emit.position = _pos;
      _emit.radius = this._bundleRadius(s) * 1.6 + 0.2;
      _emit.direction = _dir.set(0, 1, 0);
      _emit.speed = c.moteSpeed;
      _emit.speedVariance = 0.8;
      _emit.spread = 1.0;
      _emit.size = 0.08;
      _emit.sizeVariance = 0.6;
      _emit.life = c.moteLifetime;
      _emit.lifeVariance = 0.5;
      _emit.spin = 0;
      _emit.time = time;
      this.motes.emit(moteCount, _emit);
    }

    const smokeCount = Math.round(this.smokeEmitter.tick(dt, c.smokeRate * scale) * g.particleCount);
    if (smokeCount > 0) {
      // Smoke comes off the *floor*, not the bolt — it is the scorch burning.
      this.pointAt(Math.random() * reach, _pos);
      _pos.y = this.floorY(_pos.x, _pos.z) + 0.15;
      _emit.position = _pos;
      _emit.radius = c.scorchRadius * 2.5;
      _emit.direction = _dir.set(0, 1, 0);
      _emit.speed = c.smokeSpeed;
      _emit.speedVariance = 0.7;
      _emit.spread = 0.9;
      _emit.size = 0.8;
      _emit.sizeVariance = 0.5;
      _emit.life = c.smokeLifetime;
      _emit.lifeVariance = 0.4;
      _emit.spin = 0.4;
      _emit.time = time;
      this.smoke.emit(smokeCount, _emit);
    }

    const debrisCount = Math.round(this.debrisEmitter.tick(dt, c.debrisRate * scale) * g.particleCount);
    if (debrisCount > 0) {
      this.pointAt(Math.random() * reach, _pos);
      _pos.y = this.floorY(_pos.x, _pos.z) + 0.06;
      _emit.position = _pos;
      _emit.radius = c.scorchRadius * 1.8;
      _emit.direction = _dir.copy(this.direction).multiplyScalar(0.3).setY(1).normalize();
      _emit.speed = c.debrisSpeed;
      _emit.speedVariance = 0.75;
      _emit.spread = 0.8;
      _emit.size = 0.1;
      _emit.sizeVariance = 0.7;
      _emit.life = c.debrisLifetime;
      _emit.lifeVariance = 0.5;
      _emit.spin = 8;
      _emit.time = time;
      this.debris.emit(debrisCount, _emit);
    }
  }

  /** Burns laid on the floor as the strike front passes over it. */
  _groundFx() {
    if (!this._grounded) return;
    const c = this.config;
    const step = 1 / Math.max(0.05, c.arcRate);

    while (this.front - this._burnDistance >= step) {
      this._burnDistance += step;
      const s = saturate(this._burnDistance / this.length);
      this.pointAt(s, _pos);
      // Jittered off the axis so the marks do not read as a dotted line.
      const wander = this._bundleRadius(s) * 0.8;
      _pos.x += this.side.x * randRange(-wander, wander);
      _pos.z += this.side.z * randRange(-wander, wander);

      this.ctx.decals.spawn(DecalType.ARC, _pos, {
        radius: c.arcRadius * randRange(0.7, 1.2),
        life: c.arcLife,
        width: c.arcBranches,
        intensity: c.arcIntensity,
        colorA: getColor(c.colorEmber),
        colorB: getColor(c.colorArc)
      });

      this.ctx.decals.spawn(DecalType.SCORCH, _pos, {
        radius: c.scorchRadius * randRange(0.7, 1.3),
        life: c.scorchLife,
        intensity: c.scorchIntensity,
        colorA: getColor(c.colorScorch),
        colorB: getColor(c.colorEmber),
        height: 0.015
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Phases                                                              */
  /* ------------------------------------------------------------------ */

  /** Phase 10: imps along the bolt, out to `upTo` metres, once each a cast. */
  _hurtAlong(upTo) {
    const c = this.config;
    this.impHits.sweep(this.origin.x, this.origin.z, this.direction.x, this.direction.z, upTo, c.hitWidth, { damage: c.damage, knock: 0.3 });
  }

  onTravel(dt) {
    this._hurtAlong(this.front);
    this._syncUniforms(1);

    // The light rides the tip of the bolt, not the floor under it. `advance()`
    // has already put `position` on the ground line, so lift it onto the axis.
    this._axisPoint(this.u, this.position);

    this._boltFx(dt, 1);
    this._groundFx();
    this._updateExtras();

    this.ctx.shake.rumble(this.config.rumble * settings.global.cameraShake, dt);
  }

  onImpact() {
    const c = this.config;
    const g = settings.global;
    const time = frame.uTime.value;

    this._impactPoint(_pos);

    // Phase 10: the rest of the strip, a circle where it lands, the thunderclap.
    this._hurtAlong(this.length);
    const imps = impField.pool;
    if (imps) {
      this.pointAt(1, _target);
      hitCircle(imps, _target.x, _target.z, c.hitRadius, { damage: c.damage, knock: 0.5 }, this.impHits.mask);
      if (c.shockRadius > 1) hitCircle(imps, _target.x, _target.z, c.shockRadius * 0.6, { damage: c.shockDamage, knock: c.shockKnock });
    }

    /* the shell of ionised air */
    this.ctx.bursts.spawn(BurstMode.STORM, _pos, {
      radius: c.burstSize * 0.2,
      endRadius: c.burstSize * g.explosionIntensity,
      life: 0.7,
      intensity: c.burstIntensity,
      opacity: 0.9,
      fresnel: 1.6,
      displace: 0.6,
      squash: 0.8,
      colorA: getColor(c.colorBurstA),
      colorB: getColor(c.colorBurstB),
      colorC: getColor(c.colorBurstC)
    });

    /* the ring that snaps outward across the floor */
    this.pointAt(1, _target);
    // PORT NOTE (Phase 6): a spark that ends in the air leaves no floor marks.
    if (this._grounded) {
    this.ctx.decals.spawn(DecalType.SHOCKWAVE, _target, {
      radius: c.shockRadius * g.explosionIntensity,
      life: 0.6,
      width: 0.05,
      intensity: 1.0,
      colorA: getColor(c.colorShockA),
      colorB: getColor(c.colorShockB)
    });

    /* a wide burn where it grounded out */
    this.ctx.decals.spawn(DecalType.ARC, _target, {
      radius: c.arcRadius * 2.4,
      life: c.arcLife * 1.6,
      width: c.arcBranches,
      intensity: c.arcIntensity,
      colorA: getColor(c.colorEmber),
      colorB: getColor(c.colorArc)
    });
    this.ctx.decals.spawn(DecalType.SCORCH, _target, {
      radius: c.scorchRadius * 2.6,
      life: c.scorchLife * 1.4,
      intensity: c.scorchIntensity * 1.3,
      colorA: getColor(c.colorScorch),
      colorB: getColor(c.colorEmber),
      height: 0.015
    });
    }

    /* sparks and chips blown out of the strike */
    _emit.position = _pos;
    _emit.radius = 0.3;
    _emit.direction = _dir.copy(this.direction).multiplyScalar(0.5).setY(0.7).normalize();
    _emit.speed = c.sparkSpeed * 2.2;
    _emit.speedVariance = 0.85;
    _emit.spread = 1.0;
    _emit.inherit = null;
    _emit.anchor = null;
    _emit.size = 0.22;
    _emit.sizeVariance = 0.8;
    _emit.life = c.sparkLifetime * 1.5;
    _emit.lifeVariance = 0.6;
    _emit.spin = 0;
    _emit.tint = null;
    _emit.time = time;
    this.sparks.emit(Math.round(c.burstSparks * g.particleCount), _emit);

    _emit.position = _target;
    _emit.radius = c.scorchRadius * 2;
    _emit.direction = _dir.set(0, 1, 0);
    _emit.speed = c.debrisSpeed * 1.8;
    _emit.spread = 0.85;
    _emit.size = 0.14;
    _emit.life = c.debrisLifetime * 1.3;
    _emit.spin = 10;
    this.debris.emit(Math.round(c.burstDebris * g.particleCount), _emit);

    _emit.speed = c.smokeSpeed * 2.2;
    _emit.spread = 1.0;
    _emit.size = 1.5;
    _emit.life = c.smokeLifetime * 1.3;
    _emit.spin = 0.5;
    // PORT NOTE (Phase 6): no puff on levels without smoke (a spark is clean).
    if (c.smokeRate > 0) this.smoke.emit(Math.round(45 * g.particleCount), _emit);

    this.ctx.shake.add(
      c.impactShake * g.explosionIntensity * g.cameraShake,
      1 / Math.max(0.1, c.shakeDuration),
      26
    );
    this.ctx.flash.trigger(getColor(c.colorFlash), c.impactFlash * g.explosionIntensity);
    this.lightBoost = c.lightIntensity * 1.5 * g.explosionIntensity;

    // Chain (level 3): the spark jumps on along the floor, spot to spot.
    const hops = this._grounded ? Math.round(c.chain ?? 0) : 0;
    _extraA.set(_target.x, this.floorY(_target.x, _target.z), _target.z);
    for (let i = 0; i < hops; i++) {
      // Phase 10: it jumps to the nearest imp not yet hit (source: 5.2 m), else on along the floor.
      if (imps && nearestImps(imps, _extraA.x, _extraA.z, c.chainRange, 1, this.impHits.mask, _chainTo) > 0) {
        this.impHits.mask[_chainTo[0]] = 1;
        _extraB.set(imps.x[_chainTo[0]], 0, imps.z[_chainTo[0]]);
      } else _extraB.copy(_extraA)
        .addScaledVector(this.direction, randRange(1.4, 2.0))
        .addScaledVector(this.side, randRange(-0.9, 0.9));
      _extraB.y = this.floorY(_extraB.x, _extraB.z);
      this._queueExtra(_extraA, _extraB, 0.05 + i * 0.12, {
        grow: 0.05, life: 0.14, fadeOut: 0.2,
        sag: 0.55, spread: 0.04, strands: 1, pop: 0.8 - i * 0.2, grounded: true
      });
      _extraA.copy(_extraB);
    }

    // Sky strikes (levels 7-10): bolts called down from above. One slams the
    // end point; more roll down the line, nearest first, the end point last.
    const strikes = Math.round(c.skyStrikes ?? 0);
    for (let i = 0; i < strikes; i++) {
      const last = i === strikes - 1;
      const s = strikes === 1 ? 1 : lerp(0.3, 1, i / (strikes - 1));
      this.pointAt(s, _extraB);
      if (!last) _extraB.addScaledVector(this.side, randRange(-0.6, 0.6));
      _extraB.y = this.floorY(_extraB.x, _extraB.z);
      _extraA.copy(_extraB)
        .addScaledVector(this.side, randRange(-1.5, 1.5))
        .addScaledVector(this.direction, randRange(-1, 1));
      _extraA.y = SKY_HEIGHT;
      this._queueExtra(_extraA, _extraB, i * 0.15, {
        grow: 0.06, life: 0.12, fadeOut: 0.18,
        sag: 0, spread: 0.25, strands: 3, pop: last ? 1 : 0.7, grounded: true, shake: true
      });
    }
  }

  onFade(dt, t) {
    // `t` runs 0..1 while the bolt holds, then 1..2 while it blows out. The
    // blow-out is cubic so the bolt hangs on and then goes, rather than dimming.
    // PORT NOTE (Phase 6): the main bolt's own timeline, not the phase's (the
    // phase may be held open for extra bolts). Same curve as the source's.
    const fade = this._mainFade();
    this._syncUniforms(fade);
    this._updateExtras();
    if (this._held && this._releasedAt === null && fade >= 1) this._arcFx(dt);

    // The light stays at the impact point once the front has arrived.
    this._axisPoint(1, this.position);

    // Thinned as it dies: a bolt that is guttering out is not still shedding at
    // full rate, but it does keep throwing sparks until it lets go.
    this._boltFx(dt, fade * (fade >= 1 ? 0.6 : 0.35));
  }

  onDestroy() {
    this._resetExtras();
    this._held = false;
    this._strandCount = 1;
    this.geometry.instanceCount = 1;
    for (const material of this.boltMaterials) material.uniforms.uFade.value = 0;
  }

  dispose() {
    for (const slot of this.extraSlots) {
      slot.geometry.dispose();
      for (const material of slot.materials) material.dispose();
    }
    this.geometry.dispose();
    for (const material of this.boltMaterials) material.dispose();
    super.dispose();
  }
}
