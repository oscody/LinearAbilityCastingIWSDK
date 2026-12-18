/**
 * Phase 16: playing without a headset, on a desktop (mouse and keys) or a
 * phone (touch). This module is the shared state: `BrowserPlaySystem` and the
 * touch controls write it; the game's systems read it where they used to ask
 * only "are we in VR?".
 *
 * Ideas from felixtrz/chinese-garden and felixtrz/lantern_ring (ideas only):
 * IWSDK's own locomotion walks the player in the browser (WASD, Space); a
 * phone's joystick feeds it as a pretend gamepad; we turn the camera.
 */
import { VisibilityState, type World } from '@iwsdk/core';

export const browserPlay = {
  /** The player chose "Play in the browser" and isn't in VR. */
  active: false,
  /** A touch screen (phone or tablet): on-screen controls instead of mouse and keys. */
  touch: typeof window !== 'undefined'
    && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window),
  /** The cast "trigger", 0 or 1: left mouse button, or the Cast button. */
  trigger: 0,
  /** F, or the Claim button, held: squeeze at the altar crystal. */
  claim: false,
  /** A press of F / Claim since the last frame: a quick tap counts even if it was let go before a frame ran (taking the ice core). */
  claimTapped: false,
  /** Written by AltarSystem: close enough to the crystal to claim it. */
  nearAltar: false,
  /** Phase 14 puzzle 2: standing by the ice core (F or the Claim button takes it). */
  nearCore: false,
  /** A press of Shift / the Dash button since the last frame, used up by DashSystem. */
  dashTapped: false,
  /** Level change asked for this frame (+1 / -1), used up by AimSystem. */
  levelStep: 0,
  /** Set by BrowserPlaySystem: leave browser play (the menu's "Leave game"). */
  leave: undefined as (() => void) | undefined,
};

/** Release held controls and discard any presses still waiting for a frame. */
export function clearBrowserInput(): void {
  browserPlay.trigger = 0;
  browserPlay.claim = false;
  browserPlay.claimTapped = false;
  browserPlay.dashTapped = false;
  browserPlay.levelStep = 0;
}

/** In VR, or playing in the browser: the game runs and its HUD shows. */
export function playingHere(world: World): boolean {
  return browserPlay.active || world.visibilityState.peek() !== VisibilityState.NonImmersive;
}

/** Playing in the browser right now (not in VR). */
export function inBrowserGame(world: World): boolean {
  return browserPlay.active && world.visibilityState.peek() === VisibilityState.NonImmersive;
}
