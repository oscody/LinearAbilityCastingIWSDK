/**
 * Phase 18 (owner 2026-12-17): draws the floating damage numbers
 * (`damageNumbers.js`). One instanced mesh, one quad per digit, so every
 * number on the field costs one draw call. The digits 0-9 are painted once
 * into a strip texture; each quad picks its digit and its opacity from a
 * per-instance attribute (a small patch on the stock basic shader, so it
 * still builds for Quest multiview). Each number faces your head (yaw only)
 * and is sized by its distance, so it reads the same near and far. Drawn
 * over everything (lesson 2.3). Hidden while no number floats. No
 * allocation per frame.
 */
import {
  CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry,
  SRGBColorSpace, type Vector3,
} from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import { alphaAt, digitsOf, DMG, popAt, riseAt, shownAmount, type DamageNumbers } from './damageNumbers.js';

/** One digit's cell in the strip, pixels. */
const CELL_W = 96, CELL_H = 128;
/** A digit quad's width, and the step from one digit to the next, × its height. */
const ASPECT = CELL_W / CELL_H;
const ADVANCE = 0.5;

const _o = new Object3D();
const _digits = new Uint8Array(DMG.digits);

/** The digits 0-9 in a row: white with a dark edge, so they read over ice and sky alike. */
function digitStrip(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * 10;
  canvas.height = CELL_H;
  const c = canvas.getContext('2d');
  if (c) {
    c.font = 'bold 112px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 10;
    c.strokeStyle = 'rgba(8, 10, 22, 0.95)';
    c.fillStyle = '#ffffff';
    for (let d = 0; d < 10; d++) {
      const x = d * CELL_W + CELL_W / 2, y = CELL_H / 2 + 6;
      c.strokeText(String(d), x, y);
      c.fillText(String(d), x, y);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export class DamageText {
  readonly mesh: InstancedMesh;
  private glyph: InstancedBufferAttribute;
  private normal = new Color(DMG.color);
  private crit = new Color(DMG.critColor);
  /** Frames left drawing one invisible digit, so the shader builds when VR starts, not at the first hit. */
  warm = 0;

  constructor(parent: Object3D) {
    const count = DMG.max * DMG.digits;
    const quad = new PlaneGeometry(1, 1);
    // Per digit: x = which digit (0-9), y = opacity.
    this.glyph = new InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(DynamicDrawUsage);
    quad.setAttribute('aGlyph', this.glyph);
    const material = new MeshBasicMaterial({
      map: digitStrip(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute vec2 aGlyph;\nvarying float vGlyphAlpha;\nvoid main() {')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.x = (vMapUv.x + aGlyph.x) * 0.1;\n  vGlyphAlpha = aGlyph.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying float vGlyphAlpha;\nvoid main() {')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vGlyphAlpha;');
    };
    material.customProgramCacheKey = () => 'damage-text';
    this.mesh = new InstancedMesh(quad, material, count);
    this.mesh.name = 'Damage numbers';
    this.mesh.layers.set(LAYER.WORLD);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.count = 0;
    this.mesh.visible = false;
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, this.normal);
    parent.add(this.mesh);
  }

  /** Lay out every floating number as digit quads facing `head`. */
  update(numbers: DamageNumbers, head: Vector3): void {
    const m = this.mesh, g = this.glyph.array as Float32Array;
    let n = 0;
    for (let k = 0; k < numbers.live.length; k++) {
      if (!numbers.live[k]) continue;
      const age = numbers.age[k], big = numbers.crit[k] === 1;
      const x = numbers.x[k], z = numbers.z[k], y = numbers.y[k] + riseAt(age);
      const dx = head.x - x, dz = head.z - z;
      const yaw = Math.atan2(dx, dz);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const far = Math.hypot(dx, dz);
      const h = Math.min(DMG.maxSize, Math.max(DMG.minSize, far * DMG.perMetre)) * (big ? DMG.critSize : 1) * popAt(age);
      const alpha = alphaAt(age);
      const count = digitsOf(shownAmount(numbers.amount[k]), _digits);
      // Centre of the first digit: half the number's width to the left, as seen from you.
      const start = numbers.side[k] - (count - 1) * ADVANCE * h / 2;
      for (let d = 0; d < count; d++) {
        const along = start + d * ADVANCE * h;
        _o.position.set(x + cos * along, y, z - sin * along);
        _o.rotation.set(0, yaw, 0);
        _o.scale.set(h * ASPECT, h, 1);
        _o.updateMatrix();
        m.setMatrixAt(n, _o.matrix);
        m.setColorAt(n, big ? this.crit : this.normal);
        g[n * 2] = _digits[d];
        g[n * 2 + 1] = alpha;
        n++;
      }
    }
    if (n === 0 && this.warm > 0) {
      this.warm--;
      _o.position.set(0, -50, 0); _o.rotation.set(0, 0, 0); _o.scale.setScalar(0.001); _o.updateMatrix();
      m.setMatrixAt(0, _o.matrix);
      g[0] = 0; g[1] = 0;
      n = 1;
    }
    m.count = n;
    m.visible = n > 0;
    if (n > 0) {
      m.instanceMatrix.needsUpdate = true;
      this.glyph.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    const material = this.mesh.material as MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
