/**
 * Phase 17 (devlog/Phase_17_Guides/Plan.md): the coach, one card that teaches
 * the basics in your first game and gives a hint the first time something new
 * happens. What it says and when: `coachRules.js`.
 *
 * - In VR the card floats ahead, a little above eye height (out of the way of
 *   aiming at the floor), and follows your gaze lazily (VR_BEST_PRACTICES
 *   3.6). In the browser it is fixed near the top of the view.
 * - Plain mesh with a canvas, redrawn only when the card changes (3.1, 3.2).
 * - "Hints" on the title and pause menus turns it off, or on again from the
 *   start. Seen cards are kept in localStorage.
 * - Off on test URLs that skip the title, and with `?hints=0`.
 */
import { CanvasTexture, createSystem, type Entity, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from '@iwsdk/core';
import { AimSystem } from '../aim/AimSystem.js';
import { browserPlay, inBrowserGame, playingHere } from '../browser/browserPlay.js';
import { LAYER } from '../core/Layers.js';
import { KIND } from '../enemies/enemyKinds.js';
import { LEAP_MARK } from '../enemies/stalkerLeap.js';
import { GAME } from '../game/gameSettings.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { damageNumbers } from '../imps/damageNumbers.js';
import { impField } from '../imps/impField.js';
import { firePuzzle } from '../puzzles/firePuzzle.js';
import { arenaExtras } from '../extras/extrasSpots.js';
import { iceCore } from '../puzzles/iceCore.js';
import { dash } from '../player/dashRules.js';
import { bodyOf, Coach, newFacts } from './coachRules.js';
import { SKIP_TITLE, TitleSystem } from './TitleSystem.js';

const SEEN_KEY = 'arena.hintsSeen';
const ON_KEY = 'arena.hintsOn';
/** Read when the system is made, not at import: TitleSystem and this file import each other. */
const allowed = (): boolean => !SKIP_TITLE && new URLSearchParams(location.search).get('hints') !== '0';

/** The card's canvas (px) and size in VR (m): 0.8 m wide, this far ahead and above your eyes. */
const W = 1024, H = 288;
const CARD_W = 0.8;
const DIST = 1.7;
const ABOVE = 0.3;
/** Turned this far to the right of your gaze (rad), so it clears the health bar up on the left. */
const ASIDE = 0.15;
/** In the browser: this far ahead of the camera, and how far up the view (share of half its height). */
const DESK_DIST = 1;
const DESK_UP = 0.62;
/** Its left edge starts here (m from the middle at DESK_DIST), right of the health bar. */
const DESK_LEFT = -0.1;
/** Gaze follow: re-aim past this angle (rad), until this close; glide rate (1/s). */
const FOLLOW_AT = 0.42;
const FOLLOW_STOP = 0.03;
const FOLLOW_RATE = 4;
const FADE_RATE = 7;
/** Walking counts in steps of this much (m): a head is never quite still, and adding
 *  up every sway counted 5.7 m in 9 s of standing. */
const STEP = 0.3;
/** Further than this (m) in one go is a teleport or a respawn, not walking. */
const JUMP = 1;

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };

const _head = new Vector3();
const _dir = new Vector3();

export class CoachSystem extends createSystem({}) {
  private allowed = allowed();
  /** Public for tests. */
  public coach = new Coach((read(SEEN_KEY) ?? '').split(',').filter(Boolean), this.allowed && read(ON_KEY) !== '0');
  public facts = newFacts();
  private entity!: Entity;
  private card!: Mesh;
  private mat!: MeshBasicMaterial;
  private canvas!: HTMLCanvasElement;
  private tex!: CanvasTexture;
  private opacity = 0;
  private yaw = 0;
  private gliding = false;
  private placed = false;
  private feet = new Vector3();
  private hasFeet = false;
  private wasOver = false;
  private gameNo = -1;
  private game?: GameSystem;
  private aim?: AimSystem;
  private title?: TitleSystem;

  init(): void {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.tex = new CanvasTexture(this.canvas);
    this.tex.colorSpace = SRGBColorSpace;
    this.mat = new MeshBasicMaterial({
      map: this.tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
    });
    this.card = new Mesh(new PlaneGeometry(CARD_W, (CARD_W * H) / W), this.mat);
    this.card.name = 'Coach card';
    this.card.renderOrder = 1090; // under the head HUD (1100)
    this.card.frustumCulled = false;
    this.card.layers.set(LAYER.VFX);
    this.card.visible = false;
    this.entity = this.world.createTransformEntity(this.card);
    this.cleanupFuncs.push(() => { this.entity.dispose(); this.tex.dispose(); });
  }

  /** Hints are on (the menu's button shows this). */
  get on(): boolean { return this.coach.on; }

  /** The menu's button: off, or on again from the first card. */
  setOn(on: boolean): void {
    if (on) { this.look(); this.coach.replay(this.facts); } else { this.coach.on = false; this.coach.clear(); }
    save(ON_KEY, on ? '1' : '0');
    this.saveSeen();
  }

  update(delta: number): void {
    this.game ??= this.world.getSystem(GameSystem);
    this.aim ??= this.world.getSystem(AimSystem);
    this.title ??= this.world.getSystem(TitleSystem);
    const game = this.game, s = game?.state;
    if (!game || !s) return;
    const over = !!s.getValue(GameState, 'over');
    const here = playingHere(this.world);
    const playing = here && this.title?.mode === 'playing' && !over;
    // The first wave waits for the basics.
    game.holdWaves = this.allowed && this.coach.holding;
    // A new game ends the card and forgets what happened in the last one.
    if (game.games !== this.gameNo) { this.gameNo = game.games; this.look(); this.coach.begin(this.facts); }
    if (over !== this.wasOver) { this.wasOver = over; this.coach.clear(); }
    if (!playing) {
      this.card.visible = false;
      this.opacity = 0;
      this.placed = false;
      this.hasFeet = false;
      return;
    }
    const dt = Math.min(delta, 0.1);
    this.look();
    const event = this.coach.step(dt, this.facts);
    if (event === 'show') { this.draw(); this.saveSeen(); game.audio.play('uiTick', 1.5); }
    else if (event === 'done') { this.draw(); game.audio.play('uiConfirm'); }
    else if (event === 'seen') this.saveSeen();

    const want = this.coach.card ? 1 : 0;
    this.opacity += (want - this.opacity) * Math.min(1, dt * FADE_RATE);
    this.card.visible = this.opacity > 0.02;
    this.mat.opacity = this.opacity;
    if (this.card.visible) this.place(dt); else this.placed = false;
  }

  /** Fill in the facts for this frame. */
  private look(): void {
    const f = this.facts, aim = this.aim, p = impField.pool, s = this.game!.state;
    this.player.getWorldPosition(_head);
    this.camera.getWorldPosition(_dir);
    _head.x = _dir.x; _head.z = _dir.z; // the eyes: real steps count as well as the stick
    if (this.hasFeet) {
      const d = Math.hypot(_head.x - this.feet.x, _head.z - this.feet.z);
      if (d >= STEP) { if (d < JUMP) f.walked += d; this.feet.copy(_head); }
    } else { this.feet.copy(_head); this.hasFeet = true; }
    f.wave = s.getValue(GameState, 'wave') ?? 0;
    f.onBreak = !!s.getValue(GameState, 'onBreak');
    f.before = f.onBreak && f.wave < GAME.startWave;
    f.first = f.wave <= GAME.startWave;
    f.health = (s.getValue(GameState, 'health') ?? 100) / (s.getValue(GameState, 'maxHealth') || 100);
    f.deepFrost = !!s.getValue(GameState, 'deepFrost');
    if (aim) {
      f.aiming = aim.armed;
      f.casts = aim.casts;
      f.iceLevel = aim.earnedOf('ice');
      f.notReady = aim.notReady;
      f.rejects = aim.rejects;
      f.backfires = aim.backfires;
      f.fullCasts = aim.fullCasts;
      f.chargedCasts = aim.chargedCasts;
    }
    f.altar = firePuzzle.state as string;
    f.fires = firePuzzle.frozenCount;
    f.core = iceCore.state as string;
    f.crystalBlasts = arenaExtras.blasts;
    f.runeArms = arenaExtras.arms;
    f.runesAwake = arenaExtras.awake;
    f.chains = arenaExtras.chains;
    f.regrows = arenaExtras.regrows;
    f.novas = arenaExtras.novas;
    f.thaws = (firePuzzle as unknown as { thaws?: number }).thaws ?? 0;
    f.vr = !inBrowserGame(this.world);
    f.dashes = dash.dashes;
    f.dodges = dash.dodges;
    f.hurts = s.getValue(GameState, 'hitsTaken') ?? 0;
    f.numbers = damageNumbers.enabled;
    f.bruiser = false; f.stalker = false; f.boss = false;
    f.bruiserSwing = false; f.stalkerMark = false; f.bossAttack = 0;
    if (!p) return;
    f.kills = p.kills;
    f.freezes = p.freezes;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i] || p.dying[i] > 0) continue;
      const k = p.kind[i];
      if (k === KIND.bruiser) f.bruiser = true; else if (k === KIND.stalker) f.stalker = true; else if (k === KIND.boss) f.boss = true;
      if (k === KIND.bruiser && p.windup[i] > 0) f.bruiserSwing = true;
      else if (k === KIND.stalker && p.leap[i] === LEAP_MARK) f.stalkerMark = true;
      else if (k === KIND.boss && p.atk[i]) f.bossAttack = p.atk[i];
    }
  }

  private place(dt: number): void {
    this.camera.getWorldPosition(_head);
    if (inBrowserGame(this.world)) {
      // Fixed near the top of the view, and never wider than most of it.
      const halfH = Math.tan((this.camera as unknown as { fov: number }).fov * (Math.PI / 360)) * DESK_DIST;
      const halfW = (halfH * innerWidth) / innerHeight;
      this.card.scale.setScalar(Math.min(0.62, (1.5 * halfW) / CARD_W, (0.62 * halfH * W) / (H * CARD_W)));
      this.card.position.set(DESK_LEFT + (CARD_W / 2) * this.card.scale.x, halfH * DESK_UP, -DESK_DIST).applyQuaternion(this.camera.getWorldQuaternion(this.card.quaternion)).add(_head);
      return;
    }
    this.card.scale.setScalar(1);
    this.camera.getWorldDirection(_dir);
    const gaze = Math.atan2(_dir.x, _dir.z);
    if (!this.placed) { this.placed = true; this.yaw = gaze; this.gliding = false; }
    let off = gaze - this.yaw;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(off) > FOLLOW_AT) this.gliding = true;
    if (this.gliding) {
      this.yaw += off * Math.min(1, dt * FOLLOW_RATE);
      if (Math.abs(off) < FOLLOW_STOP) this.gliding = false;
    }
    const at = this.yaw - ASIDE;
    this.card.position.set(_head.x + Math.sin(at) * DIST, _head.y + ABOVE, _head.z + Math.cos(at) * DIST);
    this.card.lookAt(_head);
  }

  private draw(): void {
    const card = this.coach.card, c = this.canvas.getContext('2d');
    if (!card || !c) return;
    const done = this.coach.doneT >= 0;
    const how = !inBrowserGame(this.world) ? 'vr' : browserPlay.touch ? 'touch' : 'desk';
    c.clearRect(0, 0, W, H);
    c.beginPath();
    c.roundRect(6, 6, W - 12, H - 12, 30);
    c.fillStyle = 'rgba(12, 16, 30, 0.88)';
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = done ? '#7be08a' : card.rank >= 4 ? '#ff6a5a' : 'rgba(226, 187, 112, 0.85)';
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = done ? '#9af0a8' : card.rank >= 4 ? '#ff9a8c' : '#ffe299';
    c.font = 'bold 62px Georgia, serif';
    c.fillText(done ? `${card.title}  ✓` : card.title, W / 2, 66);
    c.fillStyle = '#f2ead8';
    // As big as fits in three lines.
    const words = bodyOf(card, how).split(' ');
    let lines: string[] = [], px = 50;
    for (; px >= 34; px -= 4) {
      c.font = `${px}px sans-serif`;
      lines = [''];
      for (const w of words) {
        const last = lines[lines.length - 1], t = last ? `${last} ${w}` : w;
        if (c.measureText(t).width <= W - 90) lines[lines.length - 1] = t; else lines.push(w);
      }
      if (lines.length * px * 1.2 <= H - 125) break;
    }
    const step = px * 1.2, top = 112 + (H - 24 - 112 - step * (lines.length - 1)) / 2;
    lines.forEach((l, i) => c.fillText(l, W / 2, top + i * step));
    this.tex.needsUpdate = true;
  }

  private saveSeen(): void { save(SEEN_KEY, [...this.coach.seen].join(',')); }
}
