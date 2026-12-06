/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BoxGeometry, Group, Mesh } from '@iwsdk/core';
import { floorMaterial } from '../arena/palette.js';

/** Walkable span in meters. */
const BOARD_SIZE = 8;
/** Slab thickness; enough to read as a board from a grazing angle. */
const BOARD_THICKNESS = 0.08;

/**
 * The old 8 m stage board (replaced by the Phase 7 arena). It shares the arena's
 * `floorMaterial`, which `StageSystem` keeps synced to `settings.environment`.
 */
const board = new Group();
board.name = 'Ground board';

const slab = new Mesh(
  new BoxGeometry(BOARD_SIZE, BOARD_THICKNESS, BOARD_SIZE),
  floorMaterial,
);
// The walking surface sits at the prototype's local y=0, so a scene node's
// y position is the height a player stands at.
slab.position.y = -BOARD_THICKNESS / 2;
slab.receiveShadow = true;
board.add(slab);

export default board;
