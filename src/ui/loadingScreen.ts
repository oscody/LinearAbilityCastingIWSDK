/**
 * Phase 13 S1 (devlog/Phase_13_StartScreens/Plan.md): the loading screen in
 * index.html. Before the game code runs, a small inline script moves the bar
 * as files arrive (to 45%); from here the real steps move it, then it turns
 * into "Enter VR" and the controls. Hidden in VR; back when you leave VR.
 * Each step also leaves a `performance.mark` ("load:<step>") for timing.
 */
import { VisibilityState, type World } from '@iwsdk/core';

const $ = (id: string) => document.getElementById(id);

/** Move the bar to `pct` (0..100) and say what is happening. */
export function loadingStep(pct: number, text: string, mark: string): void {
  (window as unknown as { __loadTaken: boolean }).__loadTaken = true;
  performance.mark(`load:${mark}`);
  const fill = $('load-fill'), step = $('load-step');
  if (fill) fill.style.width = `${pct}%`;
  if (step) step.textContent = text;
}

/** Something broke: say so on the screen instead of a blank page. */
export function loadingFailed(err: unknown): void {
  const box = $('load-error');
  if (box) { box.style.display = 'block'; box.textContent = `Could not start: ${String((err as Error)?.message ?? err)}`; }
}

/** Loaded: show the controls and "Enter VR", which starts the session. */
export function loadingReady(world: World): void {
  performance.mark('load:ready');
  const screen = $('loading'), button = $('enter-vr') as HTMLButtonElement | null, hint = $('load-hint');
  if (!screen || !button) return;
  screen.classList.add('ready');
  if (!world.xrEnabled) {
    button.disabled = true;
    if (hint) hint.textContent = 'This browser has no VR. Open it in the Quest browser.';
  }
  button.addEventListener('click', () => {
    button.disabled = true;
    Promise.resolve(world.launchXR()).catch(() => {}).finally(() => { button.disabled = !world.xrEnabled; });
  });
  // Desktop: close the screen and look around with the mouse.
  $('look-2d')?.addEventListener('click', () => screen.classList.add('hidden'));
  // Hidden in VR (nobody sees the page there), back when you leave VR.
  world.visibilityState.subscribe((v) => {
    screen.classList.toggle('hidden', v !== VisibilityState.NonImmersive);
    button.disabled = !world.xrEnabled;
  });
}
