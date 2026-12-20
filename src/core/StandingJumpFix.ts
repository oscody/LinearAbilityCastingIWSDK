/**
 * Phase 16: jumping from standing still never left the ground (VR's A button,
 * the browser's Space and the phone's Jump button alike).
 *
 * IWSDK 0.5.3's locomotion engine (`@iwsdk/locomotor`, engine.js) sleeps once
 * you stand on static ground with no movement input for a while. `jump()`
 * sets the upward speed but leaves the "grounded on static" flag and the
 * last-input time as they were, so the very next engine step decides to
 * sleep again before it moves you: the jump is lost. Walking keeps the engine
 * awake (each slide stamps the time), which is why a running jump worked.
 *
 * Fix without touching the package: just before each jump, send a zero slide.
 * It stamps the time and wakes the engine; the worker gets the two messages
 * in order, so the jump then runs. Remove this once IWSDK clears the flag in
 * `jump()`.
 */
import { createSystem, LocomotionSystem, Vector3 } from '@iwsdk/core';

const STILL = new Vector3();

export class StandingJumpFix extends createSystem({}) {
  private done = false;

  update(): void {
    if (this.done) return;
    const loco = (this.world.getSystem(LocomotionSystem) as unknown as {
      locomotor?: { jump(): void; slide(v: Vector3): void };
    } | undefined)?.locomotor;
    if (!loco) return;
    this.done = true;
    const jump = loco.jump.bind(loco);
    loco.jump = () => {
      loco.slide(STILL.set(0, 0, 0)); // set each time: nothing downstream may leave a speed in it
      jump();
    };
    this.cleanupFuncs.push(() => { loco.jump = jump; });
  }
}
