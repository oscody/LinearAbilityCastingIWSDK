/**
 * The arena's shared materials. Three visible materials means at most three
 * draw calls for the whole arena once `Batch` has merged it.
 *
 * Everything is dark and low in saturation, so the spells stay the brightest
 * thing on screen (VR_BEST_PRACTICES 2.2). The floor keeps the stage's floor
 * colour from `settings.environment`, and `StageSystem` re-syncs it live.
 */

import { MeshBasicMaterial, MeshStandardMaterial } from '@iwsdk/core';
import { settings } from '../config/settings.js';

/**
 * The fighting floor. Exported so `StageSystem` can keep it synced to
 * `settings.environment` (settings are sampled live, not captured). Shared by
 * every placement, so mutating it is intended.
 */
export const floorMaterial = new MeshStandardMaterial({
  color: settings.environment.floorColor,
  roughness: settings.environment.floorRoughness,
  metalness: 0,
  dithering: true,
});

/** Pillars, gateposts, rubble and the platform: cool grey stone. */
export const stoneMaterial = new MeshStandardMaterial({
  color: '#2a2f36',
  roughness: 0.95,
  metalness: 0,
  flatShading: true,
});

/** Cliffs and the ground beyond the fight: darker still, so the edge recedes. */
export const darkMaterial = new MeshStandardMaterial({
  color: '#15191e',
  roughness: 1,
  metalness: 0,
  flatShading: true,
});

/** The invisible collider. Never drawn: the material and the mesh are both hidden. */
export const colliderMaterial = new MeshBasicMaterial({ color: '#ff00ff', visible: false });
