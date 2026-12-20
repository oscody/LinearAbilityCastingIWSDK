/**
 * Phase 13 (devlog/Phase_13_StartScreens/Plan.md): the title screen and the
 * pause menu in VR. One panel (`title-panel`), three modes:
 *
 * - **title** (S2): in front of you. Play, How to play, Exit to Browser. No
 *   waves and no spells while it is up (held every frame, so a restart
 *   elsewhere can't switch them back on).
 * - **playing**: the panel is hidden (S5, owner 2026-12-10: until then it
 *   floated up high with the name and Exit).
 * - **paused** (S5/S6): during play a small **Menu** button hangs below your
 *   left hand (owner 2026-12-10: a button, not the ☰ controller button).
 *   Point at it with the right hand and pull the trigger: the menu opens in
 *   front of you (Resume, How to play, Restart, Title screen, Exit) and the
 *   game freezes: the systems that move it are stopped (`stop()`/`play()`;
 *   all count time by the frame's delta, so nothing jumps on resume).
 *   Opening the Quest's own menu pauses too.
 *
 * Hidden in the browser (the page's own screen covers it there). S4: it
 * follows your gaze lazily with IWSDK's `Follower`, pops in and out, and its
 * buttons tick, chime and buzz (PanelKitSystem).
 */
import {
  createSystem, type Entity, FollowBehavior, Follower, LocomotionSystem, Object3D, RayInteractable, SlideSystem,
  TeleportSystem, TurnSystem, type UIKitMLAsset, Vector3, VisibilityState,
} from '@iwsdk/core';
import { browserPlay, clearBrowserInput, inBrowserGame, playingHere } from '../browser/browserPlay.js';
import { CoachSystem } from './CoachSystem.js';
import { PanelKitSystem } from './PanelKitSystem.js';
import { AimSystem } from '../aim/AimSystem.js';
import { CastSystem } from '../abilities/CastSystem.js';
import { FrameUniformSystem } from '../core/FrameUniformSystem.js';
import { PerfSystem } from '../core/PerfSystem.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { DashSystem } from '../player/DashSystem.js';
import { dash } from '../player/dashRules.js';
import { ImpSystem } from '../imps/ImpSystem.js';
import { damageNumbers } from '../imps/damageNumbers.js';
import { AltarSystem } from '../puzzles/AltarSystem.js';
import { IceCoreSystem } from '../puzzles/IceCoreSystem.js';
import { IceStepSystem } from '../puzzles/IceStepSystem.js';
import { ArenaExtrasSystem } from '../extras/ArenaExtrasSystem.js';
import { ShardSystem } from '../shards/ShardSystem.js';

/** localStorage: '0' = the damage numbers are switched off. */
const NUMBERS_KEY = 'arena.damageNumbers';

type El = { setProperties(p: Record<string, unknown>): void; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };
type Pausable = { stop(): void; play(): void; isPaused: boolean };

/** 86 cm authored: shown ~1.1 m wide, this far in front of your eyes. */
const TITLE_SCALE = 1.25;
const TITLE_DIST = 1.9;
/** Gaze follow: re-aim once you look this far away (degrees) or move this far (m); glide speed. */
const FOLLOW_ANGLE = 30;
const FOLLOW_MOVE = 0.6;
const FOLLOW_SPEED = 3;
/** The follower holds the panel at eye height; the panel sits this far (m) below. */
const TITLE_DROP = 0.1;
/** The Menu button: 22 cm authored, shown ~7 cm wide, this far below the
 *  left controller (its own space, m), turned to face your eyes. */
const MENU_SCALE = 0.32;
const MENU_OFFSET = new Vector3(0, -0.075, 0.03);
const _v = new Vector3();
const _head = new Vector3();
const _still = new Vector3();

export type TitleMode = 'title' | 'playing' | 'paused';

/** Test and measuring URLs skip the title and play at once, as before Phase 13:
 *  any `?bench=`, `?imps=N`, `?waves=0`, or `?title=0`. */
const params = new URLSearchParams(location.search);
export const SKIP_TITLE = params.has('bench') || params.has('imps') || params.get('waves') === '0' || params.get('title') === '0';

export class TitleSystem extends createSystem({}) {
  /** Public for tests. */
  public mode: TitleMode = SKIP_TITLE ? 'playing' : 'title';
  /** The menu and the Menu button are built (fonts loaded): Enter VR waits for this. */
  public built = false;
  private panel: UIKitMLAsset | undefined;
  private holder = new Object3D();
  private entity: Entity | undefined;
  private el: Record<string, El | null> = {};
  private howOpen = false;
  /** Frames left to snap (not glide) after entering VR: the first VR frames
   *  still have the browser camera's pose (Quest: 5.4 m off). */
  private settle = 0;
  /** The head-locked FPS readout (PerfSystem): it sits over the buttons, so
   *  it hides while the panel is up; shown in play only when the menu's
   *  "Debug panel" switch is on. */
  private readout: Object3D | null | undefined;
  private perf: PerfSystem | undefined;
  private menuHolder = new Object3D();
  private menuEntity: Entity | undefined;
  private menuShown = false;
  private game: GameSystem | undefined;
  private aim: AimSystem | undefined;
  private gameState: Entity | undefined;
  private kit: PanelKitSystem | undefined;
  /** Stopped while paused: everything that moves the game. */
  private frozen: Pausable[] = [];

  init(): void {
    void this.build();
    this.cleanupFuncs.push(this.world.visibilityState.subscribe((v) => {
      if (v === VisibilityState.NonImmersive) {
        // Leaving VR mid-game pauses it (review 2026-12-12: imps kept walking
        // and hitting in the 2D view). Test URLs that skip the title keep running.
        if (!SKIP_TITLE && this.mode === 'playing' && !this.over()) this.pause();
        this.hide();
      }
      else if (v === VisibilityState.Visible) { this.settle = 45; this.place(); }
      else if (v === VisibilityState.VisibleBlurred && this.mode === 'playing' && !this.over()) this.pause();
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
    for (const id of ['title-sub', 'title-controls', 'title-buttons', 'pause-buttons', 'title-hint', 'play-button', 'play-text', 'how-button', 'how-text', 'restart-button', 'title-button', 'exit-button', 'exit-text', 'debug-button', 'debug-text', 'hints-button', 'hints-text', 'numbers-button', 'numbers-text', 'desk-controls', 'touch-controls']) {
      this.el[id] = panel.getElementById(id) as El | null;
    }
    const on = (id: string, f: () => void) => {
      if (this.kit) { this.cleanupFuncs.push(this.kit.button(this.el[id], f)); return; }
      this.el[id]?.addEventListener('click', f);
      this.cleanupFuncs.push(() => this.el[id]?.removeEventListener('click', f));
    };
    on('play-button', () => (this.mode === 'paused' ? this.resume() : this.play()));
    on('how-button', () => this.toggleHow());
    on('restart-button', () => this.play());
    on('title-button', () => this.showTitle());
    // Phase 16: in the browser, Exit leaves the game for the start screen.
    on('exit-button', () => (inBrowserGame(this.world) ? browserPlay.leave?.() : this.world.exitXR()));
    this.perf = this.world.getSystem(PerfSystem);
    on('debug-button', () => { this.perf?.setPanel(!this.perf.showPanel); this.showDebugText(); });
    this.showDebugText();
    // Phase 17: the coach off, or on again from the first card.
    on('hints-button', () => { const c = this.world.getSystem(CoachSystem); c?.setOn(!c.on); this.showHintsText(); });
    this.showHintsText();
    // Phase 18: the floating damage numbers can be switched off (kept between visits).
    try { damageNumbers.enabled = localStorage.getItem(NUMBERS_KEY) !== '0'; } catch { /* private mode */ }
    on('numbers-button', () => {
      damageNumbers.enabled = !damageNumbers.enabled;
      if (!damageNumbers.enabled) {
        damageNumbers.reset();
        // The imp system is stopped while paused, so clear what it last drew (review 2026-12-18).
        this.world.getSystem(ImpSystem)?.refreshNumbers();
      }
      try { localStorage.setItem(NUMBERS_KEY, damageNumbers.enabled ? '1' : '0'); } catch { /* private mode */ }
      this.showNumbersText();
    });
    this.showNumbersText();
    this.cleanupFuncs.push(() => this.entity?.dispose());
    // S6: the Menu button below the left hand.
    const menu = await this.world.assets.instantiate<UIKitMLAsset>('menu-button');
    menu.name = 'Menu button';
    this.menuHolder.name = 'Menu button holder';
    this.menuHolder.add(menu);
    this.menuHolder.scale.setScalar(MENU_SCALE);
    this.menuHolder.visible = false;
    this.menuEntity = this.world.createTransformEntity(this.menuHolder);
    this.kit?.register(menu);
    const root = menu.getElementById('menu-root') as El | null;
    if (this.kit) this.cleanupFuncs.push(this.kit.button(root, () => this.pause()));
    else root?.addEventListener('click', () => this.pause());
    this.cleanupFuncs.push(() => this.menuEntity?.dispose());
    this.setMode(this.mode);
    this.built = true;
    if (this.world.visibilityState.peek() !== VisibilityState.NonImmersive) { this.settle = 45; this.place(); }
  }

  /** Start a fresh game (Play, or Restart in the pause menu): panel away, waves and spells on. */
  play(): void {
    this.unfreeze();
    this.setMode('playing');
    this.state()?.setValue(GameState, 'waves', true);
    this.gameSys()?.restart();
    this.aimSys()?.setDisabled(false);
    this.place();
  }

  /** Back to the title (game over's or the pause menu's "Title screen"): field cleared, waves off. */
  showTitle(): void {
    this.unfreeze();
    this.gameSys()?.restart();
    this.setMode('title');
    this.place();
  }

  /** ☰ during play: freeze the game and open the menu in front of you. */
  pause(): void {
    if (this.mode !== 'playing') return;
    clearBrowserInput();
    const aim = this.aimSys();
    aim?.setDisabled(true);
    if (aim) aim.paused = true;
    this.gameSys()?.audio.pauseLoops();
    // Locomotion registers its input systems asynchronously. Look them up on
    // pause, and only resume systems that were running when we stopped them.
    const w = this.world;
    // The locomotor runs in a worker and keeps the last movement it was given
    // (review 2026-12-19: pausing mid-walk carried you on about 2.5 m, mid-dash
    // up to 7 m, while the enemies stood frozen). End the dash, then say "stand still".
    dash.stop();
    (w.getSystem(LocomotionSystem) as unknown as { locomotor?: { slide(v: Vector3): void } } | undefined)
      ?.locomotor?.slide(_still.set(0, 0, 0));
    for (const s of [
      w.getSystem(FrameUniformSystem), w.getSystem(CastSystem), w.getSystem(ShardSystem),
      w.getSystem(ImpSystem), w.getSystem(GameSystem), w.getSystem(AltarSystem),
      w.getSystem(IceStepSystem), w.getSystem(IceCoreSystem), w.getSystem(ArenaExtrasSystem), w.getSystem(LocomotionSystem),
      w.getSystem(SlideSystem), w.getSystem(TurnSystem), w.getSystem(TeleportSystem), w.getSystem(DashSystem),
    ]) {
      if (!s || s.isPaused) continue;
      s.stop();
      this.frozen.push(s);
    }
    this.setMode('paused');
    this.place();
  }

  /** Resume (or ☰ again): close the menu, the game carries on. */
  resume(): void {
    if (this.mode !== 'paused') return;
    this.unfreeze();
    this.setMode('playing');
    this.aimSys()?.setDisabled(false);
    this.place();
  }

  update(): void {
    if (this.readout === undefined) this.readout = this.scene.getObjectByName('FPS readout') ?? null; // looked up once
    if (this.readout) this.readout.visible = this.mode === 'playing' && !!this.perf?.showPanel;
    this.updateMenuButton();
    if (this.mode === 'playing') return;
    // Snap (no glide) while the first VR frames still carry the browser pose.
    if (this.settle > 0 && this.entity?.hasComponent(Follower)) { this.settle--; this.entity.setValue(Follower, 'needsPositionSync', true); }
    this.aimSys()?.setDisabled(true);
    if (this.mode !== 'title') return;
    // While the title is up: no waves, whatever else happened this frame.
    const s = this.state();
    if (s && s.getValue(GameState, 'waves')) s.setValue(GameState, 'waves', false);
  }

  /** The Menu button: below the left hand while you play (not at game over), facing your eyes. */
  private updateMenuButton(): void {
    const e = this.menuEntity;
    if (!e) return;
    const show = this.mode === 'playing' && !this.over()
      && this.world.visibilityState.peek() !== VisibilityState.NonImmersive && !!this.input.xr.gamepads.left;
    if (show !== this.menuShown) {
      this.menuShown = show;
      this.menuHolder.visible = show;
      if (show && !e.hasComponent(RayInteractable)) e.addComponent(RayInteractable);
      else if (!show && e.hasComponent(RayInteractable)) e.removeComponent(RayInteractable);
    }
    if (!show) return;
    const grip = this.player.gripSpaces.left;
    grip.localToWorld(_v.copy(MENU_OFFSET));
    this.menuHolder.position.copy(_v);
    this.camera.getWorldPosition(_head);
    this.menuHolder.lookAt(_head); // panels face +Z; Object3D.lookAt turns +Z toward the target
  }

  private unfreeze(): void {
    const aim = this.aimSys();
    if (aim) aim.paused = false;
    for (const s of this.frozen) if (s.isPaused) s.play();
    this.frozen.length = 0;
  }

  private over(): boolean {
    return !!this.state()?.getValue(GameState, 'over');
  }

  private setMode(mode: TitleMode): void {
    this.mode = mode;
    const paused = mode === 'paused';
    const show = (id: string, on: boolean) => this.el[id]?.setProperties({ display: on ? 'flex' : 'none' });
    this.el['title-sub']?.setProperties({ text: paused ? 'Paused' : 'Hold the ruined courtyard with ice, thunder and fire.' });
    this.el['play-text']?.setProperties({ text: paused ? 'Resume' : 'Play' });
    // Phase 16: the browser's own controls and words.
    const browser = inBrowserGame(this.world);
    this.el['title-hint']?.setProperties({ text: !browser ? 'Point and pull the trigger' : browserPlay.touch ? 'Tap a button' : 'Click a button' });
    this.el['exit-text']?.setProperties({ text: browser ? 'Leave game' : 'Exit to Browser' });
    show('pause-buttons', paused);
    const how = mode !== 'playing' && this.howOpen;
    show('title-controls', how && !browser);
    show('desk-controls', how && browser && !browserPlay.touch);
    show('touch-controls', how && browser && browserPlay.touch);
  }

  private showDebugText(): void {
    this.el['debug-text']?.setProperties({ text: `Debug panel: ${this.perf?.showPanel ? 'On' : 'Off'}` });
  }

  private showNumbersText(): void {
    this.el['numbers-text']?.setProperties({ text: `Damage numbers: ${damageNumbers.enabled ? 'On' : 'Off'}` });
  }

  private showHintsText(): void {
    this.el['hints-text']?.setProperties({ text: `Hints: ${this.world.getSystem(CoachSystem)?.on ? 'On' : 'Off'}` });
  }

  private toggleHow(): void {
    this.howOpen = !this.howOpen;
    this.el['how-text']?.setProperties({ text: this.howOpen ? 'Hide controls' : 'How to play' });
    this.setMode(this.mode);
  }

  /** Title or paused: follows your gaze at eye height, facing you, and pops in. Playing: pops away. */
  private place(): void {
    const e = this.entity;
    if (!this.panel || !e || !playingHere(this.world)) return;
    const h = this.holder;
    if (this.mode === 'playing') {
      if (e.hasComponent(Follower)) e.removeComponent(Follower);
      if (e.hasComponent(RayInteractable)) e.removeComponent(RayInteractable);
      if (this.kit) this.kit.pop(h, TITLE_SCALE, false); else h.visible = false;
      return;
    }
    if (!e.hasComponent(Follower)) {
      e.addComponent(Follower, {
        // Phase 16: in the browser the camera is the head.
        target: inBrowserGame(this.world) ? this.camera : this.player.head, behavior: FollowBehavior.PivotY,
        maxAngle: FOLLOW_ANGLE, tolerance: FOLLOW_MOVE, speed: FOLLOW_SPEED,
      });
      e.getVectorView(Follower, 'offsetPosition').set([0, 0, -TITLE_DIST]);
    }
    e.setValue(Follower, 'needsPositionSync', true); // jump straight in front, then follow lazily
    if (this.kit) this.kit.pop(h, TITLE_SCALE, true); else { h.visible = true; h.scale.setScalar(TITLE_SCALE); }
    if (!e.hasComponent(RayInteractable)) e.addComponent(RayInteractable);
  }

  /** Phase 16: browser play started or stopped: words, then show or hide the menu. */
  browserChanged(): void {
    if (this.entity?.hasComponent(Follower)) this.entity.removeComponent(Follower);
    this.setMode(this.mode);
    // Snap for the first frames: the camera was just turned from the start
    // screen's drifting view, and a lazy follow glided in from there.
    if (playingHere(this.world)) { this.settle = 30; this.place(); } else this.hide();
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
