/**
 * Phase 14 puzzle 2 test, "ice stairs" (devlog/Phase_14_EarnPower/Plan.md):
 * a frost mark on the floor at the foot of the broken pillar (`stairsSpot.ts`). Lay an ice line
 * (pillars, ice 5+; `?debug=unlocked` to test early) across it and a
 * flat-topped ice step rises out of the mark: ground you can walk onto by
 * jumping, stand on, ride up, and jump from. It stands while the ice does
 * (owner 2026-12-15), then sinks with it. The rules are `iceStep.js`.
 *
 * How it is ground: the step's own mesh is a `LocomotionEnvironment` of type
 * `kinematic` (IWSDK reads its shape once, then follows its transform every
 * frame, carrying a player who stands on it). It is registered once and
 * never removed: while down it waits buried under the floor, where the
 * floor is always nearer to the player's feet. Only its position moves:
 * IWSDK drops a walkable shape's scale (`locomotor.js` processEnvironment).
 * Plain indexed mesh, not instanced (VR_BEST_PRACTICES 5.4, 5.11).
 *
 * Owner 2026-12-15: a tall climb pillar needs two steps, a low one a pace
 * out and a high one by the pillar, each raised by its own ice (`iceSteps`).
 * The high one and its mark only show at a tall pillar.
 *
 * Two draw calls per step: the step, the mark. Built in code. No per-frame allocation.
 */
import {
  AdditiveBlending, Color, createSystem, CylinderGeometry, Group, LocomotionEnvironment, Mesh, MeshBasicMaterial,
  LocomotionSystem, MeshStandardMaterial, RingGeometry, Vector3,
} from '@iwsdk/core';
import { impField } from '../imps/impField.js';
import { frame } from '../core/FrameUniforms.js';
import { groundHeightAt } from '../arena/layout.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { ICE_STEP, IceStep, iceSteps, STEP_STATE } from './iceStep.js';
import { STAIRS } from './stairsSpot.js';

const _top = new Vector3();
const MARK_ICE = new Color(0.55, 0.85, 1.0);
const STEP_GLOW = new Color(0x4fa8d8);
const STEP_WARN = new Color(0xff8a4a);
/** Where a step not used at this spot waits: far under the floor, whatever the ground there. */
const UNUSED_DEPTH = -10;

/** One step's meshes and feedback state. */
interface Rig {
  step: IceStep;
  root: Group;
  mark: Mesh;
  stepMaterial: MeshStandardMaterial;
  markMaterial: MeshBasicMaterial;
  raises0: number;
  wasState: string;
  warned: boolean;
  /** Used at this spot (the high step only at a tall pillar). */
  used: boolean;
}

export class IceStepSystem extends createSystem({}) {
  private game?: GameSystem;
  private clock = 0;
  private rigs: Rig[] = [];
  /** The climb spot the marks and steps are at (`STAIRS.index`); they follow it once every step is down. */
  private at = -1;

  init(): void {
    this.game = this.world.getSystem(GameSystem);
    for (const step of iceSteps) this.rigs.push(this.build(step));
    this.at = -1;
    this.follow();
  }

  private build(step: IceStep): Rig {
    const m = step.mark;
    // The mark: a frost ring on the floor that pulses, "put ice here".
    const markMaterial = new MeshBasicMaterial({
      color: MARK_ICE, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const mark = new Mesh(new RingGeometry(m.markRadius * 0.82, m.markRadius, 6, 1), markMaterial);
    mark.name = 'Ice step mark';
    mark.rotation.x = -Math.PI / 2;
    const markEntity = this.world.createTransformEntity(mark);

    // The step: a six-sided ice column, flat on top, base at the root's origin.
    const stepMaterial = new MeshStandardMaterial({
      color: 0xd8f4ff, emissive: STEP_GLOW, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0, flatShading: true,
    });
    const geometry = new CylinderGeometry(m.topRadius, m.topRadius * 1.15, m.height, 6);
    geometry.translate(0, m.height / 2, 0);
    const mesh = new Mesh(geometry, stepMaterial);
    mesh.name = 'Ice step';
    const root = new Group();
    root.name = 'Ice step (walkable)';
    root.add(mesh);
    root.visible = false;
    // Buried from the start: hidden ground still carries you (IWSDK walks on it), and
    // a step no spot has used yet would otherwise stand at the spawn for a frame.
    root.position.set(m.x, groundHeightAt(m.x, m.z) - m.height - 0.1, m.z);
    const stepEntity = this.world.createTransformEntity(root);
    stepEntity.addComponent(LocomotionEnvironment, { type: 'kinematic' });

    this.cleanupFuncs.push(() => { stepEntity.dispose(); markEntity.dispose(); });
    return { step, root, mark, stepMaterial, markMaterial, raises0: step.raises, wasState: STEP_STATE.down, warned: false, used: true };
  }

  update(): void {
    const dt = Math.min(frame.uDelta.value, 0.05); // stops when paused
    this.clock += dt;
    const state = this.game?.state;
    if (state?.getValue(GameState, 'stepUp')) {
      state.setValue(GameState, 'stepUp', false);
      for (const r of this.rigs) if (r.used) r.step.raise(15); // test: stands 15 s with no ice
    }
    if (state?.getValue(GameState, 'stepStand')) {
      // Test only (the emulator's jump is unreliable): stand the player on the highest step in use.
      state.setValue(GameState, 'stepStand', false);
      const r = this.rigs[1].used ? this.rigs[1] : this.rigs[0];
      const m = r.step.mark;
      _top.set(m.x, groundHeightAt(m.x, m.z) + m.height + 0.02, m.z);
      this.world.getSystem(LocomotionSystem)?.setPlayerPosition(_top);
    }
    // The core moved to another pillar: the marks (and the buried steps) follow
    // once every step is down, so a standing step never jumps away under you.
    // (Review 2026-12-14: a standing one sinks at once, so ice at the new mark works soon.)
    if (this.at !== STAIRS.index) {
      let down = true;
      for (const r of this.rigs) if (r.step.state !== STEP_STATE.down) { down = false; r.step.sinkNow(); }
      if (down) this.follow();
    }
    // An ice line standing across a mark raises its step (and keeps it up).
    // (Not at a spot the core has left: ice still lying there would hold the old step up.)
    const walls = impField.walls;
    for (const r of this.rigs) {
      if (r.used && this.at === STAIRS.index && walls.count > 0 && r.step.crossedBy(walls.seg, walls.on, walls.broken)) r.step.raise();
      r.step.step(dt);
      this.feedback(r);
      this.draw(r);
    }
    state?.setValue(GameState, 'step', iceSteps[0].state as string);
  }

  /** Put the marks (and the buried steps) at the current spot. */
  private follow(): void {
    this.at = STAIRS.index;
    const spots = [STAIRS.step, STAIRS.high];
    this.rigs.forEach((r, i) => {
      const at = spots[i];
      r.used = !!at;
      r.mark.visible = r.used;
      if (!at) return;
      r.step.mark = Object.freeze({ ...r.step.mark, x: at.x, z: at.z });
      const floor = groundHeightAt(at.x, at.z);
      r.mark.position.set(at.x, floor + 0.03, at.z);
      r.root.position.set(at.x, floor - r.step.mark.height - 0.1, at.z); // buried
    });
  }

  private draw(r: Rig): void {
    if (!r.used) { r.root.visible = false; r.root.position.y = UNUSED_DEPTH; return; } // parked deep (review 2026-12-15)
    const step = r.step, m = step.mark, lift = step.lift;
    const eased = 1 - (1 - lift) * (1 - lift) * (1 - lift);
    const floor = groundHeightAt(m.x, m.z);
    r.root.position.y = floor - (m.height + 0.1) * (1 - eased);
    r.root.visible = lift > 0;
    // The last seconds: it flickers warm and cracks (sound in feedback).
    const left = step.left;
    const warn = step.state === STEP_STATE.up && left < m.warn ? 1 - left / m.warn : 0;
    const flick = warn > 0 ? 0.5 + 0.5 * Math.sin(this.clock * (10 + 14 * warn)) : 0;
    r.stepMaterial.emissive.copy(STEP_GLOW).lerp(STEP_WARN, flick * 0.8);
    r.stepMaterial.emissiveIntensity = 0.35 + 0.5 * flick;
    // The mark pulses while the step is down ("put ice here"), dims while it stands.
    r.markMaterial.opacity = step.state === STEP_STATE.down ? 0.35 + 0.25 * Math.sin(this.clock * 3) : 0.15;
  }

  private feedback(r: Rig): void {
    const audio = this.game?.audio, step = r.step;
    if (step.raises !== r.raises0) {
      r.raises0 = step.raises;
      audio?.play('iceSmash', 1.2, 0.8);
      audio?.play('heavyStep', 1.2, 0.7);
      r.warned = false;
    }
    const s = step.state;
    if (s === STEP_STATE.up && step.left < ICE_STEP.warn && !r.warned) {
      r.warned = true;
      audio?.play('iceFreeze', 1, 0.6); // a crack: it is going
    }
    if (s === STEP_STATE.up && step.left >= ICE_STEP.warn) r.warned = false; // ice again restarted its stay
    if (s === STEP_STATE.sinking && r.wasState !== STEP_STATE.sinking) audio?.play('iceShatter', 1, 0.6);
    r.wasState = s;
  }
}
