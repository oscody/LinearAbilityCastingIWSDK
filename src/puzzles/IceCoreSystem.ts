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
 * - **Guide** (10x item 2): when the fires leave the altar empty, a faint ice
 *   line runs across the floor from the altar to the broken pillar, pulses
 *   flowing toward the core, and the core's beam pulses brighter.
 * - **Tension** (10x item 4): while you carry it the imps hurry toward you
 *   (`CORE_HURRY`), and you cast with your free hand: the core in your right
 *   hand moves casting to the left (`AimSystem.setCastHand`).
 * - Set in, it becomes the altar's crystal (10x item 1, drawn by AltarSystem).
 * - **It moves** (owner 2026-12-14): each new wave (and each new game) the
 *   core waits on another climb pillar (`STAIRS.move`); its beam flares for a
 *   few seconds with a chime, so you can find the new one.
 *
 * Four draw calls (crystal, glow, beam, guide line). Built in code. No per-frame allocation.
 */
import {
  AdditiveBlending, BufferGeometry, Color, createSystem, LocomotionSystem, CylinderGeometry, Float32BufferAttribute, Group, InputComponent, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OctahedronGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from '@iwsdk/core';
import { AimSystem } from '../aim/AimSystem.js';
import { ALTAR, floorHeightAt } from '../arena/layout.js';
import { impField } from '../imps/impField.js';
import { browserPlay, inBrowserGame } from '../browser/browserPlay.js';
import { frame } from '../core/FrameUniforms.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { ALTAR_STATE, firePuzzle } from './firePuzzle.js';
import { CORE_HURRY, CORE_LOOK, CORE_STATE, ICE_CORE, iceCore } from './iceCore.js';
import { STAIRS } from './stairsSpot.js';

const CORE_ICE = new Color(0.62, 0.9, 1.0);
/** The crystal's size (m), spin (rad/s) and bob (m, rad/s). */
const LOOK = { size: CORE_LOOK.size, stretch: CORE_LOOK.stretch, spin: 1.4, bob: 0.06, bobRate: 2.2, glow: 0.32, beamHeight: 14, beamRadius: 0.05 } as const;
/** The guide line from the empty altar to the pillar: width (m), segments, lift off the floor, fade in/out (s). */
const GUIDE = { width: 0.16, segments: 48, lift: 0.035, fade: 0.8 } as const;
/** The core moved to a new pillar: its beam flares this long (s), this bright. */
const FLARE = { time: 4, beam: 0.45, width: 2.2 } as const;
const guideTime = { value: 0 };
const guideOn = { value: 0 };
const guideIndex = { value: 0 };
const guideMaterial = new ShaderMaterial({
  name: 'core-guide',
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uTime: guideTime, uOn: guideOn, uIndex: guideIndex },
  vertexShader: /* glsl */ `
    attribute float aT;
    attribute float aSide;
    attribute float aStrip;
    uniform float uIndex;
    varying float vT;
    varying float vSide;
    varying float vShow;
    void main() {
      vT = aT; vSide = aSide;
      vShow = abs(aStrip - uIndex) < 0.5 ? 1.0 : 0.0; // only the line to the core's pillar
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uOn;
    varying float vT;
    varying float vSide;
    varying float vShow;
    void main() {
      if (vShow < 0.5) discard;
      float core = 1.0 - vSide * vSide;
      // Pulses flow from the altar (t = 0) out to the pillar (t = 1): "go there".
      float pulse = pow(0.5 + 0.5 * sin((vT * 9.0 - uTime * 1.6) * 6.2832), 6.0);
      float ends = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.9, 1.0, vT));
      vec3 c = vec3(0.55, 0.85, 1.0) * core * ends * uOn * (0.16 + 0.7 * pulse);
      gl_FragColor = vec4(c, 1.0);
    }`,
});
/** Carried: offset from the grip (VR, m), and in view in the browser (camera space, m). */
const IN_HAND = { up: 0.09, forward: -0.04 } as const;
const BROWSER_HELD = { x: -0.3, y: -0.26, z: -0.85 } as const;
/** Carried: the crystal and its glow shrink to this share (the glow would fill a browser view). */
const HELD_SCALE = { crystal: 0.6, glow: 0.35 } as const;

const _hand = new Vector3();
const HANDS = ['right', 'left'] as const;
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
  private guide!: Mesh;
  private aim?: AimSystem;
  /** `STAIRS.moves` last seen, the pillar the core was on, and the flare left (s). */
  private moves0 = 0;
  private flare = 0;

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
    this.guide = this.buildGuide();
    this.root.add(this.crystal, this.glow, this.beam, this.guide);
    const entity = this.world.createTransformEntity(this.root);
    this.cleanupFuncs.push(() => entity.dispose());
    this.takes0 = iceCore.takes;
    this.places0 = iceCore.places;
    this.moves0 = STAIRS.moves;
    this.cleanupFuncs.push(() => {
      impField.hurry = 1;
      this.aim?.setCastHand('right');
    });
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
    // A new wave after a claim seals the altar again: a new core waits, on the
    // pillar GameSystem picked (it moves it on that wave start and on a restart).
    if (firePuzzle.state === ALTAR_STATE.sealed) iceCore.altarSealed();
    if (STAIRS.moves !== this.moves0) this.moved();

    // Review 2026-12-14: only an altar that still needs it lets you take it, and a
    // carried core goes back if the altar opens another way, so you are never
    // stuck holding it (imps rushing you, casting left-handed) for the rest of a wave.
    if (!firePuzzle.takesCore && iceCore.backToPillar()) {
      // It leaves your hand: say so (review 2026-12-14).
      this.game?.audio.play('iceShatter', 0.7, 1.4);
      this.buzz(iceCore.hand, 0.5, 120);
    }
    let near = false;
    if (iceCore.state === CORE_STATE.pillar) {
      // On restart the last drawn position can still be in a hand. Place the
      // crystal before testing reach so input and rendering use the same pose.
      this.crystal.position.copy(this.top);
      this.crystal.position.y += LOOK.bob * Math.sin(this.clock * LOOK.bobRate);
      if (!over && firePuzzle.takesCore) near = this.tryTake();
    }
    if (!over && iceCore.state === CORE_STATE.carried) this.tryPlace();
    const carried = !over && iceCore.state === CORE_STATE.carried;
    impField.hurry = carried ? CORE_HURRY : 1;
    // Looked up here: AimSystem may be registered after this one.
    this.aim ??= this.world.getSystem(AimSystem);
    // (No left controller, e.g. hand tracking: keep casting with the right.)
    const leftFree = carried && iceCore.hand === 'right' && !inBrowserGame(this.world) && !!this.input.xr.gamepads.left;
    this.aim?.setCastHand(leftFree ? 'left' : 'right');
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
    this.player.getWorldPosition(_feet);
    if (_feet.y < STAIRS.pillar.top - ICE_CORE.topSlack) return false;
    if (inBrowserGame(this.world)) {
      this.camera.getWorldPosition(_cam);
      const near = Math.hypot(_cam.x - crystalAt.x, _cam.z - crystalAt.z) < ICE_CORE.browserReach;
      if (near && (browserPlay.claim || browserPlay.claimTapped)) iceCore.take('right');
      return near;
    }
    let near = false;
    for (const side of HANDS) {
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

  /** Carried: touching a sealed or empty altar sets it in, and the altar opens. */
  private tryPlace(): void {
    this.heldAt(this.held);
    if (iceCore.tryPlace(this.held.x, this.held.z, 0, 0, firePuzzle.takesCore, this.held.y)) firePuzzle.openWithCore();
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
      audio?.play('stalkerHiss', 0.9, 0.7); // the imps have noticed
      this.buzz(iceCore.hand, 0.7, 120);
    }
    if (iceCore.places !== this.places0) {
      this.places0 = iceCore.places;
      // The click of it seating is the altar's (AltarSystem); this is letting go.
      this.buzz(iceCore.hand, 0.6, 80);
    }
  }

  /** The core is on another pillar now: move it and its beam there, and flare the beam. */
  private moved(): void {
    this.moves0 = STAIRS.moves;
    const p = STAIRS.pillar;
    this.top.set(p.x, p.top + ICE_CORE.lift, p.z);
    this.beam.position.copy(this.top);
    this.flare = FLARE.time;
    this.game?.audio.play('chargeStep', 0.9, 1.8); // "over here"
    this.game?.audio.play('iceFreeze', 0.6, 1.5);
  }

  /**
   * The guide strips, one per climb pillar, from the altar's edge across the
   * floor to that pillar's foot; the shader shows only the core's (`uIndex`).
   */
  private buildGuide(): Mesh {
    const pos: number[] = [], t: number[] = [], side: number[] = [], strip: number[] = [], index: number[] = [];
    STAIRS.spots.forEach(({ pillar: p }, s) => {
      const len = Math.hypot(p.x, p.z), ux = p.x / len, uz = p.z / len, px = -uz, pz = ux;
      const start = ALTAR.gemRadius + 0.2, end = len - p.shaftRadius - 0.35, half = GUIDE.width / 2;
      const base = pos.length / 3;
      for (let k = 0; k <= GUIDE.segments; k++) {
        const f = k / GUIDE.segments, r = start + (end - start) * f;
        const cx = ux * r, cz = uz * r, y = floorHeightAt(cx, cz) + GUIDE.lift;
        for (const sd of [-1, 1]) { pos.push(cx + px * half * sd, y, cz + pz * half * sd); t.push(f); side.push(sd); strip.push(s); }
        if (k > 0) {
          // This strip runs outward from the altar. Wind both faces toward +Y.
          const a = base + (k - 1) * 2;
          index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aT', new Float32BufferAttribute(t, 1));
    g.setAttribute('aSide', new Float32BufferAttribute(side, 1));
    g.setAttribute('aStrip', new Float32BufferAttribute(strip, 1));
    g.setIndex(index);
    const mesh = new Mesh(g, guideMaterial);
    mesh.name = 'Ice core guide';
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.visible = false;
    return mesh;
  }

  private draw(): void {
    const s = iceCore.state;
    const t = this.clock;
    // The altar is empty and waiting for this: show the way, and call brighter.
    const calling = firePuzzle.state === ALTAR_STATE.empty && s === CORE_STATE.pillar;
    const dt = Math.min(frame.uDelta.value, 0.05);
    guideOn.value = Math.min(1, Math.max(0, guideOn.value + (calling ? dt : -dt) / GUIDE.fade));
    guideTime.value = t;
    guideIndex.value = STAIRS.index;
    this.guide.visible = guideOn.value > 0;
    this.flare = Math.max(0, this.flare - dt);
    const flare = this.flare / FLARE.time; // 1 = just moved .. 0
    this.crystal.visible = this.glow.visible = s !== CORE_STATE.placed;
    this.beam.visible = s === CORE_STATE.pillar;
    if (s === CORE_STATE.placed) return;
    if (s === CORE_STATE.pillar) {
      this.crystal.scale.set(1, LOOK.stretch, 1);
      this.glow.scale.setScalar(1);
      this.beamMaterial.opacity = Math.max(
        calling ? 0.13 + 0.07 * Math.sin(t * 3) : 0.05 + 0.03 * Math.sin(t * 1.3),
        FLARE.beam * flare * (0.8 + 0.2 * Math.sin(t * 9)),
      );
      this.beam.scale.set(1 + (FLARE.width - 1) * flare, 1, 1 + (FLARE.width - 1) * flare);
    } else {
      this.heldAt(this.crystal.position);
      const c = HELD_SCALE.crystal;
      this.crystal.scale.set(c, LOOK.stretch * c, c); // smaller in the hand
      this.glow.scale.setScalar(HELD_SCALE.glow);
    }
    this.crystal.rotation.y = t * LOOK.spin;
    this.glow.position.copy(this.crystal.position);
    this.glowMaterial.opacity = (this.near || calling ? 0.3 : 0.18) + 0.05 * Math.sin(t * 3);
  }

  private buzz(side: string, strength: number, ms: number): void {
    const actuator = this.input.xr.gamepads[side as 'left' | 'right']?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }
}
