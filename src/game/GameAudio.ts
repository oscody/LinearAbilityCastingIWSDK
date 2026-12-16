/**
 * Phase 11 G5 (devlog/Phase_11_Game/Plan.md): plays the game sounds made in
 * `sounds.js`. One AudioContext, every sound rendered into a buffer once at
 * start-up, a compressor on the master so a crowd of pops can't clip.
 * Not positional this phase (lesson 7.8: the first spatial voice stalls
 * ~25 ms loading HRTF data).
 *
 * The Quest starts the context suspended, and entering VR from the browser's
 * own button is no user gesture (lesson 7.3), so `wake()` is called on session
 * start and on every trigger press until it runs.
 */
import { SOUNDS } from './sounds.js';

export type SoundName = keyof typeof SOUNDS;

/** At most this many of one sound at once (a crowd dying together is one pop, louder). */
const MAX_VOICES = 4;
/** The same sound can't start again within this many seconds. */
const MIN_GAP = 0.04;
/** The master volume (`duck` comes back to it). */
const MASTER = 0.9;

export class GameAudio {
  /** Public for tests (its state). */
  public ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<SoundName, AudioBuffer>();
  private voices = new Map<SoundName, number>();
  private lastStart = new Map<SoundName, number>();

  constructor() {
    try {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      return; // no audio (node, old browser): every call is a no-op
    }
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.gain.value = MASTER;
    this.master.connect(comp).connect(ctx.destination);
    for (const [name, s] of Object.entries(SOUNDS) as [SoundName, (typeof SOUNDS)[SoundName]][]) {
      const data = s.make(ctx.sampleRate);
      const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      this.buffers.set(name, buf);
      this.voices.set(name, 0);
      this.lastStart.set(name, -1);
    }
  }

  get running(): boolean { return this.ctx?.state === 'running'; }

  /** Try to start the context (it needs a user gesture or an XR session). */
  wake(): void {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /** Quiet while the headset menu covers the game (lesson 7.8). */
  sleep(): void {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  /**
   * Play `name`. `loud` scales its volume (a hit on 6 imps at once is one
   * louder hit, not six). `pitch` varies it a little so repeats don't drone.
   */
  play(name: SoundName, loud = 1, pitch = 1): void {
    const ctx = this.ctx, buf = this.buffers.get(name);
    if (!ctx || !buf || !this.master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if ((this.voices.get(name) ?? 0) >= MAX_VOICES || now - (this.lastStart.get(name) ?? -1) < MIN_GAP) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = pitch;
    const gain = ctx.createGain();
    gain.gain.value = SOUNDS[name].volume * Math.min(2, loud);
    src.connect(gain).connect(this.master);
    this.voices.set(name, (this.voices.get(name) ?? 0) + 1);
    this.lastStart.set(name, now);
    src.onended = () => {
      this.voices.set(name, Math.max(0, (this.voices.get(name) ?? 1) - 1));
      src.disconnect(); gain.disconnect();
    };
    src.start();
  }

  /**
   * Phase 14: the charging hum, one looped voice. `level` 0 fades it out
   * (and it stops once silent), above 0 starts it if needed; `pitch` is its
   * playback rate. Called every frame: changes glide over ~30 ms, no clicks.
   */
  setHum(level: number, pitch: number): void {
    const ctx = this.ctx, buf = this.buffers.get('chargeHum');
    if (!ctx || !buf || !this.master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (level > 0 && !this.hum) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.master);
      src.start();
      this.hum = { src, gain };
    }
    const hum = this.hum;
    if (!hum) return;
    hum.gain.gain.setTargetAtTime(SOUNDS.chargeHum.volume * Math.min(2, level), now, level > 0 ? 0.03 : 0.06);
    hum.src.playbackRate.setTargetAtTime(pitch, now, 0.03);
    if (level > 0) { this.humSilentSince = -1; return; }
    if (this.humSilentSince < 0) this.humSilentSince = now;
    else if (now - this.humSilentSince > 0.4) {
      hum.src.stop(); hum.src.disconnect(); hum.gain.disconnect();
      this.hum = null; this.humSilentSince = -1;
    }
  }

  /**
   * Phase 14 puzzle 1: a looped sound under its own `key` (one per brazier's
   * fire), like `setHum`: `level` 0 fades it out over ~0.3 s and it stops
   * once silent a second. Called every frame; no allocation once started.
   */
  setLoop(key: string, name: SoundName, level: number, pitch = 1): void {
    const ctx = this.ctx, buf = this.buffers.get(name);
    if (!ctx || !buf || !this.master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    let loop = this.loops.get(key);
    if (level > 0 && !loop) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.master);
      src.start(0, Math.random() * buf.duration); // each starts somewhere else in the loop
      loop = { src, gain, silentSince: -1 };
      this.loops.set(key, loop);
    }
    if (!loop) return;
    loop.gain.gain.setTargetAtTime(SOUNDS[name].volume * Math.min(2, level), now, 0.1);
    loop.src.playbackRate.setTargetAtTime(pitch, now, 0.05);
    if (level > 0) { loop.silentSince = -1; return; }
    if (loop.silentSince < 0) loop.silentSince = now;
    else if (now - loop.silentSince > 1) {
      loop.src.stop(); loop.src.disconnect(); loop.gain.disconnect();
      this.loops.delete(key);
    }
  }

  /**
   * Phase 14 claim: everything goes nearly silent for `seconds`, then
   * comes back at once (so the sound played right after lands hard).
   */
  duck(level: number, seconds: number): void {
    const ctx = this.ctx, master = this.master;
    if (!ctx || !master) return;
    const g = master.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(level, now + 0.05);
    g.setValueAtTime(level, now + seconds);
    g.linearRampToValueAtTime(MASTER, now + seconds + 0.02);
  }

  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; silentSince: number }>();
  private hum: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private humSilentSince = -1;

  /** Game systems stop updating their loops while paused. Fade them out here
   *  so the menu can still play its clicks, including after a headset blur. */
  pauseLoops(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const fade = ({ src, gain }: { src: AudioBufferSourceNode; gain: GainNode }) => {
      gain.gain.setTargetAtTime(0, now, 0.015);
      src.onended = () => { src.disconnect(); gain.disconnect(); };
      src.stop(now + 0.1);
    };
    if (this.hum) fade(this.hum);
    this.hum = null;
    this.humSilentSince = -1;
    this.loops.forEach(fade);
    this.loops.clear();
  }

  dispose(): void {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
