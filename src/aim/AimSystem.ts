/**
 * Phase 4 targeting, step 1: where is the right controller pointing on the floor?
 *
 * The floor is the plane y = 0, so the aim point is found directly from the
 * right controller's pointing ray (owner's choice: right hand aims). An earlier
 * version used an invisible `RayInteractable` floor collider and IWSDK pointer
 * events; in the emulator its hit point stuck at an old spot after a big
 * controller move until the ray left the floor (devlog/Phase_4_Aiming). The
 * plane maths can't go stale, works at any distance, isn't blocked by UI
 * panels, and costs a few multiplies. It is not a Raycaster: nothing in the
 * scene is tested.
 *
 * Each frame the hit becomes a heading, distance and validity through the
 * source's aim maths (`aimMath.js`), and is mirrored into the `AimState`
 * component so tools can read it with `ecs query`.
 *
 * Step 2: while the right trigger is held, the source's ground arrow
 * (`AimIndicator`, ported unchanged) sweeps out from the feet along the aim and
 * sweeps back in on release.
 *
 * Step 3: letting go fires. A legal aim calls `CastSystem.cast(origin,
 * direction, distance)`, the source's exact contract; an illegal one (inside
 * minRange, or not on the floor) is refused with a short buzz instead of a
 * popup (VR_BEST_PRACTICES 6.7).
 *
 * Step 4: cooldowns, as in the source's App (`settings[element].cooldown`,
 * per spell, counted in real seconds): after a cast the spell can't be aimed
 * until it is ready. Pressing early gives one "not ready" buzz (the source
 * showed a "Not ready" toast); holding on starts the aim the moment it's
 * ready. Stored as "ready at" times, the target-practice pattern. See
 * devlog/Phase_4_Aiming/Plan.md.
 */
import {
  AdditiveBlending, createSystem, CylinderGeometry, Entity, InputComponent, MathUtils, Mesh, MeshBasicMaterial, Quaternion,
  Vector3, VisibilityState,
} from '@iwsdk/core';
import { ShardSystem, type ShardOptions } from '../shards/ShardSystem.js';
import { AimIndicator } from '../effects/AimIndicator.js';
import { ZoneIndicator } from '../effects/ZoneIndicator.js';
import { CastSystem } from '../abilities/CastSystem.js';
import { PICKABLE_ELEMENTS } from '../abilities/AbilityManager.js';
import { CastShape, castShapeOf, settings } from '../config/settings.js';
import { DEBUG_NO_COOLDOWN } from '../debug/DebugFlags.js';
import { borrowedSpell, isBuilt, levelValue, maxLevel, minLevel } from '../config/levels.js';
import { acrossLine, aimTarget, resolveAim, twisted } from './aimMath.js';
import { ICE_WALL } from '../config/iceWall.js';
import { AimState } from './AimState.js';
import { groundHeightAt } from '../arena/layout.js';


/** A held thunder Arc, as AimSystem drives it (see ThunderAbility). */
interface HeldBolt {
  castSerial: number;
  holding: boolean;
  steer(pose: { hand: Vector3; target: Vector3 }, origin: Vector3, direction: Vector3, distance: number): void;
  letGo(): void;
}

/** Trigger travel (0..1) that starts aiming, and that counts as letting go. */
const PRESS_ABOVE = 0.5;
const RELEASE_BELOW = 0.25;
/** How long a returning controller must be present before its trigger is trusted. */
const PAD_SETTLE_S = 0.25;
/** Cooldowns at least this long buzz when they end; shorter ones would buzz after every cast. */
const READY_BUZZ_MIN_S = 1;
const FORWARD = new Vector3(0, 0, -1);
/** Scratch: the fence's start on the floor, for the indicator. */
const _fenceStart = new Vector3();

/**
 * Held forms start on the press, follow the hand while the trigger is down and
 * stop on release: thunder's live wire (`arc`, level 4) and the beam's lance
 * (`lance`, level 4, Phase 9).
 */
function isHeldForm(form: unknown): boolean {
  return form === 'arc' || form === 'lance';
}

export class AimSystem extends createSystem({}) {
  /** The spell being aimed. Right B cycles through the ported spells (Phase 6). */
  public element = 'ice';
  /** Level of each spell (Phase 5). Unset = its lowest built level (0 today). */
  public levels = new Map<string, number>();
  /** Range and minimum range of the aimed spell at its level, refreshed each frame. */
  private rangeConfig = { minRange: 0, range: 0 };

  /** Cast start: the player's feet (head position dropped to the floor). */
  public origin!: Vector3;
  /** Latest floor point the right controller points at. */
  public hit!: Vector3;
  /** True while the right controller gives a target (the floor, or toward the horizon). */
  public hasHit = false;
  /** Resolved aim, updated every frame. */
  public aim = { dirX: 0, dirZ: 1, yaw: 0, distance: 0, valid: false };
  /** Unit heading on the floor, for `CastSystem.cast()`. */
  public direction!: Vector3;

  /** Right trigger held (and in VR). */
  public armed = false;
  /** 0..1 sweep-out of the arrow, driven by real time like the source. */
  public reveal = 0;

  /**
   * Test hook for scripts on an unworn headset (no hands, no trigger): when
   * set, the aim is held at this floor point and the trigger counts as held.
   * Set it from a CDP script via the system instance; null in normal play.
   */
  public debugHold: { x: number; z: number; y?: number; fwd?: number; across?: boolean } | null = null;
  /** Phase 12 E2: the ice line goes across (a fence) rather than ahead: wrist twisted, ice level 6+ (the wave; 7+ before 2026-12-13). */
  public across = false;
  private twistedNow = false;
  private shownAcross = false;
  private fence = { x: 0, z: 0, dirX: 0, dirZ: 1, yaw: 0 };
  private handQuat = new Quaternion();
  private handSide = new Vector3();
  /** Test only: ignore the real controllers (a resting controller can hold its trigger down). */
  public debugIgnorePad = false;
  /** Phase 11: game over. No aiming or casting; after it, the trigger must
   *  come off before a new aim can start (the restart pull must not cast). */
  private disabled = false;
  /** The pause menu is open: cooldowns stop too (review 2026-12-12: they ran on
   *  through the pause, so Resume gave a free recast). Set by TitleSystem. */
  public paused = false;

  /** Spells fired / releases refused, for tests (mirrored in AimState). */
  public casts = 0;
  public rejects = 0;

  private wasArmed = false;
  private heldByScript = false;
  private needRelease = false;
  private padSeconds = 0;
  /** Real seconds since start (sum of update deltas), the clock for cooldowns. */
  private now = 0;
  /** Per spell: the time it can be aimed again. */
  private readyAt = new Map<string, number>();
  /** Seconds until the current spell is ready (0 = ready). */
  public cooldownLeft = 0;
  /** The full cooldown of the current spell's last cast (0 = not cast yet), for the ring. */
  public cooldownTotal = 0;
  private cooldownTotals = new Map<string, number>();
  /** Presses refused because the spell was cooling down, for tests. */
  public notReady = 0;
  private notReadyBuzzed = false;
  private readyBuzzPending = false;
  /** The aim the arrow last showed while armed: what a release fires. */
  private shownOrigin!: Vector3;
  private shownDirection!: Vector3;
  private shownDistance = 0;
  private shownLegal = false;
  private castSystem!: CastSystem;
  /** Shard form (levels 0-3): fired from the hand along where it points. */
  private shardSystem?: ShardSystem;
  private handOrigin!: Vector3;
  private handDir!: Vector3;
  private shownHandOrigin!: Vector3;
  private shownHandDir!: Vector3;
  private aimLine!: Mesh;
  private aimLineMaterial!: MeshBasicMaterial;
  private indicator!: AimIndicator;
  /** The circle aim, for spells cast on an area (Snare, Glacier; Phase 9). */
  private zone!: ZoneIndicator;
  private rayOrigin!: Vector3;
  private rayDir!: Vector3;
  private stateEntity!: Entity;
  private stateHit!: Float32Array;
  private stateOrigin!: Float32Array;
  private xrWarmFrames = 0;
  /** Thunder's Spark/Arc: the real hand and where its ray lands (Phase 6 v2). */
  private handPose!: { hand: Vector3; target: Vector3 };
  private poseOrigin!: Vector3;
  private poseDir!: Vector3;
  private poseDistance = 0;
  /** Thunder's Arc (level 4): the cast being held, and which cast it was. */
  private heldCast: HeldBolt | null = null;
  private heldSerial = 0;
  private lastHum = 0;

  init(): void {
    this.origin = new Vector3();
    this.hit = new Vector3();
    this.direction = new Vector3(0, 0, 1);
    this.rayOrigin = new Vector3();
    this.rayDir = new Vector3();
    this.handPose = { hand: new Vector3(), target: new Vector3() };
    this.poseOrigin = new Vector3();
    this.poseDir = new Vector3();
    this.shownOrigin = new Vector3();
    this.shownDirection = new Vector3(0, 0, 1);
    this.handOrigin = new Vector3();
    this.handDir = new Vector3(0, 0, -1);
    this.shownHandOrigin = new Vector3();
    this.shownHandDir = new Vector3(0, 0, -1);

    const entity = this.world.createTransformEntity();
    entity.object3D!.name = 'Aim state';
    entity.addComponent(AimState);
    this.stateEntity = entity;
    this.stateHit = entity.getVectorView(AimState, 'hit') as Float32Array;
    this.stateOrigin = entity.getVectorView(AimState, 'origin') as Float32Array;

    // The arrow is a plain mesh under one entity, like the VFX in CastSystem.
    // Created now, and its shader compiled now, so the first aim can't hitch
    // (VR_BEST_PRACTICES 1.11, 1.12).
    this.indicator = new AimIndicator();
    const root = this.world.createTransformEntity();
    root.object3D!.name = 'Aim indicators';
    root.object3D!.add(this.indicator.object3D);
    this.zone = new ZoneIndicator();
    this.zone.setGround(groundHeightAt);
    root.object3D!.add(this.zone.object3D);
    this.indicator.setVisible(true);
    this.zone.setVisible(true);
    this.renderer.compile(root.object3D!, this.camera, this.scene);
    this.indicator.setVisible(false);
    this.zone.setVisible(false);

    this.castSystem = this.world.getSystem(CastSystem)!;
    this.shardSystem = this.world.getSystem(ShardSystem);

    // Shard form's aim: a thin line from the hand, as long as the range.
    const lineGeometry = new CylinderGeometry(0.004, 0.004, 1, 6, 1, true);
    lineGeometry.translate(0, 0.5, 0);
    lineGeometry.rotateX(-Math.PI / 2); // runs along -Z, the way a ray space points
    this.aimLineMaterial = new MeshBasicMaterial({
      color: 0xbfe8ff, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending,
    });
    this.aimLine = new Mesh(lineGeometry, this.aimLineMaterial);
    this.aimLine.name = 'Shard aim line';
    this.aimLine.frustumCulled = false;
    root.object3D!.add(this.aimLine);
    this.aimLine.visible = true;
    this.renderer.compile(this.aimLine, this.camera, this.scene);
    this.aimLine.visible = false;

    // VR draws with different shaders than the page did at start; show the
    // arrow and line once (at zero size) when a session starts, so the first
    // aim in VR can't compile them mid-game.
    const onXRStart = () => { this.xrWarmFrames = 2; };
    this.renderer.xr.addEventListener('sessionstart', onXRStart);
    this.cleanupFuncs.push(() => this.renderer.xr.removeEventListener('sessionstart', onXRStart));

    this.cleanupFuncs.push(() => {
      this.indicator.dispose();
      this.zone.dispose();
      lineGeometry.dispose();
      this.aimLineMaterial.dispose();
    });
  }

  /** Current level of the aimed spell. */
  get level(): number {
    return this.levels.get(this.element) ?? minLevel(this.element);
  }

  /** Change the aimed spell's level (clamped). Test control until levels are earned. */
  /** The spell and level a cast really uses: ice 10 casts the Glacial Crown (owner
   *  2026-12-13). Cooldown, level and the chip stay the aimed spell's. */
  private get cast(): { element: string; level: number } {
    return borrowedSpell(this.element, this.level, this.castOut); // no allocation per frame
  }
  private castOut = { element: 'ice', level: 0 };

  /** The form of the aimed spell at its level ('shard', 'spark'...; undefined = ground eruption). */
  /**
   * Ice 10× (2026-12-13): ice shards (levels 0-4) cool down apart from the
   * pillars and crowns, so you can freeze a group with a wall, flick down to
   * shards and shatter them: one shared ice cooldown (5.7-8 s after a wall)
   * outlasted every freeze (1-2.5 s), and nothing could be shattered.
   */
  private get cooldownKey(): string {
    return this.element === 'ice' && this.form === 'shard' ? 'ice:shard' : this.element;
  }

  get form(): string | undefined {
    return levelValue(this.element, this.level, 'form');
  }

  /** Switch to the next ported spell (wraps). Each spell keeps its own level and cooldown. */
  nextSpell(): void {
    if (PICKABLE_ELEMENTS.length < 2) return;
    const i = PICKABLE_ELEMENTS.indexOf(this.element);
    this.element = PICKABLE_ELEMENTS[(i + 1) % PICKABLE_ELEMENTS.length];
    // Two short pulses, unlike a level change's one.
    this.buzz(0.5, 30);
    setTimeout(() => this.buzz(0.5, 30), 110);
  }

  setLevel(level: number): void {
    let next = MathUtils.clamp(Math.round(level), minLevel(this.element), maxLevel(this.element));
    // Skip levels that aren't built yet, in the direction of travel.
    const dir = next >= this.level ? 1 : -1;
    while (!isBuilt(this.element, next) && next > minLevel(this.element) && next < maxLevel(this.element)) next += dir;
    if (!isBuilt(this.element, next)) return;
    if (next === this.level) return;
    this.levels.set(this.element, next);
    this.buzzLeft(0.5, 40);
  }

  update(delta: number): void {
    // Test control: left Y = level up, X = level down. Not while aiming, so the
    // arrow always matches the level that will fire. (The left stick walks.)
    // Not on the title, the pause menu, game over or with the spell dial open
    // (all of them disable the aim): B/X/Y used to change spells there.
    const buttons = !this.disabled && this.world.visibilityState.peek() !== VisibilityState.NonImmersive;
    const left = this.input.xr.gamepads.left;
    if (buttons && left && !this.armed) {
      if (left.getButtonDown(InputComponent.Y_Button)) this.setLevel(this.level + 1);
      if (left.getButtonDown(InputComponent.X_Button)) this.setLevel(this.level - 1);
    }
    // Right B = next spell. Not while aiming, for the same reason.
    const right = this.input.xr.gamepads.right;
    if (buttons && right && !this.armed && right.getButtonDown(InputComponent.B_Button)) this.nextSpell();
    const cast = this.cast;
    this.rangeConfig.range = levelValue(cast.element, cast.level, 'range');
    this.rangeConfig.minRange = levelValue(cast.element, cast.level, 'minRange');

    this.camera.getWorldPosition(this.origin);
    // The caster's feet: the ground under the head, so a cast from the raised
    // platform starts on its top, not inside it. The landing side stays on the
    // floor plane (y = 0) in `aimTarget`.
    this.origin.y = groundHeightAt(this.origin.x, this.origin.z);

    this.hasHit = false;
    const inXR = this.world.visibilityState.peek() !== VisibilityState.NonImmersive;
    // Trigger with hysteresis: start aiming past halfway, let go below a
    // quarter, so a finger resting near the click point can't flicker
    // "release" and fire. A lost controller cancels instead of firing.
    const pad = inXR && !this.debugIgnorePad && !this.disabled ? this.input.xr.gamepads.right : undefined;
    const trigger = pad ? pad.getButtonValue(InputComponent.Trigger) : 0;
    if (!this.paused) this.now += delta;
    this.cooldownLeft = Math.max(0, (this.readyAt.get(this.cooldownKey) ?? 0) - this.now);
    this.cooldownTotal = this.cooldownTotals.get(this.cooldownKey) ?? 0;
    const ready = this.cooldownLeft <= 0;
    if (this.readyBuzzPending && ready) {
      this.readyBuzzPending = false;
      // "Ready again": the strongest buzz, twice, so it is felt even mid-
      // motion (the owner missed the first, 0.4 x 40 ms, version).
      this.buzz(0.9, 90);
      setTimeout(() => this.buzz(0.9, 90), 160);
    }

    if (this.heldByScript) {
      // A scripted hold ends like a real release, whatever the controllers do.
      this.armed = false;
      this.heldByScript = false;
    } else {
      if (!pad && this.armed) this.cancel();
      // After a cancel the finger must come off before a new aim can start.
      // A controller that just came back can report 0 for a moment, so only
      // trust a "finger off" reading once it has been back for a while.
      this.padSeconds = pad ? this.padSeconds + delta : 0;
      if (this.needRelease && this.padSeconds > PAD_SETTLE_S && trigger <= RELEASE_BELOW) {
        this.needRelease = false;
      }
      if (trigger <= RELEASE_BELOW) this.notReadyBuzzed = false;
      // Phase 13 S6: a press that starts with the right ray on a panel (the
      // Menu button, a menu) is a click, not an aim: no spell on letting go.
      if (!this.armed && !this.needRelease && trigger >= PRESS_ABOVE && this.input.xr.multiPointers?.right?.getRayBusy?.()) this.needRelease = true;
      const pressing = !!pad && !this.needRelease
        && (this.armed ? trigger > RELEASE_BELOW : trigger >= PRESS_ABOVE);
      // Cooling down: a new aim can't start. One "not ready" per press; keep
      // holding and the aim starts as soon as the spell is ready.
      if (pressing && !this.armed && !ready && !this.notReadyBuzzed) {
        this.notReadyBuzzed = true;
        this.notReady++;
        this.buzz(0.25, 20);
      }
      this.armed = pressing && (this.armed || ready);
    }
    // A scripted hold waits out the cooldown too (a cooldown only starts on a
    // release, so it can't begin in the middle of a hold).
    if (this.debugHold && ready && !this.disabled) {
      this.armed = true;
      this.heldByScript = true;
      this.hit.set(this.debugHold.x, 0, this.debugHold.z);
      this.hasHit = true;
      // A scripted shard comes from about where a right hand would be, aimed
      // at `y` above the held point (default chest height; 0 = into the floor).
      this.camera.getWorldPosition(this.handOrigin);
      this.handOrigin.y -= 0.35;
      // Optional: the hand `fwd` metres out in front (0 = under the eyes, as
      // every measurement up to Phase 9 B2 used).
      if (this.debugHold.fwd) {
        this.camera.getWorldDirection(this.rayDir);
        this.rayDir.y = 0;
        this.handOrigin.addScaledVector(this.rayDir.normalize(), this.debugHold.fwd);
      }
      this.handDir.set(this.debugHold.x, this.debugHold.y ?? 1.1, this.debugHold.z).sub(this.handOrigin).normalize();
    } else if (inXR) {
      const space = this.player.raySpaces.right;
      space.getWorldPosition(this.rayOrigin);
      // An XR ray space points down its local -Z; getWorldDirection gives +Z.
      space.getWorldDirection(this.rayDir).negate();
      this.hasHit = aimTarget(this.rayOrigin, this.rayDir, this.hit);
      this.handOrigin.copy(this.rayOrigin);
      this.handDir.copy(this.rayDir);
      // Wrist twist: how far the hand's sideways axis tips up or down.
      space.getWorldQuaternion(this.handQuat);
      this.handSide.set(1, 0, 0).applyQuaternion(this.handQuat);
      this.twistedNow = twisted(this.handSide.y, this.twistedNow, ICE_WALL.twistOn, ICE_WALL.twistOff);
    }
    if (this.debugHold) this.twistedNow = !!this.debugHold.across;
    // Shard and Frost (ice) and Spark and Arc (thunder) come from the hand,
    // aimed where it points.
    const form = this.form;
    const heldForm = isHeldForm(form);
    const shardForm = form === 'shard' || form === 'spark' || heldForm;

    resolveAim(this.origin, this.hasHit ? this.hit : null, this.rangeConfig, this.aim);
    this.direction.set(this.aim.dirX, 0, this.aim.dirZ);
    // Ice from level 6: a twisted wrist lays the line across, centred where you aim.
    this.across = this.twistedNow && this.element === 'ice' && this.cast.element === 'ice' && this.level >= ICE_WALL.acrossFrom && !shardForm;
    if (this.across) acrossLine(this.origin, this.aim, ICE_WALL.acrossLength, this.fence);

    // While held, remember what the arrow shows. Letting go fires exactly that,
    // so a wobble (or the ray leaving the floor) as the finger lifts can't move
    // or cancel the shot. Then fire if legal, otherwise refuse (source's confirm()).
    if (this.armed) {
      this.shownAcross = this.across;
      if (this.across) {
        this.shownOrigin.set(this.fence.x, this.origin.y, this.fence.z);
        this.shownDirection.set(this.fence.dirX, 0, this.fence.dirZ);
        this.shownDistance = ICE_WALL.acrossLength;
      } else {
        this.shownOrigin.copy(this.origin);
        this.shownDirection.copy(this.direction);
        this.shownDistance = this.aim.distance;
      }
      this.shownLegal = this.hasHit && this.aim.valid;
      this.shownHandOrigin.copy(this.handOrigin);
      this.shownHandDir.copy(this.handDir);
      // A shard can go anywhere the hand points: always legal.
      if (shardForm) this.shownLegal = true;
    }
    // Arc (thunder level 4) is held: it starts on the press, follows the hand
    // while held, and lets go on release (see release()).
    if (heldForm && this.armed) {
      if (!this.wasArmed) this.startArc();
      else this.steerArc();
    }
    if (this.wasArmed && !this.armed) this.release();
    this.wasArmed = this.armed;

    // Same sweep as the source's AimController.update(): ease toward 1 while
    // armed, back to 0 when released, at a fixed rate in real seconds.
    const revealTime = Math.max(0.01, settings.aim.reveal);
    const step = delta / revealTime;
    const target = this.armed ? 1 : 0;
    this.reveal = MathUtils.clamp(this.reveal + MathUtils.clamp(target - this.reveal, -step, step), 0, 1);
    const visible = this.reveal > 0.001;
    // Shard form shows a line from the hand instead of the floor arrow; an
    // area spell shows the circle (source's AimController: only one at a time).
    const zoned = castShapeOf(this.cast.element) === CastShape.ZONE;
    this.indicator.setVisible(visible && !shardForm && !zoned);
    this.zone.setVisible(visible && !shardForm && zoned);
    if (visible && !shardForm && !zoned && this.across) {
      // The fence: the floor arrow lies across, from one end to the other.
      _fenceStart.set(this.fence.x, this.origin.y, this.fence.z);
      this.indicator.update(_fenceStart, this.fence.yaw, ICE_WALL.acrossLength, this.reveal, this.aim.valid);
    } else if (visible && !shardForm && !zoned) {
      this.indicator.update(this.origin, this.aim.yaw, this.aim.distance, this.reveal, this.aim.valid);
    } else if (visible && !shardForm && zoned) {
      const radius = Math.max(0.05, Number(levelValue(this.cast.element, this.cast.level, 'zoneRadius') ?? 1));
      this.zone.update(this.origin, this.aim.yaw, this.aim.distance, radius, this.rangeConfig.range, this.reveal, this.aim.valid);
    }
    this.aimLine.visible = visible && shardForm;
    if (this.xrWarmFrames > 0) {
      this.xrWarmFrames--;
      if (!visible) {
        this.indicator.setVisible(true);
        this.indicator.update(this.origin, 0, 0, 0, true);
        this.zone.setVisible(true);
        this.zone.update(this.origin, 0, 0, 1, 1, 0, true);
        this.aimLine.visible = true;
        this.aimLineMaterial.opacity = 0;
        this.aimLine.scale.set(1, 1, 0.001);
      }
    }
    if (this.aimLine.visible) {
      this.aimLine.position.copy(this.handOrigin);
      this.aimLine.quaternion.setFromUnitVectors(FORWARD, this.handDir);
      this.aimLine.scale.set(1, 1, this.rangeConfig.range);
      this.aimLineMaterial.opacity = 0.45 * this.reveal;
    }

    const e = this.stateEntity;
    e.setValue(AimState, 'armed', this.armed);
    e.setValue(AimState, 'casts', this.casts);
    e.setValue(AimState, 'cooldown', this.cooldownLeft);
    e.setValue(AimState, 'level', this.level);
    e.setValue(AimState, 'notReady', this.notReady);
    e.setValue(AimState, 'rejects', this.rejects);
    e.setValue(AimState, 'reveal', this.reveal);
    e.setValue(AimState, 'hasHit', this.hasHit);
    e.setValue(AimState, 'valid', this.aim.valid);
    e.setValue(AimState, 'distance', this.aim.distance);
    e.setValue(AimState, 'yaw', this.aim.yaw);
    this.stateHit[0] = this.hit.x; this.stateHit[1] = this.hit.y; this.stateHit[2] = this.hit.z;
    this.stateOrigin[0] = this.origin.x; this.stateOrigin[1] = this.origin.y; this.stateOrigin[2] = this.origin.z;
  }

  /**
   * A bolt from the hand (thunder Spark/Arc): ends where the hand's ray meets
   * the floor within `range`, else `range` along the ray, in the air. Fills
   * `handPose`, plus the floor line under it (`poseOrigin`, `poseDir`).
   */
  private aimHandPose(hand: Vector3, dir: Vector3, range: number): void {
    const pose = this.handPose;
    pose.hand.copy(hand);
    const t = dir.y < -1e-3 ? -hand.y / dir.y : Infinity;
    pose.target.copy(hand).addScaledVector(dir, Math.min(t, range));
    if (t <= range) {
      pose.target.y = 0;
      // Phase 7: aimed at the raised platform, stop on its top, not inside it.
      const top = groundHeightAt(pose.target.x, pose.target.z);
      if (top > 0) {
        pose.target.copy(hand).addScaledVector(dir, (top - hand.y) / dir.y);
        pose.target.y = groundHeightAt(pose.target.x, pose.target.z);
      }
    }
    // The caster's feet: the ground under the hand (the platform top, or 0).
    this.poseOrigin.set(hand.x, groundHeightAt(hand.x, hand.z), hand.z);
    this.poseDir.set(pose.target.x - hand.x, 0, pose.target.z - hand.z);
    this.poseDistance = Math.max(0.1, this.poseDir.length());
    if (this.poseDir.lengthSq() < 1e-6) this.poseDir.set(dir.x, 0, dir.z);
    if (this.poseDir.lengthSq() < 1e-6) this.poseDir.set(0, 0, -1);
    this.poseDir.normalize();
  }

  /**
   * The floor-arrow cast from the real hand (thunder's Storm, owner 2026-12-06):
   * the hand as it was when the arrow was last shown, the arrow's end on the floor.
   * Spells without hand-fired bolts (ice) ignore it.
   */
  private floorPose(): { hand: Vector3; target: Vector3 } {
    const pose = this.handPose;
    pose.hand.copy(this.shownHandOrigin);
    pose.target.copy(this.shownOrigin).addScaledVector(this.shownDirection, this.shownDistance);
    pose.target.y = 0;
    return pose;
  }

  /** The aimed spell's cooldown at its level (read each time, so edits apply). */
  private cooldownSeconds(): number {
    const cast = this.cast;
    return Math.max(0, levelValue(cast.element, cast.level, 'cooldown'));
  }

  /** Drop the aim without firing (controller lost). The arrow sweeps away. */
  /** Phase 11: switch aiming and casting off (game over) or back on. */
  setDisabled(off: boolean): void {
    if (off === this.disabled) return;
    this.disabled = off;
    if (off && this.armed) this.cancel();
    this.needRelease = true;
  }

  private cancel(): void {
    if (this.wasArmed) this.letGoArc();
    this.armed = false;
    this.wasArmed = false;
    this.needRelease = true;
  }

  /** Press with Arc: the live wire starts now, from the hand. */
  private startArc(): void {
    this.aimHandPose(this.handOrigin, this.handDir, this.rangeConfig.range);
    const spawned = this.castSystem.cast(this.poseOrigin, this.poseDir, this.poseDistance, this.level, this.element, this.handPose) as unknown as HeldBolt | null;
    this.heldCast = spawned && typeof spawned.steer === 'function' ? spawned : null;
    this.heldSerial = this.heldCast?.castSerial ?? 0;
    this.casts++;
    this.buzz(0.5, 40);
  }

  /** Held: the wire follows the hand. Stops if the cast ended or was recycled. */
  private steerArc(): void {
    const held = this.heldCast;
    if (!held) return;
    if (!held.holding || held.castSerial !== this.heldSerial) { this.heldCast = null; return; }
    this.aimHandPose(this.handOrigin, this.handDir, this.rangeConfig.range);
    held.steer(this.handPose, this.poseOrigin, this.poseDir, this.poseDistance);
    // A light hum in the hand while it crackles, ten pulses a second.
    if (this.now - this.lastHum >= 0.1) { this.lastHum = this.now; this.buzz(0.15, 12); }
  }

  /** Let go of a held arc (release, or a lost controller); its cooldown starts now. */
  private letGoArc(): boolean {
    // Phase 9 bug hunt: what is held decides, not the current level's form. A
    // level change while holding (left X/Y works mid-hold) used to make the
    // release fire a second cast on top of the held one.
    if (!this.heldCast && !isHeldForm(this.form)) return false;
    const held = this.heldCast;
    if (held && held.castSerial === this.heldSerial) held.letGo();
    this.heldCast = null;
    const cooldown = DEBUG_NO_COOLDOWN ? 0 : this.cooldownSeconds();
    this.readyAt.set(this.cooldownKey, this.now + cooldown);
    this.cooldownTotals.set(this.cooldownKey, cooldown);
    this.cooldownTotal = cooldown;
    this.cooldownLeft = cooldown;
    this.readyBuzzPending = cooldown >= READY_BUZZ_MIN_S;
    return true;
  }

  private release(): void {
    if (this.letGoArc()) return;
    if (this.shownLegal) {
      this.casts++;
      const shard = levelValue(this.element, this.level, 'shard') as ShardOptions | undefined;
      const range = this.rangeConfig.range;
      const handBolt = this.form === 'spark' || isHeldForm(this.form);
      if (handBolt) this.aimHandPose(this.shownHandOrigin, this.shownHandDir, range);
      const spawned = shard && this.shardSystem
        ? this.shardSystem.fire(this.shownHandOrigin, this.shownHandDir, range, shard)
        : handBolt
          ? this.castSystem.cast(this.poseOrigin, this.poseDir, this.poseDistance, this.level, this.element, this.handPose)
          : this.castSystem.cast(this.shownOrigin, this.shownDirection, this.shownDistance, this.cast.level, this.cast.element, this.floorPose());
      // Phase 12 E2: tell ice it is a fence (it lays its pillars evenly along it).
      if (spawned && this.shownAcross) (spawned as unknown as { across: boolean }).across = true;
      // A spell that reports how long it stays on screen (ice) cools down from
      // when it has gone; the others count from the cast, as in the source.
      const lingers = spawned?.visibleDuration ?? 0;
      const cooldown = DEBUG_NO_COOLDOWN ? 0 : lingers + this.cooldownSeconds();
      this.readyAt.set(this.cooldownKey, this.now + cooldown);
      this.cooldownTotals.set(this.cooldownKey, cooldown);
      this.cooldownTotal = cooldown;
      this.cooldownLeft = cooldown;
      this.readyBuzzPending = cooldown >= READY_BUZZ_MIN_S;
      this.buzz(0.6, 60); // "fired"
    } else {
      this.rejects++;
      this.buzz(0.3, 25); // "no": short and soft, twice
      setTimeout(() => this.buzz(0.3, 25), 90);
    }
  }

  /** Right-controller vibration, if the hardware has it. */
  private buzzLeft(strength: number, ms: number): void {
    const actuator = this.input.xr.gamepads.left?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }

  private buzz(strength: number, ms: number): void {
    const actuator = this.input.xr.gamepads.right?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }
}
