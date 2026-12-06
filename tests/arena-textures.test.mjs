// Phase 8: the painted arena textures are deterministic and tile with no seam.
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

const { paintFloorTexture, paintStoneTexture } = await import('../src/arena/textures.ts');
const hash = (t) => createHash('sha1').update(t.data).digest('hex');

for (const [name, paint] of [['floor', paintFloorTexture], ['stone', paintStoneTexture]]) {
  test(`${name}: same seed, same pixels; another seed, different pixels`, () => {
    const a = paint(7, 128);
    assert.equal(hash(a), hash(paint(7, 128)));
    assert.notEqual(hash(a), hash(paint(8, 128)));
    assert.equal(a.data.length, 128 * 128 * 4);
  });

  test(`${name}: tiles (the last column/row flows into the first)`, () => {
    const size = 256;
    const { data } = paint(3, size);
    const px = (x, y) => { const o = (y * size + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
    // Compare the jump across the wrap with the typical jump between neighbours.
    let wrap = 0, inner = 0;
    for (let i = 0; i < size; i++) {
      const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      wrap += d(px(size - 1, i), px(0, i)) + d(px(i, size - 1), px(i, 0));
      inner += d(px(size / 2 - 1, i), px(size / 2, i)) + d(px(i, size / 2 - 1), px(i, size / 2));
    }
    assert.ok(wrap < inner * 2.5, `seam ${wrap} vs inner ${inner}`);
  });
}
