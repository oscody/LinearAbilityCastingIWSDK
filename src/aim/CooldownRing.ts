import { Color, Mesh, PlaneGeometry, ShaderMaterial } from '@iwsdk/core';

/**
 * A small ring that fills clockwise from the top while a spell recharges.
 *
 * One quad and one shader: the fill, colours and flashes are uniforms, so a
 * frame costs a few uniform writes, never a texture upload or a new geometry
 * (the canvas panel it sits on is only redrawn twice a second).
 *
 * - recharging: dim track, ice-blue fill growing
 * - ready: full, bright; a white flash at the moment it becomes ready
 * - pressed while recharging: a short red flash
 */
const FLASH_SECONDS = 0.45;

export class CooldownRing {
  readonly mesh: Mesh;
  private material: ShaderMaterial;
  private readyFlash = 0;
  private refuseFlash = 0;
  private wasReady = true;

  constructor(size = 0.05) {
    this.material = new ShaderMaterial({
      uniforms: {
        uProgress: { value: 1 },
        uReady: { value: 1 },
        uFlash: { value: 0 },
        uRefuse: { value: 0 },
        uTrack: { value: new Color(0x2a3a52) },
        uFill: { value: new Color(0x5fb4ff) },
        uFull: { value: new Color(0xbfe8ff) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uProgress, uReady, uFlash, uRefuse;
        uniform vec3 uTrack, uFill, uFull;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float aa = fwidth(r);
          float alpha = smoothstep(1.0, 1.0 - aa, r) * smoothstep(0.66 - aa, 0.66, r);
          if (alpha <= 0.0) discard;
          // 0 at the top, growing clockwise.
          float a = atan(p.x, p.y) / 6.2831853;
          a = a < 0.0 ? a + 1.0 : a;
          vec3 col = a <= uProgress ? mix(uFill, uFull, uReady) : uTrack;
          col = mix(col, vec3(1.0), uFlash);
          col = mix(col, vec3(1.0, 0.25, 0.2), uRefuse);
          gl_FragColor = vec4(col, alpha);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(size, size), this.material);
    this.mesh.name = 'Cooldown ring';
    this.mesh.frustumCulled = false;
  }

  /**
   * @param left    seconds until ready (0 = ready)
   * @param total   the full cooldown of the last cast (0 = never cast)
   * @param refused true on the frame a press was refused for cooling down
   */
  update(dt: number, left: number, total: number, refused: boolean): void {
    const ready = left <= 0;
    if (ready && !this.wasReady) this.readyFlash = FLASH_SECONDS;
    if (refused) this.refuseFlash = FLASH_SECONDS;
    this.wasReady = ready;
    this.readyFlash = Math.max(0, this.readyFlash - dt);
    this.refuseFlash = Math.max(0, this.refuseFlash - dt);

    const u = this.material.uniforms;
    u.uProgress.value = ready || total <= 0 ? 1 : 1 - left / total;
    u.uReady.value = ready ? 1 : 0;
    u.uFlash.value = this.readyFlash / FLASH_SECONDS;
    u.uRefuse.value = this.refuseFlash / FLASH_SECONDS;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
