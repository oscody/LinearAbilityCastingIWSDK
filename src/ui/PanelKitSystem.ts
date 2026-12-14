/**
 * Phase 13 S4 (devlog/Phase_13_StartScreens/Plan.md): what every menu panel
 * gets, after Meta's Project Flowerbed (`src/ui/panels.ts`; ideas only):
 *
 * - **Pop**: a panel grows in with a small bounce (0.18 s) and shrinks away
 *   (0.12 s) instead of blinking on and off.
 * - **Button feel**: the pointer moving onto a button gives a soft tick and a
 *   light buzz in that hand; a press gives a bright chime and a stronger buzz.
 * - **Hidden panels cost nothing**: IWSDK's PanelUISystem walks the whole
 *   scene every frame to find panels (a new Set each frame) and updates
 *   hidden ones too. Here only registered panels that can be seen are
 *   updated.
 *
 * Register every UIKitML panel with `register()`: one that isn't registered
 * is never updated.
 */
import { createSystem, Object3D, PanelUISystem, type UIKitMLAsset } from '@iwsdk/core';
import { GameSystem } from '../game/GameSystem.js';

type Clickable = { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };
type Hand = 'left' | 'right';

const POP_IN = 0.18;
const POP_OUT = 0.12;

/** Overshoot a little, then settle (easeOutBack). */
const backOut = (u: number) => { const c = 1.70158, v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; };

interface Pop { obj: Object3D; from: number; to: number; t: number; len: number; hide: boolean; bounce: boolean; active: boolean }

export class PanelKitSystem extends createSystem({}) {
  private panels: UIKitMLAsset[] = [];
  private pops: Pop[] = [];
  private game: GameSystem | undefined;

  init(): void {
    const ps = this.world.getSystem(PanelUISystem);
    if (ps) {
      const original = ps.update;
      ps.update = (delta: number) => this.tickPanels(delta);
      this.cleanupFuncs.push(() => { ps.update = original; });
    }
  }

  /** Update this panel from now on (only while it can be seen). */
  register(panel: UIKitMLAsset): void {
    if (!this.panels.includes(panel)) this.panels.push(panel);
  }

  private tickPanels(delta: number): void {
    for (let i = this.panels.length - 1; i >= 0; i--) {
      const p = this.panels[i];
      if (p.document.disposed) { this.panels.splice(i, 1); continue; }
      if (this.inView(p)) p.document.rootElement.update?.(delta * 1000);
    }
  }

  /** Visible all the way up to the scene (or the camera, for head-locked UI). */
  private inView(o: Object3D): boolean {
    for (let n: Object3D | null = o; n; n = n.parent) {
      if (!n.visible) return false;
      if (n === this.scene || n === this.camera) return true;
    }
    return false;
  }

  /**
   * Show or hide `obj` with a pop. `scale` is its normal size. Hiding
   * shrinks it, then sets `visible = false`.
   */
  pop(obj: Object3D, scale: number, show: boolean): void {
    let p = this.pops.find((q) => q.obj === obj);
    if (!p) { p = { obj, from: 0, to: 0, t: 0, len: 0, hide: false, bounce: false, active: false }; this.pops.push(p); }
    if (show) {
      obj.visible = true;
      p.from = scale * 0.88; p.to = scale; p.len = POP_IN; p.hide = false; p.bounce = true;
    } else {
      if (!obj.visible) { p.active = false; return; }
      p.from = obj.scale.x; p.to = scale * 0.9; p.len = POP_OUT; p.hide = true; p.bounce = false;
    }
    p.t = 0;
    p.active = true;
    obj.scale.setScalar(p.from);
  }

  /**
   * Make `el` a button: tick and light buzz when the pointer moves onto it,
   * chime and stronger buzz when pressed, then `onPress`. Returns the undo.
   */
  button(el: Clickable | null | undefined, onPress: () => void): () => void {
    if (!el) return () => {};
    const enter = () => { this.sound('uiTick'); this.buzz(0.12, 10); };
    const click = () => { this.sound('uiConfirm'); this.buzz(0.35, 25); onPress(); };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('click', click);
    return () => { el.removeEventListener('pointerenter', enter); el.removeEventListener('click', click); };
  }

  update(delta: number): void {
    for (const p of this.pops) {
      if (!p.active) continue;
      p.t += delta;
      const u = Math.min(1, p.t / p.len);
      p.obj.scale.setScalar(p.from + (p.to - p.from) * (p.bounce ? backOut(u) : u));
      if (u >= 1) {
        p.active = false;
        if (p.hide) p.obj.visible = false;
      }
    }
  }

  private sound(name: 'uiTick' | 'uiConfirm'): void {
    (this.game ??= this.world.getSystem(GameSystem))?.audio?.play(name);
  }

  /** Buzz the hand whose ray is on a panel (the right one if both or neither). */
  private buzz(strength: number, ms: number): void {
    const xr = this.input.xr;
    const left = xr.multiPointers?.left?.getRayBusy?.() ?? false;
    const right = xr.multiPointers?.right?.getRayBusy?.() ?? false;
    const hand: Hand = left && !right ? 'left' : 'right';
    const actuator = xr.gamepads[hand]?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }
}
