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
    this.master.gain.value = 0.9;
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

  dispose(): void {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
