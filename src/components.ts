/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { defineComponents } from '@iwsdk/core';
import { AimState } from './aim/AimState.js';
import { ImpState } from './imps/ImpState.js';
import { GameState } from './game/GameState.js';

export default defineComponents([AimState, ImpState, GameState]);
