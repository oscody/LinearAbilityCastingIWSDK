/**
 * Phase 15 map polish, round 1: the night sky, drawn by one shader.
 *
 * Moon with a halo, stars that twinkle, a faint Milky Way band, a cold glow at
 * the horizon, and two ridges of distant mountains (a far, hazy one and a
 * nearer, darker one). The mountains are not geometry: the shader draws them
 * from the view direction, so they cost nothing per vertex and add no draw call.
 *
 * Cost on the Quest: one draw call of a 320-triangle sphere. It is drawn after
 * every opaque object at the far plane (depth test on, depth write off), so
 * only the pixels where you actually see sky run the shader.
 *
 * No scene fog: tried in round 1, but at arena distances it was barely
 * visible, and the Quest runs were too noisy to show its cost either way.
 * The horizon glow does that job instead.
 */

import {
  BackSide, Color, createSystem, CubeCamera, IcosahedronGeometry, LinearFilter, Mesh, Scene, ShaderMaterial, Vector3,
  WebGLCubeRenderTarget,
} from '@iwsdk/core';

/** Where the moon hangs: a little right of north (straight ahead at spawn), 24 deg up. */
const MOON = { azimuth: 0.42, elevation: 0.42, size: 0.036 } as const;
/** The cold glow along the horizon. */
const HORIZON = '#16202c';

const moonDir = new Vector3(
  Math.sin(MOON.azimuth) * Math.cos(MOON.elevation),
  Math.sin(MOON.elevation),
  -Math.cos(MOON.azimuth) * Math.cos(MOON.elevation),
).normalize();

/** Size of each face of the baked sky (px). 768 keeps the moon round and stars sharp enough at 14 MB. */
const BAKE_SIZE = 768;

/** Paints the sky. Run once into a cube texture at load, never per frame. */
const paintMaterial = new ShaderMaterial({
  name: 'night-sky-paint',
  depthWrite: false,
  depthTest: true,
  side: BackSide,
  fog: false,
  uniforms: {
    uMoon: { value: moonDir },
    uMoonSize: { value: Math.cos(MOON.size) },
    uHorizon: { value: new Color(HORIZON) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      // Centred on the eye, pushed to the far plane: only uncovered pixels pass.
      vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + vDir * 150.0, 1.0);
      p.z = p.w * 0.99999;
      gl_Position = p;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uMoon;
    uniform float uMoonSize;
    uniform vec3 uHorizon;
    varying vec3 vDir;

    float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float noise3(vec3 p) {
      vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      float a = mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y);
      float b = mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y);
      return mix(a, b, f.z);
    }
    // A ridge line round the horizon: whole-number waves so it joins up all the way round.
    float ridge(float az, float base, float amp, float seed) {
      float h = sin(az * 3.0 + seed) * 0.45 + sin(az * 7.0 + seed * 2.3) * 0.3
              + sin(az * 13.0 + seed * 4.1) * 0.15 + sin(az * 29.0 + seed * 1.7) * 0.1;
      return base + amp * (0.5 + 0.5 * h);
    }

    void main() {
      vec3 d = normalize(vDir);
      float el = d.y;
      float az = atan(d.x, -d.z);
      float toMoon = dot(d, uMoon);
      float moonSide = 0.5 + 0.5 * dot(normalize(vec2(d.x, d.z) + 1e-5), normalize(vec2(uMoon.x, uMoon.z)));

      // Sky: deep blue overhead to a cold glow at the horizon, brighter toward the moon.
      vec3 zenith = vec3(0.006, 0.009, 0.022);
      vec3 horizon = uHorizon * (1.5 + 1.4 * moonSide);
      vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.42, el));

      // Milky Way: a faint band tilted across the sky, broken up by noise.
      vec3 bandN = normalize(vec3(0.55, 0.35, 0.75));
      // The noise only runs inside the band (most of the sky skips it).
      float bandX = dot(d, bandN) / 0.16;
      float band = 0.0;
      if (abs(bandX) < 2.2) {
        band = exp(-bandX * bandX);
        float cloud = noise3(d * 9.0) * 0.6 + noise3(d * 23.0) * 0.4;
        col += vec3(0.05, 0.06, 0.09) * band * smoothstep(0.35, 0.85, cloud);
      }

      // Stars: one per cell at most, small, twinkling; fewer near the horizon.
      vec3 cell = floor(d * 110.0);
      float h = el > 0.02 ? hash3(cell) : 0.0;
      if (h > 0.93) {
        vec3 c = (cell + 0.25 + 0.5 * vec3(hash3(cell + 1.7), hash3(cell + 3.1), hash3(cell + 5.3))) / 110.0;
        float dist = length(d - normalize(c)) * 110.0;
        float star = smoothstep(0.16, 0.0, dist) * (h - 0.93) / 0.07;
        col += vec3(0.75, 0.82, 1.0) * star * (1.2 + band * 1.5) * smoothstep(0.02, 0.2, el);
      }

      // Moon: a pale disc with soft grey maria, a tight halo and a wide glow.
      if (toMoon > 0.6) {
        col += vec3(0.16, 0.2, 0.28) * pow(toMoon, 900.0) + vec3(0.03, 0.045, 0.07) * pow(toMoon, 24.0);
        if (toMoon > uMoonSize - 0.0001) {
          float disc = smoothstep(uMoonSize - 0.00004, uMoonSize + 0.00004, toMoon);
          float maria = noise3(d * 160.0) * 0.6 + noise3(d * 420.0) * 0.4;
          vec3 moon = vec3(0.78, 0.84, 0.92) * (0.82 - 0.22 * smoothstep(0.45, 0.7, maria));
          col = mix(col, moon, disc);
        }
      }

      // Mountains: a far, hazy ridge and a nearer, darker one, lit faintly on the moon side.
      if (el < 0.24) {
      float far = ridge(az, 0.07, 0.15, 1.3);
      float near = ridge(az + 0.9, 0.045, 0.1, 4.7);
      vec3 farCol = uHorizon * mix(0.75, 1.05, moonSide);
      col = mix(col, farCol, smoothstep(far + 0.002, far - 0.002, el));
      float nearEdge = smoothstep(near + 0.002, near - 0.002, el);
      vec3 nearCol = vec3(0.016, 0.021, 0.03) + uHorizon * 0.6 * smoothstep(near - 0.015, near, el) * moonSide;
      col = mix(col, nearCol, nearEdge);
      }

      gl_FragColor = vec4(col, 1.0);
    }`,
});

/** Draws the baked sky: one cube texture read per pixel. */
const showMaterial = new ShaderMaterial({
  name: 'night-sky',
  depthWrite: false,
  depthTest: true,
  side: BackSide,
  fog: false,
  uniforms: { uSky: { value: null } },
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vDir = position;
      vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + normalize(position) * 150.0, 1.0);
      p.z = p.w * 0.99999;
      gl_Position = p;
    }`,
  fragmentShader: /* glsl */ `
    uniform samplerCube uSky;
    varying vec3 vDir;
    void main() { gl_FragColor = vec4(textureCube(uSky, vDir).rgb, 1.0); }`,
});

export class SkySystem extends createSystem({}) {
  init(): void {
    const geometry = new IcosahedronGeometry(1, 3);

    // Bake: paint the sky once into a cube texture. Round 1 drew it live and
    // that cost about 0.4 ms a frame in fights on the Quest (2026-12-14).
    const target = new WebGLCubeRenderTarget(BAKE_SIZE, { generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
    const bakeScene = new Scene();
    bakeScene.add(new Mesh(geometry, paintMaterial));
    const bakeCamera = new CubeCamera(0.5, 400, target);
    bakeCamera.update(this.renderer, bakeScene);
    paintMaterial.dispose();
    showMaterial.uniforms.uSky.value = target.texture;

    const sky = new Mesh(geometry, showMaterial);
    sky.name = 'NightSky';
    sky.frustumCulled = false;
    // After every opaque object, so walls and floor hide it for free.
    sky.renderOrder = 1e6;
    this.world.createTransformEntity(sky);
    this.cleanupFuncs.push(() => { geometry.dispose(); target.dispose(); });
  }
}
