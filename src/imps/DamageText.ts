/**
 * Phase 18 (owner 2026-12-17): draws the floating damage numbers
 * (`damageNumbers.js`). One instanced mesh, one quad per digit or word, so
 * everything on the field costs one draw call. The digits, the signs and the
 * words are painted once into one texture; each quad picks its piece and its
 * opacity from per-instance attributes (a small patch on the stock basic
 * shader, so it still builds for Quest multiview). Each number faces your
 * head (yaw only) and is sized by its distance, so it reads the same near
 * and far. Drawn over everything (lesson 2.3). Hidden while nothing floats.
 * No allocation per frame.
 */
import {
  CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry,
  SRGBColorSpace, type Vector3,
} from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';
import {
  alphaAt, arcAt, digitsOf, DMG, driftAt, popAt, SEP, shownAmount, TINT, TINT_COLORS, WORDS, type DamageNumbers,
} from './damageNumbers.js';

/** The texture: a row of digit cells, then rows of words and signs. Pixels. */
const SHEET_W = 1024;
const CELL_W = 96, CELL_H = 128;
const WORD_H = 72, WORD_ROWS = 3;
const SHEET_H = CELL_H + WORD_H * WORD_ROWS;
/** Step from one digit to the next, × the line's height (the cell is wider than the digit). */
const ADVANCE = 0.5;
/** A word line over a number: its height and how far up, × the number's height. */
const LABEL_SIZE = 0.5, LABEL_UP = 0.8;
/** A label on its own (CHAIN, TOTAL, FROZEN): its height, × the number height it would have had. */
const LONE_SIZE = 0.8;
/** The gap between a word and what follows it, × the line's height. */
const GAP = 0.4;

/** Piece numbers: 0-9 the digits, then the signs, then the words (by `WORD` number). */
const PLUS = 10, TIMES = 11, MINUS = 12, WORD0 = 12; // WORD0 + WORD.shatter (1) = 13
const PIECES = WORD0 + WORDS.length;
/** Most quads one number can need: a sign and its digits, a word, a sign and its digits. */
const PER_NUMBER = (1 + DMG.digits) + (2 + DMG.digits);

const _o = new Object3D();
const _digits = new Uint8Array(DMG.digits);
/** The line being laid out: piece, centre along the line and width (both × line height). */
const _piece = new Uint8Array(PER_NUMBER);
const _at = new Float32Array(PER_NUMBER);
const _wide = new Float32Array(PER_NUMBER);

export class DamageText {
  readonly mesh: InstancedMesh;
  private rect: InstancedBufferAttribute;
  private alpha: InstancedBufferAttribute;
  /** Per piece: where it is in the texture (u, v, width, height), and its width × its height. */
  private uv = new Float32Array(PIECES * 4);
  private aspect = new Float32Array(PIECES);
  private colors = TINT_COLORS.map((c) => new Color(c));
  /** Frames left drawing one invisible digit, so the shader builds when VR starts, not at the first hit. */
  warm = 0;

  constructor(parent: Object3D) {
    const count = DMG.max * PER_NUMBER;
    const quad = new PlaneGeometry(1, 1);
    this.rect = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
    this.alpha = new InstancedBufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage);
    quad.setAttribute('aRect', this.rect);
    quad.setAttribute('aAlpha', this.alpha);
    const material = new MeshBasicMaterial({
      map: this.paint(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute vec4 aRect;\nattribute float aAlpha;\nvarying float vTextAlpha;\nvoid main() {')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aRect.xy + vMapUv * aRect.zw;\n  vTextAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying float vTextAlpha;\nvoid main() {')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vTextAlpha;');
    };
    material.customProgramCacheKey = () => 'damage-text';
    this.mesh = new InstancedMesh(quad, material, count);
    this.mesh.name = 'Damage numbers';
    this.mesh.layers.set(LAYER.WORLD);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.count = 0;
    this.mesh.visible = false;
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, this.colors[0]);
    parent.add(this.mesh);
  }

  /** Paint every piece: white with a dark edge, so it reads over ice and sky alike. Fills `uv` and `aspect`. */
  private paint(): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = SHEET_W;
    canvas.height = SHEET_H;
    const c = canvas.getContext('2d');
    const place = (piece: number, x: number, y: number, w: number, h: number) => {
      this.uv[piece * 4] = x / SHEET_W;
      this.uv[piece * 4 + 1] = 1 - (y + h) / SHEET_H; // the texture is flipped: v = 1 is the top
      this.uv[piece * 4 + 2] = w / SHEET_W;
      this.uv[piece * 4 + 3] = h / SHEET_H;
      this.aspect[piece] = w / h;
    };
    if (c) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(8, 10, 22, 0.95)';
      c.fillStyle = '#ffffff';
      const draw = (text: string, x: number, y: number) => { c.strokeText(text, x, y); c.fillText(text, x, y); };
      c.font = 'bold 112px sans-serif';
      c.lineWidth = 10;
      for (let d = 0; d < 10; d++) {
        draw(String(d), d * CELL_W + CELL_W / 2, CELL_H / 2 + 6);
        place(d, d * CELL_W, 0, CELL_W, CELL_H);
      }
      c.font = 'bold 58px sans-serif';
      c.lineWidth = 8;
      let x = 0, row = 0;
      const word = (piece: number, text: string) => {
        const w = Math.ceil(c.measureText(text).width) + 18;
        if (x + w > SHEET_W) { x = 0; row++; }
        const y = CELL_H + row * WORD_H;
        draw(text, x + w / 2, y + WORD_H / 2 + 3);
        place(piece, x, y, w, WORD_H);
        x += w;
      };
      word(PLUS, '+'); word(TIMES, 'x'); word(MINUS, '-');
      for (let k = 1; k < WORDS.length; k++) word(WORD0 + k, WORDS[k]);
    }
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }

  /** Add `count` digits (from `_digits`) to the line at `n`; returns the new count. */
  private digits(n: number, count: number, cursor: number): number {
    for (let d = 0; d < count; d++) {
      _piece[n + d] = _digits[d];
      _wide[n + d] = this.aspect[0];
      _at[n + d] = cursor + ADVANCE * (d + 0.5);
    }
    return n + count;
  }

  /** Add a word or sign to the line; returns its width (× line height). */
  private word(n: number, piece: number, cursor: number): number {
    const w = this.aspect[piece];
    _piece[n] = piece;
    _wide[n] = w;
    _at[n] = cursor + w / 2;
    return w * 0.9; // the painted cell has a little air either side
  }

  /**
   * Emit the `count` pieces laid out in the scratch line as quads from
   * instance `n`: centred on (x, y, z) + `shift` along the viewer's right,
   * `h` high. Returns the next free instance.
   */
  private emit(n: number, count: number, width: number, x: number, y: number, z: number, shift: number,
    h: number, yaw: number, cos: number, sin: number, color: Color, alpha: number): number {
    const m = this.mesh, r = this.rect.array as Float32Array, a = this.alpha.array as Float32Array;
    for (let k = 0; k < count; k++) {
      const along = shift + (_at[k] - width / 2) * h;
      _o.position.set(x + cos * along, y, z - sin * along);
      _o.rotation.set(0, yaw, 0);
      _o.scale.set(h * _wide[k], h, 1);
      _o.updateMatrix();
      m.setMatrixAt(n, _o.matrix);
      m.setColorAt(n, color);
      const p = _piece[k] * 4;
      r[n * 4] = this.uv[p]; r[n * 4 + 1] = this.uv[p + 1]; r[n * 4 + 2] = this.uv[p + 2]; r[n * 4 + 3] = this.uv[p + 3];
      a[n] = alpha;
      n++;
    }
    return n;
  }

  /** Lay out every floating number as quads facing `head`. */
  update(numbers: DamageNumbers, head: Vector3): void {
    const m = this.mesh;
    let n = 0;
    for (let k = 0; k < numbers.live.length; k++) {
      if (!numbers.live[k]) continue;
      const age = numbers.age[k], t = age / numbers.life[k];
      const still = numbers.still[k] === 1;
      const x = numbers.x[k], z = numbers.z[k];
      const y = numbers.y[k] + (still ? 0 : numbers.rise[k] * arcAt(t));
      const dx = head.x - x, dz = head.z - z;
      const yaw = Math.atan2(dx, dz);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const base = numbers.fixed[k] > 0
        ? numbers.fixed[k]
        : Math.min(DMG.maxSize, Math.max(DMG.minSize, Math.hypot(dx, dz) * DMG.perMetre));
      const rest = base * numbers.scale[k];
      const h = rest * (still ? 1 + DMG.killSwell * t : popAt(age));
      const alpha = still ? 1 - t * t : alphaAt(t);
      const shift = still ? 0 : (numbers.side[k] + numbers.drift[k] * driftAt(t)) * rest;
      const tint = numbers.tint[k];
      const color = this.colors[tint] ?? this.colors[0];
      const amount = numbers.amount[k];
      // The number: its digits (a minus first when it is your own health).
      if (amount > 0) {
        let count = 0, cursor = 0;
        if (tint === TINT.hurt) { cursor += this.word(count, MINUS, cursor); count++; }
        const d = digitsOf(shownAmount(amount), _digits);
        count = this.digits(count, d, cursor);
        cursor += d * ADVANCE;
        n = this.emit(n, count, cursor, x, y, z, shift, h, yaw, cos, sin, color, alpha);
      }
      // The label: a word, then a sign and a value. Over the number, or on its own.
      const word = numbers.word[k];
      if (word > 0) {
        const lh = h * (amount > 0 ? LABEL_SIZE : LONE_SIZE);
        const ly = amount > 0 ? y + h * LABEL_UP : y;
        let count = 0, cursor = 0;
        cursor += this.word(count, WORD0 + word, cursor); count++;
        const value = numbers.value[k];
        if (value > 0) {
          cursor += GAP;
          const sep = numbers.sep[k];
          if (sep !== SEP.none) { cursor += this.word(count, sep === SEP.plus ? PLUS : TIMES, cursor); count++; }
          const d = digitsOf(shownAmount(value), _digits);
          count = this.digits(count, d, cursor);
          cursor += d * ADVANCE;
        }
        n = this.emit(n, count, cursor, x, ly, z, shift, lh, yaw, cos, sin, color, alpha);
      }
    }
    if (n === 0 && this.warm > 0) {
      this.warm--;
      _o.position.set(0, -50, 0); _o.rotation.set(0, 0, 0); _o.scale.setScalar(0.001); _o.updateMatrix();
      m.setMatrixAt(0, _o.matrix);
      (this.alpha.array as Float32Array)[0] = 0;
      n = 1;
    }
    m.count = n;
    m.visible = n > 0;
    if (n > 0) {
      m.instanceMatrix.needsUpdate = true;
      this.rect.needsUpdate = true;
      this.alpha.needsUpdate = true;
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
