/**
 * Phase 11 pass G5: the game's sounds, made in code (devlog/Phase_11_Game/Plan.md;
 * the owner's rule: no sound files). Each is a pure function from a sample
 * rate to mono samples, rendered once at start-up. Seeded noise, so every
 * load sounds the same. No three.js, no Web Audio here: node-tested
 * (VR_BEST_PRACTICES 7.7: a NaN once shipped silence, so the tests check
 * every sample is finite and each sound is audible).
 */

/** Small seeded random in [-1, 1) (mulberry32). */
function noise(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Attack-then-exponential-decay envelope at time t (s). */
const env = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/** One-pole low-pass, in place. */
function lowpass(x, sampleRate, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); x[i] = y; }
  return x;
}

/** Scale so the loudest sample is `peak`, and fade the last 20 ms to
 *  silence so no sound ends with a click. */
function normalize(x, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  const tail = Math.min(x.length, 960); // 20 ms at 48 kHz
  for (let i = 0; i < tail; i++) x[x.length - 1 - i] *= i / tail;
  return x;
}

/** A spell lands on an imp: a short dull thud with a little grit. */
export function impHit(sr) {
  const n = Math.floor(sr * 0.12), x = new Float32Array(n), r = noise(11);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = 140 - 60 * (t / 0.12);
    x[i] = Math.sin(2 * Math.PI * f * t) * env(t, 0.002, 0.035) + r() * 0.35 * env(t, 0.001, 0.012);
  }
  return normalize(lowpass(x, sr, 2400));
}

/** An imp dies: a bright pop that drops in pitch, and a puff. */
export function impPop(sr) {
  const n = Math.floor(sr * 0.22), x = new Float32Array(n), r = noise(23);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = 900 * Math.exp(-t / 0.05) + 180;
    ph += (2 * Math.PI * f) / sr;
    x[i] = Math.sin(ph) * env(t, 0.001, 0.06) + r() * 0.4 * env(t, 0.001, 0.03);
  }
  return normalize(lowpass(x, sr, 5000));
}

/** An imp hits you: a low thump and a scratchy bite. */
export function youHurt(sr) {
  const n = Math.floor(sr * 0.3), x = new Float32Array(n), r = noise(37);
  const grit = lowpass(Float32Array.from({ length: n }, () => r()), sr, 1800);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = 70 + 50 * Math.exp(-t / 0.04);
    x[i] = Math.sin(2 * Math.PI * f * t) * env(t, 0.003, 0.09) + grit[i] * 1.6 * env(t, 0.002, 0.05);
  }
  return normalize(x);
}

/** A wave starts: a short rising horn call (two notes, a fifth apart). */
export function waveStart(sr) {
  const n = Math.floor(sr * 0.9), x = new Float32Array(n);
  const note = (t, f0, at, len) => {
    const u = t - at;
    if (u < 0 || u > len) return 0;
    const e = Math.min(1, u / 0.04) * Math.min(1, (len - u) / 0.12);
    let s = 0;
    for (let h = 1; h <= 5; h++) s += Math.sin(2 * Math.PI * f0 * h * u) / (h * h * 0.8);
    return s * e;
  };
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    x[i] = note(t, 196, 0, 0.32) + note(t, 294, 0.3, 0.6);
  }
  return normalize(lowpass(x, sr, 3000));
}

/** A wave is cleared: a soft rising chime (three notes). */
export function waveCleared(sr) {
  const n = Math.floor(sr * 0.9), x = new Float32Array(n);
  const notes = [523.25, 659.25, 783.99];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const u = t - k * 0.12;
      if (u > 0) s += (Math.sin(2 * Math.PI * notes[k] * u) + 0.3 * Math.sin(4 * Math.PI * notes[k] * u)) * env(u, 0.005, 0.25);
    }
    x[i] = s;
  }
  return normalize(x);
}

/** Game over: three falling notes and a low rumble. */
export function gameOver(sr) {
  const n = Math.floor(sr * 2.2), x = new Float32Array(n), r = noise(53);
  const rumble = lowpass(Float32Array.from({ length: n }, () => r()), sr, 120);
  const notes = [392, 311.13, 233.08];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const u = t - k * 0.32;
      if (u > 0) s += (Math.sin(2 * Math.PI * notes[k] * u) + 0.5 * Math.sin(2 * Math.PI * notes[k] * 0.5 * u)) * env(u, 0.01, k === 2 ? 0.6 : 0.22);
    }
    x[i] = s + rumble[i] * 4 * env(t, 0.05, 0.6);
  }
  return normalize(x);
}

/** Every game sound by name, with its playback volume (balanced by measured
 *  loudness, VR_BEST_PRACTICES 7.6: see the test that prints RMS × volume). */
export const SOUNDS = Object.freeze({
  impHit: { make: impHit, volume: 0.35 },
  impPop: { make: impPop, volume: 0.45 },
  youHurt: { make: youHurt, volume: 0.8 },
  waveStart: { make: waveStart, volume: 0.32 },
  waveCleared: { make: waveCleared, volume: 0.4 },
  gameOver: { make: gameOver, volume: 0.55 },
});
