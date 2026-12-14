/**
 * Phase 15 round 7: an iron portcullis in each standing gate arch.
 *
 * Hung half raised, its spiked bottom edge `PORTCULLIS.clear` m up, so enemies
 * still walk in underneath; it marks where they come from. Vertical bars with
 * spikes and three cross bars, in the dark material (no light, a silhouette
 * against the sky glow). The gate whose arch has fallen (`LINTEL.fallenGate`)
 * has none. Merged into the arena's dark mesh: no new draw call.
 */

import { BoxGeometry, ConeGeometry } from '@iwsdk/core';
import { LINTEL, type ArenaLayout } from './layout.js';
import { darkMaterial } from './palette.js';
import { Batch } from './util.js';

export const PORTCULLIS = { clear: 3.7, bar: 0.08, gap: 0.36, spike: 0.32, crossBars: 3, iron: [1.6, 1.45, 1.35] as const } as const;

const UNIT_BOX = new BoxGeometry(1, 1, 1);
const SPIKE = new ConeGeometry(PORTCULLIS.bar * 0.75, PORTCULLIS.spike, 4);
SPIKE.rotateX(Math.PI); // point down

export function addPortcullises(batch: Batch, layout: ArenaLayout): void {
  const n = layout.gateposts.length / 2;
  for (let i = 0; i < n; i++) {
    if (i === LINTEL.fallenGate) continue;
    const a = layout.gateposts[i * 2], b = layout.gateposts[i * 2 + 1];
    const top = Math.min(a.size[1], b.size[1]);
    const width = Math.hypot(b.x - a.x, b.z - a.z) - a.size[0];
    const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
    const ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const bottom = PORTCULLIS.clear + PORTCULLIS.spike;
    const h = top - bottom;
    const style = { color: PORTCULLIS.iron };
    const count = Math.floor(width / PORTCULLIS.gap);
    for (let k = 0; k <= count; k++) {
      const off = -width / 2 + (k + 0.5) * (width / (count + 1));
      const x = mx + ux * off, z = mz + uz * off;
      batch.put(UNIT_BOX, darkMaterial, [x, bottom + h / 2, z], [0, yaw, 0], [PORTCULLIS.bar, h, PORTCULLIS.bar], style);
      batch.put(SPIKE, darkMaterial, [x, bottom - PORTCULLIS.spike / 2, z], [0, yaw, 0], 1, style);
    }
    for (let c = 0; c < PORTCULLIS.crossBars; c++) {
      const y = bottom + 0.25 + (c * (h - 0.5)) / Math.max(1, PORTCULLIS.crossBars - 1);
      batch.put(UNIT_BOX, darkMaterial, [mx, y, mz], [0, yaw, 0], [width, PORTCULLIS.bar * 1.2, PORTCULLIS.bar * 1.6], style);
    }
  }
}
