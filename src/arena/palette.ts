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
import { paintFloorTexture, paintStoneTexture, type PaintedTexture } from './textures.js';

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

/** Phase 8: the flagstones and the wall stone, painted by code from the arena seed. */
export const floorTexture = paintedTexture(paintFloorTexture(ARENA_SEED), 'arena-floor');
export const stoneTexture = paintedTexture(paintStoneTexture(ARENA_SEED + 1), 'arena-stone');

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

/**
 * Pillars, gateposts, rubble, walls and the platform: painted stone courses,
 * with the fake contact shadow in the vertex colours.
 */
export const stoneMaterial = new MeshStandardMaterial({
  map: stoneTexture,
  vertexColors: true,
  color: '#ffffff',
  roughness: 0.95,
  metalness: 0,
  flatShading: true,
});

/** Cliffs and the ground beyond the fight: darker still, so the edge recedes. */
export const darkMaterial = new MeshStandardMaterial({
  color: '#15191e',
  vertexColors: true,
  roughness: 1,
  metalness: 0,
  flatShading: true,
});

/**
 * Everything that glows a flat colour: rune bands, the ring round the platform,
 * the gate marks, the braziers' coals. Unlit, colour per vertex, one draw call.
 */
export const glowMaterial = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

/** Glow colours (linear RGB, multiplied into `glowMaterial`). */
export const GLOW = {
  rune: [0.25, 0.75, 1.0],
  ring: [0.025, 0.09, 0.13],
  coals: [1.0, 0.42, 0.1],
} as const;

/** The invisible collider. Never drawn: the material and the mesh are both hidden. */
export const colliderMaterial = new MeshBasicMaterial({ color: '#ff00ff', visible: false });
