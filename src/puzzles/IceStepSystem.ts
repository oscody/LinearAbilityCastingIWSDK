/**
 * Phase 14 puzzle 2 test, "ice stairs" (devlog/Phase_14_EarnPower/Plan.md):
 * a frost mark on the floor at the foot of the broken pillar (`stairsSpot.ts`). Lay an ice line
 * (pillars, ice 5+; `?debug=unlocked` to test early) across it and a
 * flat-topped ice step rises out of the mark: ground you can walk onto by
 * jumping, stand on, ride up, and jump from. It stands 15 s, cracks and
 * flickers for its last 3 s, then sinks. The rules are `iceStep.js`.
 *
 * How it is ground: the step's own mesh is a `LocomotionEnvironment` of type
 * `kinematic` (IWSDK reads its shape once, then follows its transform every
 * frame, carrying a player who stands on it). It is registered once and
 * never removed: while down it waits buried under the floor, where the
 * floor is always nearer to the player's feet. Only its position moves:
 * IWSDK drops a walkable shape's scale (`locomotor.js` processEnvironment).
 * Plain indexed mesh, not instanced (VR_BEST_PRACTICES 5.4, 5.11).
 *
 * Two draw calls: the step, the mark. Built in code. No per-frame allocation.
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
import { ICE_STEP, iceStep, STEP_STATE } from './iceStep.js';
import { STAIRS } from './stairsSpot.js';

const _top = new Vector3();
const MARK_ICE = new Color(0.55, 0.85, 1.0);
const STEP_GLOW = new Color(0x4fa8d8);
const STEP_WARN = new Color(0xff8a4a);

export class IceStepSystem extends createSystem({}) {
  private root!: Group;
  private stepMaterial!: MeshStandardMaterial;
  private markMaterial!: MeshBasicMaterial;
  private game?: GameSystem;
  private clock = 0;
  private raises0 = 0;
  private wasState: string = STEP_STATE.down;
  private warned = false;
  private mark!: Mesh;
  /** The climb spot the mark and step are at (`STAIRS.index`); they follow it once the step is down. */
  private at = -1;

  init(): void {
    this.game = this.world.getSystem(GameSystem);
    // Puzzle 2: the mark sits at the climb pillar's foot (it was a test spot 5 m ahead).
    this.at = STAIRS.index;
    iceStep.mark = Object.freeze({ ...ICE_STEP, x: STAIRS.step.x, z: STAIRS.step.z });
    const m = iceStep.mark, floor = groundHeightAt(m.x, m.z);

    // The mark: a frost ring on the floor that pulses, "put ice here".
    this.markMaterial = new MeshBasicMaterial({
      color: MARK_ICE, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const mark = this.mark = new Mesh(new RingGeometry(m.markRadius * 0.82, m.markRadius, 6, 1), this.markMaterial);
    mark.name = 'Ice step mark';
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(m.x, floor + 0.03, m.z);
    const markEntity = this.world.createTransformEntity(mark);

    // The step: a six-sided ice column, flat on top, base at the root's origin.
    this.stepMaterial = new MeshStandardMaterial({
      color: 0xd8f4ff, emissive: STEP_GLOW, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0, flatShading: true,
    });
    const geometry = new CylinderGeometry(m.topRadius, m.topRadius * 1.15, m.height, 6);
    geometry.translate(0, m.height / 2, 0);
    const step = new Mesh(geometry, this.stepMaterial);
    step.name = 'Ice step';
    this.root = new Group();
    this.root.name = 'Ice step (walkable)';
    this.root.add(step);
    this.root.position.set(m.x, floor - m.height - 0.1, m.z); // buried
    const stepEntity = this.world.createTransformEntity(this.root);
    stepEntity.addComponent(LocomotionEnvironment, { type: 'kinematic' });

    this.cleanupFuncs.push(() => { stepEntity.dispose(); markEntity.dispose(); });
    this.raises0 = iceStep.raises;
  }

  update(): void {
    const dt = Math.min(frame.uDelta.value, 0.05); // stops when paused
    this.clock += dt;
    const state = this.game?.state;
    if (state?.getValue(GameState, 'stepUp')) {
      state.setValue(GameState, 'stepUp', false);
      iceStep.raise();
    }
    if (state?.getValue(GameState, 'stepStand')) {
      // Test only (the emulator's jump is unreliable): stand the player on the top.
      state.setValue(GameState, 'stepStand', false);
      const m = iceStep.mark;
      _top.set(m.x, groundHeightAt(m.x, m.z) + m.height + 0.02, m.z);
      this.world.getSystem(LocomotionSystem)?.setPlayerPosition(_top);
    }
    // The core moved to another pillar: the mark (and the buried step) follow
    // once the step is down, so a standing step never jumps away under you.
    // (Review 2026-12-14: a standing one sinks at once, so ice at the new mark works soon.)
    if (this.at !== STAIRS.index) {
      if (iceStep.state === STEP_STATE.down) this.follow();
      else iceStep.sinkNow();
    }
    // An ice line standing across the mark raises the step (and keeps it up).
    const walls = impField.walls;
    // (Not at a mark the core has left: ice still lying there would hold the old step up.)
    if (this.at === STAIRS.index && walls.count > 0 && iceStep.crossedBy(walls.seg, walls.on)) iceStep.raise();
    iceStep.step(dt);
    this.feedback();
    this.draw();
    state?.setValue(GameState, 'step', iceStep.state as string);
  }

  private follow(): void {
    this.at = STAIRS.index;
    iceStep.mark = Object.freeze({ ...ICE_STEP, x: STAIRS.step.x, z: STAIRS.step.z });
    const m = iceStep.mark;
    this.mark.position.set(m.x, groundHeightAt(m.x, m.z) + 0.03, m.z);
    this.root.position.x = m.x;
    this.root.position.z = m.z;
  }

  private draw(): void {
    const m = iceStep.mark, lift = iceStep.lift;
    const eased = 1 - (1 - lift) * (1 - lift) * (1 - lift);
    const floor = groundHeightAt(m.x, m.z);
    this.root.position.y = floor - (m.height + 0.1) * (1 - eased);
    this.root.visible = lift > 0;
    // The last seconds: it flickers warm and cracks (sound in feedback).
    const left = iceStep.left;
    const warn = iceStep.state === STEP_STATE.up && left < m.warn ? 1 - left / m.warn : 0;
    const flick = warn > 0 ? 0.5 + 0.5 * Math.sin(this.clock * (10 + 14 * warn)) : 0;
    this.stepMaterial.emissive.copy(STEP_GLOW).lerp(STEP_WARN, flick * 0.8);
    this.stepMaterial.emissiveIntensity = 0.35 + 0.5 * flick;
    // The mark pulses while the step is down ("put ice here"), dims while it stands.
    this.markMaterial.opacity = iceStep.state === STEP_STATE.down ? 0.35 + 0.25 * Math.sin(this.clock * 3) : 0.15;
  }

  private feedback(): void {
    const audio = this.game?.audio;
    if (iceStep.raises !== this.raises0) {
      this.raises0 = iceStep.raises;
      audio?.play('iceSmash', 1.2, 0.8);
      audio?.play('heavyStep', 1.2, 0.7);
      this.warned = false;
    }
    const s = iceStep.state;
    if (s === STEP_STATE.up && iceStep.left < ICE_STEP.warn && !this.warned) {
      this.warned = true;
      audio?.play('iceFreeze', 1, 0.6); // a crack: it is going
    }
    if (s === STEP_STATE.up && iceStep.left >= ICE_STEP.warn) this.warned = false; // ice again restarted its stay
    if (s === STEP_STATE.sinking && this.wasState !== STEP_STATE.sinking) audio?.play('iceShatter', 1, 0.6);
    this.wasState = s;
  }
}
