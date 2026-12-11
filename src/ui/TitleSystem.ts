/**
 * Phase 13 S2 (devlog/Phase_13_StartScreens/Plan.md): the title screen in VR,
 * replacing the IWSDK sample panel (PanelSystem). One panel, two modes:
 *
 * - **title**: in front of you at eye height. Play, How to play, Exit to
 *   Browser. No waves and no spells while it is up (held every frame, so a
 *   restart elsewhere can't switch them back on).
 * - **playing**: up high over the courtyard, where the owner put the old
 *   panel (2026-12-09), showing only the name and Exit to Browser.
 *
 * Hidden in the browser (the page's own screen covers it there). Entering VR
 * shows the title until Play is pressed; the game-over panel's "Title screen"
 * brings it back.
 *
 * S4: the title follows your gaze lazily with IWSDK's own `Follower` (it
 * stays put until you look more than 30° away or move 0.6 m, then glides
 * back in front of you), pops in and out, and its buttons tick, chime and
 * buzz (PanelKitSystem).
 */
import {
  createSystem, type Entity, FollowBehavior, Follower, Object3D, RayInteractable, type UIKitMLAsset, Vector3, VisibilityState,
} from '@iwsdk/core';
import { PanelKitSystem } from './PanelKitSystem.js';
import { AimSystem } from '../aim/AimSystem.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';

type El = { setProperties(p: Record<string, unknown>): void; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };

/** 72 cm authored: shown ~0.9 m wide, this far in front of your eyes. */
const TITLE_SCALE = 1.25;
const TITLE_DIST = 1.9;
/** Playing: the old panel's place (scene JSON before Phase 13), smaller. */
const HIGH_POS = new Vector3(0, 3.4, -2.2);
const HIGH_TILT = (34 * Math.PI) / 180;
const HIGH_SCALE = 0.9;

/** Gaze follow: re-aim once you look this far away (degrees) or move this far (m); glide speed. */
const FOLLOW_ANGLE = 30;
const FOLLOW_MOVE = 0.6;
const FOLLOW_SPEED = 3;
/** The follower holds the panel at eye height; the panel sits this far (m) below. */
const TITLE_DROP = 0.1;

export type TitleMode = 'title' | 'playing';

/** Test and measuring URLs skip the title and play at once, as before Phase 13:
 *  any `?bench=`, `?imps=N`, `?waves=0`, or `?title=0`. */
const params = new URLSearchParams(location.search);
export const SKIP_TITLE = params.has('bench') || params.has('imps') || params.get('waves') === '0' || params.get('title') === '0';

export class TitleSystem extends createSystem({}) {
  /** Public for tests. */
  public mode: TitleMode = SKIP_TITLE ? 'playing' : 'title';
  private panel: UIKitMLAsset | undefined;
  private holder = new Object3D();
  private entity: Entity | undefined;
  private el: Record<string, El | null> = {};
  private howOpen = false;
  /** Frames left to keep re-placing the title after entering VR: the first
   *  VR frames still have the browser camera's pose (Quest: 5.4 m off). */
  private settle = 0;
  /** The head-locked FPS/spell readout (PerfSystem): it sits over the Play
   *  button, so it hides while the title is up. */
  private readout: Object3D | null | undefined;
  private game: GameSystem | undefined;
  private aim: AimSystem | undefined;
  private gameState: Entity | undefined;
  private kit: PanelKitSystem | undefined;

  init(): void {
    void this.build();
    this.cleanupFuncs.push(this.world.visibilityState.subscribe((v) => {
      if (v === VisibilityState.NonImmersive) this.hide();
      else if (v === VisibilityState.Visible) { this.settle = 45; this.place(); }
    }));
  }

  private async build(): Promise<void> {
    const panel = await this.world.assets.instantiate<UIKitMLAsset>('title-panel');
    this.panel = panel;
    panel.name = 'Title panel';
    this.holder.name = 'Title panel holder';
    this.holder.add(panel);
    panel.position.y = -TITLE_DROP / TITLE_SCALE;
    this.holder.visible = false;
    this.entity = this.world.createTransformEntity(this.holder);
    this.kit = this.world.getSystem(PanelKitSystem);
    this.kit?.register(panel);
    for (const id of ['title-sub', 'title-controls', 'title-buttons', 'title-hint', 'play-button', 'how-button', 'how-text', 'exit-button']) {
      this.el[id] = panel.getElementById(id) as El | null;
    }
    const on = (id: string, f: () => void) => {
      if (this.kit) { this.cleanupFuncs.push(this.kit.button(this.el[id], f)); return; }
      this.el[id]?.addEventListener('click', f);
      this.cleanupFuncs.push(() => this.el[id]?.removeEventListener('click', f));
    };
    on('play-button', () => this.play());
    on('how-button', () => this.toggleHow());
    on('exit-button', () => this.world.exitXR());
    this.cleanupFuncs.push(() => this.entity?.dispose());
    this.setMode(this.mode);
    if (this.world.visibilityState.peek() === VisibilityState.NonImmersive) this.hide();
    else { this.settle = 45; this.place(); }
  }

  /** Start a fresh game: the panel goes up high, waves and spells on. */
  play(): void {
    this.setMode('playing');
    this.state()?.setValue(GameState, 'waves', true);
    this.gameSys()?.restart();
    this.aimSys()?.setDisabled(false);
    this.place();
  }

  /** Back to the title (game over's "Title screen"): the field cleared, waves off. */
  showTitle(): void {
    this.gameSys()?.restart();
    this.setMode('title');
    this.place();
  }

  update(): void {
    if (this.readout === undefined) this.readout = this.scene.getObjectByName('FPS readout') ?? null; // looked up once
    if (this.readout) this.readout.visible = this.mode !== 'title';
    if (this.mode !== 'title') return;
    // Snap (no glide) while the first VR frames still carry the browser pose.
    if (this.settle > 0) { this.settle--; this.entity?.setValue(Follower, 'needsPositionSync', true); }
    // While the title is up: no waves, no spells, whatever else happened this frame.
    const s = this.state();
    if (s && s.getValue(GameState, 'waves')) s.setValue(GameState, 'waves', false);
    this.aimSys()?.setDisabled(true);
  }

  private setMode(mode: TitleMode): void {
    this.mode = mode;
    const t = mode === 'title';
    const show = (id: string, on: boolean) => this.el[id]?.setProperties({ display: on ? 'flex' : 'none' });
    show('title-sub', t);
    show('title-buttons', t);
    show('title-hint', t);
    show('title-controls', t && this.howOpen);
  }

  private toggleHow(): void {
    this.howOpen = !this.howOpen;
    this.el['how-text']?.setProperties({ text: this.howOpen ? 'Hide controls' : 'How to play' });
    this.setMode(this.mode);
  }

  /** Title: follows your gaze at eye height, facing you. Playing: up high. Pops in. */
  private place(): void {
    const e = this.entity;
    if (!this.panel || !e || this.world.visibilityState.peek() === VisibilityState.NonImmersive) return;
    const h = this.holder;
    if (this.mode === 'title') {
      if (!e.hasComponent(Follower)) {
        e.addComponent(Follower, {
          target: this.player.head, behavior: FollowBehavior.PivotY,
          maxAngle: FOLLOW_ANGLE, tolerance: FOLLOW_MOVE, speed: FOLLOW_SPEED,
        });
        e.getVectorView(Follower, 'offsetPosition').set([0, 0, -TITLE_DIST]);
      }
      e.setValue(Follower, 'needsPositionSync', true); // jump straight in front, then follow lazily
      this.kit ? this.kit.pop(h, TITLE_SCALE, true) : (h.visible = true, h.scale.setScalar(TITLE_SCALE));
    } else {
      if (e.hasComponent(Follower)) e.removeComponent(Follower);
      h.rotation.set(0, 0, 0);
      h.rotation.order = 'YXZ';
      h.position.copy(HIGH_POS);
      h.rotation.x = HIGH_TILT;
      this.kit ? this.kit.pop(h, HIGH_SCALE, true) : (h.visible = true, h.scale.setScalar(HIGH_SCALE));
    }
    if (!e.hasComponent(RayInteractable)) e.addComponent(RayInteractable);
  }

  private hide(): void {
    this.holder.visible = false;
    if (this.entity?.hasComponent(Follower)) this.entity.removeComponent(Follower);
    if (this.entity?.hasComponent(RayInteractable)) this.entity.removeComponent(RayInteractable);
  }

  private gameSys(): GameSystem | undefined { return (this.game ??= this.world.getSystem(GameSystem)); }
  private aimSys(): AimSystem | undefined { return (this.aim ??= this.world.getSystem(AimSystem)); }
  private state(): Entity | undefined { return (this.gameState ??= this.gameSys()?.state); }
}
