/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { FrameUniformSystem } from './core/FrameUniformSystem.js';
import { StageSystem } from './world/StageSystem.js';
import { SkySystem } from './world/SkySystem.js';
import { BrowserPlaySystem } from './browser/BrowserPlaySystem.js';
import { StandingJumpFix } from './core/StandingJumpFix.js';
import { CastSystem } from './abilities/CastSystem.js';
import { AimSystem } from './aim/AimSystem.js';
import { ShardSystem } from './shards/ShardSystem.js';
import { PerfSystem } from './core/PerfSystem.js';
import { CrystalBench } from './debug/CrystalBench.js';
import { ImpSystem } from './imps/ImpSystem.js';
import { GameSystem } from './game/GameSystem.js';
import { IceStepSystem } from './puzzles/IceStepSystem.js';
import { IceCoreSystem } from './puzzles/IceCoreSystem.js';
import { AltarSystem } from './puzzles/AltarSystem.js';
import { ArenaExtrasSystem } from './extras/ArenaExtrasSystem.js';
import { GameHudSystem } from './game/GameHud.js';
import { TitleSystem } from './ui/TitleSystem.js';
import { PanelKitSystem } from './ui/PanelKitSystem.js';
import { SpellDialSystem } from './ui/SpellDialSystem.js';
import { CoachSystem } from './ui/CoachSystem.js';
import { DashSystem } from './player/DashSystem.js';
import { HeadHudSystem } from './ui/HeadHudSystem.js';
import { LoadingDriftSystem, loadingFailed, loadingReady, loadingStep } from './ui/loadingScreen.js';
import { DEBUG_LOG } from './debug/DebugFlags.js';
import { PlayLogSystem } from './debug/PlayLogSystem.js';

// Phase 13 S1: every game file has arrived and run by now.
loadingStep(50, 'Raising the courtyard…', 'code');
/** Longest the Enter VR button waits for the VR menu (ms). */
const MENU_WAIT_MS = 30000;

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  loadingStep(75, 'Waking the imps…', 'world');
  // Shared VFX uniforms and the scaled simulation clock. Runs before anything
  // that samples them.
  world.registerSystem(FrameUniformSystem, { priority: -10 });
  world.registerSystem(StageSystem);
  world.registerSystem(SkySystem);
  // Phase 16: play without a headset (mouse and keys, or touch).
  world.registerSystem(BrowserPlaySystem);
  // Phase 16: IWSDK 0.5.3 drops a jump from standing still (see the file).
  world.registerSystem(StandingJumpFix);
  world.registerSystem(CastSystem);
  // Phase 4 targeting: right controller (or mouse) -> floor aim.
  // Phase 5: the ice spell's Shard form (levels 0-4; 4 is a fan of five). Before AimSystem, which fires it.
  world.registerSystem(ShardSystem);
  world.registerSystem(AimSystem);
  // Phase 10: imps walk in through the gates. Spells hurt them (they read ImpSystem).
  world.registerSystem(ImpSystem);
  // Phase 11: imps hit you, your health, game over and restart. After ImpSystem.
  world.registerSystem(GameSystem);
  world.registerSystem(AltarSystem); // Phase 14 puzzle 1: freeze the braziers, claim at the altar
  world.registerSystem(IceStepSystem); // Phase 14 puzzle 2: an ice step at the broken pillar's foot
  world.registerSystem(IceCoreSystem); // Phase 14 puzzle 2: take the ice core off the pillar to the altar
  world.registerSystem(ArenaExtrasSystem); // Phase 18: mana crystals on the outer pillars, rune tiles in the gate lanes
  // Phase 13 S4: panel pop, button feel, only visible panels updated. Before the panels' systems.
  world.registerSystem(PanelKitSystem);
  world.registerSystem(GameHudSystem);
  // DEBUG BRANCH ONLY (Phase_3_IceCrystalDebug).
  world.registerSystem(CrystalBench, { priority: 50 });

  // Last, so its renderer.info read reflects a full frame of work.
  world.registerSystem(PerfSystem, { priority: 100 });
  // Phase 13: the title screen in VR (replaces the IWSDK sample panel). After the game.
  world.registerSystem(TitleSystem);
  // Phase 13 S7: the spell dial (A) and the spell label above the right hand.
  world.registerSystem(SpellDialSystem);
  world.registerSystem(HeadHudSystem);
  world.registerSystem(DashSystem); // the dash: left stick click, Shift, or the Dash button
  world.registerSystem(CoachSystem); // Phase 17: first-game lessons and hints
  world.registerSystem(LoadingDriftSystem);
  // Phase 21: the play log, only with ?debug=log (reads the game, changes nothing).
  if (DEBUG_LOG) world.registerSystem(PlayLogSystem, { priority: 99 });
  loadingStep(90, 'Lighting the braziers…', 'systems');
  // Ready once a few frames have drawn (the first ones build the art) and the
  // VR menu is built: its fonts come from the web, and entering VR before
  // that left you in an empty courtyard (Quest, nothing cached: Enter VR at
  // 8.2 s, the menu at 23.4 s). MENU_WAIT_MS is a backstop if a font never comes.
  const title = world.getSystem(TitleSystem);
  const t0 = performance.now();
  let frames = 0, said = false;
  const tick = () => {
    const menu = !title || title.built || performance.now() - t0 > MENU_WAIT_MS;
    if (++frames < 4 || !menu) {
      if (frames >= 4 && !said) { said = true; loadingStep(95, 'Writing the menu…', 'menu-wait'); }
      requestAnimationFrame(tick);
      return;
    }
    loadingStep(100, 'Ready', 'frames');
    loadingReady(world);
  };
  requestAnimationFrame(tick);
}).catch((err) => {
  loadingFailed(err);
  throw err;
});
