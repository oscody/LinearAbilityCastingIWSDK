/**
 * Phase 14 puzzle 2, "climb the broken pillar" (devlog/Phase_14_EarnPower/
 * concept/ice-puzzles/02-2-stairs.png): the ice core you see, take and carry.
 * The rules are `iceCore.js`; the spot is `stairsSpot.ts`; the step that gets
 * you up there is `IceStepSystem`.
 *
 * - **On the pillar:** a small ice crystal spins and bobs over the broken
 *   pillar's top, with a soft glow and a faint beam of light up into the sky
 *   so you can find it from across the arena.
 * - **Take it:** VR, a hand at it and squeeze (grip); browser, stand on the
 *   pillar top next to it and press F (phone: the Claim button).
 * - **Carry it:** it rides in that hand (browser: low on the left of the view).
 * - **Place it:** bring it to the altar in the centre; touching the sealed
 *   altar sets it in and opens the altar (`firePuzzle.openWithCore`), with
 *   the altar's own opening sounds and look. Dying sends it back to the pillar.
 *
 * Three draw calls (crystal, glow, beam). Built in code. No per-frame allocation.
 */
import {
  AdditiveBlending, Color, createSystem, LocomotionSystem, CylinderGeometry, Group, InputComponent, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OctahedronGeometry, SphereGeometry, Vector3,
} from '@iwsdk/core';
import { browserPlay, inBrowserGame } from '../browser/browserPlay.js';
import { frame } from '../core/FrameUniforms.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { ALTAR_STATE, firePuzzle } from './firePuzzle.js';
import { CORE_STATE, ICE_CORE, iceCore } from './iceCore.js';
import { STAIRS } from './stairsSpot.js';

const CORE_ICE = new Color(0.62, 0.9, 1.0);
/** The crystal's size (m), spin (rad/s) and bob (m, rad/s). */
const LOOK = { size: 0.13, stretch: 1.6, spin: 1.4, bob: 0.06, bobRate: 2.2, glow: 0.32, beamHeight: 14, beamRadius: 0.05 } as const;
/** Carried: offset from the grip (VR, m), and in view in the browser (camera space, m). */
const IN_HAND = { up: 0.09, forward: -0.04 } as const;
const BROWSER_HELD = { x: -0.3, y: -0.26, z: -0.85 } as const;
/** Carried: the crystal and its glow shrink to this share (the glow would fill a browser view). */
const HELD_SCALE = { crystal: 0.6, glow: 0.35 } as const;

const _hand = new Vector3();
const _cam = new Vector3();
const _feet = new Vector3();

export class IceCoreSystem extends createSystem({}) {
  private game?: GameSystem;
  private root!: Group;
  private crystal!: Mesh;
  private glow!: Mesh;
  private beam!: Mesh;
  private glowMaterial!: MeshBasicMaterial;
  private beamMaterial!: MeshBasicMaterial;
  private clock = 0;
  private takes0 = 0;
  private places0 = 0;
  private near = false;
  private top = new Vector3();
  private held = new Vector3();

  init(): void {
    this.game = this.world.getSystem(GameSystem);
    const p = STAIRS.pillar;
    this.top.set(p.x, p.top + ICE_CORE.lift, p.z);

    this.crystal = new Mesh(
      new OctahedronGeometry(LOOK.size, 0),
      new MeshStandardMaterial({ color: 0xe8f8ff, emissive: CORE_ICE, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0, flatShading: true }),
    );
    this.crystal.name = 'Ice core';
    this.crystal.scale.set(1, LOOK.stretch, 1);
    this.glowMaterial = new MeshBasicMaterial({
      color: CORE_ICE, transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    this.glow = new Mesh(new SphereGeometry(LOOK.glow, 12, 8), this.glowMaterial);
    this.glow.name = 'Ice core glow';
    this.beamMaterial = new MeshBasicMaterial({
      color: CORE_ICE, transparent: true, opacity: 0.07, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const beamGeometry = new CylinderGeometry(LOOK.beamRadius, LOOK.beamRadius * 2.5, LOOK.beamHeight, 6, 1, true);
    beamGeometry.translate(0, LOOK.beamHeight / 2, 0);
    this.beam = new Mesh(beamGeometry, this.beamMaterial);
    this.beam.name = 'Ice core beam';
    this.beam.position.copy(this.top);

    this.root = new Group();
    this.root.name = 'Ice core (puzzle 2)';
    this.root.add(this.crystal, this.glow, this.beam);
    const entity = this.world.createTransformEntity(this.root);
    this.cleanupFuncs.push(() => entity.dispose());
    this.takes0 = iceCore.takes;
    this.places0 = iceCore.places;
  }

  update(): void {
    const dt = Math.min(frame.uDelta.value, 0.05); // stops when paused
    this.clock += dt;
    const state = this.game?.state;
    const over = !!state?.getValue(GameState, 'over');
    if (state?.getValue(GameState, 'coreTake')) {
      // Test hook: the core jumps into your right hand.
      state.setValue(GameState, 'coreTake', false);
      iceCore.take('right');
    }
    if (state?.getValue(GameState, 'coreStand')) {
      // Test hook (the emulator can't jump up there): stand on the pillar top, just short of the core.
      state.setValue(GameState, 'coreStand', false);
      _feet.set(STAIRS.pillar.x + 0.25, STAIRS.pillar.top + 0.02, STAIRS.pillar.z + 0.25);
      this.world.getSystem(LocomotionSystem)?.setPlayerPosition(_feet);
    }
    // A new wave after a claim seals the altar again: a new core waits on the pillar.
    if (firePuzzle.state === ALTAR_STATE.sealed) iceCore.altarSealed();

    let near = false;
    if (!over && iceCore.state === CORE_STATE.pillar) near = this.tryTake();
    if (!over && iceCore.state === CORE_STATE.carried) this.tryPlace();
    this.near = near;
    browserPlay.nearCore = near;
    browserPlay.claimTapped = false; // a tap lasts one frame
    this.feedback();
    this.draw();
    state?.setValue(GameState, 'core', iceCore.state as string);
  }

  /** On the pillar: a hand at it and squeeze, or (browser) stand by it and hold F. @returns near it */
  private tryTake(): boolean {
    const crystalAt = this.crystal.position;
    if (inBrowserGame(this.world)) {
      this.camera.getWorldPosition(_cam);
      this.player.getWorldPosition(_feet);
      const near = Math.hypot(_cam.x - crystalAt.x, _cam.z - crystalAt.z) < ICE_CORE.browserReach
        && _feet.y > STAIRS.pillar.top - ICE_CORE.browserTopSlack;
      if (near && (browserPlay.claim || browserPlay.claimTapped)) iceCore.take('right');
      return near;
    }
    let near = false;
    for (const side of ['right', 'left'] as const) {
      this.player.gripSpaces[side].getWorldPosition(_hand);
      if (_hand.distanceTo(crystalAt) > ICE_CORE.takeReach) continue;
      if (!near) near = true;
      if (this.input.xr.gamepads[side]?.getButtonPressed(InputComponent.Squeeze)) {
        iceCore.take(side);
        break;
      }
    }
    if (near && !this.near) this.buzz(iceCore.hand, 0.3, 40); // "you can take this"
    return near;
  }

  /** Carried: touching the sealed altar sets it in, and the altar opens. */
  private tryPlace(): void {
    this.heldAt(this.held);
    if (iceCore.tryPlace(this.held.x, this.held.z, 0, 0, firePuzzle.state === ALTAR_STATE.sealed)) firePuzzle.openWithCore();
  }

  /** Where the carried core is now (world). */
  private heldAt(out: Vector3): Vector3 {
    if (inBrowserGame(this.world)) {
      out.set(BROWSER_HELD.x, BROWSER_HELD.y, BROWSER_HELD.z);
      return this.camera.localToWorld(out);
    }
    out.set(0, IN_HAND.up, IN_HAND.forward);
    return this.player.gripSpaces[iceCore.hand].localToWorld(out);
  }

  private feedback(): void {
    const audio = this.game?.audio;
    if (iceCore.takes !== this.takes0) {
      this.takes0 = iceCore.takes;
      audio?.play('iceFreeze', 1.4, 1.3);
      audio?.play('chargeStep', 1, 1.6);
      this.buzz(iceCore.hand, 0.7, 120);
    }
    if (iceCore.places !== this.places0) {
      this.places0 = iceCore.places;
      audio?.play('iceSmash', 1.2, 1.1); // then the altar's own opening sounds
      this.buzz(iceCore.hand, 1, 160);
    }
  }

  private draw(): void {
    const s = iceCore.state;
    const t = this.clock;
    this.crystal.visible = this.glow.visible = s !== CORE_STATE.placed;
    this.beam.visible = s === CORE_STATE.pillar;
    if (s === CORE_STATE.placed) return;
    if (s === CORE_STATE.pillar) {
      this.crystal.position.copy(this.top);
      this.crystal.position.y += LOOK.bob * Math.sin(t * LOOK.bobRate);
      this.crystal.scale.set(1, LOOK.stretch, 1);
      this.glow.scale.setScalar(1);
      this.beamMaterial.opacity = 0.05 + 0.03 * Math.sin(t * 1.3);
    } else {
      this.heldAt(this.crystal.position);
      const c = HELD_SCALE.crystal;
      this.crystal.scale.set(c, LOOK.stretch * c, c); // smaller in the hand
      this.glow.scale.setScalar(HELD_SCALE.glow);
    }
    this.crystal.rotation.y = t * LOOK.spin;
    this.glow.position.copy(this.crystal.position);
    this.glowMaterial.opacity = (this.near ? 0.3 : 0.18) + 0.05 * Math.sin(t * 3);
  }

  private buzz(side: string, strength: number, ms: number): void {
    const actuator = this.input.xr.gamepads[side as 'left' | 'right']?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }
}
