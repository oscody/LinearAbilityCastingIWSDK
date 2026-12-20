/**
 * Phase 11 pass G3: waves (devlog/Phase_11_Game/Plan.md). Pure, no three.js,
 * node-tested. The owner of a `Waves` (GameSystem) supplies how an imp walks
 * in (`spawn`), so the rules don't know about gates or meshes.
 */

/** @param {number} w wave number (1 = first) @param {typeof import('./gameSettings.js').GAME} c */
export const waveSize = (w, c) => c.waveBase + c.wavePerWave * w;
export const spawnGap = (w, c) => Math.max(c.spawnGapMin, c.spawnGapStart - c.spawnGapDrop * w);
export const impHealth = (w, c) => 100 * (1 + c.healthGrowth * (w - 1));
/** Phase 12 E4: stalkers in wave w. */
export const stalkerCount = (w, c) => (c.stalkerFrom && w >= c.stalkerFrom ? Math.floor(c.stalkersPerWave * w) : 0);
/** Put `n` of `kind` evenly through `queue`, after the first `burst`. */
function spreadIn(queue, kind, n, burst) {
  const len = queue.length;
  for (let b = 0; b < n; b++) {
    const at = Math.min(queue.length, burst + Math.round(((b + 1) * Math.max(0, len - burst)) / (n + 1)) + b);
    queue.splice(at, 0, kind);
  }
}
/** Phase 12 E3: bruisers in wave w. */
export const bruiserCount = (w, c) => (c.bruiserFrom && w >= c.bruiserFrom ? Math.floor(c.bruisersPerWave * w) : 0);
/** Phase 12 E5: every `bossEvery`th wave has the boss. */
export const isBossWave = (w, c) => !!c.bossEvery && w > 0 && w % c.bossEvery === 0;
export const impSpeed = (w, c) => Math.min(c.speedMax, c.speedStart + c.speedGrowth * (w - 1));

/**
 * The wave loop: a break, then a wave's imps walk in (a burst, then one at a
 * time), and when all are spawned and none are left alive, a break with some
 * health back, then the next wave. The spawn queue is a list of enemy kinds
 * ('imp', 'stalker', 'bruiser', 'boss'; the spawner scales health per kind).
 */
export class Waves {
  /** @param {typeof import('./gameSettings.js').GAME} c */
  constructor(c) {
    this.c = c;
    /** @type {string[]} */
    this.queue = [];
    /** Wave number now (0 = before the first). */
    this.wave = 0;
    this.spawnTimer = 0;
    /** Seconds of break left (> 0: between waves). */
    this.breakLeft = 0;
    this.reset();
  }

  /** Back to before the first wave (`startWave`, normally 1). */
  reset() {
    this.wave = this.c.startWave - 1;
    this.queue.length = 0;
    this.spawnTimer = 0;
    this.breakLeft = this.c.firstBreak;
  }

  /** True while between waves (or before the first). */
  get onBreak() { return this.breakLeft > 0; }

  /**
   * Advance by `dt`.
   * @param {number} dt
   * @param {number} alive imps alive now
   * @param {(kind: string, health: number, speed: number) => boolean} spawn walks one in; false if it couldn't (pool full)
   * @returns {'wave' | 'cleared' | null} a wave started, or a wave was just cleared (heal now)
   */
  step(dt, alive, spawn) {
    const c = this.c;
    if (this.breakLeft > 0) {
      this.breakLeft -= dt;
      if (this.breakLeft > 0) return null;
      this.breakLeft = 0;
      this.wave++;
      this.queue.length = 0;
      const boss = isBossWave(this.wave, c);
      const share = boss ? c.bossWaveShare : 1;
      for (let i = 0; i < Math.round(waveSize(this.wave, c) * share); i++) this.queue.push('imp');
      // Bruisers and stalkers spread through the wave (never in the opening burst).
      spreadIn(this.queue, 'bruiser', Math.floor(bruiserCount(this.wave, c) * share), c.waveBurst);
      spreadIn(this.queue, 'stalker', Math.floor(stalkerCount(this.wave, c) * share), c.waveBurst);
      // Phase 12 E5: a boss wave's boss walks in first.
      if (boss) this.queue.unshift('boss');
      if (this.wave === 1 && c.firstWaveExtras) this.queue.unshift(...c.firstWaveExtras);
      // The burst walks in now.
      for (let k = 0; k < c.waveBurst && this.queue.length > 0; k++) {
        if (!spawn(this.queue[0], impHealth(this.wave, c), impSpeed(this.wave, c))) break;
        this.queue.shift();
      }
      this.spawnTimer = spawnGap(this.wave, c);
      return 'wave';
    }
    if (this.queue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        if (spawn(this.queue[0], impHealth(this.wave, c), impSpeed(this.wave, c))) this.queue.shift();
        this.spawnTimer = spawnGap(this.wave, c);
      }
      return null;
    }
    if (this.wave > 0 && alive === 0) {
      this.breakLeft = c.breakTime;
      return 'cleared';
    }
    return null;
  }
}
