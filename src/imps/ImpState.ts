/**
 * Phase 10: the imps as ECS data, so tests and tools can read and steer them
 * with `ecs query` / `ecs set` (VR_BEST_PRACTICES 4.9). On the "Imps" root
 * entity; written by `ImpSystem`. System-free on purpose: the editor imports it.
 */
import { createComponent, Types } from '@iwsdk/core';

export const ImpState = createComponent('ImpState', {
  wanted: { type: Types.Int32, default: 0, help: 'Test hook: keep this many imps on the field (also ?imps=N)' },
  alive: { type: Types.Int32, default: 0, help: 'Imps alive now' },
  spawned: { type: Types.Int32, default: 0, help: 'Imps that have appeared since load' },
  killed: { type: Types.Int32, default: 0, help: 'Imps killed since load' },
  nearest: { type: Types.Float32, default: 0, help: 'Distance from the player to the closest imp on the floor, metres (0 = none)' },
  blocked: { type: Types.Int32, default: 0, help: 'Phase 11: frames your stick was stopped by an imp since load' },
});
