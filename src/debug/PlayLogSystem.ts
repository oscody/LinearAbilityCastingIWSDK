/**
 * Phase 21: writes one row a frame to the play log (`playLog.js`) and sends
 * the rows to the dev server every few seconds. Registered only with
 * `?debug=log`. Reads the game; changes nothing in it.
 */
import { createSystem, InputComponent, Vector3, VisibilityState } from '@iwsdk/core';
import { AimSystem } from '../aim/AimSystem.js';
import { dash } from '../player/dashRules.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { impField } from '../imps/impField.js';
import { COL, COLS, PlayLog, runName } from './playLog.js';

/** Send this often (seconds). 3 s at 90 frames a second is about 40 KB. */
const SEND_EVERY = 3;
/** Give up after this many sends in a row fail (a build with no dev server). */
const MAX_FAILS = 3;

const _a = new Vector3();
const _b = new Vector3();

export class PlayLogSystem extends createSystem({}) {
  public readonly log = new PlayLog(90 * SEND_EVERY * 3);
  public readonly run = runName(new Date());
  /** Chunks sent and failed, for tests and the console. */
  public sent = 0;
  public fails = 0;
  private game: GameSystem | undefined;
  private aim: AimSystem | undefined;
  private last = 0;
  private since = 0;
  private seq = 0;

  init(): void {
    console.log(`[playlog] on: run ${this.run}`);
    const flush = () => this.send(true);
    window.addEventListener('pagehide', flush);
    this.cleanupFuncs.push(() => window.removeEventListener('pagehide', flush));
  }

  update(): void {
    this.game ??= this.world.getSystem(GameSystem);
    this.aim ??= this.world.getSystem(AimSystem);
    const now = performance.now();
    const frameMs = this.last ? now - this.last : 0;
    this.last = now;

    const b = this.log.buf, o = this.log.next();
    b.fill(0, o, o + COLS.length);
    b[o + COL.t] = now / 1000;
    b[o + COL.frameMs] = frameMs;

    this.camera.getWorldPosition(_a);
    b[o + COL.headX] = _a.x; b[o + COL.headY] = _a.y; b[o + COL.headZ] = _a.z;
    this.camera.getWorldDirection(_b);
    b[o + COL.headYaw] = Math.atan2(_b.x, -_b.z);

    // In the headset: an immersive session is running (not the page on a flat screen).
    b[o + COL.vr] = this.world.visibilityState.peek() !== VisibilityState.NonImmersive ? 1 : 0;
    this.player.gripSpaces.left.getWorldPosition(_a);
    this.player.gripSpaces.right.getWorldPosition(_b);
    b[o + COL.leftX] = _a.x; b[o + COL.leftY] = _a.y; b[o + COL.leftZ] = _a.z;
    b[o + COL.rightX] = _b.x; b[o + COL.rightY] = _b.y; b[o + COL.rightZ] = _b.z;
    b[o + COL.handGap] = _a.distanceTo(_b);

    const left = this.input.xr.gamepads.left, right = this.input.xr.gamepads.right;
    if (left) {
      b[o + COL.leftTrigger] = left.getButtonValue(InputComponent.Trigger);
      b[o + COL.leftGrip] = left.getButtonValue(InputComponent.Squeeze);
      const s = left.getAxesValues(InputComponent.Thumbstick);
      if (s) { b[o + COL.leftStickX] = s.x; b[o + COL.leftStickY] = s.y; }
    }
    if (right) {
      b[o + COL.rightTrigger] = right.getButtonValue(InputComponent.Trigger);
      b[o + COL.rightGrip] = right.getButtonValue(InputComponent.Squeeze);
      const s = right.getAxesValues(InputComponent.Thumbstick);
      if (s) { b[o + COL.rightStickX] = s.x; b[o + COL.rightStickY] = s.y; }
    }

    const s = this.game?.state;
    if (s) {
      b[o + COL.health] = s.getValue(GameState, 'health') ?? 0;
      b[o + COL.wave] = s.getValue(GameState, 'wave') ?? 0;
      b[o + COL.onBreak] = s.getValue(GameState, 'onBreak') ? 1 : 0;
      b[o + COL.over] = s.getValue(GameState, 'over') ? 1 : 0;
      b[o + COL.enemiesLeft] = s.getValue(GameState, 'left') ?? 0;
      b[o + COL.hurts] = s.getValue(GameState, 'hitsTaken') ?? 0;
      b[o + COL.deaths] = s.getValue(GameState, 'deaths') ?? 0;
    }
    const p = impField.pool;
    if (p) {
      b[o + COL.spellHits] = p.hits; b[o + COL.kills] = p.kills;
      b[o + COL.freezes] = p.freezes; b[o + COL.shatters] = p.shatters;
    }
    b[o + COL.dashes] = dash.dashes; b[o + COL.dodges] = dash.dodges;
    const aim = this.aim;
    if (aim) {
      b[o + COL.casts] = aim.casts; b[o + COL.level] = aim.level;
      b[o + COL.chargeTier] = aim.chargeTier; b[o + COL.aiming] = aim.armed ? 1 : 0;
    }

    this.since += frameMs / 1000;
    if (this.since >= SEND_EVERY || this.log.full) { this.since = 0; this.send(false); }
  }

  /** Send the waiting rows to the dev server. `last`: the page is closing. */
  private send(last: boolean): void {
    if (this.fails >= MAX_FAILS) { this.log.take(); return; }
    const rows = this.log.take();
    if (!rows) return;
    const first = this.seq === 0;
    const url = `/__playlog?run=${this.run}&seq=${this.seq++}${first ? `&cols=${COLS.join(',')}` : ''}`;
    fetch(url, { method: 'POST', body: rows.buffer as ArrayBuffer, keepalive: last, headers: { 'Content-Type': 'application/octet-stream' } })
      .then((r) => { if (r.ok) { this.sent++; this.fails = 0; } else this.fail(r.status); })
      .catch(() => this.fail(0));
  }

  private fail(status: number): void {
    if (++this.fails === MAX_FAILS) console.warn(`[playlog] stopped: the dev server did not take the rows (status ${status})`);
  }
}
