/**
 * The arena's shared materials. Three visible materials means at most three
 * draw calls for the whole arena once `Batch` has merged it.
 *
 * Everything is dark and low in saturation, so the spells stay the brightest
 * thing on screen (VR_BEST_PRACTICES 2.2). The floor keeps the stage's floor
 * colour from `settings.environment`, and `StageSystem` re-syncs it live.
 */

import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from '@iwsdk/core';
import { settings } from '../config/settings.js';
import { ARENA_SEED } from './layout.js';
import { paintFloorTexture, type PaintedTexture } from './textures.js';

/** A painted texture as a tiling, mipmapped sRGB `DataTexture`. */
function paintedTexture(t: PaintedTexture, name: string): DataTexture {
  const tex = new DataTexture(t.data, t.size, t.size, RGBAFormat, UnsignedByteType);
  tex.name = name;
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Phase 8: the flagstones, painted by code from the arena seed. */
export const floorTexture = paintedTexture(paintFloorTexture(ARENA_SEED), 'arena-floor');

/**
 * The fighting floor. Exported so `StageSystem` can keep it synced to
 * `settings.environment` (settings are sampled live, not captured). Shared by
 * every placement, so mutating it is intended.
 */
export const floorMaterial = new MeshStandardMaterial({
  map: floorTexture,
  vertexColors: true,
  color: settings.environment.paintedFloorTint,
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
