/**
 * Phase 11 (devlog/Phase_11_Game/Plan.md): the game around the imps.
 * G2: imps standing next to you keep hitting you until you die; game over
 * freezes them and switches spells off. Phase 13 S9: only the game-over
 * panel's buttons start again (a trigger pull anywhere used to).
 * G3: waves from the four gates, a break with health back between them,
 * score and best score.
 */
import { createSystem, type Entity, InputComponent, Object3D, Vector3, VisibilityState } from '@iwsdk/core';
import { browserPlay } from '../browser/browserPlay.js';
import { AimSystem } from '../aim/AimSystem.js';
import { CastSystem } from '../abilities/CastSystem.js';
import { ShardSystem } from '../shards/ShardSystem.js';
import { GameAudio, type SoundName } from './GameAudio.js';
import { LEAP } from '../enemies/stalkerLeap.js';
import { DASH, dash } from '../player/dashRules.js';
import { impField } from '../imps/impField.js';
import { ImpSystem, WANTED } from '../imps/ImpSystem.js';
import { GAME } from './gameSettings.js';
import { floorHeightAt, groundHeightAt } from '../arena/layout.js';
import { impAttacks, takeHits, attackComing, reachAt, meleeSpot } from './gameRules.js';
import { IMPS } from '../imps/impSettings.js';
import { KIND, KINDS, kindOf } from '../enemies/enemyKinds.js';
import { isAngry } from '../enemies/bossAttacks.js';
import { EnemyEars } from '../enemies/enemySounds.js';
import { GameState } from './GameState.js';
import { HurtFlash } from './HurtFlash.js';
import { Waves } from './waveRules.js';
import { HEALTH_ORANGE_BELOW, HEALTH_RED_BELOW } from '../ui/hudRules.js';
import { firePuzzle } from '../puzzles/firePuzzle.js';
import { arenaExtras } from '../extras/extrasSpots.js';
import { iceSteps } from '../puzzles/iceStep.js';
import { deepFrost } from '../puzzles/deepFrost.js';
import { STAIRS } from '../puzzles/stairsSpot.js';
import { iceCore } from '../puzzles/iceCore.js';
import { damageNumbers, DMG } from '../imps/damageNumbers.js';

const BEST_KEY = 'arena.bestScore';
/** Waves are on unless a test asks for a fixed crowd (`?imps=N`) or none (`?waves=0`). */
const WAVES = WANTED === 0 && new URLSearchParams(location.search).get('waves') !== '0';
const BEST_WAVE_KEY = 'arena.bestWave';
const load = (key: string): number => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };

const _head = new Vector3();
/** Where the head counts as being for melee (`meleeSpot`). */
const _melee = new Float32Array(2);
const _look = new Vector3();

export class GameSystem extends createSystem({}) {
  /** The "Game" entity carrying `GameState` (read by the HUD and tests). */
  public state!: Entity;
  private flash!: HurtFlash;
  /** Health and the safe window, as `takeHits` wants them. */
  private you = { health: GAME.maxHealth as number, safe: 0 };
  private flashLeft = 0;
  private waves = new Waves(GAME);
  /** Phase 17: the first wave waits while the coach teaches the basics (set by CoachSystem). */
  public holdWaves = false;
  /** Games started since load (the coach starts afresh with each). */
  public games = 0;
  private imps: ImpSystem | undefined;
  private score = 0;
  private best = 0;
  private bestWave = 0;
  private kills0 = 0;
  /** Phase 12: each kind is worth its own points (`ImpPool.points`). */
  private points0 = 0;
  /** Phase 12 E3: ice walls smashed (a sound each). */
  /** Phase 12 E4: stalker landings on you so far. */
  /** Phase 14: altar claims seen at the last wave start (a claim since then moves puzzle 2). */
  private claims0 = 0;
  private landHits0 = 0;
  /** Phase 12 E5: bosses killed so far (health back for each). */
  private bossKills0 = 0;
  /** Ice 10× item 2: freezes and shatters seen so far (a sound and a buzz for each new one). */
  private freezes0 = 0;
  private shatters0 = 0;
  /** Phase 12 E6: the enemies' sounds (made once the pool exists). */
  private ears: EnemyEars | null = null;
  private hits0 = 0;
  private combos0 = 0;
  /** G5: the game's sounds (made in code). Public for tests. */
  public audio!: GameAudio;
  /** Phase 14: the aim, for the charging hum; time for its wobble. */
  private aim?: AimSystem;
  private humClock = 0;
  /** Gates take turns (from a random one each wave), so a wave comes from all sides. */
  private gateTurn = 0;
  private spawnOne = (kindName: string, health: number, speed: number): boolean => {
    if (!this.imps || !impField.pool || impField.pool.count >= impField.pool.max) return false;
    const kind = kindOf(kindName), k = KINDS[kind];
    return this.imps.spawnAtGate(this.gateTurn++, health * k.health, k.speed || speed, kind) >= 0;
  };

  init(): void {
    const root = new Object3D();
    root.name = 'Game';
    this.state = this.world.createTransformEntity(root);
    this.best = load(BEST_KEY);
    this.bestWave = load(BEST_WAVE_KEY);
    this.state.addComponent(GameState, { health: GAME.maxHealth, maxHealth: GAME.maxHealth, waves: WAVES, best: this.best, bestWave: this.bestWave });
    this.flash = new HurtFlash(this.camera);
    this.cleanupFuncs.push(() => this.flash.dispose());
    const warmFlash = () => this.flash.warm();
    this.renderer.xr.addEventListener('sessionstart', warmFlash);
    this.cleanupFuncs.push(() => this.renderer.xr.removeEventListener('sessionstart', warmFlash));
    this.audio = new GameAudio();
    this.cleanupFuncs.push(() => this.audio.dispose());
    // Phase 14 hold-to-charge: a rising chime for each step climbed.
    const aim = this.world.getSystem(AimSystem);
    this.aim = aim;
    if (aim) {
      aim.onChargeStep = (frac, top) => this.audio.play('chargeStep', top ? 1 : 0.6 + 0.3 * frac, 0.9 + 0.8 * frac);
      // An overcharged cast: a bright crack on top of the spell.
      aim.onOvercharge = () => this.audio.play('iceShatter', 1.4, 1.5);
      // A backfire: it bursts in your hand. Hurts like a hit (not in god mode).
      aim.onBackfire = (damage) => {
        this.audio.play('backfire');
        if (this.state.getValue(GameState, 'over')) return;
        if (!this.state.getValue(GameState, 'godMode')) this.you.health = Math.max(0, this.you.health - damage);
        this.flashLeft = GAME.hurtFlashTime;
      };
    }
    // The Quest starts audio suspended, and entering VR from the browser's
    // own button is no user gesture (lesson 7.3): try on every change of
    // view, and below on every trigger pull until it runs. Quiet while the
    // headset menu covers the game (lesson 7.8).
    this.cleanupFuncs.push(this.world.visibilityState.subscribe((v) => {
      if (v === VisibilityState.VisibleBlurred) this.audio.sleep();
      else this.audio.wake();
    }));
  }

  update(delta: number): void {
    const dt = Math.min(delta, 0.1);
    const s = this.state;
    if (!this.audio.running) {
      const pad = this.input.xr.gamepads.right;
      // Phase 16: in the browser, any cast press is a user gesture too.
      if (pad?.getButtonDown(InputComponent.Trigger) || browserPlay.trigger) this.audio.wake();
    }
    if (s.getValue(GameState, 'restart')) { s.setValue(GameState, 'restart', false); this.restart(); }
    this.chargeHum(dt);

    if (s.getValue(GameState, 'over')) {
      this.flash.set(0.55); // the view stays red while you're dead
      return;
    }

    const p = impField.pool;
    if (!p) return;
    this.imps ??= this.world.getSystem(ImpSystem);
    // Paused (headset off, menu): imps don't walk, so they don't hit either.
    const vis = this.world.visibilityState.peek();
    if (vis === VisibilityState.VisibleBlurred) return;

    // Score: every kill since the last frame (the pool counts each once).
    // Sounds for spell hits and kills: one per frame, louder for a crowd.
    if (p.hits !== this.hits0) {
      const n = p.hits - this.hits0;
      this.hits0 = p.hits;
      this.audio.play('impHit', 1 + 0.15 * Math.min(n - 1, 6), 0.9 + Math.random() * 0.2);
    }
    if (p.combos !== this.combos0) {
      this.combos0 = p.combos;
      this.audio.play('impHit', 1.8, 1.7); // the combo: a bright, louder crack
    }
    if (p.kills !== this.kills0) {
      const n = p.kills - this.kills0;
      this.audio.play('impPop', 1 + 0.15 * Math.min(n - 1, 6), 0.9 + Math.random() * 0.25);
      this.score += p.points - this.points0;
      this.kills0 = p.kills;
      this.points0 = p.points;
      s.setValue(GameState, 'score', this.score);
      // The shown best follows the score the moment it passes it; it is
      // saved (localStorage) only when the wave ends or you die.
      if (this.score > this.best) s.setValue(GameState, 'best', this.score);
    }
    // Waves: only in VR (nobody walks in while you put the headset on), or
    // once you chose to play in the browser (Phase 16).
    const wavesOn = !!s.getValue(GameState, 'waves');
    impField.waves = wavesOn;
    if (wavesOn && (vis !== VisibilityState.NonImmersive || browserPlay.active)) {
      const hold = this.holdWaves && this.waves.onBreak && this.waves.wave < GAME.startWave;
      const event = hold ? null : this.waves.step(dt, p.count, this.spawnOne);
      if (event === 'wave') {
        this.gateTurn = (Math.random() * 4) | 0;
        this.buzz(0.5, 120);
        this.audio.play('waveStart');
        // Phase 14: after a claim, the braziers light again, and puzzle 2's core
        // comes back on another pillar.
        // (Counted, not read from the altar: the fire may have relit already.)
        const claimed = firePuzzle.claims !== this.claims0;
        this.claims0 = firePuzzle.claims;
        firePuzzle.waveStarted();
        if (claimed) STAIRS.move(Math.random());
      } else if (event === 'cleared') {
        this.you.health = Math.min(GAME.maxHealth, this.you.health + GAME.breakHeal);
        this.saveBest();
        this.buzz(0.4, 60);
        this.audio.play('waveCleared');
        deepFrost.waveCleared(); // Phase 14: Deep Frost lasts until the end of the wave after its claim
        firePuzzle.waveCleared(); // Phase 14: an open altar is now yours to claim
      }
      s.setValue(GameState, 'wave', this.waves.wave);
      s.setValue(GameState, 'onBreak', this.waves.onBreak);
      s.setValue(GameState, 'breakLeft', hold ? 0 : this.waves.breakLeft); // 0: no countdown while it waits
      s.setValue(GameState, 'left', this.waves.queue.length + p.count);
    }

    this.camera.getWorldPosition(_head);
    meleeSpot(_head.x, _head.z, IMPS.wallRadius + GAME.wallReach, _melee);
    let hits = impAttacks(p, dt, _melee[0], _melee[1], this.reach(), GAME.impAttackEvery, GAME.dodge);
    // Phase 12 E4/E5: a stalker landing on you, or a boss attack, counts as a hit too.
    if (p.landHits !== this.landHits0) {
      hits += p.landHits - this.landHits0;
      this.landHits0 = p.landHits;
      if (p.landDamage > p.hitDamage) p.hitDamage = p.landDamage;
    }
    p.landDamage = 0;
    // Phase 12 E5: the boss on the wrist panel; health back when it dies.
    let boss = -1, angry = false;
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i] || p.dying[i] > 0 || p.kind[i] !== KIND.boss) continue;
      boss = Math.max(0, p.hp[i] / (p.maxHp[i] || 1));
      angry = isAngry(p, i);
      break;
    }
    s.setValue(GameState, 'boss', boss);
    s.setValue(GameState, 'bossAngry', angry);
    // Phase 12 E6: steps, swings, leaps, the boss's attacks, ice breaking.
    if (!this.ears) { this.ears = new EnemyEars(p.max); this.ears.reset(p, impField.walls, impField.bolts); }
    const heard = this.ears.listen(p, _head.x, _head.z, impField.walls, impField.bolts);
    for (let k = 0; k < heard; k++) { const o = this.ears.out[k]; this.audio.play(o.name as SoundName, o.loud, o.pitch); }
    // Ice 10× item 2: hear and feel your ice freeze (one sound a frame however many) and shatter.
    if (p.shatters !== this.shatters0) {
      this.shatters0 = p.shatters;
      this.audio.play('iceShatter', 1, 0.9 + 0.2 * Math.random());
      this.buzz(0.6, 70);
    }
    if (p.freezes !== this.freezes0) {
      this.freezes0 = p.freezes;
      this.audio.play('iceFreeze', 1, 0.9 + 0.2 * Math.random());
      this.buzz(0.3, 40);
    }
    if (p.bossKills !== this.bossKills0) {
      this.bossKills0 = p.bossKills;
      this.you.health = Math.min(GAME.maxHealth, this.you.health + GAME.bossHeal);
      this.buzz(0.8, 250); // its death sound comes from the ears above
    }
    // The dash's dodge window (owner 2026-12-18): an attack that lands inside it misses.
    // (Only a hit that would hurt: not one inside the safe time after the last hit.)
    if (hits > 0 && dash.dodging && this.you.safe - dt <= 0) {
      hits = 0;
      this.you.safe = DASH.dodgeSafe;
      if (dash.dodged()) this.showDodge();
    }
    const god = s.getValue(GameState, 'godMode');
    const before = this.you.health;
    if (takeHits(this.you, hits, dt, GAME, p.hitDamage)) {
      // Phase 18: a red number in front of your eyes shows what it took.
      // Along where you are looking, up or down too (Quest 2026-12-17: placed
      // level, it was 52 degrees out of view for a head tilted 38 degrees up).
      this.camera.getWorldDirection(_look);
      damageNumbers.hurt(_head.x + _look.x * DMG.hurtAhead, _head.y + _look.y * DMG.hurtAhead - DMG.hurtBelow, _head.z + _look.z * DMG.hurtAhead,
        before - this.you.health);
      if (god) this.you.health = before;
      s.setValue(GameState, 'hitsTaken', (s.getValue(GameState, 'hitsTaken') ?? 0) + 1);
      this.flashLeft = GAME.hurtFlashTime;
      this.buzz(0.7, 80);
      this.audio.play('youHurt', 1, 0.95 + Math.random() * 0.1);
    }
    s.setValue(GameState, 'health', this.you.health);
    this.flashLeft = Math.max(0, this.flashLeft - dt);
    // Phase 13 S10 (after Subspace Hunter): low health keeps a red edge on
    // the view, stronger in the red step; a hit flashes over it.
    const frac = this.you.health / GAME.maxHealth;
    const low = frac < HEALTH_RED_BELOW ? GAME.lowHealthRed : frac < HEALTH_ORANGE_BELOW ? GAME.lowHealthOrange : 0;
    this.flash.set(Math.max(low, GAME.hurtFlashStrength * (this.flashLeft / GAME.hurtFlashTime)));

    if (this.you.health <= 0) this.gameOver();
  }

  /**
   * Phase 14 idea 6: a hum while charging, rising through each step, a jump
   * up at each new step, steady with a shimmer at full charge, and a fast
   * warble in the overcharge window. Silent when not charging.
   */
  private chargeHum(dt: number): void {
    const aim = this.aim;
    if (!aim || aim.chargeTier < 0 || aim.chargeOpen < 2) { this.audio.setHum(0, 1); return; }
    this.humClock += dt;
    // From 0.75 at the first level to 1.35 at the top, a little more as each level fills.
    const frac = aim.chargeOpen > 1 ? aim.chargeTier / (aim.chargeOpen - 1) : 1;
    const full = aim.chargeTier === aim.chargeOpen - 1;
    let pitch = (0.75 + 0.6 * frac) * (1 + (full ? 0 : 0.06 * aim.chargeProgress));
    let level = 0.7 + 0.3 * aim.chargeProgress;
    if (full) level = 1 + 0.15 * Math.sin(this.humClock * 12);
    if (aim.overcharge === 1) { pitch *= 1 + 0.05 * Math.sin(this.humClock * 45); level = 1.4; }
    this.audio.setHum(level, pitch);
  }

  private gameOver(): void {
    const s = this.state;
    s.setValue(GameState, 'over', true);
    s.setValue(GameState, 'deaths', (s.getValue(GameState, 'deaths') ?? 0) + 1);
    this.saveBest();
    this.saveBestWave();
    impField.frozen = true;
    this.world.getSystem(AimSystem)?.setDisabled(true);
    this.buzz(1, 400);
    this.audio.play('gameOver');
  }

  /** A fresh game (also called by the title screen, Phase 13). */
  restart(): void {
    const s = this.state;
    this.games++;
    // A run left from the pause menu still counts for your best (review
    // 2026-12-12: it was only saved on a cleared wave or a death).
    if (!s.getValue(GameState, 'over')) { this.saveBest(); this.saveBestWave(); }
    // Spells from the last game stop (they kept hitting the new wave's imps).
    this.world.getSystem(CastSystem)?.clearAll();
    this.world.getSystem(ShardSystem)?.clear();
    this.you.health = GAME.maxHealth;
    this.you.safe = 0;
    this.flashLeft = 0;
    this.flash.set(0);
    impField.pool?.clear();
    impField.frozen = false;
    // Phase 14: a new game lights the braziers, seals the altar (an open one
    // is lost) and starts ice back at level 1.
    firePuzzle.reset();
    this.claims0 = firePuzzle.claims;
    for (const s of iceSteps) s.reset(); // Phase 14 puzzle 2: the steps go back under the floor
    iceCore.reset(); // ...and the ice core back on the broken pillar
    deepFrost.reset(); // ...and no Deep Frost
    arenaExtras.reset(); // Phase 18: crystals grown, runes asleep
    damageNumbers.reset();
    STAIRS.move(Math.random()); // ...and puzzle 2 on another pillar
    this.world.getSystem(AimSystem)?.resetEarned();
    this.waves.reset();
    this.score = 0;
    this.kills0 = impField.pool?.kills ?? 0;
    this.landHits0 = impField.pool?.landHits ?? 0;
    this.bossKills0 = impField.pool?.bossKills ?? 0;
    this.freezes0 = impField.pool?.freezes ?? 0;
    this.shatters0 = impField.pool?.shatters ?? 0;
    impField.bolts.clear();
    if (impField.pool) this.ears?.reset(impField.pool, impField.walls, impField.bolts);
    this.points0 = impField.pool?.points ?? 0;
    this.hits0 = impField.pool?.hits ?? 0;
    this.combos0 = impField.pool?.combos ?? 0;
    s.setValue(GameState, 'score', 0);
    s.setValue(GameState, 'wave', 0);
    s.setValue(GameState, 'onBreak', true);
    // Spells back on, but only once the restart pull has been let go.
    this.world.getSystem(AimSystem)?.setDisabled(false);
    s.setValue(GameState, 'over', false);
    s.setValue(GameState, 'health', this.you.health);
  }

  private saveBest(): void {
    if (this.score <= this.best) return;
    this.best = this.score;
    this.state.setValue(GameState, 'best', this.best);
    try { localStorage.setItem(BEST_KEY, String(this.best)); } catch { /* private mode: best lasts this visit */ }
  }

  /** Phase 13 S9: the highest wave reached, for the game-over panel's bar. */
  private saveBestWave(): void {
    const wave = this.waves.wave;
    if (wave <= this.bestWave) return;
    this.bestWave = wave;
    this.state.setValue(GameState, 'bestWave', wave);
    try { localStorage.setItem(BEST_WAVE_KEY, String(wave)); } catch { /* private mode */ }
  }

  /**
   * The dash just started: if an attack was about to land on you, that is a
   * dodge (the dash is given back, the next ice is stronger). Most dodges are
   * this one: a 4 m dash is out of reach before the blow falls, so the dodge
   * window alone hardly ever saw a hit (found in a browser fight, 2026-12-18).
   */
  dashStarted(): void {
    const p = impField.pool;
    if (!p) return;
    this.camera.getWorldPosition(_head);
    meleeSpot(_head.x, _head.z, IMPS.wallRadius + GAME.wallReach, _melee);
    if (attackComing(p, _melee[0], _melee[1], this.reach(), DASH.dodge, GAME.dodge, LEAP) && dash.dodged()) this.showDodge();
  }

  /** Melee reach against you where `_head` is: longer when you stand on high ground. */
  private reach(): number {
    return reachAt(groundHeightAt(_head.x, _head.z) - floorHeightAt(_head.x, _head.z), GAME);
  }

  /** DODGE! in front of your eyes, a bright chime, a doubled buzz (lesson 6.11). */
  private showDodge(): void {
    this.camera.getWorldPosition(_head);
    this.camera.getWorldDirection(_look);
    damageNumbers.dodged(_head.x + _look.x * DMG.hurtAhead, _head.y + _look.y * DMG.hurtAhead - DMG.hurtBelow * 0.5, _head.z + _look.z * DMG.hurtAhead);
    this.audio.play('uiConfirm', 1.2, 1.5);
    this.buzz(0.9, 90);
    setTimeout(() => this.buzz(0.9, 90), 140);
  }

  private buzz(strength: number, ms: number): void {
    for (const side of ['left', 'right'] as const) {
      const actuator = this.input.xr.gamepads[side]?.gamepad?.hapticActuators?.[0] as
        { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
      actuator?.pulse?.(strength, ms).catch(() => {});
    }
  }
}
