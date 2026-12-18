/**
 * Phase 16: play without a headset, on a desktop or a phone.
 *
 * "Play in the browser" on the start screen calls `start()`. Then:
 * - Desktop: click to lock the mouse and look around; hold the left button
 *   to aim (where the middle of the screen looks), let go to cast. WASD and
 *   Space are IWSDK's own browser locomotion (`browserControls` in
 *   iwsdk.config.json). E / Q spell level, F claim at the altar, Esc pauses.
 * - Phone: `TouchControls` (joystick, swipe to look, Cast and other buttons).
 * - Menus (title, pause, game over) are the same 3D panels as in VR, in front
 *   of the camera, clicked or tapped (`canvasPointerEvents`).
 *
 * The camera is turned here (yaw and pitch on the camera, which IWSDK's
 * browser locomotion walks relative to). Entering VR ends browser play; the
 * headset owns the camera there.
 */
import { createSystem, LocomotionSystem, Vector3, VisibilityState } from '@iwsdk/core';
import { browserPlay, clearBrowserInput, inBrowserGame } from './browserPlay.js';
import { TouchControls } from './touchControls.js';
import { TitleSystem } from '../ui/TitleSystem.js';
import { GameSystem } from '../game/GameSystem.js';
import { GameState } from '../game/GameState.js';
import { PLATFORM } from '../arena/layout.js';

/** Eye height above the player's feet (m), and where you start. */
const EYE = 1.6;
const SPAWN = new Vector3(0, PLATFORM.height, 0);
/** Look speed: radians per pixel with the mouse; per screen width on touch. */
const MOUSE_TURN = 0.0024;
const TOUCH_TURN_PER_WIDTH = 3.4;
const PITCH_LIMIT = 1.35;
/** In menus the view levels out (per second, a smoothing rate), so a menu
 *  opened while looking at the floor or the sky is in front of you. */
const MENU_PITCH = -0.05;
const MENU_LEVEL_RATE = 8;
/** The walk speed IWSDK uses, restored after menus (where it is 0). */
const MENU_SPEED = 0;

const CSS = `
#browser-dot { position: fixed; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%;
  background: rgba(220, 240, 255, 0.85); box-shadow: 0 0 4px rgba(0, 0, 0, 0.8); z-index: 15; pointer-events: none; display: none; }
#browser-hint { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 15; pointer-events: none; display: none;
  padding: 8px 16px; border-radius: 10px; background: rgba(8, 14, 26, 0.7); color: #d8e6f5; font: 15px Georgia, serif; }
`;

export class BrowserPlaySystem extends createSystem({}) {
  private yaw = 0;
  private pitch = 0;
  private touchUi: TouchControls | undefined;
  private title: TitleSystem | undefined;
  private game: GameSystem | undefined;
  private loco: LocomotionSystem | undefined;
  private walkSpeed = -1;
  private jumping = false;
  private dot!: HTMLDivElement;
  private hint!: HTMLDivElement;
  private canvas!: HTMLCanvasElement;
  /** Camera pose before browser play, put back when it ends (the start screen's view). */
  private camPos = new Vector3();
  private camRot = { x: 0, y: 0, z: 0 };
  private wasPlaying = false;

  init(): void {
    this.canvas = this.renderer.domElement;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.dot = document.createElement('div');
    this.dot.id = 'browser-dot';
    this.hint = document.createElement('div');
    this.hint.id = 'browser-hint';
    this.hint.textContent = 'Click to look around';
    document.body.append(this.dot, this.hint);
    browserPlay.leave = () => this.stop();

    const on = <K extends keyof DocumentEventMap>(target: Document | HTMLElement | Window, type: K | string, f: (e: never) => void) => {
      target.addEventListener(type, f as EventListener);
      this.cleanupFuncs.push(() => target.removeEventListener(type, f as EventListener));
    };
    on(this.canvas, 'mousedown', this.onMouseDown);
    on(window, 'mouseup', this.onMouseUp);
    on(document, 'mousemove', this.onMouseMove);
    on(document, 'pointerlockchange', this.onLockChange);
    on(window, 'keydown', this.onKey(true));
    on(window, 'keyup', this.onKey(false));
    on(window, 'blur', clearBrowserInput);
    // Entering VR ends browser play: the headset owns the camera from here.
    this.cleanupFuncs.push(this.world.visibilityState.subscribe((v) => {
      if (v !== VisibilityState.NonImmersive && browserPlay.active) this.stop(false);
    }));
  }

  /** "Play in the browser": runs inside the click, so audio and fullscreen may start. */
  start(): void {
    if (browserPlay.active || this.world.visibilityState.peek() !== VisibilityState.NonImmersive) return;
    browserPlay.active = true;
    this.title ??= this.world.getSystem(TitleSystem);
    this.game ??= this.world.getSystem(GameSystem);
    const cam = this.camera;
    this.camPos.copy(cam.position);
    this.camRot = { x: cam.rotation.x, y: cam.rotation.y, z: cam.rotation.z };
    cam.rotation.order = 'YXZ';
    cam.position.set(0, EYE, 0);
    // Face the north gate (-z) from the spawn platform.
    this.yaw = 0;
    this.pitch = -0.08;
    this.applyLook();
    this.locomotion()?.setPlayerPosition(SPAWN);
    this.game?.audio.wake();
    if (browserPlay.touch) {
      this.touchUi ??= new TouchControls({ look: (dx, dy) => this.look(dx, dy, TOUCH_TURN_PER_WIDTH / innerWidth), pause: () => this.title?.pause() });
      // A phone plays full screen and sideways where it allows.
      void document.documentElement.requestFullscreen?.().then(
        () => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape'),
      ).catch(() => {});
    }
    this.title?.browserChanged();
  }

  /** Leave browser play: back to the start screen (or, entering VR, just stop). */
  stop(toStartScreen = true): void {
    if (!browserPlay.active) return;
    clearBrowserInput();
    if (document.pointerLockElement) document.exitPointerLock();
    this.touchUi?.show(false);
    this.title ??= this.world.getSystem(TitleSystem);
    // A game in progress ends (as Exit to Browser does in VR); waves stop.
    if (this.title && this.title.mode !== 'title') this.title.showTitle();
    browserPlay.active = false;
    this.title?.browserChanged();
    this.dot.style.display = 'none';
    this.hint.style.display = 'none';
    this.setWalk(true);
    if (toStartScreen) {
      const cam = this.camera;
      cam.position.copy(this.camPos);
      cam.rotation.set(this.camRot.x, this.camRot.y, this.camRot.z, 'XYZ');
      document.getElementById('loading')?.classList.remove('hidden');
    }
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }

  update(delta: number): void {
    const browser = inBrowserGame(this.world);
    if (!browser) {
      // The start screen: no walking behind it (WASD would move the view).
      this.setWalk(this.world.visibilityState.peek() !== VisibilityState.NonImmersive);
      return;
    }
    this.title ??= this.world.getSystem(TitleSystem);
    this.game ??= this.world.getSystem(GameSystem);
    const over = !!this.game?.state?.getValue(GameState, 'over');
    const playing = this.title?.mode === 'playing' && !over;
    if (playing !== this.wasPlaying) {
      this.wasPlaying = playing;
      // Menus need a free mouse to click; nothing is held into them.
      if (!playing) {
        clearBrowserInput();
        if (document.pointerLockElement) document.exitPointerLock();
      }
      this.touchUi?.show(playing);
    }
    this.setWalk(playing);
    this.touchUi?.update();
    const locked = document.pointerLockElement === this.canvas;
    this.dot.style.display = playing && (locked || browserPlay.touch) ? 'block' : 'none';
    this.hint.style.display = playing && !locked && !browserPlay.touch ? 'block' : 'none';
    // Menus: you can't look round, so the view levels to where the menu is.
    if (!playing) this.pitch += (MENU_PITCH - this.pitch) * Math.min(1, delta * MENU_LEVEL_RATE);
    this.applyLook();
  }

  private locomotion(): LocomotionSystem | undefined {
    return (this.loco ??= this.world.getSystem(LocomotionSystem));
  }

  /** Both slide and jump are SDK actions. Preserve the project's settings in play. */
  private setWalk(on: boolean): void {
    const loco = this.locomotion();
    if (!loco) return;
    const { slidingSpeed: speed, enableJumping } = loco.config;
    if (this.walkSpeed < 0) {
      this.walkSpeed = speed.peek();
      this.jumping = enableJumping.peek();
    }
    const want = on ? this.walkSpeed : MENU_SPEED;
    if (speed.peek() !== want) speed.value = want;
    if (enableJumping.peek() !== (on && this.jumping)) enableJumping.value = on && this.jumping;
  }

  private look(dx: number, dy: number, k: number): void {
    this.yaw -= dx * k;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy * k));
  }

  private applyLook(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private playing(): boolean {
    return inBrowserGame(this.world) && this.title?.mode === 'playing'
      && !this.game?.state?.getValue(GameState, 'over');
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (browserPlay.touch || !this.playing()) return;
    if (document.pointerLockElement !== this.canvas) {
      // The first click only takes the mouse; it doesn't cast.
      void (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {});
      return;
    }
    if (e.button === 0) browserPlay.trigger = 1;
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) browserPlay.trigger = 0;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (document.pointerLockElement !== this.canvas || !this.playing()) return;
    this.look(e.movementX, e.movementY, MOUSE_TURN);
  };

  /** Esc (the browser takes the mouse back) pauses, so the menu can be clicked. */
  private onLockChange = (): void => {
    if (document.pointerLockElement === this.canvas) return;
    browserPlay.trigger = 0;
    if (this.playing()) this.title?.pause();
  };

  private onKey = (down: boolean) => (e: KeyboardEvent): void => {
    if (!inBrowserGame(this.world) || browserPlay.touch || e.repeat) return;
    if (!down && e.code === 'KeyF') browserPlay.claim = false;
    if (!down || !this.playing()) return;
    // Before mouse capture (or if it was denied), Escape has no lock to release.
    if (e.code === 'Escape') this.title?.pause();
    else if (e.code === 'KeyF') { browserPlay.claim = true; browserPlay.claimTapped = true; }
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') browserPlay.dashTapped = true;
    else if (e.code === 'KeyE') browserPlay.levelStep = 1;
    else if (e.code === 'KeyQ') browserPlay.levelStep = -1;
  };
}
