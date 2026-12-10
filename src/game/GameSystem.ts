/**
 * Phase 11 (devlog/Phase_11_Game/Plan.md): the game around the imps.
 * G2: imps standing next to you keep hitting you until you die; game over
 * freezes them and switches spells off; a trigger pull starts again.
 */
import { createSystem, type Entity, InputComponent, Object3D, Vector3, VisibilityState } from '@iwsdk/core';
import { AimSystem } from '../aim/AimSystem.js';
import { impField } from '../imps/impField.js';
import { GAME } from './gameSettings.js';
import { impAttacks, takeHits } from './gameRules.js';
import { GameState } from './GameState.js';
import { HurtFlash } from './HurtFlash.js';

const _head = new Vector3();

export class GameSystem extends createSystem({}) {
  private state!: Entity;
  private flash!: HurtFlash;
  /** Health and the safe window, as `takeHits` wants them. */
  private you = { health: GAME.maxHealth, safe: 0 };
  private flashLeft = 0;
  private overFor = 0;

  init(): void {
    const root = new Object3D();
    root.name = 'Game';
    this.state = this.world.createTransformEntity(root);
    this.state.addComponent(GameState, { health: GAME.maxHealth, maxHealth: GAME.maxHealth });
    this.flash = new HurtFlash(this.camera);
    this.cleanupFuncs.push(() => this.flash.dispose());
  }

  update(delta: number): void {
    const dt = Math.min(delta, 0.1);
    const s = this.state;
    if (s.getValue(GameState, 'restart')) { s.setValue(GameState, 'restart', false); this.restart(); }

    if (s.getValue(GameState, 'over')) {
      this.overFor += dt;
      const pad = this.input.xr.gamepads.right;
      const pulled = pad && pad.getButtonValue(InputComponent.Trigger) > 0.5;
      if (this.overFor > GAME.restartDelay && pulled) this.restart();
      this.flash.set(0.55); // the view stays red while you're dead
      return;
    }

    const p = impField.pool;
    if (!p) return;
    // Paused (headset off, menu): imps don't walk, so they don't hit either.
    if (this.world.visibilityState.peek() === VisibilityState.VisibleBlurred) return;
    this.camera.getWorldPosition(_head);
    const hits = impAttacks(p, dt, _head.x, _head.z, GAME.impReach, GAME.impAttackEvery);
    const god = s.getValue(GameState, 'godMode');
    const before = this.you.health;
    if (takeHits(this.you, hits, dt, GAME)) {
      if (god) this.you.health = before;
      s.setValue(GameState, 'hitsTaken', (s.getValue(GameState, 'hitsTaken') ?? 0) + 1);
      this.flashLeft = GAME.hurtFlashTime;
      this.buzz(0.7, 80);
    }
    s.setValue(GameState, 'health', this.you.health);
    this.flashLeft = Math.max(0, this.flashLeft - dt);
    this.flash.set(GAME.hurtFlashStrength * (this.flashLeft / GAME.hurtFlashTime));

    if (this.you.health <= 0) this.gameOver();
  }

  private gameOver(): void {
    const s = this.state;
    s.setValue(GameState, 'over', true);
    s.setValue(GameState, 'deaths', (s.getValue(GameState, 'deaths') ?? 0) + 1);
    this.overFor = 0;
    impField.frozen = true;
    this.world.getSystem(AimSystem)?.setDisabled(true);
    this.buzz(1, 400);
  }

  private restart(): void {
    const s = this.state;
    this.you.health = GAME.maxHealth;
    this.you.safe = 0;
    this.flashLeft = 0;
    this.flash.set(0);
    impField.pool?.clear();
    impField.frozen = false;
    // Spells back on, but only once the restart pull has been let go.
    this.world.getSystem(AimSystem)?.setDisabled(false);
    s.setValue(GameState, 'over', false);
    s.setValue(GameState, 'health', this.you.health);
  }

  private buzz(strength: number, ms: number): void {
    for (const side of ['left', 'right'] as const) {
      const actuator = this.input.xr.gamepads[side]?.gamepad?.hapticActuators?.[0] as
        { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
      actuator?.pulse?.(strength, ms).catch(() => {});
    }
  }
}
