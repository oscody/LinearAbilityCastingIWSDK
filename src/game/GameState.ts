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
  fireFrozen: { type: Types.Int32, default: 0, help: 'Phase 14 puzzle 1: braziers frozen now (all four opens the altar)' },
  freezeAll: { type: Types.Boolean, default: false, help: 'Test hook: set true to freeze every brazier now' },
  altarReady: { type: Types.Boolean, default: false, help: 'Test hook: set true to act as if the wave was cleared (an open altar becomes ready)' },
  stepUp: { type: Types.Boolean, default: false, help: 'Test hook: set true to raise the ice step as if an ice line crossed its mark' },
  stepStand: { type: Types.Boolean, default: false, help: 'Test hook: set true to put the player on top of the ice step (raise it first)' },
  step: { type: Types.String, default: 'down', help: 'Read only: the ice step (down, rising, up, sinking)' },
  coreStand: { type: Types.Boolean, default: false, help: 'Test hook: set true to stand the player on the broken pillar top, by the ice core' },
  iceEarned: { type: Types.Int8, default: 0, help: 'Test hook: set 1-10 to make that ice level earned (and selected) now; reads back 0' },
  coreTake: { type: Types.Boolean, default: false, help: 'Test hook: set true to put the ice core (puzzle 2) in your right hand' },
  core: { type: Types.String, default: 'pillar', help: 'Read only: puzzle 2\'s ice core (pillar, carried, placed)' },
  deepFrost: { type: Types.Boolean, default: false, help: 'Read only: Deep Frost is on (both puzzles in one wave): ice does 1.5x damage and freezes 2x as long until the next wave is cleared' },
  altar: { type: Types.String, default: 'sealed', help: 'Phase 14: the ice altar: sealed (fire), empty (fires out with pillar ice: bring the ice core), open (wait for the wave to end), ready (touch to claim), spent' },
});
