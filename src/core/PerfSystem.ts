/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CanvasTexture, createSystem, Mesh, MeshBasicMaterial, PlaneGeometry } from '@iwsdk/core';
import { CastSystem } from '../abilities/CastSystem.js';
import { inBrowserGame } from '../browser/browserPlay.js';
import { DEBUG_PANEL } from '../debug/DebugFlags.js';
import { frame } from './FrameUniforms.js';
import { V2_ENABLED, V2_MANUAL, V2_FROST_GRID, V2_FROST_CACHE } from '../v2/VfxVersion.js';

/** Seconds between reports. */
const REPORT_INTERVAL = 5;
/** Rolling frame-time samples kept for percentiles. Allocated once. */
const WINDOW = 600;
/** The menu's "Debug panel" switch, saved on this device. */
const PANEL_KEY = 'arena.debugPanel';

/**
 * Frame-cost telemetry.
 *
 * Replaces the source HUD's live counters (FPS, particles, instances, draw
 * calls). With the menu's "Debug panel" switch (or `?debug=panel`) the game also gets a head-locked FPS badge using
 * the same lightweight canvas approach as CrystalBench's diagnostic badge
 * (off for players since 2026-12-12; the spell and cooldown that used to sit
 * on it are on the head HUD's arc and the right-hand spell chip now).
 * Automated benchmarks retain their own per-condition badge.
 *
 * Every sample records whether XR was presenting, because a desktop number and
 * an on-device number are not comparable: XR renders two views at the headset's
 * panel resolution.
 *
 * `window.__perf` exposes the last report for manual inspection over
 * chrome://inspect when the MCP bridge cannot see the client.
 */
export class PerfSystem extends createSystem({}) {
  private elapsed = 0;
  private frames = 0;
  private samples!: Float32Array;
  private sampleCount = 0;
  private sorted!: Float32Array;
  private cast?: CastSystem;
  private badgeCtx?: CanvasRenderingContext2D;
  private badgeTex?: CanvasTexture;
  private readout?: Mesh;
  private liveElapsed = 0;
  private liveFrames = 0;
  private liveFps = 0;
  /** The readout is wanted (menu switch). TitleSystem shows it only while you play. */
  public showPanel = DEBUG_PANEL || PerfSystem.saved();
  private lastSummary = 'Collecting a 5-second sample...';
  private lastTail = 'App FPS  |  Higher is smoother';

  init(): void {
    this.samples = new Float32Array(WINDOW);
    this.sorted = new Float32Array(WINDOW);
    this.cast = this.world.getSystem(CastSystem);
    if (V2_MANUAL) this.buildBadge();

    // A blurred headset idles its frame loop; folding those frames into the
    // average would flatter the numbers.
    this.cleanupFuncs.push(
      this.visibilityState.subscribe(() => {
        this.reset();
        this.liveElapsed = 0;
        this.liveFrames = 0;
        this.liveFps = 0;
        this.lastSummary = 'Collecting a 5-second sample...';
        this.lastTail = 'App FPS  |  Higher is smoother';
        this.drawBadge();
      }),
    );
  }

  private buildBadge(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 320;
    this.badgeCtx = canvas.getContext('2d')!;
    this.badgeTex = new CanvasTexture(canvas);
    const material = new MeshBasicMaterial({
      map: this.badgeTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const mesh = new Mesh(new PlaneGeometry(0.36, 0.15), material);
    mesh.name = 'FPS readout';
    mesh.position.set(0, -0.22, -0.8);
    mesh.frustumCulled = false;
    mesh.renderOrder = 9999;
    const entity = this.world.createTransformEntity(mesh);
    this.player.head.add(mesh);
    this.readout = mesh;
    this.cleanupFuncs.push(() => {
      entity.dispose();
      this.badgeTex?.dispose();
    });
    this.drawBadge();
  }

  private static saved(): boolean {
    try { return localStorage.getItem(PANEL_KEY) === '1'; } catch { return false; }
  }

  /** The menu switch: on or off, and remembered. Off costs nothing per frame. */
  setPanel(on: boolean): void {
    this.showPanel = on;
    try { localStorage.setItem(PANEL_KEY, on ? '1' : '0'); } catch { /* private mode */ }
    if (on) this.drawBadge();
  }

  /** Two texture uploads per second; no canvas work on the other frames. */
  private drawBadge(): void {
    const ctx = this.badgeCtx;
    if (!ctx || !this.badgeTex || !this.showPanel) return;
    ctx.fillStyle = '#101b2b';
    ctx.fillRect(0, 0, 768, 320);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d5e7ff';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(V2_FROST_CACHE ? 'V2  •  CACHED FROST' : V2_FROST_GRID ? 'V2  •  FROST GRID' : V2_ENABLED ? 'V2  •  LIVE VIEW' : 'ORIGINAL  •  LIVE VIEW', 384, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 104px sans-serif';
    ctx.fillText(this.liveFps > 0 ? Math.round(this.liveFps) + ' FPS' : '— FPS', 384, 157);
    ctx.font = '30px sans-serif';
    ctx.fillText(this.lastSummary, 384, 225);
    ctx.font = '28px sans-serif';
    ctx.fillText(this.lastTail, 384, 273);
    const cast = this.cast;
    if (cast?.debugCycleEnabled) {
      ctx.fillStyle = '#b8d9ff';
      ctx.font = 'bold 20px sans-serif';
      const run = cast.debugRunNumber;
      const cycle = cast.debugRunState === 'running'
        ? `RUN ${run}  •  EFFECT ACTIVE`
        : cast.debugRunState === 'cleanup'
          ? `RUN ${run}  •  WAITING FOR FULL CLEANUP`
          : `${run ? 'NEXT RUN' : 'FIRST RUN'} IN ${cast.debugRunSeconds.toFixed(1)}s  •  FPS SETTLING`;
      ctx.fillText(cycle, 384, 306);
    }
    this.badgeTex.needsUpdate = true;
  }

  private reset(): void {
    this.elapsed = 0;
    this.frames = 0;
    this.sampleCount = 0;
  }

  update(delta: number): void {
    // Phase 16: in the browser the head doesn't follow the view; the camera is the head.
    const r = this.readout;
    if (r) { const parent = inBrowserGame(this.world) ? this.camera : this.player.head; if (r.parent !== parent) parent.add(r); }
    if (!(delta > 0) || !Number.isFinite(delta)) return;
    if (this.renderer.xr.isPresenting
      && this.renderer.xr.getSession()?.visibilityState !== 'visible') return;
    this.elapsed += delta;
    this.frames++;
    if (this.sampleCount < WINDOW) {
      this.samples[this.sampleCount++] = delta * 1000;
    }
    if (this.badgeTex && this.showPanel) {
      this.liveElapsed += delta;
      this.liveFrames++;
      if (this.liveElapsed >= 0.5) {
        this.liveFps = this.liveFrames / this.liveElapsed;
        this.liveElapsed = 0;
        this.liveFrames = 0;
        this.drawBadge();
      }
    }
    if (this.elapsed < REPORT_INTERVAL) return;

    this.report();
    this.reset();
  }

  private report(): void {
    const n = this.sampleCount;
    if (n === 0) return;

    this.sorted.set(this.samples.subarray(0, n));
    const view = this.sorted.subarray(0, n);
    view.sort();

    const median = view[Math.floor(n * 0.5)];
    const p95 = view[Math.floor(n * 0.95)];
    const worst = view[n - 1];
    const fps = this.frames / this.elapsed;
    this.lastSummary = 'Last 5 sec: ' + fps.toFixed(1) + ' FPS average';
    this.lastTail = 'p95 ' + p95.toFixed(1) + ' ms  |  Worst ' + worst.toFixed(1) + ' ms';

    const info = this.renderer.info;
    const xr = this.renderer.xr;
    const presenting = xr.isPresenting;

    // Fill rate is the usual Quest bottleneck, so record what is actually being
    // rasterised: in XR that is the headset panel, not the canvas.
    let target = `${this.renderer.domElement.width}x${this.renderer.domElement.height}`;
    let views = 1;
    if (presenting) {
      const session = xr.getSession();
      const layer = session?.renderState.baseLayer;
      if (layer) target = `${layer.framebufferWidth}x${layer.framebufferHeight}`;
      views = 2;
    }

    const abilities = this.cast?.abilities;
    const active = abilities?.active ?? [];
    let instances = 0;
    for (const ability of active as Array<{ instanceCount: number }>) {
      instances += ability.instanceCount;
    }

    const sample = {
      mode: presenting ? 'xr' : 'browser',
      views,
      target,
      fps: +fps.toFixed(1),
      msMedian: +median.toFixed(2),
      msP95: +p95.toFixed(2),
      msWorst: +worst.toFixed(2),
      calls: info.render.calls,
      tris: info.render.triangles,
      points: info.render.points,
      programs: info.programs?.length ?? 0,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      abilities: active.length,
      instances,
      // Walks the particle pools, so only on the report tick -- never per frame.
      particles: this.cast?.particles.countLive(frame.uTime.value) ?? 0,
      foveation: xr.getFoveation?.() ?? null,
    };

    (globalThis as { __perf?: unknown }).__perf = sample;
    console.log('[perf] ' + JSON.stringify(sample));
  }
}
