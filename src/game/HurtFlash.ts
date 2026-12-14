/**
 * Phase 11 G2: the red glow at the edges of your view when an imp hits you.
 * An inside-out sphere round the head, red only away from where you look,
 * so the middle of the view stays clear. Hidden (no cost) when not showing.
 * No camera shake (VR_BEST_PRACTICES 6.2).
 */
import { BackSide, Mesh, type Object3D, ShaderMaterial, SphereGeometry } from '@iwsdk/core';
import { LAYER } from '../core/Layers.js';

export class HurtFlash {
  readonly mesh: Mesh;
  private material: ShaderMaterial;
  /** Frames left drawn at strength 0, so the shader is compiled before the first hit. */
  private warmLeft = 0;

  constructor(head: Object3D) {
    this.material = new ShaderMaterial({
      uniforms: { uStrength: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        varying vec3 vDir;
        void main() {
          // 0 straight ahead (-z), 1 at 90 degrees and beyond.
          float edge = 1.0 - clamp(-vDir.z, 0.0, 1.0);
          float a = uStrength * smoothstep(0.12, 0.75, edge);
          gl_FragColor = vec4(0.9, 0.02, 0.0, a);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: BackSide,
    });
    this.mesh = new Mesh(new SphereGeometry(0.3, 16, 8), this.material);
    this.mesh.name = 'Hurt flash';
    this.mesh.renderOrder = 1000;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(LAYER.VFX);
    this.mesh.visible = false;
    head.add(this.mesh);
  }

  /** 0 hides it (except during a warm-up). */
  set(strength: number): void {
    this.material.uniforms.uStrength.value = strength;
    this.mesh.visible = strength > 0.001 || this.warmLeft > 0;
    if (this.warmLeft > 0) this.warmLeft--;
  }

  /** Draw it, invisible, for a few frames: VR compiles its own program, and
   *  the first hit used to build it mid-game (Quest, 2026-12-12). */
  warm(frames = 3): void {
    this.warmLeft = frames;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
