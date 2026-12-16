import { BufferAttribute, type BufferGeometry, CircleGeometry, Matrix4, PlaneGeometry } from '@iwsdk/core';
import { arenaLayout, PILLAR } from './layout.js';
import { brokenPlinthBlocker, brokenShaftBlockers } from './pillars.js';
import { platformGeometry } from './platform.js';
import { ruinBlockers } from './ruins.js';
import { mergeIndexed } from './util.js';

/**
 * A moving floor quad and the raised walkable faces in a single draw. Separate
 * faces let the arrow cross a ledge without stretching up the side of a wall.
 */
export function buildAimSurface(): BufferGeometry {
  const layout = arenaLayout();
  const identity = new Matrix4();
  const floor = new PlaneGeometry(1, 1);
  // The collider transforms map a unit box or cylinder's top to the walkable height.
  const square = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.5, 0);
  const cap = new CircleGeometry(1, PILLAR.segments).rotateX(-Math.PI / 2).translate(0, 0.5, 0);
  const boxes = [...ruinBlockers(layout), ...layout.cover.filter(p => p.broken).map(brokenPlinthBlocker)];
  const surface = mergeIndexed([
    { geometry: floor, matrix: identity },
    { geometry: platformGeometry(), matrix: identity },
    ...boxes.map(matrix => ({ geometry: square, matrix })),
    ...brokenShaftBlockers(layout).map(matrix => ({ geometry: cap, matrix })),
  ]);
  const moving = new Uint8Array(surface.getAttribute('position').count);
  moving.fill(1, 0, floor.getAttribute('position').count);
  surface.setAttribute('aMoving', new BufferAttribute(moving, 1));
  return surface;
}
