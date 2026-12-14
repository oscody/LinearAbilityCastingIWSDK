/**
 * Phase 13 S10 (devlog/Phase_13_StartScreens/Plan.md): the head HUD, after
 * Subspace Hunter (ideas only: `open_source/REA/Subspace_Hunter/`).
 *
 * - **Health bar**, 0.51 m ahead, up and to the left, tilted as if on a bowl
 *   round your face: frosted glass, a pointed green fill that slides (25 %
 *   a second) and turns orange under 51 %, red under 21 %; a diamond with the
 *   wave number; "73 / 100" under it.
 * - **Two arcs** framing the middle of your view: right (blue) = the spell's
 *   cooldown (full = ready), left (orange) = stamina, hidden until the dash.
 * - Each fades in on a change and out after 7 s without one.
 *
 * Owner's choice (2026-12-12): fixed to the view exactly as in Subspace
 * Hunter, against lesson 3.6 (lazy follow). Plain meshes, no UIKit: they
 * change every frame (lessons 3.1, 3.2). Text is a canvas redrawn only when
 * the number changes. Nothing is allocated in update().
 */
import {
  CanvasTexture, createSystem, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry,
  Shape, ShapeGeometry, Vector3, VisibilityState,
} from '@iwsdk/core';
import { playingHere } from '../browser/browserPlay.js';
import { LAYER } from '../core/Layers.js';
import { AimSystem } from '../aim/AimSystem.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { TitleSystem } from './TitleSystem.js';
import { Fader, cooldownFill, healthStep, slideToward } from './hudRules.js';

/** Distance of the HUD from your eyes (m), as in Subspace Hunter. */
const DIST = 0.51;
/** Health bar: its centre up and to the left, and its tilt (rad, right end up). */
const BAR_AT = new Vector3(-0.15, 0.115, -DIST);
const BAR_TILT = 0; // owner: level (was 0.2, the SH slant)
const BAR_LEN = 0.15;
const BAR_H = 0.012;
/** Arcs: circle centre (a little under the view's middle), radius, half-angle. */
const ARC_CENTRE = new Vector3(0, -0.02, -DIST);
const ARC_R = 0.16; // owner: wider, out of the middle (was 0.115)
const ARC_HALF = (38 * Math.PI) / 180; // was 50°: keeps the arc about the same length at the bigger radius
const ARC_SEGS = 48;

const GREEN = 0x46e05a, ORANGE = 0xffa600, RED = 0xff2a1a;
const MANA = 0x3fa8ff, STAMINA = 0xffa63a;

type Faded = { group: Group; mats: Array<{ m: MeshBasicMaterial; base: number }>; fader: Fader };

/** Owner (2026-12-12): "make them see through". Every HUD part is drawn at
 *  this share of its own opacity, so the world shows through the glass and
 *  the fills alike. */
const SEE_THROUGH = 0.55;

const glass = (color: number, opacity: number) => new MeshBasicMaterial({
  color, transparent: true, opacity: opacity * SEE_THROUGH, depthTest: false, depthWrite: false, side: DoubleSide,
});

export class HeadHudSystem extends createSystem({}) {
  private root = new Group();
  private health!: Faded;
  private mana!: Faded;
  private stamina!: Faded;
  private fill!: Mesh;
  private fillMat!: MeshBasicMaterial;
  private manaFill!: Mesh;
  private staminaFill!: Mesh;
  private badge!: { canvas: HTMLCanvasElement; tex: CanvasTexture };
  private label!: { canvas: HTMLCanvasElement; tex: CanvasTexture };
  /** Public for tests: the bar's shown fraction (it slides toward health). */
  public shown = 1;
  private step = 'normal';
  private shownWave = -1;
  private shownHp = -1;
  private aim: AimSystem | undefined;
  private game: GameSystem | undefined;
  private title: TitleSystem | undefined;
  /** Public for tests: stamina 0..1 (no dash yet, so it never shows). */
  public staminaValue = 1;
  public staminaEnabled = false;

  init(): void {
    this.root.name = 'Head HUD';
    this.root.renderOrder = 1100;
    this.camera.add(this.root);
    this.health = this.buildHealth();
    this.mana = this.buildArc(MANA, false);
    this.stamina = this.buildArc(STAMINA, true);
    this.manaFill = this.mana.group.userData.fill as Mesh;
    this.staminaFill = this.stamina.group.userData.fill as Mesh;
    this.root.traverse((o) => { o.layers.set(LAYER.VFX); o.renderOrder = 1100; (o as Mesh).frustumCulled = false; });
    this.root.visible = false;
    this.cleanupFuncs.push(() => {
      this.root.removeFromParent();
      this.root.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mat = m.material as MeshBasicMaterial | undefined;
        mat?.map?.dispose();
        mat?.dispose();
      });
    });
  }

  private faded(group: Group): Faded {
    const mats: Faded['mats'] = [];
    group.traverse((o) => {
      const m = (o as Mesh).material as MeshBasicMaterial | undefined;
      if (m) mats.push({ m, base: m.opacity });
    });
    group.visible = false;
    return { group, mats, fader: new Fader() };
  }

  private canvas(w: number, h: number): { canvas: HTMLCanvasElement; tex: CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    return { canvas, tex: new CanvasTexture(canvas) };
  }

  private buildHealth(): Faded {
    const g = new Group();
    g.name = 'Health bar';
    g.position.copy(BAR_AT);
    // Face your eyes (+Z toward the head), then tilt as on a curved visor.
    g.quaternion.setFromRotationMatrix(new Matrix4().lookAt(new Vector3(), BAR_AT, new Vector3(0, 1, 0)));
    g.rotateZ(BAR_TILT);
    // Frosted glass frame with a soft white glow round it.
    const glow = new Mesh(new PlaneGeometry(BAR_LEN + 0.026, 0.034), glass(0xffffff, 0.14));
    const frame = new Mesh(new PlaneGeometry(BAR_LEN + 0.016, 0.026), glass(0xb8d4e6, 0.18));
    const track = new Mesh(new PlaneGeometry(BAR_LEN, BAR_H), glass(0x0a1a12, 0.2));
    glow.position.z = -0.001; track.position.z = 0.0005;
    // The fill: pointed at its left end, scaled from the left.
    const s = new Shape();
    const t = BAR_H / 2;
    s.moveTo(0, 0); s.lineTo(0.009, t); s.lineTo(BAR_LEN, t); s.lineTo(BAR_LEN, -t); s.lineTo(0.009, -t); s.lineTo(0, 0);
    this.fillMat = glass(GREEN, 0.92);
    this.fill = new Mesh(new ShapeGeometry(s), this.fillMat);
    this.fill.position.set(-BAR_LEN / 2, 0, 0.001);
    // Diamond with the wave number, left of the bar.
    this.badge = this.canvas(128, 128);
    const badge = new Mesh(new PlaneGeometry(0.036, 0.036), glass(0xffffff, 1));
    (badge.material as MeshBasicMaterial).map = this.badge.tex;
    badge.position.set(-BAR_LEN / 2 - 0.026, 0, 0.001);
    // "73 / 100" under the bar.
    this.label = this.canvas(256, 48);
    const label = new Mesh(new PlaneGeometry(0.06, 0.01125), glass(0xffffff, 1));
    (label.material as MeshBasicMaterial).map = this.label.tex;
    label.position.set(-BAR_LEN / 2 + 0.03, -0.022, 0.001);
    g.add(glow, frame, track, this.fill, badge, label);
    this.root.add(g);
    this.drawBadge(0);
    this.drawLabel(100, 100);
    return this.faded(g);
  }

  /** One bracket: pale glass track, coloured fill growing from the bottom. */
  private buildArc(color: number, left: boolean): Faded {
    const g = new Group();
    g.name = left ? 'Stamina arc' : 'Mana arc';
    g.position.copy(ARC_CENTRE);
    if (left) g.scale.x = -1; // mirrored: still fills from the bottom
    const glow = new Mesh(new RingGeometry(ARC_R - 0.0045, ARC_R + 0.0045, ARC_SEGS, 1, -ARC_HALF, 2 * ARC_HALF), glass(0xffffff, 0.1));
    const track = new Mesh(new RingGeometry(ARC_R - 0.003, ARC_R + 0.003, ARC_SEGS, 1, -ARC_HALF, 2 * ARC_HALF), glass(0xdfe8f0, 0.22));
    // Ring indices go segment by segment from thetaStart (the bottom), so
    // the draw range shows the bottom part.
    const fill = new Mesh(new RingGeometry(ARC_R - 0.0024, ARC_R + 0.0024, ARC_SEGS, 1, -ARC_HALF, 2 * ARC_HALF), glass(color, 0.95));
    fill.position.z = 0.001;
    g.userData.fill = fill;
    g.add(glow, track, fill);
    this.root.add(g);
    return this.faded(g);
  }

  private setArc(fill: Mesh, frac: number): void {
    fill.geometry.setDrawRange(0, Math.round(frac * ARC_SEGS) * 6);
  }

  private drawBadge(wave: number): void {
    const { canvas, tex } = this.badge, c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, 128, 128);
    c.beginPath();
    c.moveTo(64, 6); c.lineTo(122, 64); c.lineTo(64, 122); c.lineTo(6, 64); c.closePath();
    c.fillStyle = 'rgba(200, 220, 235, 0.35)'; c.fill();
    c.lineWidth = 6; c.strokeStyle = 'rgba(255, 255, 255, 0.85)'; c.stroke();
    c.beginPath();
    c.arc(64, 64, 24, 0, Math.PI * 2);
    c.lineWidth = 3; c.strokeStyle = 'rgba(255, 255, 255, 0.6)'; c.stroke();
    c.fillStyle = '#ffffff';
    c.font = 'bold 34px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(wave), 64, 66);
    tex.needsUpdate = true;
  }

  private drawLabel(hp: number, max: number): void {
    const { canvas, tex } = this.label, c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, 256, 48);
    c.fillStyle = 'rgba(255, 255, 255, 0.9)';
    c.font = 'bold 30px sans-serif';
    c.textBaseline = 'middle';
    c.fillText(`${hp} / ${max}`, 4, 26);
    tex.needsUpdate = true;
  }

  private fade(f: Faded, value: number, delta: number): void {
    const o = f.fader.update(value, delta);
    f.group.visible = o > 0.01;
    if (f.group.visible) for (const { m, base } of f.mats) m.opacity = base * o;
  }

  update(delta: number): void {
    this.game ??= this.world.getSystem(GameSystem);
    this.title ??= this.world.getSystem(TitleSystem);
    this.aim ??= this.world.getSystem(AimSystem);
    const s = this.game?.state;
    const show = !!s && this.title?.mode === 'playing' && !s.getValue(GameState, 'over')
      && playingHere(this.world);
    if (!show) {
      if (this.root.visible) {
        this.root.visible = false;
        this.health.fader.reset(); this.mana.fader.reset(); this.stamina.fader.reset();
      }
      return;
    }
    const max = s.getValue(GameState, 'maxHealth') || 100;
    const hp = Math.max(0, s.getValue(GameState, 'health') ?? 0);
    if (!this.root.visible) {
      // Just shown (new game): start at the real health, not where the last
      // game ended (it slid up from empty, red, after a restart).
      this.root.visible = true;
      this.shown = hp / max;
      this.step = '';
    }

    // Health: slide toward the real value, colour by step, fade on change.
    this.shown = slideToward(this.shown, hp / max, delta);
    this.fill.scale.x = Math.max(0.001, this.shown);
    const step = healthStep(this.shown);
    if (step !== this.step) {
      this.step = step;
      this.fillMat.color.setHex(step === 'red' ? RED : step === 'orange' ? ORANGE : GREEN);
    }
    const hpInt = Math.ceil(hp);
    if (hpInt !== this.shownHp) { this.shownHp = hpInt; this.drawLabel(hpInt, Math.round(max)); }
    const wave = s.getValue(GameState, 'wave') ?? 0;
    if (wave !== this.shownWave) { this.shownWave = wave; this.drawBadge(wave); }
    this.fade(this.health, this.shown, delta);

    // Mana arc: the spell's cooldown (full = ready).
    const aim = this.aim;
    const cd = aim ? cooldownFill(aim.cooldownLeft, aim.cooldownTotal) : 1;
    this.setArc(this.manaFill, cd);
    this.fade(this.mana, cd, delta);

    // Stamina arc: built, hidden until the dash uses it.
    if (this.staminaEnabled) {
      this.setArc(this.staminaFill, this.staminaValue);
      this.fade(this.stamina, this.staminaValue, delta);
    } else this.stamina.group.visible = false;
  }
}
