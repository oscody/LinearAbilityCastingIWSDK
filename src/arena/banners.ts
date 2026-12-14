/**
 * Phase 15 round 5: banners on the inside of the courtyard wall.
 *
 * Deep blue cloth with a pale hem and a swallowtail, hung from the top of
 * one whole wall segment (owner 2026-12-14: "we dont need so much of these
 * ... maybe like 1"; it was every 4th), the one nearest `BANNER.facing`, with a faint ice rune (a
 * diamond) that glows on the cloth. The cloth sways a little in the vertex
 * shader (more toward the hem) and takes the moon and brazier light
 * (`addArenaLight`). One extra draw call for every banner together; the runes
 * merge into the arena's glow mesh.
 */

import { BufferGeometry, MeshStandardMaterial, PlaneGeometry } from '@iwsdk/core';
import { compassToXZ, WALL, type ArenaLayout } from './layout.js';
import { glowMaterial } from './palette.js';
import { addArenaLight } from './stoneLight.js';
import { Batch, composeMatrix } from './util.js';

export const BANNER = {
  /** Compass angle (radians) of the one banner: 0 = north, ahead of the spawn. */
  facing: 0,
  width: 0.95,
  length: 1.85,
  /** Gap below the wall top, and how far in front of the wall face. */
  drop: 0.12,
  standOff: 0.04,
  /** The tails: how high the notch cuts up into the cloth. */
  notch: 0.32,
  cloth: [0.05, 0.085, 0.19] as const,
  hem: [0.55, 0.6, 0.66] as const,
  rune: [0.16, 0.5, 0.7] as const,
  /** Sway: metres at the hem, and speed. */
  sway: 0.07,
} as const;

/** The cloth: unlit-looking at night, but takes the arena's fake light. */
export const clothMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
addArenaLight(clothMaterial, 'banner-cloth-v1', /* glsl */ `
      {
        // uv.y is 1 at the top (pinned) and 0 at the hem.
        float hang = 1.0 - uv.y;
        vec3 wpos = (modelMatrix * vec4(position, 1.0)).xyz;
        float wave = sin(uFlame * 1.3 + wpos.x * 0.6 + wpos.z * 0.4 + hang * 2.2) * 0.7
                   + sin(uFlame * 2.1 + wpos.z * 0.9) * 0.3;
        transformed += objectNormal * wave * ${BANNER.sway.toFixed(3)} * hang * hang;
      }`);

/** The cloth: facing +Z, top edge at y = 0, hanging down, swallowtail at the hem. */
function clothGeometry(): BufferGeometry {
  const g = new PlaneGeometry(BANNER.width, BANNER.length, 2, 8);
  g.translate(0, -BANNER.length / 2, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i)) < 1e-3 && pos.getY(i) < -BANNER.length + 1e-3) pos.setY(i, pos.getY(i) + BANNER.notch);
  }
  return g;
}

/** The pale hem band across the top. Its uv.y matches the cloth's so it sways with it. */
function hemGeometry(): BufferGeometry {
  const h = 0.2;
  const g = new PlaneGeometry(BANNER.width, h, 2, 1);
  g.translate(0, -h / 2, 0.004);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setY(i, 1 + pos.getY(i) / BANNER.length);
  return g;
}

const CLOTH = clothGeometry();
const HEM = hemGeometry();
const RUNE = new PlaneGeometry(0.3, 0.3);

/**
 * Adds the banners' cloth to `batch` (as `clothMaterial`) and their runes (glow).
 * Wall frame: local +Z points in toward the centre (see walls.ts `frame`).
 */
export function addBanners(batch: Batch, layout: ArenaLayout): void {
  let best = -1, bestGap = Infinity;
  layout.walls.forEach((w, i) => {
    if (w.ruined) return;
    const d = Math.abs(w.angle - BANNER.facing) % (2 * Math.PI);
    const gap = Math.min(d, 2 * Math.PI - d);
    if (gap < bestGap) { bestGap = gap; best = i; }
  });
  layout.walls.forEach((w, i) => {
    if (i !== best) return;
    const [x, z] = compassToXZ(w.angle, WALL.radius);
    const f = composeMatrix([x, 0, z], [0, -w.angle, 0]);
    const zFace = WALL.thickness / 2 + BANNER.standOff;
    const top = w.height - BANNER.drop;
    const at = f.clone().multiply(composeMatrix([0, top, zFace], [0, 0, 0], 1));
    batch.add(CLOTH, clothMaterial, at, { color: BANNER.cloth });
    batch.add(HEM, clothMaterial, at, { color: BANNER.hem });
    // The rune: a small diamond, just in front of the cloth.
    batch.add(
      RUNE,
      glowMaterial,
      f.clone().multiply(composeMatrix([0, top - 0.75, zFace + 0.012], [0, 0, Math.PI / 4], 1)),
      { color: BANNER.rune },
    );
  });
}

