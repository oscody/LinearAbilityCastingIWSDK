/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { FrameUniformSystem } from './core/FrameUniformSystem.js';
import { PanelSystem } from './panel.js';
import { StageSystem } from './world/StageSystem.js';
import { CastSystem } from './abilities/CastSystem.js';
import { AimSystem } from './aim/AimSystem.js';
import { ShardSystem } from './shards/ShardSystem.js';
import { PerfSystem } from './core/PerfSystem.js';
import { CrystalBench } from './debug/CrystalBench.js';
import { ImpSystem } from './imps/ImpSystem.js';
import { GameSystem } from './game/GameSystem.js';
import { GameHudSystem } from './game/GameHud.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  // Shared VFX uniforms and the scaled simulation clock. Runs before anything
  // that samples them.
  world.registerSystem(FrameUniformSystem, { priority: -10 });
  world.registerSystem(StageSystem);
  world.registerSystem(CastSystem);
  // Phase 4 targeting: right controller (or mouse) -> floor aim.
  // Phase 5: the ice spell's Shard form (levels 0-3). Before AimSystem, which fires it.
  world.registerSystem(ShardSystem);
  world.registerSystem(AimSystem);
  // Phase 10: imps walk in through the gates. Spells hurt them (they read ImpSystem).
  world.registerSystem(ImpSystem);
  // Phase 11: imps hit you, your health, game over and restart. After ImpSystem.
  world.registerSystem(GameSystem);
  world.registerSystem(GameHudSystem);
  // DEBUG BRANCH ONLY (Phase_3_IceCrystalDebug).
  world.registerSystem(CrystalBench, { priority: 50 });

  // Last, so its renderer.info read reflects a full frame of work.
  world.registerSystem(PerfSystem, { priority: 100 });
  world.registerSystem(PanelSystem);
});
