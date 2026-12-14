/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AssetType, defineAssets } from '@iwsdk/core';
import arena from './scene-assets/arena.scene-asset.js';
import arenaCollider from './scene-assets/arena-collider.scene-asset.js';
import groundBoard from './scene-assets/ground-board.scene-asset.js';

const publicAssetUrl = (filePath: string): string =>
  `${import.meta.env.BASE_URL}${filePath.replace(/^\/+/u, '')}`;

export default defineAssets({
  /** Phase 7 graybox arena (visible, merged) and its invisible walk collider. */
  arena,
  'arena-collider': arenaCollider,
  /**
   * The old 8 m board. No longer placed in the scene; kept registered so the
   * Quest board-vs-arena comparison (Phase 7 plan, step 6) is a scene swap.
   */
  'ground-board': groundBoard,

  /**
   * Stage IBL. Referenced by the level root's `IBLTexture` by *asset id* —
   * `CacheManager.resolveUrl` maps the id to this url, so the component and any
   * runtime `loadHDRTextureById` share one decode.
   */
  'stage-hdr': {
    url: publicAssetUrl('hdri/spruit_sunrise.hdr'),
    type: AssetType.HDRTexture,
    name: 'Stage HDR (Spruit Sunrise)',
  },

  /**
   * ambientCG Rock030 (CC0). Registered so the floor can switch to sampled
   * stone, but `settings.environment.floorTexture` ships `false` — the stage's
   * default floor is the procedural dark stone, so these stay lazy until the
   * Ground shader patch is ported.
   */
  'floor-color': {
    url: publicAssetUrl('textures/cathedral/color.jpg'),
    type: AssetType.Texture,
    name: 'Floor Colour',
    priority: 'lazy',
  },
  'floor-normal': {
    url: publicAssetUrl('textures/cathedral/normal.jpg'),
    type: AssetType.Texture,
    name: 'Floor Normal',
    priority: 'lazy',
  },
  'floor-roughness': {
    url: publicAssetUrl('textures/cathedral/roughness.jpg'),
    type: AssetType.Texture,
    name: 'Floor Roughness',
    priority: 'lazy',
  },
  'floor-ao': {
    url: publicAssetUrl('textures/cathedral/ao.jpg'),
    type: AssetType.Texture,
    name: 'Floor AO',
    priority: 'lazy',
  },

  /** Phase 11 G4: the wrist display and the game-over panel (made in code, not placed). */
  'game-hud': {
    url: publicAssetUrl('ui/game-hud.uikitml'),
    type: AssetType.UIKitML,
    name: 'Game HUD (wrist)',
  },
  /** Phase 13 S2: the title screen in VR (made in code, not placed). */
  'title-panel': {
    url: publicAssetUrl('ui/title.uikitml'),
    type: AssetType.UIKitML,
    name: 'Title Panel',
  },
  /** Phase 13 S6: the Menu button below the left hand (made in code). */
  'menu-button': {
    url: publicAssetUrl('ui/menu-button.uikitml'),
    type: AssetType.UIKitML,
    name: 'Menu Button',
  },
  /** Phase 13 S7: the spell dial (A) and the spell label above the right hand (made in code). */
  'spell-dial': {
    url: publicAssetUrl('ui/spell-dial.uikitml'),
    type: AssetType.UIKitML,
    name: 'Spell Dial',
  },
  'spell-label': {
    url: publicAssetUrl('ui/spell-label.uikitml'),
    type: AssetType.UIKitML,
    name: 'Spell Label',
  },
  'game-over': {
    url: publicAssetUrl('ui/game-over.uikitml'),
    type: AssetType.UIKitML,
    name: 'Game Over Panel',
  },
});
