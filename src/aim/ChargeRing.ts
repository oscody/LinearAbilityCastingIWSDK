/**
 * Phase 14 hold-to-charge, idea 2: a ring around the right hand that shows
 * the charge.
 *
 * One segment per level the hold can climb (up to 10). The
 * steps already reached are full; the next one fills while the trigger is
 * held; a step still cooling down shows frosty grey and fills as the wait runs out. Reaching a
 * step flashes the ring and pops it bigger for a moment. Full charge glows
 * steadily.
 *
 * One small additive quad, one shader, no textures; hidden when not charging.
 */
import { AdditiveBlending, Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from '@iwsdk/core';
import { sharedUniforms } from '../core/FrameUniforms.js';
import { LAYER } from '../core/Layers.js';

/** Outer radius of the ring, metres. */
const RADIUS = 0.055;
/** How far (m) above the hand the ring sits, clear of the controller's spell chip. */
const LIFT = 0.08;

const VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = uv * 2.0 - 1.0; // -1..1 across the quad
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSegments;  // steps open (1..3)
  uniform float uFilled;    // steps reached + progress toward the next, e.g. 1.4
  uniform float uLocked;    // index of a step still cooling down, -1 = none
  uniform float uFlash;     // 1 on reaching a step, fading
  uniform float uOpacity;
  uniform float uOver;      // 1 in the overcharge window: the ring pulses red
  uniform vec3 uColor0;
  uniform vec3 uColor1;
  uniform vec3 uColor2;
  varying vec2 vP;

  #define TAU 6.28318530718

  void main() {
    float r = length(vP);
    float band = smoothstep(0.66, 0.70, r) * (1.0 - smoothstep(0.93, 0.97, r));
    if (band < 0.01) discard;
    // Angle from the top, clockwise, 0..1.
    float a = fract(atan(vP.x, vP.y) / TAU + 1.0);
    float seg = floor(a * uSegments);
    float within = fract(a * uSegments);
    // A small gap between segments.
    float gap = smoothstep(0.0, 0.04, within) * (1.0 - smoothstep(0.96, 1.0, within));
    // How full this segment is (0..1), from uFilled.
    float fill = clamp(uFilled - seg, 0.0, 1.0);
    float lit = step(within, fill);
    // Colour runs pale blue → bright blue → white up the levels.
    float f = uSegments > 1.5 ? seg / (uSegments - 1.0) : 1.0;
    vec3 col = f < 0.5 ? mix(uColor0, uColor1, f * 2.0) : mix(uColor1, uColor2, f * 2.0 - 1.0);
    // A level still cooling down: frosty grey, filling as the wait runs out
    // (owner 2026-12-14: the old dark grey couldn't be seen at all).
    float locked = step(abs(seg - uLocked), 0.1);
    col = mix(col, vec3(0.62, 0.68, 0.8), locked);
    // Unfilled part: a faint track. Filled: bright, with a soft shimmer.
    float shimmer = 0.85 + 0.15 * sin(uTime * 9.0 + a * TAU * 3.0);
    float full = step(uSegments - 0.01, uFilled); // fully charged: steady glow
    // The empty track is bright enough to see how many levels are left.
    float glow = mix(0.32, 1.0 * shimmer, lit) * (1.0 + uFlash * 1.5 + full * 0.4);
    glow = mix(glow, mix(0.4, 0.7 + 0.25 * sin(uTime * 6.0), lit), locked);
    // Overcharge window: every segment pulses red, fast.
    float pulse = 0.6 + 0.4 * sin(uTime * 28.0);
    col = mix(col, vec3(1.0, 0.18, 0.12), uOver);
    glow = mix(glow, (1.3 + uFlash) * pulse, uOver);
    float alpha = band * gap * glow * uOpacity;
    gl_FragColor = vec4(col * glow * (1.0 + uFlash), alpha);
  }
`;

const _head = new Vector3();

export class ChargeRing {
  readonly mesh: Mesh;
  private material: ShaderMaterial;
  private geometry: PlaneGeometry;

  constructor() {
    this.geometry = new PlaneGeometry(RADIUS * 2, RADIUS * 2);
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false, // over the hand and controller, always readable
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: sharedUniforms({
        uSegments: { value: 3 },
        uFilled: { value: 0 },
        uLocked: { value: -1 },
        uFlash: { value: 0 },
        uOpacity: { value: 0 },
        uOver: { value: 0 },
        uColor0: { value: new Color(0.55, 0.8, 1.0) }, // first step: pale blue
        uColor1: { value: new Color(0.25, 0.6, 1.0) }, // second: bright blue
        uColor2: { value: new Color(1.0, 1.0, 1.0) }, // third: white
      }),
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.material.forceSinglePass = true;
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.name = 'Charge ring';
    this.mesh.layers.set(LAYER.VFX);
    this.mesh.renderOrder = 1050;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /**
   * Show the ring at `hand`, facing `head`. `filled` = steps reached plus
   * progress toward the next; `locked` = a step cooling down (-1 = none).
   */
  update(hand: Vector3, head: Vector3, segments: number, filled: number, locked: number, flash: number, opacity: number, over = 0): void {
    const u = this.material.uniforms;
    u.uOver.value = over;
    u.uSegments.value = segments;
    u.uFilled.value = filled;
    u.uLocked.value = locked;
    u.uFlash.value = flash;
    u.uOpacity.value = opacity;
    // A little toward the eyes, so the controller doesn't sit in front of it.
    _head.subVectors(head, hand).normalize();
    this.mesh.position.copy(hand).addScaledVector(_head, 0.06);
    // Owner 2026-12-14: with 10 levels the bottom of the ring (levels 5-6) sat
    // behind the spell chip on the controller. Lifted clear of it.
    this.mesh.position.y += LIFT;
    this.mesh.lookAt(head);
    this.mesh.scale.setScalar(1 + 0.35 * flash + 0.15 * over);
    this.mesh.visible = opacity > 0.001;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  /** Draw once at zero opacity (shader warm-up). */
  warm(): void {
    this.material.uniforms.uOpacity.value = 0;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
