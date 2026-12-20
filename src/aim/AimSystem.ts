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
 * (`AimIndicator`) sweeps out from the feet along the aim and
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
import { DEBUG_NO_CHARGE, DEBUG_NO_COOLDOWN, DEBUG_UNLOCKED } from '../debug/DebugFlags.js';
import { freezeSeconds } from '../puzzles/firePuzzle.js';
import { CHARGE, charges, FIRST_LEVEL, openTiers, overState, tierAfter, tierFraction, tierLevel } from './chargeTiers.js';
import { GAME } from '../game/gameSettings.js';
import { impField } from '../imps/impField.js';
import { backAwayImps, flinchImps } from '../imps/impScare.js';
import { DecalType } from '../effects/GroundDecals.js';
import { getColor } from '../utils/color.js';
import { ChargeRing } from './ChargeRing.js';
import { borrowedSpell, isBuilt, levelValue, maxLevel, minLevel } from '../config/levels.js';
import { dash } from '../player/dashRules.js';
import { acrossLine, aimTarget, resolveAim, twisted } from './aimMath.js';
import { ICE_WALL } from '../config/iceWall.js';
import { AimState } from './AimState.js';
import { buildAimSurface } from '../arena/aimSurface.js';
import { groundHeightAt } from '../arena/layout.js';
import { browserPlay, inBrowserGame, playingHere } from '../browser/browserPlay.js';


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
/** Phase 16, browser: where the pretend right hand sits from the eyes (metres),
 *  and how far ahead its throws aim along the view. */
const BROWSER_HAND = { right: 0.22, down: 0.3, forward: 0.3, aimAt: 12 } as const;
/** Cooldowns at least this long buzz when they end; shorter ones would buzz after every cast. */
const READY_BUZZ_MIN_S = 1;
const FORWARD = new Vector3(0, 0, -1);
/** Charge rumble: a pulse every this many seconds, and the pause after a step's buzz. */
const RUMBLE_EVERY_S = 0.05;
const RUMBLE_AFTER_STEP_S = 0.09;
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
  /** Phase 14: the highest level earned at the altar, per spell (X/Y can't go past it). */
  private earned = new Map<string, number>();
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
  public debugHold: { x: number; z: number; y?: number; fwd?: number; across?: boolean; charge?: number } | null = null;
  /** Phase 12 E2: the ice line goes across (a fence) rather than ahead: wrist twisted, ice level 6+ (the wave; 7+ before 2026-12-13). */
  public across = false;
  private twistedNow = false;
  private shownAcross = false;
  private fence = { x: 0, z: 0, dirX: 0, dirZ: 1, yaw: 0 };
  private handQuat = new Quaternion();
  private handSide = new Vector3();
  private browserSide = new Vector3();
  /** Test only: ignore the real controllers (a resting controller can hold its trigger down). */
  public debugIgnorePad = false;
  /** Phase 11: game over. No aiming or casting; after it, the trigger must
   *  come off before a new aim can start (the restart pull must not cast). */
  private disabled = false;
  /**
   * Phase 14 puzzle 2: the hand that casts in VR. The ice core in your right
   * hand moves casting to the left one ("cast only with your free hand").
   * Set through `setCastHand`.
   */
  public castHand: 'left' | 'right' = 'right';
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
  /** When the spell that asked for the "ready again" buzz is ready (on `now`'s clock). Its own
   *  time, not the pressed step's: after an ice wall the press is a shard, ready at once, and the
   *  buzz used to fire the frame after the cast instead of when the wall was back (review 2026-12-19). */
  private readyBuzzAt = 0;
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
  /**
   * Phase 14 hold-to-charge: while aiming, the level the cast has climbed to
   * (-1 = not charging), the step it is on, and seconds held. The X/Y level is
   * the ceiling ("unlocked up to") until levels are earned.
   */
  private chargeLevel = -1;
  public chargeTier = -1;
  private chargeTime = 0;
  /** Steps climbed while charging, for tests. */
  public chargeSteps = 0;
  /** The charge ring at the right hand, and the step flash (1 on a new step, fading). */
  private chargeRing!: ChargeRing;
  private chargeFlash = 0;
  private ringOpacity = 0;
  private headPos!: Vector3;
  /**
   * Phase 14 overcharge: seconds at full charge, and the state (0 = not yet,
   * 1 = the red window: let go now for a stronger cast, 2 = backfired). With
   * `chargeProgress` (0..1 toward the next step) and `chargeOpen` (steps
   * open), GameSystem drives the charging hum from these.
   */
  private fullTime = 0;
  /** When the charge rumble last pulsed, and when the last step buzzed (the rumble leaves it room). */
  private lastRumble = 0;
  private lastStepBuzz = -1;
  public overcharge = 0;
  public chargeProgress = 0;
  public chargeOpen = 0;
  /** Overcharged casts and backfires, for tests. */
  public overcharges = 0;
  /** Casts let go at full charge but before the red window (the coach's overcharge card). */
  public fullCasts = 0;
  /** Casts let go with any charge on them (the coach's charge card). */
  public chargedCasts = 0;
  public backfires = 0;
  /** Set by GameSystem: an overcharged cast went off / the charge backfired (hurt the player). */
  public onOvercharge: (() => void) | null = null;
  public onBackfire: ((damage: number) => void) | null = null;
  private creepPos!: Vector3;
  /** Set by GameSystem: plays the charge chime (step 1.., top = the last open step). */
  public onChargeStep: ((fraction: number, top: boolean) => void) | null = null;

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
    this.indicator = new AimIndicator(buildAimSurface());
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

    // Phase 14: the charge ring at the right hand, compiled now like the arrow.
    this.headPos = new Vector3();
    this.creepPos = new Vector3();
    this.chargeRing = new ChargeRing();
    root.object3D!.add(this.chargeRing.mesh);
    this.chargeRing.warm();
    this.renderer.compile(this.chargeRing.mesh, this.camera, this.scene);
    this.chargeRing.hide();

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
      this.chargeRing.dispose();
    });
  }

  /** Current level of the aimed spell. */
  get level(): number {
    return this.chargeLevel >= 0 ? this.chargeLevel : this.ceiling;
  }

  /** The aimed spell's level set with X/Y: with hold-to-charge, the highest level a hold can reach. */
  get ceiling(): number {
    return this.ceilingOf(this.element);
  }

  /**
   * The highest level `element` is unlocked to. Phase 14 earning (owner
   * 2026-12-14): a game starts at level 1 and each altar claimed adds one
   * (`earn`). `?debug=unlocked` starts every spell fully unlocked instead (the
   * old test setup, so a hold can charge to 10). X/Y move it down and back up
   * to what was earned, never past it (`earnedOf`).
   */
  ceilingOf(element: string): number {
    return this.levels.get(element) ?? this.earnedOf(element);
  }

  /** The highest level `element` may be set to: earned at the altar, or the start level. */
  earnedOf(element: string): number {
    const got = this.earned.get(element);
    if (got !== undefined) return got;
    if (DEBUG_UNLOCKED) return maxLevel(element);
    let start = Math.min(maxLevel(element), Math.max(minLevel(element), FIRST_LEVEL, GAME.startLevel));
    while (!isBuilt(element, start) && start < maxLevel(element)) start++;
    return start;
  }

  /** Phase 14: unlock the next built level of `element`. @returns the new ceiling, or -1 at the top */
  earn(element: string): number {
    let next = this.earnedOf(element) + 1;
    while (next <= maxLevel(element) && !isBuilt(element, next)) next++;
    if (next > maxLevel(element)) return -1;
    this.earned.set(element, next);
    this.levels.set(element, next); // and switch to it
    return next;
  }

  /** Phase 14: a new game starts back at `GAME.startLevel` (unless `?debug=unlocked`). */
  resetEarned(): void {
    this.earned.clear();
    this.levels.clear();
  }

  /** Hold-to-charge applies to the aimed spell now. */
  private get charging(): boolean {
    return !DEBUG_NO_CHARGE && charges(this.element, this.ceiling);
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
    return this.keyFor(this.level);
  }

  private keyFor(level: number): string {
    return this.element === 'ice' && levelValue(this.element, level, 'form') === 'shard' ? 'ice:shard' : this.element;
  }

  /**
   * Phase 14: a step can't be climbed into while cooling down, or while the
   * aim is closer than that step can cast (the Glacial Crown needs 7-10 m:
   * charging into it at 8 m gave a red circle and a refused cast).
   */
  private blocked(level: number): boolean {
    if (this.waitFor(level) > 0) return true;
    const cast = borrowedSpell(this.element, level, this.blockOut);
    const minRange = Number(levelValue(cast.element, cast.level, 'minRange') ?? 0);
    if (minRange <= 0 || !this.hasHit) return false;
    const dx = this.hit.x - this.origin.x, dz = this.hit.z - this.origin.z;
    return dx * dx + dz * dz < minRange * minRange;
  }
  private blockOut = { element: 'ice', level: 0 };

  /** Seconds until the cast at this level is ready (0 = ready). */
  private waitFor(level: number): number {
    return Math.max(0, (this.readyAt.get(this.keyFor(level)) ?? 0) - this.now);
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
    // Phase 14: never past the level earned at the altar.
    let next = MathUtils.clamp(Math.round(level), minLevel(this.element), this.earnedOf(this.element));
    // Skip levels that aren't built yet, in the direction of travel.
    const dir = next >= this.ceiling ? 1 : -1;
    while (!isBuilt(this.element, next) && next > minLevel(this.element) && next < maxLevel(this.element)) next += dir;
    if (!isBuilt(this.element, next)) return;
    if (next === this.ceiling) return;
    this.levels.set(this.element, next);
    this.buzzLeft(0.5, 40);
  }

  update(delta: number): void {
    // Test control: left Y = level up, X = level down. Not while aiming, so the
    // arrow always matches the level that will fire. (The left stick walks.)
    // Not on the title, the pause menu, game over or with the spell dial open
    // (all of them disable the aim): B/X/Y used to change spells there.
    const buttons = !this.disabled && playingHere(this.world);
    const left = this.input.xr.gamepads.left;
    if (buttons && left && !this.armed) {
      if (left.getButtonDown(InputComponent.Y_Button)) this.setLevel(this.ceiling + 1);
      if (left.getButtonDown(InputComponent.X_Button)) this.setLevel(this.ceiling - 1);
    }
    // Phase 16, browser: Q / E or the touch level buttons.
    if (buttons && browserPlay.levelStep && !this.armed) this.setLevel(this.ceiling + browserPlay.levelStep);
    browserPlay.levelStep = 0;
    // Right B opens the spell dial (SpellDialSystem); A jumps (owner 2026-12-14).
    this.camera.getWorldPosition(this.origin);
    // Sample under the head, including the ruins and broken pillar tops.
    // Range and direction still use the floor plane in `aimTarget`.
    this.origin.y = groundHeightAt(this.origin.x, this.origin.z);

    this.hasHit = false;
    const browser = inBrowserGame(this.world);
    const inXR = !browser && this.world.visibilityState.peek() !== VisibilityState.NonImmersive;
    // Trigger with hysteresis: start aiming past halfway, let go below a
    // quarter, so a finger resting near the click point can't flicker
    // "release" and fire. A lost controller cancels instead of firing.
    const pad = inXR && !this.debugIgnorePad && !this.disabled ? this.input.xr.gamepads[this.castHand] : undefined;
    // Phase 16, browser: the left mouse button or the Cast button is the trigger.
    const browserHand = browser && !this.debugIgnorePad && !this.disabled;
    const trigger = pad ? pad.getButtonValue(InputComponent.Trigger) : browserHand ? browserPlay.trigger : 0;
    const hand = !!pad || browserHand;
    if (!this.paused) this.now += delta;
    // With hold-to-charge, a press starts at the first step: its wait decides.
    const pressKey = this.chargeLevel < 0 && this.charging ? this.keyFor(tierLevel(this.element, 0, this.ceiling)) : this.cooldownKey;
    this.cooldownLeft = Math.max(0, (this.readyAt.get(pressKey) ?? 0) - this.now);
    this.cooldownTotal = this.cooldownTotals.get(pressKey) ?? 0;
    const ready = this.cooldownLeft <= 0;
    if (this.readyBuzzPending && this.now >= this.readyBuzzAt) {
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
      if (!hand && this.armed) this.cancel();
      // After a cancel the finger must come off before a new aim can start.
      // A controller that just came back can report 0 for a moment, so only
      // trust a "finger off" reading once it has been back for a while.
      this.padSeconds = hand ? this.padSeconds + delta : 0;
      if (this.needRelease && this.padSeconds > PAD_SETTLE_S && trigger <= RELEASE_BELOW) {
        this.needRelease = false;
      }
      if (trigger <= RELEASE_BELOW) this.notReadyBuzzed = false;
      // Phase 13 S6: a press that starts with the right ray on a panel (the
      // Menu button, a menu) is a click, not an aim: no spell on letting go.
      if (!this.armed && !this.needRelease && trigger >= PRESS_ABOVE && this.input.xr.multiPointers?.[this.castHand]?.getRayBusy?.()) this.needRelease = true;
      const pressing = hand && !this.needRelease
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
      const space = this.player.raySpaces[this.castHand];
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
    } else if (browser) {
      // Phase 16, browser: aim where the middle of the screen looks. Hand-
      // thrown forms (shards) leave from about where a right hand would be,
      // toward the same spot.
      this.camera.getWorldPosition(this.rayOrigin);
      this.camera.getWorldDirection(this.rayDir); // a camera's gives its -Z, the view direction
      this.hasHit = aimTarget(this.rayOrigin, this.rayDir, this.hit);
      this.browserSide.set(1, 0, 0).applyQuaternion(this.camera.getWorldQuaternion(this.handQuat));
      this.handOrigin.copy(this.rayOrigin)
        .addScaledVector(this.browserSide, BROWSER_HAND.right)
        .addScaledVector(this.rayDir, BROWSER_HAND.forward);
      this.handOrigin.y -= BROWSER_HAND.down;
      this.handDir.copy(this.rayOrigin).addScaledVector(this.rayDir, BROWSER_HAND.aimAt).sub(this.handOrigin).normalize();
      this.twistedNow = false;
    }
    if (this.debugHold) this.twistedNow = !!this.debugHold.across;
    this.stepCharge(delta);
    const cast = this.cast;
    this.rangeConfig.range = levelValue(cast.element, cast.level, 'range');
    this.rangeConfig.minRange = levelValue(cast.element, cast.level, 'minRange');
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
    if (!this.armed) { this.chargeLevel = -1; this.chargeTier = -1; this.overcharge = 0; }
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
        this.chargeRing.warm();
      }
    }
    // Phase 14: how the charge looks. `progress` 0..1 toward the next step
    // (1 at the top), `locked` = the next step is still cooling down.
    this.chargeFlash = Math.max(0, this.chargeFlash - delta * 3);
    const chargingNow = this.armed && this.chargeTier >= 0;
    let progress = 0, locked = -1, open = 0;
    if (chargingNow) {
      open = openTiers(this.element, this.ceiling);
      const next = this.chargeTier + 1;
      if (next >= open) progress = 1;
      else if (this.blocked(tierLevel(this.element, next, this.ceiling))) {
        locked = next;
        // The wait: fills as the cooldown runs out (stays empty when blocked by range).
        const nextLevel = tierLevel(this.element, next, this.ceiling);
        const total = this.cooldownTotals.get(this.keyFor(nextLevel)) ?? 0;
        progress = total > 0 ? MathUtils.clamp(1 - this.waitFor(nextLevel) / total, 0, 1) : 0;
      }
      else progress = MathUtils.clamp((this.chargeTime - this.chargeTier * CHARGE.stepTime) / CHARGE.stepTime, 0, 1);
    }
    this.chargeProgress = progress;
    this.chargeOpen = open;
    if (chargingNow && open > 1 && !this.paused) this.rumble(progress, open);
    const overNow = chargingNow && this.overcharge === 1 ? 1 : 0;
    // In the overcharge window the arrow throbs fast.
    const flashShown = overNow ? Math.max(this.chargeFlash, 0.5 + 0.5 * Math.sin(this.now * 28)) : this.chargeFlash;
    this.indicator.setCharge(chargingNow ? Math.max(progress, 0.001) : 0, flashShown);
    if (this.aimLine.visible) {
      this.aimLine.position.copy(this.handOrigin);
      this.aimLine.quaternion.setFromUnitVectors(FORWARD, this.handDir);
      // The shard line thickens and brightens as the next step nears.
      const grow = chargingNow ? 1 + 1.4 * progress + this.chargeFlash : 1;
      this.aimLine.scale.set(grow, grow, this.rangeConfig.range);
      this.aimLineMaterial.opacity = Math.min(1, (0.45 + (chargingNow ? 0.35 * progress + 0.4 * this.chargeFlash : 0)) * this.reveal);
    }
    // The ring: only when there is more than one step to climb.
    const ringWanted = chargingNow && open > 1 ? 1 : 0;
    this.ringOpacity = MathUtils.clamp(this.ringOpacity + (ringWanted - this.ringOpacity) * Math.min(1, delta * 14), 0, 1);
    if (this.ringOpacity > 0.001 && open > 1) {
      this.camera.getWorldPosition(this.headPos);
      // The step you are on is full; the next one fills (none past the top).
      const filled = this.chargeTier + 1 + (this.chargeTier + 1 < open ? progress : 0);
      this.chargeRing.update(this.handOrigin, this.headPos, open, filled, locked, this.chargeFlash, this.ringOpacity, overNow);
    } else if (this.xrWarmFrames <= 0) {
      this.chargeRing.hide();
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
   * Phase 14 hold-to-charge. A press starts at the first step; every
   * `CHARGE.stepTime` held climbs one step, up to what the ceiling opens.
   * A step still cooling down (ice pillars after a wall) is not climbed into:
   * the cast stays on the step below. Each climb buzzes harder and plays a
   * higher chime; the hand chip shows the level live.
   */
  private stepCharge(delta: number): void {
    if (!this.armed || !this.charging) return;
    const ceiling = this.ceiling;
    if (this.chargeLevel < 0) {
      // A scripted hold can start part-charged (`debugHold.charge`, seconds).
      this.chargeTime = this.heldByScript ? (this.debugHold?.charge ?? 0) : 0;
      this.chargeTier = 0;
      this.chargeLevel = tierLevel(this.element, 0, ceiling);
      this.fullTime = 0;
      this.overcharge = 0;
      if (openTiers(this.element, ceiling) > 1) this.creep(0);
    } else if (!this.paused) {
      this.chargeTime += delta;
    }
    const want = tierAfter(this.element, this.chargeTime, ceiling);
    while (this.chargeTier < want) {
      const next = tierLevel(this.element, this.chargeTier + 1, ceiling);
      if (next < 0 || this.blocked(next)) {
        // Owner 2026-12-14 ("charging gets stuck about 5"): after a pillar or
        // crown cast, levels 5+ cool down for seconds. Held time used to pile
        // up, so the hold sat on 4 with nothing showing, then leapt several
        // levels at once. Now it waits just short of the next level (the ring
        // shows the wait filling in grey) and climbs the moment it's ready.
        this.chargeTime = Math.min(this.chargeTime, (this.chargeTier + 1) * CHARGE.stepTime - 1e-3);
        break;
      }
      this.chargeTier++;
      this.chargeLevel = next;
      this.chargeSteps++;
      this.chargeFlash = 1;
      this.lastStepBuzz = this.now;
      // The new step's aim sweeps out again from the feet, so the change shows.
      this.reveal = Math.min(this.reveal, 0.35);
      const openNow = openTiers(this.element, ceiling);
      const top = this.chargeTier === openNow - 1;
      const frac = tierFraction(this.chargeTier, openNow);
      this.buzz(top ? 0.9 : 0.45 + 0.2 * frac, top ? 70 : 40);
      this.onChargeStep?.(frac, top);
      // Idea 3: frost creeps out further, and nearby enemies flinch.
      this.creep(frac);
      flinchImps(impField.pool, this.origin.x, this.origin.z);
      if (top) this.fullTime = 0;
    }
    // Full charge (only with more than one step: a lone step has nothing to build).
    const open = openTiers(this.element, ceiling);
    if (open < 2 || this.chargeTier !== open - 1) { this.overcharge = 0; return; }
    if (!this.paused) {
      this.fullTime += delta;
      backAwayImps(impField.pool, this.origin.x, this.origin.z, delta);
    }
    const was = this.overcharge;
    this.overcharge = overState(this.fullTime);
    if (this.overcharge === 1 && was === 0) {
      // The window opens: a sharp double buzz and the highest chime.
      this.buzz(1, 35);
      setTimeout(() => this.buzz(1, 35), 70);
      this.onChargeStep?.(1.25, true);
    } else if (this.overcharge === 2) {
      this.backfire();
    }
  }

  /**
   * Owner 2026-12-14: feel the power build in the hand. While charging, short
   * overlapping pulses make a steady rumble: light at the first step, growing
   * as each step fills, stronger on each step after; at full charge a slow
   * throb; in the overcharge window a hard fast shake. It goes quiet for a
   * moment after each step's own buzz so the step still stands out.
   */
  private rumble(progress: number, open: number): void {
    if (this.now - this.lastRumble < RUMBLE_EVERY_S) return;
    if (this.now - this.lastStepBuzz < RUMBLE_AFTER_STEP_S) return;
    this.lastRumble = this.now;
    const full = this.chargeTier === open - 1;
    let strength: number;
    if (this.overcharge === 1) strength = Math.sin(this.now * 50) > 0 ? 0.95 : 0.35;
    else if (full) strength = 0.4 + 0.15 * Math.sin(this.now * 12);
    else strength = 0.08 + 0.3 * tierFraction(this.chargeTier, open) + 0.08 * progress;
    // Each pulse a little longer than the gap, so they join into one rumble.
    this.buzz(strength, RUMBLE_EVERY_S * 1000 + 15);
  }

  /** Idea 3: the spell's mark spreads on the floor around you (frost for ice); `frac` 0..1 up the hold, bigger as it climbs. */
  private creep(frac: number): void {
    const decals = (this.castSystem as unknown as { ctx?: { decals?: { spawn: (t: number, p: Vector3, o: object) => void } } }).ctx?.decals;
    if (!decals) return;
    const ice = this.element === 'ice';
    const type = ice ? DecalType.FROST : this.element === 'thunder' ? DecalType.ARC
      : this.element === 'meteor' ? DecalType.SCORCH : DecalType.DUSTRING;
    this.creepPos.set(this.origin.x, 0, this.origin.z);
    decals.spawn(type, this.creepPos, {
      radius: 0.9 + 1.8 * frac, life: 1.6, intensity: 0.65, growth: 0.4, height: this.origin.y + 0.02,
      ...(ice ? { width: settings.ice.frostCrystals, colorA: getColor(settings.ice.colorFrost), colorB: getColor(settings.ice.colorFrostEdge) } : {}),
    });
  }

  /**
   * Overcharge held too long: the spell bursts in your hand. No cast, a little
   * damage to you (GameSystem), a big frost burst at your feet, enemies near
   * you knocked back, and the step's cooldown starts.
   */
  private backfire(): void {
    this.backfires++;
    this.creep(1.5);
    flinchImps(impField.pool, this.origin.x, this.origin.z);
    const cooldown = DEBUG_NO_COOLDOWN ? 0 : this.cooldownSeconds();
    this.readyAt.set(this.cooldownKey, this.now + cooldown);
    this.cooldownTotals.set(this.cooldownKey, cooldown);
    this.readyBuzzPending = cooldown >= READY_BUZZ_MIN_S;
    this.readyBuzzAt = this.now + cooldown;
    this.buzz(1, 220);
    this.onBackfire?.(CHARGE.backfireDamage);
    this.cancel();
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
      // A high shaft can be above the hand. Intersecting that height along
      // a downward ray would send the bolt backwards.
      const top = groundHeightAt(pose.target.x, pose.target.z);
      if (top > 0 && top < hand.y) {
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
  /** Phase 14: cast with `hand` from now on. An aim in progress is dropped; the new hand starts fresh. */
  setCastHand(hand: 'left' | 'right'): void {
    if (hand === this.castHand) return;
    this.castHand = hand;
    if (this.armed) this.cancel();
    this.needRelease = true;
  }

  /** Phase 11: switch aiming and casting off (game over) or back on. */
  setDisabled(off: boolean): void {
    if (off === this.disabled) return;
    this.disabled = off;
    if (off && this.armed) this.cancel();
    this.needRelease = true;
  }

  private cancel(): void {
    if (this.wasArmed) this.letGoArc();
    this.chargeLevel = -1;
    this.chargeTier = -1;
    this.overcharge = 0;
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
    this.readyBuzzAt = this.now + cooldown;
    return true;
  }

  private release(): void {
    if (this.letGoArc()) return;
    if (this.shownLegal) {
      this.casts++;
      const shard = levelValue(this.element, this.level, 'shard') as ShardOptions | undefined;
      const over = this.overcharge === 1;
      if (!over && this.chargeOpen >= 2 && this.chargeTier === this.chargeOpen - 1) this.fullCasts++;
      if (over || this.chargeTier >= 1) this.chargedCasts++;
      // A dodge's reward (the dash): this ice cast hits harder, on top of an overcharge.
      const edge = this.element === 'ice' ? dash.takeEdge() : 1;
      const power = (over ? CHARGE.overPower : 1) * edge;
      const range = this.rangeConfig.range;
      const handBolt = this.form === 'spark' || isHeldForm(this.form);
      if (handBolt) this.aimHandPose(this.shownHandOrigin, this.shownHandDir, range);
      const spawned = shard && this.shardSystem
        ? this.shardSystem.fire(this.shownHandOrigin, this.shownHandDir, range, shard, freezeSeconds(this.level, over), power)
        : handBolt
          ? this.castSystem.cast(this.poseOrigin, this.poseDir, this.poseDistance, this.level, this.element, this.handPose)
          : this.castSystem.cast(this.shownOrigin, this.shownDirection, this.shownDistance, this.cast.level, this.cast.element, this.floorPose());
      // Phase 14: an overcharged cast hits harder (Ability.power scales its damage keys).
      if (power !== 1 && spawned && 'power' in spawned) spawned.power = power;
      if (edge !== 1) { this.chargeFlash = 1; this.buzz(0.8, 80); }
      if (over) { this.overcharges++; this.chargeFlash = 1; this.onOvercharge?.(); this.buzz(1, 120); }
      // Phase 12 E2: tell ice it is a fence (it lays its pillars evenly along it).
      if (spawned && this.shownAcross) (spawned as unknown as { across: boolean }).across = true;
      // A spell that reports how long it stays on screen (ice pillars) cools
      // down from when it has gone; the others count from the cast, as in the
      // source. Shards count from the cast too (owner 2026-12-18: the same
      // fire rate at every range).
      const lingers = shard ? 0 : spawned?.visibleDuration ?? 0;
      const cooldown = DEBUG_NO_COOLDOWN ? 0 : lingers + this.cooldownSeconds();
      this.readyAt.set(this.cooldownKey, this.now + cooldown);
      this.cooldownTotals.set(this.cooldownKey, cooldown);
      this.cooldownTotal = cooldown;
      this.cooldownLeft = cooldown;
      this.readyBuzzPending = cooldown >= READY_BUZZ_MIN_S;
      this.readyBuzzAt = this.now + cooldown;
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
    const actuator = this.input.xr.gamepads[this.castHand]?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }
}
