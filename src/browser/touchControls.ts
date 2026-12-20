/**
 * Phase 16: on-screen controls for phones and tablets.
 *
 * - Left part of the screen: a joystick appears under your thumb and walks
 *   you. It feeds IWSDK's own locomotion as a pretend standard gamepad (its
 *   left stick), so walking, speed and walls work exactly as with a real pad.
 * - Anywhere else: swipe to look.
 * - Buttons: Cast (hold to aim, let go to cast), Jump, spell level + / -,
 *   Claim (only near the altar crystal), and Pause.
 *
 * Plain DOM over the canvas, sizes in CSS pixels, out of the way of the
 * phone's notch (safe-area insets). Shown only while you play; in menus the
 * layer is hidden so taps reach the 3D panels.
 */
import { browserPlay, clearBrowserInput } from './browserPlay.js';

/** Stick: radius it moves (px), dead zone and the part of the screen it starts in. */
const STICK = { radius: 56, dead: 0.08, leftPart: 0.42 } as const;

type Button = { pressed: boolean; touched: boolean; value: number };

/** The pretend gamepad: a standard layout, left stick on axes 0 and 1, button 0 jumps. */
const pad = {
  id: 'Touch controls (Arcane Tempest Arena)',
  index: -1,
  connected: true,
  mapping: 'standard' as GamepadMappingType,
  timestamp: 0,
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, (): Button => ({ pressed: false, touched: false, value: 0 })),
  vibrationActuator: null,
  hapticActuators: [],
};

let padInstalled = false;
/** Add the pretend gamepad to `navigator.getGamepads()` (once). */
function installPad(): void {
  if (padInstalled || !navigator.getGamepads) return;
  padInstalled = true;
  const real = navigator.getGamepads.bind(navigator);
  navigator.getGamepads = () => {
    const list = Array.from(real());
    pad.index = list.length;
    pad.timestamp = performance.now();
    list.push(pad as unknown as Gamepad);
    return list;
  };
}

const CSS = `
#touch-ui { position: fixed; inset: 0; z-index: 20; touch-action: none; user-select: none; -webkit-user-select: none; display: none; }
#touch-ui.on { display: block; }
#touch-ui .stick-base { position: absolute; width: 124px; height: 124px; margin: -62px 0 0 -62px; border-radius: 50%;
  border: 2px solid rgba(160, 205, 240, 0.45); background: rgba(10, 20, 35, 0.25); display: none; pointer-events: none; }
#touch-ui .stick-knob { position: absolute; left: 50%; top: 50%; width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%;
  background: rgba(170, 215, 250, 0.55); }
#touch-ui .btn { position: absolute; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  font: 600 15px Georgia, serif; color: #eaf4ff; background: rgba(20, 40, 70, 0.55); border: 2px solid rgba(160, 205, 240, 0.6); }
#touch-ui .btn.down { background: rgba(90, 160, 220, 0.7); }
#touch-ui .cast { width: 96px; height: 96px; right: calc(26px + env(safe-area-inset-right)); bottom: calc(30px + env(safe-area-inset-bottom)); font-size: 18px; }
#touch-ui .jump { width: 62px; height: 62px; right: calc(136px + env(safe-area-inset-right)); bottom: calc(26px + env(safe-area-inset-bottom)); }
#touch-ui .dash { width: 58px; height: 58px; right: calc(206px + env(safe-area-inset-right)); bottom: calc(26px + env(safe-area-inset-bottom)); border-color: rgba(255, 166, 58, 0.8); }
#touch-ui .up { width: 48px; height: 48px; right: calc(40px + env(safe-area-inset-right)); bottom: calc(142px + env(safe-area-inset-bottom)); font-size: 22px; }
#touch-ui .down-lv { width: 48px; height: 48px; right: calc(100px + env(safe-area-inset-right)); bottom: calc(118px + env(safe-area-inset-bottom)); font-size: 22px; }
#touch-ui .claim { width: 80px; height: 80px; right: calc(150px + env(safe-area-inset-right)); bottom: calc(110px + env(safe-area-inset-bottom));
  display: none; border-color: rgba(150, 230, 255, 0.9); }
#touch-ui .claim.show { display: flex; }
#touch-ui .pause { width: 46px; height: 46px; right: calc(16px + env(safe-area-inset-right)); top: calc(14px + env(safe-area-inset-top)); border-radius: 12px; font-size: 20px; }
#turn-phone { position: fixed; inset: 0; z-index: 30; display: none; align-items: center; justify-content: center; text-align: center;
  background: #070b14; color: #d8e6f5; font: 18px Georgia, serif; padding: 24px; }
@media (orientation: portrait) { #turn-phone.on { display: flex; } }
`;

export type TouchCallbacks = {
  /** A swipe moved this many pixels. */
  look: (dx: number, dy: number) => void;
  pause: () => void;
};

/** The touch layer. `show(true)` while playing; `show(false)` in menus. */
export class TouchControls {
  private root: HTMLDivElement;
  private turn: HTMLDivElement;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private claimBtn: HTMLDivElement;
  private stickId = -1;
  private stickX = 0;
  private stickY = 0;
  private looks = new Map<number, { x: number; y: number }>();

  constructor(private cb: TouchCallbacks) {
    installPad();
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = document.createElement('div');
    this.root.id = 'touch-ui';
    this.base = this.div('stick-base', '');
    this.knob = this.div('stick-knob', '');
    this.base.appendChild(this.knob);
    this.root.appendChild(this.base);
    this.hold(this.div('btn cast', 'Cast'), (on) => { browserPlay.trigger = on ? 1 : 0; });
    this.hold(this.div('btn jump', 'Jump'), (on) => { pad.buttons[0].pressed = on; pad.buttons[0].value = on ? 1 : 0; });
    this.tap(this.div('btn dash', 'Dash'), () => { browserPlay.dashTapped = true; });
    this.tap(this.div('btn up', '+'), () => { browserPlay.levelStep = 1; });
    this.tap(this.div('btn down-lv', '−'), () => { browserPlay.levelStep = -1; });
    this.claimBtn = this.div('btn claim', 'Claim');
    this.hold(this.claimBtn, (on) => { browserPlay.claim = on; if (on) browserPlay.claimTapped = true; });
    this.tap(this.div('btn pause', '☰'), () => this.cb.pause());
    this.root.addEventListener('touchstart', this.onStart, { passive: false });
    this.root.addEventListener('touchmove', this.onMove, { passive: false });
    this.root.addEventListener('touchend', this.onEnd, { passive: false });
    this.root.addEventListener('touchcancel', this.onEnd, { passive: false });
    document.body.appendChild(this.root);
    this.turn = document.createElement('div');
    this.turn.id = 'turn-phone';
    this.turn.textContent = 'Turn your phone sideways to play';
    document.body.appendChild(this.turn);
  }

  /** Playing: controls on. Menus or stopped: off, and everything let go. */
  show(on: boolean): void {
    this.root.classList.toggle('on', on);
    this.turn.classList.toggle('on', on);
    if (!on) this.releaseAll();
  }

  /** Each frame: the Claim button only near the crystal. */
  update(): void {
    const claimable = browserPlay.nearAltar || browserPlay.nearCore;
    this.claimBtn.classList.toggle('show', claimable);
    if (!claimable && browserPlay.claim) browserPlay.claim = false;
  }

  private releaseAll(): void {
    this.stickId = -1;
    this.base.style.display = 'none';
    pad.axes[0] = pad.axes[1] = 0;
    pad.buttons[0].pressed = false; pad.buttons[0].value = 0;
    clearBrowserInput();
    this.looks.clear();
    for (const b of this.root.querySelectorAll('.btn.down')) b.classList.remove('down');
  }

  private div(cls: string, text: string): HTMLDivElement {
    const d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    this.root.appendChild(d);
    return d;
  }

  /** A button held down: `set(true)` on touch, `set(false)` when the finger lifts. */
  private hold(el: HTMLElement, set: (on: boolean) => void): void {
    el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); set(true); navigator.vibrate?.(8); }, { passive: false });
    const up = (e: TouchEvent) => { e.preventDefault(); e.stopPropagation(); el.classList.remove('down'); set(false); };
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up, { passive: false });
  }

  private tap(el: HTMLElement, f: () => void): void {
    el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); f(); navigator.vibrate?.(8); }, { passive: false });
  }

  private onStart = (e: TouchEvent): void => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (this.stickId < 0 && t.clientX < innerWidth * STICK.leftPart) {
        // The stick is born under the thumb, so the first touch is always "still".
        this.stickId = t.identifier;
        this.stickX = t.clientX;
        this.stickY = t.clientY;
        this.base.style.left = `${t.clientX}px`;
        this.base.style.top = `${t.clientY}px`;
        this.base.style.display = 'block';
        this.knob.style.transform = '';
      } else {
        this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    }
  };

  private onMove = (e: TouchEvent): void => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.stickId) {
        let dx = t.clientX - this.stickX, dy = t.clientY - this.stickY;
        const len = Math.hypot(dx, dy);
        if (len > STICK.radius) { dx *= STICK.radius / len; dy *= STICK.radius / len; }
        this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
        const k = Math.min(1, len / STICK.radius) < STICK.dead ? 0 : 1;
        pad.axes[0] = (k * dx) / STICK.radius;
        pad.axes[1] = (k * dy) / STICK.radius; // down the screen = back, as a real stick
        continue;
      }
      const last = this.looks.get(t.identifier);
      if (!last) continue;
      this.cb.look(t.clientX - last.x, t.clientY - last.y);
      last.x = t.clientX;
      last.y = t.clientY;
    }
  };

  private onEnd = (e: TouchEvent): void => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.stickId) {
        this.stickId = -1;
        this.base.style.display = 'none';
        pad.axes[0] = pad.axes[1] = 0;
      }
      this.looks.delete(t.identifier);
    }
  };
}
