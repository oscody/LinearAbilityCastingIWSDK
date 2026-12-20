/**
 * The dash (owner 2026-12-18): click the left stick (Shift in the browser,
 * the Dash button on a phone) to slide fast the way the stick points, or the
 * way you look with the stick at rest. Rules: `dashRules.js`.
 *
 * - The move goes through IWSDK's locomotion (lesson 5.1): while dashing, the
 *   locomotor's `slide` is handed the dash's speed in place of the stick's,
 *   so walls stop it. It is wrapped outside ImpSystem's "solid enemies" wrap,
 *   so enemies stop it too.
 * - Headset: the walking comfort vignette closes in for the dash (lesson 6.1).
 * - Stamina shows on the orange arc in the view (HeadHudSystem); in the
 *   browser, on a small bar.
 */
import { createSystem, InputComponent, LocomotionSystem, type Mesh, Quaternion, type ShaderMaterial, SlideSystem, Vector2, Vector3 } from '@iwsdk/core';
import { browserPlay, inBrowserGame } from '../browser/browserPlay.js';
import { GameSystem } from '../game/GameSystem.js';
import { impField } from '../imps/impField.js';
import { ImpSystem } from '../imps/ImpSystem.js';
import { HeadHudSystem } from '../ui/HeadHudSystem.js';
import { TitleSystem } from '../ui/TitleSystem.js';
import { DASH, dash, dashSlide } from './dashRules.js';

type Locomotor = { slide(v: Vector3): void };
type InputProvider = { getMoveAxis(out: Vector2): Vector2; getMovementReferenceQuaternion(out: Quaternion): Quaternion };

export class DashSystem extends createSystem({}) {
  public readonly dash = dash;
  private loco: Locomotor | undefined;
  private provider: InputProvider | undefined;
  private wrapped = false;
  private game: GameSystem | undefined;
  private title: TitleSystem | undefined;
  private hud: HeadHudSystem | undefined;
  private vignette: ShaderMaterial | undefined;
  private games = -1;
  private axis = new Vector2();
  private quat = new Quaternion();
  private dir = new Vector3();
  private push = new Vector3();
  private wrapPush = new Vector3();
  private bar: HTMLDivElement | undefined;
  private fill: HTMLDivElement | undefined;
  private barShown = false;
  private barValue = -1;

  update(delta: number): void {
    this.game ??= this.world.getSystem(GameSystem);
    this.title ??= this.world.getSystem(TitleSystem);
    this.hud ??= this.world.getSystem(HeadHudSystem);
    if (!this.wrapped) this.wrap();
    const games = this.game?.games ?? 0;
    // Read before a new game's reset, so a dash cut short by a restart still hands the stick back.
    const was = dash.active;
    if (games !== this.games) { this.games = games; dash.reset(); }

    const playing = this.title?.mode === 'playing' && !impField.frozen;
    const left = this.input.xr.gamepads.left;
    const pressed = !!left?.getButtonDown(InputComponent.Thumbstick) || browserPlay.dashTapped;
    browserPlay.dashTapped = false;
    if (pressed && playing && this.wrapped) this.tryDash();

    // The real frame time (Quest 2026-12-18: capped at 0.05 s, one 134 ms frame made a 4.3 m dash 5.6 m).
    const ended = dash.step(Math.min(delta, 0.25));
    if (dash.active && this.loco) {
      this.loco.slide(this.push.set(dash.dx * DASH.speed, 0, dash.dz * DASH.speed));
      const u = this.vignette?.uniforms.uAlpha;
      if (u && !inBrowserGame(this.world)) u.value = Math.max(u.value, DASH.vignette);
    } else if ((ended || was) && this.loco && this.provider) {
      // Over: hand the stick back. If it is at rest the slide system won't send a stop itself.
      if (this.provider.getMoveAxis(this.axis).length() === 0) this.loco.slide(this.push.set(0, 0, 0));
    }

    if (this.hud) { this.hud.staminaEnabled = true; this.hud.staminaValue = dash.stamina; }
    this.drawBar(playing);
  }

  private tryDash(): void {
    const p = this.provider!;
    p.getMoveAxis(this.axis);
    if (this.axis.length() > DASH.stick) this.dir.set(this.axis.x, 0, this.axis.y); else this.dir.set(0, 0, -1);
    this.dir.applyQuaternion(p.getMovementReferenceQuaternion(this.quat));
    if (dash.start(this.dir.x, this.dir.z)) {
      this.game?.audio.play('dash');
      this.game?.dashStarted(); // an attack about to land: a dodge
      this.buzz(0.9, 90);
    } else if (!dash.active) {
      // "No": short and soft, twice (lesson 6.7).
      this.buzz(0.3, 25);
      this.game?.audio.play('uiTick', 0.6, 0.7);
    }
  }

  /** Wrap the locomotor's `slide` once ImpSystem has wrapped it, so ours is the outer one. */
  private wrap(): void {
    const imps = this.world.getSystem(ImpSystem) as unknown as { solid?: boolean } | undefined;
    const ls = this.world.getSystem(LocomotionSystem) as unknown as { locomotor?: Locomotor; inputProvider?: InputProvider } | undefined;
    if (!imps?.solid || !ls?.locomotor || !ls.inputProvider) return;
    const loco = ls.locomotor;
    const slide = loco.slide.bind(loco);
    // Never writes into the vector it is handed (see `dashSlide`).
    loco.slide = dashSlide(slide, dash, this.wrapPush);
    this.cleanupFuncs.push(() => { loco.slide = slide; });
    this.loco = loco;
    this.provider = ls.inputProvider;
    const mesh = (this.world.getSystem(SlideSystem) as unknown as { vignette?: Mesh } | undefined)?.vignette;
    this.vignette = mesh?.material as ShaderMaterial | undefined;
    this.wrapped = true;
  }

  private buzz(strength: number, ms: number): void {
    const actuator = this.input.xr.gamepads.left?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }

  /** Browser play: a small stamina bar (the headset has the orange arc). */
  private drawBar(playing: boolean): void {
    const show = playing && inBrowserGame(this.world);
    if (show && !this.bar) {
      const bar = document.createElement('div');
      bar.id = 'dash-bar';
      bar.style.cssText = 'position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));width:120px;height:6px;margin-left:-60px;border-radius:3px;background:rgba(8,14,26,0.6);border:1px solid rgba(255,166,58,0.55);z-index:5;pointer-events:none;overflow:hidden;';
      const fill = document.createElement('div');
      fill.style.cssText = 'height:100%;width:100%;background:#ffa63a;transform-origin:left;';
      bar.appendChild(fill);
      document.body.appendChild(bar);
      this.bar = bar; this.fill = fill;
      this.cleanupFuncs.push(() => bar.remove());
    }
    if (!this.bar || !this.fill) return;
    if (show !== this.barShown) { this.barShown = show; this.bar.style.display = show ? 'block' : 'none'; }
    const value = Math.round(dash.stamina * 100);
    if (show && value !== this.barValue) {
      this.barValue = value;
      this.fill.style.transform = `scaleX(${value / 100})`;
      this.fill.style.opacity = dash.stamina >= DASH.cost ? '1' : '0.45';
    }
  }
}
