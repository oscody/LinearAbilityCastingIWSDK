/**
 * Phase 8: the courtyard wall. Segments round the ring (`WALL.radius`) with
 * gaps at the gates, broken battlements on top, buttresses on the inside, some
 * segments ruined low. Specs from `arenaLayout().walls`.
 */

import { BoxGeometry, Matrix4 } from '@iwsdk/core';
import { BLOCKER_HEIGHT, compassToXZ, STONE_AO, WALL, type ArenaLayout, type WallSpec } from './layout.js';
import { stoneMaterial } from './palette.js';
import { STONE_TILE_METRES } from './textures.js';
import { Batch, type BatchStyle, composeMatrix } from './util.js';

const UNIT_BOX = new BoxGeometry(1, 1, 1);
const STONE: BatchStyle = { uv: 'box', uvMetres: STONE_TILE_METRES, ao: STONE_AO };

/** Buttress size as fractions: width of a segment, height of the wall, depth of the wall. */
const BUTTRESS = { width: 0.33, height: 0.8, depth: 0.75 } as const;

/**
 * A segment's frame: origin on the ring at floor level, local X along the
 * ring, local +Z pointing in to the courtyard.
 */
function frame(w: WallSpec): Matrix4 {
  const [x, z] = compassToXZ(w.angle, WALL.radius);
  return composeMatrix([x, 0, z], [0, -w.angle, 0]);
}

function boxIn(f: Matrix4, x: number, y: number, z: number, sx: number, sy: number, sz: number): Matrix4 {
  return f.clone().multiply(composeMatrix([x, y, z], [0, 0, 0], [sx, sy, sz]));
}

export function addWalls(batch: Batch, layout: ArenaLayout): void {
  for (const w of layout.walls) {
    const f = frame(w);
    // A hair longer than the arc, so neighbours meet without a crack.
    batch.add(UNIT_BOX, stoneMaterial, boxIn(f, 0, w.height / 2, 0, w.length * 1.01, w.height, WALL.thickness), STONE);
    for (const m of w.merlons) {
      batch.add(
        UNIT_BOX,
        stoneMaterial,
        boxIn(f, m.offset, w.height + m.height / 2, 0, WALL.merlonWidth, m.height, WALL.thickness * 1.04),
        STONE,
      );
    }
    if (w.buttress) {
      const d = WALL.thickness * BUTTRESS.depth;
      const h = w.height * BUTTRESS.height;
      batch.add(
        UNIT_BOX,
        stoneMaterial,
        boxIn(f, 0, h / 2, WALL.thickness / 2 + d / 2, w.length * BUTTRESS.width, h, d),
        STONE,
      );
    }
  }
}

/** The same segments, for the collider (gaps at the gates stay open). */
export function wallBlockers(layout: ArenaLayout): Matrix4[] {
  return layout.walls.map((w) =>
    boxIn(frame(w), 0, BLOCKER_HEIGHT / 2, 0, w.length * 1.01, BLOCKER_HEIGHT, WALL.thickness),
  );
}
