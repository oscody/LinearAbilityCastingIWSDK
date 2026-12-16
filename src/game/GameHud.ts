/**
 * Phase 11 G4 (devlog/Phase_11_Game/Plan.md): the wrist display (boss bar,
 * wave, imps left or the break countdown, score, best) on the left controller,
 * and the game-over panel with "Play again" in front of you (restyled in
 * Phase 13 S9: stat tiles and a bar toward your best wave). Both are UIKitML
 * assets made in code (`game-hud`, `game-over`). Text is written only when a
 * value changes, so nothing re-lays out or allocates on a quiet frame.
 */
import {
  createSystem, type Entity, FollowBehavior, Follower, Object3D, RayInteractable, type UIKitMLAsset, Vector3, VisibilityState,
} from '@iwsdk/core';
import { inBrowserGame, playingHere } from '../browser/browserPlay.js';
import { GAME } from './gameSettings.js';
import { GameState } from './GameState.js';
import { GameSystem } from './GameSystem.js';
import { TitleSystem } from '../ui/TitleSystem.js';
import { PanelKitSystem } from '../ui/PanelKitSystem.js';

type El = { setProperties(p: Record<string, unknown>): void; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };

/** Wrist panel: 36 cm authored, shown ~10 cm wide, on top of the left controller, tilted to face you. */
const HUD_SCALE = 0.28;
const HUD_POS = new Vector3(0, 0.045, 0.05);
const HUD_TILT = -0.95;
/** Phase 16, browser: the wave panel in the lower-left of the view (camera space). */
const BROWSER_HUD_POS = new Vector3(-0.34, -0.2, -0.7);
const BROWSER_HUD_SCALE = 0.42;
/** Game-over panel: 72 cm authored, shown ~50 cm wide, this far in front of your eyes, at eye height. */
const OVER_SCALE = 0.7;
const OVER_DIST = 1.3;
/** Owner 2026-12-14: the death menu follows your gaze like the title menu
 *  (re-aims once you look this far away, degrees, or move this far, m). */
const OVER_FOLLOW_ANGLE = 30;
const OVER_FOLLOW_MOVE = 0.6;
const OVER_FOLLOW_SPEED = 3;
const BAR_WIDTH = 22;
/** The best-wave bar's track on the game-over panel (cm, as in game-over.uikitml). */
const BEST_BAR = 62;


export class GameHudSystem extends createSystem({}) {
  private game: Entity | undefined;
  private hud: UIKitMLAsset | undefined;
  private over: UIKitMLAsset | undefined;
  /** The entity is an empty holder with the panel as its child (see build()). */
  private overHolder = new Object3D();
  private overEntity: Entity | undefined;
  private el: Record<string, El | null> = {};
  private kit: PanelKitSystem | undefined;
  /** Best wave before this run (the saved one changes the moment you die). */
  private bestWaveBefore = 0;
  // Last values written, so text changes only when they do.
  private last = { waves: false, hp: -1, wave: -1, left: -1, brk: -1, onBreak: false, score: -1, best: -1, over: false, boss: -2, angry: false };

  init(): void {
    void this.build();
  }

  private async build(): Promise<void> {
    const [hud, over] = await Promise.all([
      this.world.assets.instantiate<UIKitMLAsset>('game-hud'),
      this.world.assets.instantiate<UIKitMLAsset>('game-over'),
    ]);
    this.hud = hud;
    hud.name = 'Game HUD';
    hud.scale.setScalar(HUD_SCALE);
    hud.position.copy(HUD_POS);
    hud.rotation.x = HUD_TILT;
    this.player.gripSpaces.left.add(hud);
    this.cleanupFuncs.push(() => hud.removeFromParent());

    this.over = over;
    over.name = 'Game over panel';
    over.scale.setScalar(OVER_SCALE);
    // An empty entity holds the panel (the ray clicks need an entity). Hidden
    // while you play (Phase 13 S4: it pops in and out; until then it waited
    // under the floor, and was updated every frame there).
    const holder = this.overHolder;
    holder.name = 'Game over panel holder';
    holder.visible = false;
    this.overEntity = this.world.createTransformEntity(holder);
    holder.add(over);
    const kit = (this.kit = this.world.getSystem(PanelKitSystem));
    kit?.register(hud);
    kit?.register(over);
    for (const id of ['wave-text', 'left-text', 'score-text', 'best-text', 'boss-row', 'boss-fill', 'boss-text']) this.el[id] = hud.getElementById(id) as El | null;
    for (const id of ['over-wave', 'over-score', 'over-best', 'over-best-label', 'best-title', 'best-fill', 'best-hint', 'restart-button', 'title-button']) this.el[id] = over.getElementById(id) as El | null;
    this.set('boss-row', { display: 'none' }); // shown while a boss is alive
    const on = (id: string, f: () => void) => {
      if (kit) { this.cleanupFuncs.push(kit.button(this.el[id], f)); return; }
      this.el[id]?.addEventListener('click', f);
      this.cleanupFuncs.push(() => this.el[id]?.removeEventListener('click', f));
    };
    on('restart-button', () => this.game?.setValue(GameState, 'restart', true));
    // Phase 13: back to the title screen.
    on('title-button', () => this.world.getSystem(TitleSystem)?.showTitle());
  }

  private set(id: string, props: Record<string, unknown>): void {
    this.el[id]?.setProperties(props);
  }

  update(): void {
    if (!this.hud || !this.over) return;
    this.game ??= this.world.getSystem(GameSystem)?.state;
    if (!this.game) return;
    const g = this.game;
    this.hud.visible = playingHere(this.world);
    this.placeHud();
    const L = this.last;

    // Health moved to the head HUD (Phase 13 S10, HeadHudSystem).
    const wave = g.getValue(GameState, 'wave') ?? 0;
    const onBreak = !!g.getValue(GameState, 'onBreak');
    const brk = Math.ceil(g.getValue(GameState, 'breakLeft') ?? 0);
    const left = g.getValue(GameState, 'left') ?? 0;
    const waves = !!g.getValue(GameState, 'waves');
    // `waves` too: back on the title it turns off after the restart, and the
    // wrist stayed on "Get ready" (review 2026-12-12).
    if (wave !== L.wave || onBreak !== L.onBreak || waves !== L.waves || (onBreak && brk !== L.brk) || (!onBreak && left !== L.left)) {
      L.wave = wave; L.onBreak = onBreak; L.brk = brk; L.left = left; L.waves = waves;
      if (!waves) {
        this.set('wave-text', { text: 'Practice' });
        this.set('left-text', { text: '' });
      } else if (onBreak) {
        this.set('wave-text', { text: wave < GAME.startWave ? 'Get ready' : `Wave ${wave} cleared` });
        this.set('left-text', { text: brk > 0 ? `Wave ${wave + 1} in ${brk}` : '' });
      } else {
        this.set('wave-text', { text: `Wave ${wave}` });
        this.set('left-text', { text: `${left} left` });
      }
    }
    // Phase 12 E5: the boss's health, shown only while one is alive (steps of 1%).
    const boss = Math.round((g.getValue(GameState, 'boss') ?? -1) * 100);
    const angry = !!g.getValue(GameState, 'bossAngry');
    if (boss !== L.boss || angry !== L.angry) {
      if ((boss < 0) !== (L.boss < 0)) this.set('boss-row', { display: boss < 0 ? 'none' : 'flex' });
      L.boss = boss; L.angry = angry;
      if (boss >= 0) {
        this.set('boss-fill', { width: Math.max(0.01, (BAR_WIDTH * boss) / 100), backgroundColor: angry ? '#ff3030' : '#e04dff' });
        this.set('boss-text', { text: angry ? 'Angry!' : 'Boss' });
      }
    }
    const score = g.getValue(GameState, 'score') ?? 0;
    if (score !== L.score) { L.score = score; this.set('score-text', { text: `Score ${score}` }); }
    const best = g.getValue(GameState, 'best') ?? 0;
    if (best !== L.best) { L.best = best; this.set('best-text', { text: `Best ${best}` }); }

    const over = !!g.getValue(GameState, 'over');
    if (!over) this.bestWaveBefore = g.getValue(GameState, 'bestWave') ?? 0;
    if (over !== L.over) {
      L.over = over;
      if (over) this.showOver(wave, score, best);
      else this.hideOver();
    }
  }

  /** In front of your eyes, facing you (panels face +Z: yaw toward the head). */
  private showOver(wave: number, score: number, best: number): void {
    const o = this.overHolder;
    const newBestScore = score > 0 && score >= best;
    this.set('over-wave', { text: String(wave) });
    this.set('over-score', { text: String(score) });
    this.set('over-best', { text: String(best), color: newBestScore ? '#ffd86a' : '#ffe299' });
    this.set('over-best-label', { text: newBestScore ? 'New best score!' : 'Best score' });
    // The bar: this run's wave against your best wave before it.
    const before = this.bestWaveBefore;
    if (wave > before && wave > 0) {
      this.set('best-title', { text: before > 0 ? `New best: wave ${wave}!` : `First run: wave ${wave}`, color: '#ffd86a' });
      this.set('best-fill', { width: BEST_BAR, backgroundColor: '#f3c969' });
      this.set('best-hint', { text: before > 0 ? `Your old best was wave ${before}` : 'Beat it next time' });
    } else {
      const shown = Math.max(before, 1);
      this.set('best-title', { text: `Your best: wave ${shown}`, color: '#e9dec7' });
      this.set('best-fill', { width: (BEST_BAR * wave) / shown, backgroundColor: '#b98a3a' });
      this.set('best-hint', { text: wave > 0 ? `This run reached wave ${wave} of ${shown}` : 'The imps got you before the first wave' });
    }
    // Owner 2026-12-14: "the death menu doesn't follow you". It was placed
    // once where you looked; now it follows your gaze at eye height, facing
    // you, lazily (IWSDK Follower, as the title menu does).
    const e = this.overEntity;
    if (e) {
      if (!e.hasComponent(Follower)) {
        e.addComponent(Follower, {
          // Phase 16: in the browser the camera is the head.
          target: inBrowserGame(this.world) ? this.camera : this.player.head, behavior: FollowBehavior.PivotY,
          maxAngle: OVER_FOLLOW_ANGLE, tolerance: OVER_FOLLOW_MOVE, speed: OVER_FOLLOW_SPEED,
        });
        e.getVectorView(Follower, 'offsetPosition').set([0, 0, -OVER_DIST]);
      }
      e.setValue(Follower, 'needsPositionSync', true); // jump straight in front, then follow lazily
    }
    if (this.kit) this.kit.pop(o, 1, true); else o.visible = true;
    if (this.overEntity && !this.overEntity.hasComponent(RayInteractable)) this.overEntity.addComponent(RayInteractable);
  }

  /**
   * Phase 16: the wave panel rides on the left wrist in VR. In the browser
   * there is no wrist, so it sits in the lower-left of the view instead.
   */
  private placeHud(): void {
    const hud = this.hud;
    if (!hud) return;
    const browser = inBrowserGame(this.world);
    const parent = browser ? this.camera : this.player.gripSpaces.left;
    if (hud.parent === parent) return;
    parent.add(hud);
    if (browser) {
      hud.position.copy(BROWSER_HUD_POS);
      hud.rotation.set(0, 0, 0);
      hud.scale.setScalar(BROWSER_HUD_SCALE);
    } else {
      hud.position.copy(HUD_POS);
      hud.rotation.set(HUD_TILT, 0, 0);
      hud.scale.setScalar(HUD_SCALE);
    }
  }

  private hideOver(): void {
    if (this.overEntity?.hasComponent(Follower)) this.overEntity.removeComponent(Follower);
    if (this.kit) this.kit.pop(this.overHolder, 1, false); else this.overHolder.visible = false;
    if (this.overEntity?.hasComponent(RayInteractable)) this.overEntity.removeComponent(RayInteractable);
  }
}
