/**
 * Phase 11: the game as ECS data, so tests and tools can read and set it
 * (`ecs query` / `ecs set`, VR_BEST_PRACTICES 4.9). Written by `GameSystem`.
 * System-free on purpose: the editor imports it.
 */
import { createComponent, Types } from '@iwsdk/core';

export const GameState = createComponent('GameState', {
  health: { type: Types.Float32, default: 100, help: 'Your health now' },
  maxHealth: { type: Types.Float32, default: 100, help: 'Your full health' },
  over: { type: Types.Boolean, default: false, help: 'Game over: imps frozen, spells off; Play again or Title screen on the panel' },
  hitsTaken: { type: Types.Int32, default: 0, help: 'Imp hits that hurt you since load' },
  deaths: { type: Types.Int32, default: 0, help: 'Times you died since load' },
  waves: { type: Types.Boolean, default: true, help: 'Waves decide who walks in (off with ?imps=N or ?waves=0, or set false for tests)' },
  wave: { type: Types.Int32, default: 0, help: 'Wave number now (0 = before the first)' },
  onBreak: { type: Types.Boolean, default: true, help: 'Between waves (or before the first)' },
  breakLeft: { type: Types.Float32, default: 0, help: 'Seconds of break left before the next wave' },
  left: { type: Types.Int32, default: 0, help: 'Imps of this wave still to walk in or alive' },
  score: { type: Types.Int32, default: 0, help: 'Points this game (10 a kill)' },
  best: { type: Types.Int32, default: 0, help: 'Best score on this device' },
  bestWave: { type: Types.Int32, default: 0, help: 'Phase 13 S9: highest wave reached on this device (saved when you die)' },
  boss: { type: Types.Float32, default: -1, help: 'Phase 12 E5: the boss\'s health, 0..1 of full (-1 = no boss)' },
  bossAngry: { type: Types.Boolean, default: false, help: 'Phase 12 E5: the boss is below half health' },
  restart: { type: Types.Boolean, default: false, help: 'Test hook: set true to restart now' },
  godMode: { type: Types.Boolean, default: false, help: 'Test hook: imps still hit, but your health never drops' },
});
