/**
 * Phase 13 S1 (devlog/Phase_13_StartScreens/Plan.md): the loading screen in
 * index.html. Before the game code runs, a small inline script moves the bar
 * as files arrive (to 45%); from here the real steps move it, then it turns
 * into "Enter VR" and the controls. Hidden in VR; back when you leave VR.
 * Each step also leaves a `performance.mark` ("load:<step>") for timing.
 */
import { createSystem, VisibilityState, type World } from '@iwsdk/core';
import { BrowserPlaySystem } from '../browser/BrowserPlaySystem.js';
import { track, vrSupported } from './analytics.js';

const $ = (id: string) => document.getElementById(id);

/** Move the bar to `pct` (0..100) and say what is happening. */
export function loadingStep(pct: number, text: string, mark: string): void {
  (window as unknown as { __loadTaken: boolean }).__loadTaken = true;
  performance.mark(`load:${mark}`);
  const fill = $('load-fill'), step = $('load-step'), label = $('enter-label');
  if (fill) fill.style.width = `${pct}%`;
  if (label) label.textContent = `Loading ${Math.round(pct)}%`;
  if (step) step.textContent = text;
}

/** Something broke: say so on the screen instead of a blank page. */
export function loadingFailed(err: unknown): void {
  const box = $('load-error');
  if (box) { box.style.display = 'block'; box.textContent = `Could not start: ${String((err as Error)?.message ?? err)}`; }
  const label = $('enter-label');
  if (label) label.textContent = 'Could not start';
}

/** Loaded: show the controls and "Enter VR", which starts the session. */
export function loadingReady(world: World): void {
  performance.mark('load:ready');
  const screen = $('loading'), button = $('enter-vr') as HTMLButtonElement | null, hint = $('load-hint');
  if (!screen || !button) return;
  screen.classList.add('ready');
  const label = $('enter-label');
  if (label) label.textContent = 'Enter VR';
  button.disabled = false;
  const play2d = $('look-2d');
  // No headset (a phone, or a computer with none): say so and make browser play the main button.
  // `xrEnabled` is only the game's own setting, so ask the browser too.
  let headset = world.xrEnabled;
  const noHeadset = () => {
    headset = false;
    button.disabled = true;
    if (hint) hint.textContent = 'No VR headset found. Play with the mouse and keys, or touch.';
    if (play2d) { play2d.textContent = 'Play in the browser'; play2d.classList.add('main'); }
  };
  if (!world.xrEnabled) noHeadset();
  else void vrSupported().then((ok) => { if (!ok) { noHeadset(); track('no_headset'); } });
  // Each time VR really opens (not only asked for).
  world.renderer.xr.addEventListener('sessionstart', () => track('vr_session_start'));
  button.addEventListener('click', () => {
    track('enter_vr_click');
    button.disabled = true;
    Promise.resolve(world.launchXR()).catch(() => {}).finally(() => { button.disabled = !headset; });
  });
  // Phase 16: play on this screen, with mouse and keys or touch.
  if (play2d && headset) {
    play2d.textContent = world.xrEnabled ? 'or play in the browser' : 'Play in the browser';
    play2d.classList.toggle('main', !world.xrEnabled);
  }
  play2d?.addEventListener('click', () => {
    screen.classList.add('hidden');
    world.getSystem(BrowserPlaySystem)?.start();
  });
  // Hidden in VR (nobody sees the page there), back when you leave VR.
  world.visibilityState.subscribe((v) => {
    screen.classList.toggle('hidden', v !== VisibilityState.NonImmersive);
    button.disabled = !headset;
  });
}

/** Camera drift behind the loading screen: a slow look from side to side. */
const DRIFT_YAW = (35 * Math.PI) / 180;
const DRIFT_PERIOD = 40;

/**
 * Phase 13 S4 (after Project Flowerbed's landing page): while the loading
 * screen is up in the browser, the camera slowly turns from side to side so
 * the courtyard behind the panel is alive. Stops (and looks ahead again)
 * once the screen closes or VR starts.
 */
export class LoadingDriftSystem extends createSystem({}) {
  private screen: HTMLElement | null = null;
  private t = 0;
  private base = 0;
  private drifting = false;

  init(): void {
    this.screen = $('loading');
  }

  update(delta: number): void {
    const on = !!this.screen && !this.screen.classList.contains('hidden')
      && this.world.visibilityState.peek() === VisibilityState.NonImmersive;
    const cam = this.camera;
    if (on) {
      if (!this.drifting) { this.drifting = true; this.base = cam.rotation.y; }
      this.t += Math.min(delta, 0.1);
      cam.rotation.y = this.base + DRIFT_YAW * Math.sin((this.t * 2 * Math.PI) / DRIFT_PERIOD);
    } else if (this.drifting) {
      this.drifting = false;
      cam.rotation.y = this.base;
    }
  }
}
