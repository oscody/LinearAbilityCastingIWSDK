/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createSystem, Vector3 } from '@iwsdk/core';
import { AbilityManager } from './AbilityManager.js';
import { ParticleEngine } from '../particles/ParticleEngine.js';
import { LightPool } from '../effects/LightPool.js';
import { DecalSystem, DecalType } from '../effects/GroundDecals.js';
import { FissureSystem } from '../effects/GroundFissures.js';
import { BurstMode, BurstSystem } from '../effects/BurstSphere.js';
import { CameraShake } from '../effects/CameraShake.js';
import { ScreenFlash } from '../effects/ScreenFlash.js';
import { patchOnBeforeCompile } from '../utils/shaderPatch.js';
import { frame } from '../core/FrameUniforms.js';
import { ParticleEngineV2 } from '../v2/ParticleEngineV2.js';
import { DecalSystemV2 } from '../v2/GroundDecalsV2.js';
import { V2_ENABLED, V2_FROST_GRID, V2_FROST_CACHE } from '../v2/VfxVersion.js';
import { upgradeIceMaterialV2, upgradeIceMeshesV2 } from '../v2/IceCrystalsV2.js';
import { FrostGridV2 } from '../v2/FrostGridV2.js';
import { FrostCacheV2 } from '../v2/FrostCacheV2.js';
import { DEBUG_CYCLE, DEBUG_NO_COOLDOWN, NOCOOL_MAX_SPELLS } from '../debug/DebugFlags.js';
import { groundHeightAt } from '../arena/layout.js';
import { frostField } from '../imps/frostField.js';

/**
 * Casting: the shared VFX services, the ability pool, and the per-frame order
 * they update in.
 *
 * This is the middle of the ported `App` — its constructor's "shared VFX
 * services" block plus the simulation half of `App.frame()`, in the same order.
 * Ability *content* is untouched from the source; only the wiring moved.
 *
 * Casting is driven by `AimSystem` (Phase 4: aim with the right controller,
 * let go of the trigger to fire). The Phase 3 automatic test spell at the
 * bottom of this file only runs with `?debug=cycle`.
 */
/** Spells built and compiled at start (ice is upgraded on its first cast instead). */
const WARMED = ['ice', 'thunder', 'beam', 'meteor', 'snare', 'glacier'];

/** The longest step a spell takes in one frame (seconds). */
const MAX_SPELL_STEP = 0.1;

export class CastSystem extends createSystem({}) {
  public abilities!: AbilityManager;
  /** Exposed for telemetry (PerfSystem). */
  public particles!: ParticleEngine;

  private lights!: LightPool;
  private decals!: DecalSystem;
  private fissures!: FissureSystem;
  private bursts!: BurstSystem;
  private shake!: CameraShake;
  private flash!: ScreenFlash;

  private origin!: Vector3;
  private direction!: Vector3;

  /** Thunder's pooled instance built at start, drawn once more when VR starts. */
  private warmGroups: Array<{ visible: boolean }> = [];
  /** Frames left of the VR warm-up (see `warmInXR`). */
  private xrWarmFrames = 0;

  /** Phase 3 automatic test spell: on only with `?debug=cycle`. */
  public debugCycleEnabled = DEBUG_CYCLE;
  /** TEMP (Phase 3): isolated auto-cast state for headset visual checks. */
  public debugRunState: 'running' | 'cleanup' | 'stabilizing' = 'stabilizing';
  public debugRunSeconds = 5;
  public debugRunNumber = 0;
  private debugPollTimer = 0;

  /** Set by CrystalBench, which owns casting while a benchmark runs. */
  public benchControlled = false;

  /**
   * The shared-service context handed to every ability.
   *
   * Exposed so the benchmark can swap individual services for no-op stubs.
   * Abilities read `this.ctx.decals` / `.bursts` / `.shake` / `.flash` at call
   * time, so replacing a property here suppresses that effect without touching
   * ported files. (`particles` is the exception -- abilities cache their system
   * references in `createParticles()`, so it must be suppressed via
   * `settings.global.particleCount` instead.)
   */
  public ctx!: Record<string, unknown>;

  init(): void {
    this.origin = new Vector3();
    this.direction = new Vector3();

    // One entity owns every VFX object. The ported services all take a "scene"
    // and call `.add()` on it; handing them this entity's Object3D keeps scene
    // graph membership with IWSDK and leaves the ported files untouched.
    const vfxRoot = this.world.createTransformEntity();
    const vfxScene = vfxRoot.object3D!;
    vfxScene.name = 'VFX';

    this.particles = V2_ENABLED ? new ParticleEngineV2(vfxScene) : new ParticleEngine(vfxScene);
    this.lights = new LightPool(vfxScene);
    this.decals = V2_FROST_CACHE ? new FrostCacheV2(vfxScene, this.world.renderer)
      : V2_FROST_GRID ? new FrostGridV2(vfxScene)
      : V2_ENABLED ? new DecalSystemV2(vfxScene) : new DecalSystem(vfxScene);
    // Owner 2026-12-13: every frost patch any spell lays also slows imps standing
    // on it while it lasts (src/imps/frostField.js). One hook here, so no spell
    // has to know. Invisible patches (the warm-up's, intensity 0) don't count.
    const decals = this.decals as { spawn: (type: number, pos: Vector3, o?: { radius?: number; life?: number; intensity?: number }) => unknown };
    const spawnDecal = decals.spawn.bind(decals);
    decals.spawn = (type, pos, o = {}) => {
      if (type === DecalType.FROST && (o.intensity ?? 1) > 0) frostField.add(pos.x, pos.z, o.radius ?? 2, o.life ?? 2);
      return spawnDecal(type, pos, o);
    };
    this.fissures = new FissureSystem(vfxScene);
    this.bursts = new BurstSystem(vfxScene);
    this.flash = new ScreenFlash();

    // The source shakes the orbit rig. There is no rig in first person (D1), and
    // shaking a headset camera is a motion-sickness hazard -- so the trauma model
    // stays wired and drives a sink instead. Phase 4/8 redirects it to controller
    // haptics, which is the honest VR translation of the same intent.
    this.shake = new CameraShake({ shakeOffset: new Vector3(), shakeRoll: 0 });

    this.ctx = {
      scene: vfxScene,
      camera: this.camera,
      // `Environment.registerShadowCasterWithPatch` is a 3-line wrapper around
      // `patchOnBeforeCompile`; the rest of Environment is not needed here.
      environment: {
        registerShadowCasterWithPatch: (material: never, patch: never) =>
          patchOnBeforeCompile(material, patch),
      },
      particles: this.particles,
      lights: this.lights,
      decals: this.decals,
      fissures: this.fissures,
      bursts: this.bursts,
      shake: this.shake,
      flash: this.flash,
      // Height of the walkable ground at (x, z): lets effects near the caster
      // sit on the raised platform instead of inside it (`Ability.floorY`).
      groundHeightAt,
    };

    this.abilities = new AbilityManager(this.ctx);
    if (DEBUG_NO_COOLDOWN) this.abilities.maxConcurrent = NOCOOL_MAX_SPELLS;

    // Build every spell now and compile its shaders, so the first cast can't
    // hitch (VR_BEST_PRACTICES 1.11, 1.12). Ice gets its V2 upgrade first (it
    // used to be left out, since upgrading on the first cast would compile it
    // twice; the first ice cast then built 3 programs, a 40-48 ms frame on the
    // Quest, 2026-12-12).
    const iceV2 = (ability: { element?: string; material?: unknown }) => {
      if (V2_ENABLED && ability.element === 'ice') { upgradeIceMaterialV2(ability.material); upgradeIceMeshesV2(ability); }
    };
    for (const element of WARMED) {
      const warm = this.abilities.warm(element, iceV2);
      if (warm) this.warmGroups.push(warm);
    }
    if (this.warmGroups.length) {
      this.renderer.compile(vfxScene, this.camera, this.scene);
      for (const group of this.warmGroups) group.visible = false;
    }
    // Shaders compiled outside VR are not the ones VR uses (VR draws both eyes
    // at once, a different program), so warm up again once a session starts.
    const onXRStart = () => { this.xrWarmFrames = 3; };
    this.renderer.xr.addEventListener('sessionstart', onXRStart);
    this.cleanupFuncs.push(() => this.renderer.xr.removeEventListener('sessionstart', onXRStart));

    if (V2_ENABLED) this.setVfxV2(true, true);
    if (V2_FROST_GRID) (this.decals as FrostGridV2).setFrostGrid(true);
    if (V2_FROST_CACHE) (this.decals as FrostCacheV2).setFrostCache(true);

    this.cleanupFuncs.push(() => {
      this.abilities.dispose();
      this.particles.dispose();
      this.decals.dispose();
      this.fissures.dispose();
      this.bursts.dispose();
      this.lights.dispose();
    });
  }

  /**
   * Retire everything in flight and drop every effect the casts left behind.
   *
   * This is the source's `App.clearEffects()`. Without it a benchmark mode
   * inherits the previous mode's decals, fissures, bursts and still-living
   * particles, and measures "test A plus leftovers" instead of test B.
   */
  clearAll(): void {
    this.abilities.clear();
    this.particles.reset();
    this.decals.clear();
    frostField.clear();
    this.fissures.clear();
    this.bursts.clear();
    this.lights.reset();
    this.shake.reset();
    this.flash.reset();
  }

  /** Live particle count, for drain checks. */
  liveParticles(): number {
    return this.particles.countLive(frame.uTime.value);
  }

  /**
   * Fire a spell along a line. This is the signature `AimController` emits in
   * Phase 4, plus which spell (default: the manager's selected one) and level.
   * Returns the spawned ability (or null), so callers can read its timing.
   */
  cast(
    origin: Vector3, direction: Vector3, distance: number, level?: number, element?: string,
    pose?: { hand: Vector3; target: Vector3 } | null,
  ): { visibleDuration?: number } | null {
    const spawned = this.abilities.cast(origin, direction, distance, element, level, pose ?? null);
    // V2 only: cheaper crystal shading on the (pooled) ice material. Idempotent,
    // and applied before the crystals' first render, so no extra compile.
    if (V2_ENABLED) {
      for (const ability of this.abilities.active as Array<{ element?: string; material?: unknown }>) {
        if (ability.element === 'ice') { upgradeIceMaterialV2(ability.material); upgradeIceMeshesV2(ability); }
      }
    }
    return spawned as { visibleDuration?: number } | null;
  }

  /** Shader-only switches. Emission, size, life, colours and coverage stay fixed. */
  setVfxV2(mist: boolean, frost: boolean): void {
    if (!V2_ENABLED) {
      if (mist || frost) throw new Error('Open ?vfx=v2 to enable the separate V2 implementations.');
      return;
    }
    (this.particles as ParticleEngineV2).setMistV2(mist);
    (this.decals as DecalSystemV2).setFrostV2(frost);
  }

  /**
   * The first frames of a VR session: draw thunder's bolt (nothing shows, its
   * strike front is at 0) and spawn its floor marks and burst at zero strength,
   * so their VR shaders are compiled now instead of on the first cast.
   * Measured on the Quest: 7 programs were compiled during the first bolt.
   */
  private warmInXR(): void {
    this.xrWarmFrames--;
    if (this.xrWarmFrames === 2) {
      for (const group of this.warmGroups) group.visible = true;
      // 3 m in front of the eyes, on the floor: in view, so they get drawn
      // (at the feet they were out of view, skipped and not compiled).
      this.camera.getWorldPosition(this.origin);
      this.camera.getWorldDirection(this.direction);
      this.direction.y = 0;
      this.direction.normalize();
      this.origin.addScaledVector(this.direction, 3);
      this.origin.y = groundHeightAt(this.origin.x, this.origin.z);
      const quiet = { radius: 0.2, life: 0.3, intensity: 0 };
      this.decals.spawn(DecalType.ARC, this.origin, quiet);
      this.decals.spawn(DecalType.SCORCH, this.origin, quiet);
      this.decals.spawn(DecalType.SHOCKWAVE, this.origin, quiet);
      this.decals.spawn(DecalType.DUSTRING, this.origin, quiet); // beam (Phase 9)
      this.decals.spawn(DecalType.CRACK, this.origin, quiet); // meteor (Phase 9)
      this.decals.spawn(DecalType.FROST, this.origin, quiet); // glacier (Phase 9), ice
      // The frost cache's bake shader: that decal is retired before the cache
      // bakes it (the first VR frames have long time steps), so bake once here.
      (this.decals as { warmBake?: () => void }).warmBake?.();
      // Meteor's molten cracks, 1 m under the floor: drawn (so compiled), not seen.
      this.fissures.spawn(this.origin, { life: 0.3, radius: 0.2, height: -1 });
      this.bursts.spawn(BurstMode.STORM, this.origin, { radius: 0.2, endRadius: 0.2, life: 0.3, intensity: 0, opacity: 0 });
    } else if (this.xrWarmFrames === 0) {
      // The warmed instances went back to the pool, so a cast in these first
      // frames may be using one: hiding it then made that cast invisible.
      const active = this.abilities.active as Array<{ group?: unknown }>;
      for (const group of this.warmGroups) {
        if (!active.some((a) => a.group === group)) group.visible = false;
      }
    }
  }

  update(delta: number): void {
    // Scaled simulation time, written by FrameUniformSystem at priority -10.
    // Capped like the enemies' step (ImpSystem, 0.1 s): after a hitch or a hidden tab one
    // frame can carry many seconds, and an ice front would then lay hundreds of frost patches
    // at once, or a thunder bolt retire before its damage frame (review 2026-12-19).
    const dt = Math.min(frame.uDelta.value, MAX_SPELL_STEP);

    // Same order as the source's `App.frame()`.
    this.abilities.update(dt);
    this.particles.flush();
    this.decals.update(dt);
    this.fissures.update(dt);
    this.bursts.update(dt);
    this.lights.update(dt);
    this.shake.update(delta);
    this.flash.update(delta);
    // After the services have aged their effects: the first VR frames have a
    // long time step, and a warm-up decal spawned before `decals.update` was
    // retired in the same frame, never drawn, and never compiled.
    if (this.xrWarmFrames > 0) this.warmInXR();

    // Decide whether to start another manual-view run only after every service
    // has advanced and had a chance to retire its final effect this frame.
    if (this.debugCycleEnabled) this.debugCast(delta);
  }

  /**
   * TEMP (Phase 3 only): run one cast at a time for headset inspection. A new
   * cast cannot begin until the previous ability, decals, particles, bursts,
   * lights, flash and shake have naturally drained, followed by five seconds
   * of clean baseline FPS. Since Phase 4 it runs only with `?debug=cycle`
   * (it fired spells while the player was aiming).
   */
  private debugCast(delta: number): void {
    if (this.benchControlled) return;

    if (this.debugRunState === 'running') {
      if (this.abilities.active.length > 0) return;
      this.debugRunState = 'cleanup';
      this.debugPollTimer = 0;
    }

    if (this.debugRunState === 'cleanup') {
      // Particle pool scans are intentionally not per-frame.
      this.debugPollTimer -= delta;
      if (this.debugPollTimer > 0) return;
      this.debugPollTimer = 0.25;
      if (!this.effectsIdle()) return;
      this.debugRunState = 'stabilizing';
      this.debugRunSeconds = 5;
      return;
    }

    // An external/manual cast during the quiet window restarts the cycle.
    if (this.abilities.active.length > 0) {
      this.debugRunState = 'running';
      return;
    }
    this.debugRunSeconds = Math.max(0, this.debugRunSeconds - delta);
    if (this.debugRunSeconds > 1e-6) return;
    this.debugRunSeconds = 0;
    if (!this.effectsIdle()) {
      this.debugRunState = 'cleanup';
      this.debugPollTimer = 0;
      return;
    }

    this.debugRunNumber++;
    this.debugRunState = 'running';

    this.player.getWorldPosition(this.origin);
    this.origin.y = groundHeightAt(this.origin.x, this.origin.z);
    this.direction.set(1, 0, 0);
    this.cast(this.origin, this.direction, 6);
  }

  /** No allocations; called at 4 Hz while waiting, plus once before a cast. */
  private effectsIdle(): boolean {
    if (this.abilities.active.length > 0
      || this.decals.active.length > 0
      || this.fissures.active.length > 0
      || this.bursts.active.length > 0
      || this.flash.strength > 0
      || this.shake.trauma > 0.0001) return false;
    for (const entry of this.lights.lights) {
      if (entry.inUse || entry.light.intensity > 0.001) return false;
    }
    return this.particles.countLive(frame.uTime.value) === 0;
  }
}
