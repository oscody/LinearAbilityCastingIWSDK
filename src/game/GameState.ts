/**
 * Phase 11: the game as ECS data, so tests and tools can read and set it
 * (`ecs query` / `ecs set`, VR_BEST_PRACTICES 4.9). Written by `GameSystem`.
 * System-free on purpose: the editor imports it.
 */
import { createComponent, Types } from '@iwsdk/core';

export const GameState = createComponent('GameState', {
  health: { type: Types.Float32, default: 100, help: 'Your health now' },
  maxHealth: { type: Types.Float32, default: 100, help: 'Your full health' },
  over: { type: Types.Boolean, default: false, help: 'Game over: imps frozen, spells off, trigger restarts' },
  hitsTaken: { type: Types.Int32, default: 0, help: 'Imp hits that hurt you since load' },
  deaths: { type: Types.Int32, default: 0, help: 'Times you died since load' },
  restart: { type: Types.Boolean, default: false, help: 'Test hook: set true to restart now' },
  godMode: { type: Types.Boolean, default: false, help: 'Test hook: imps still hit, but your health never drops' },
});
