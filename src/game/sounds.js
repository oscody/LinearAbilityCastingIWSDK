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

// ---- Phase 12 E6: the new enemies (devlog/Phase_12_Enemies/Plan.md) ----

/** Seeded noise samples. */
const noiseBuf = (n, seed) => { const r = noise(seed); return Float32Array.from({ length: n }, () => r()); };

/** High-pass, in place (the signal minus its low-pass). */
function highpass(x, sr, hz) {
  const low = lowpass(Float32Array.from(x), sr, hz);
  for (let i = 0; i < x.length; i++) x[i] -= low[i];
  return x;
}

/** Fade in over `a` s and out over the last `b` s (0..1). */
const swell = (t, len, a, b) => Math.min(1, t / a, (len - t) / b);

/** A heavy footfall (bruiser, boss; a stalker landing, pitched up). */
export function heavyStep(sr) {
  const len = 0.28, n = Math.floor(sr * len), x = new Float32Array(n);
  const dirt = lowpass(noiseBuf(n, 61), sr, 320);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (2 * Math.PI * (48 + 40 * Math.exp(-t / 0.03))) / sr;
    x[i] = Math.sin(ph) * env(t, 0.004, 0.07) + dirt[i] * 3 * env(t, 0.002, 0.04);
  }
  return normalize(lowpass(x, sr, 900));
}

/** Raising its arms to swing (bruiser; the boss, pitched down): a rough growl. */
export function growl(sr) {
  const len = 0.55, n = Math.floor(sr * len), x = new Float32Array(n);
  const rough = lowpass(noiseBuf(n, 67), sr, 30), breath = lowpass(noiseBuf(n, 71), sr, 700);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (2 * Math.PI * (62 + 26 * (t / len))) / sr;
    let s = 0;
    for (let h = 1; h <= 8; h++) s += Math.sin(ph * h) / h;
    x[i] = (s * (0.75 + 6 * rough[i]) + breath[i] * 1.2) * swell(t, len, 0.12, 0.1);
  }
  return normalize(lowpass(x, sr, 1100));
}

/** A big arm swinging through the air (the swing lands, hit or miss). */
export function whoosh(sr) {
  const len = 0.32, n = Math.floor(sr * len), x = noiseBuf(n, 73);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, hz = 300 + 2400 * Math.sin(Math.PI * u) ** 2;
    y += (1 - Math.exp((-2 * Math.PI * hz) / sr)) * (x[i] - y);
    x[i] = y * Math.sin(Math.PI * u) ** 2;
  }
  return normalize(x);
}

/** The dash: a quick breath of air that rises and cuts off. */
export function dash(sr) {
  const len = 0.26, n = Math.floor(sr * len), x = noiseBuf(n, 211);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, hz = 500 + 3800 * u * u;
    y += (1 - Math.exp((-2 * Math.PI * hz) / sr)) * (x[i] - y);
    x[i] = y * Math.sin(Math.PI * Math.sqrt(u)) ** 1.5;
  }
  return normalize(x);
}

/** Ice breaking (a bruiser smashes a wall; a bolt hits one, pitched up). */
export function iceSmash(sr) {
  const len = 0.65, n = Math.floor(sr * len), x = new Float32Array(n), r = noise(79);
  const crack = highpass(noiseBuf(n, 83), sr, 2000);
  const shards = Array.from({ length: 7 }, () => ({ f: 2400 + 1800 * (r() + 1), at: 0.15 * (r() + 1) / 2, d: 0.06 + 0.06 * (r() + 1) }));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = Math.sin(2 * Math.PI * (45 + 35 * Math.exp(-t / 0.04)) * t) * env(t, 0.002, 0.08);
    s += crack[i] * 1.6 * env(t, 0.001, 0.05);
    for (const k of shards) { const u = t - k.at; if (u > 0) s += 0.28 * Math.sin(2 * Math.PI * k.f * u) * env(u, 0.001, k.d); }
    x[i] = s;
  }
  return normalize(x);
}

/** Ice 10× item 2: an enemy freezes solid: a quick rising crackle of ice forming. */
export function iceFreeze(sr) {
  const len = 0.42, n = Math.floor(sr * len), x = new Float32Array(n), r = noise(97);
  const fizz = highpass(noiseBuf(n, 101), sr, 3500);
  const ticks = Array.from({ length: 14 }, (_, k) => ({ at: 0.02 + 0.022 * k + 0.008 * r(), f: 3000 + 2500 * (r() + 1) }));
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / len;
    let s = fizz[i] * 0.7 * Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 0.25) / 0.05);
    for (const k of ticks) { const v = t - k.at; if (v > 0) s += 0.35 * Math.sin(2 * Math.PI * k.f * v) * env(v, 0.0005, 0.012); }
    x[i] = s * (0.6 + 0.4 * u);
  }
  return normalize(x);
}

/** Ice 10× item 1: a shard shatters a frozen enemy: a bright glassy break and tinkling bits. */
export function iceShatter(sr) {
  const len = 0.8, n = Math.floor(sr * len), x = new Float32Array(n), r = noise(103);
  const crack = highpass(noiseBuf(n, 107), sr, 2500);
  const bits = Array.from({ length: 12 }, () => ({ f: 3200 + 2600 * (r() + 1), at: 0.03 + 0.25 * (r() + 1) / 2, d: 0.04 + 0.05 * (r() + 1) }));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = crack[i] * 1.8 * env(t, 0.0008, 0.035);
    s += 0.5 * Math.sin(2 * Math.PI * (1800 - 600 * Math.min(1, t / 0.1)) * t) * env(t, 0.001, 0.05);
    for (const k of bits) { const u = t - k.at; if (u > 0) s += 0.3 * Math.sin(2 * Math.PI * k.f * u) * env(u, 0.0008, k.d); }
    x[i] = s;
  }
  return normalize(x);
}

/** A stalker marks the floor under you: a rising hiss and screech (warning). */
export function stalkerHiss(sr) {
  const len = 0.5, n = Math.floor(sr * len), x = new Float32Array(n);
  const hiss = highpass(noiseBuf(n, 89), sr, 3000);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / len;
    ph += (2 * Math.PI * (900 + 800 * u + 40 * Math.sin(2 * Math.PI * 28 * t))) / sr;
    x[i] = (hiss[i] * 1.4 + 0.45 * Math.sin(ph) + 0.15 * Math.sin(2 * ph)) * swell(t, len, 0.3, 0.06) * (0.4 + 0.6 * u);
  }
  return normalize(x);
}

/** A rough, rising-then-falling voice: the boss's roar and its death. */
function roarVoice(sr, len, seed, f0, f1, f2) {
  const n = Math.floor(sr * len), x = new Float32Array(n);
  const rough = lowpass(noiseBuf(n, seed), sr, 40), breath = lowpass(noiseBuf(n, seed + 1), sr, 900);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const f = u < 0.35 ? f0 + (f1 - f0) * (u / 0.35) : f1 + (f2 - f1) * ((u - 0.35) / 0.65);
    ph += (2 * Math.PI * f) / sr;
    let s = 0;
    for (let h = 1; h <= 12; h++) s += Math.sin(ph * h) / h;
    x[i] = s * (0.7 + 7 * rough[i]) + breath[i] * 2.2;
  }
  return lowpass(x, sr, 750);
}

/** The boss walks in, and again when it turns angry. */
export function bossRoar(sr) {
  const len = 1.3, x = roarVoice(sr, len, 97, 52, 78, 44);
  for (let i = 0; i < x.length; i++) x[i] *= swell(i / sr, len, 0.12, 0.55);
  return normalize(x);
}

/** The boss starts an attack: a low swell that grows until the blow
 *  (pitched per attack: slam lowest, charge highest). */
export function bossWarn(sr) {
  const len = 0.85, n = Math.floor(sr * len), x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / len;
    const s = Math.sin(2 * Math.PI * 110 * t) + Math.sin(2 * Math.PI * 113.5 * t) + 0.6 * Math.sin(2 * Math.PI * 165 * t) + 0.3 * Math.sin(2 * Math.PI * 220 * t);
    x[i] = s * (0.15 + 0.85 * u * u) * swell(t, len, 0.03, 0.06);
  }
  return normalize(x);
}

/** The slam lands: a deep boom and a rumble. */
export function bossSlam(sr) {
  const len = 1.1, n = Math.floor(sr * len), x = new Float32Array(n);
  const burst = lowpass(noiseBuf(n, 101), sr, 1500), rumble = lowpass(noiseBuf(n, 103), sr, 90);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (2 * Math.PI * (28 + 45 * Math.exp(-t / 0.08))) / sr;
    x[i] = Math.sin(ph) * env(t, 0.003, 0.25) + burst[i] * 2.5 * env(t, 0.001, 0.06) + rumble[i] * 9 * env(t, 0.02, 0.35);
  }
  return normalize(x);
}

/** The boss throws its bolts: three quick falling zaps and a sparkle. */
export function bossBolts(sr) {
  const len = 0.45, n = Math.floor(sr * len), x = new Float32Array(n);
  const sparkle = highpass(noiseBuf(n, 107), sr, 4000);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = sparkle[i] * 0.5 * env(t, 0.002, 0.12);
    for (let k = 0; k < 3; k++) {
      const u = t - k * 0.06;
      if (u <= 0) continue;
      const f = 300 + 900 * Math.exp(-u / 0.06);
      s += Math.tanh(3 * Math.sin(2 * Math.PI * f * u)) * 0.4 * env(u, 0.002, 0.09);
    }
    x[i] = s;
  }
  return normalize(lowpass(x, sr, 6000));
}

/** The charge starts: galloping stomps over a rising rumble. */
export function bossCharge(sr) {
  const len = 0.75, n = Math.floor(sr * len), x = new Float32Array(n);
  const rumble = lowpass(noiseBuf(n, 109), sr, 160);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = rumble[i] * 7 * swell(t, len, 0.25, 0.25);
    for (let k = 0; k < 5; k++) {
      const u = t - k * 0.12;
      if (u > 0) s += Math.sin(2 * Math.PI * (40 + 40 * Math.exp(-u / 0.02)) * u) * env(u, 0.003, 0.05);
    }
    x[i] = s;
  }
  return normalize(lowpass(x, sr, 1200));
}

/** The boss dies: a long falling roar, a boom, and rubble. */
export function bossDeath(sr) {
  const len = 2, n = Math.floor(sr * len), x = roarVoice(sr, len, 113, 70, 60, 26), r = noise(127);
  const rocks = Array.from({ length: 22 }, () => ({ at: 0.5 + 1.2 * (r() + 1) / 2, f: 60 + 90 * (r() + 1), a: 0.2 + 0.2 * (r() + 1) }));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = x[i] * swell(t, len, 0.08, 1.3);
    const u = t - 0.5;
    if (u > 0) s += 2.2 * Math.sin(2 * Math.PI * (30 + 40 * Math.exp(-u / 0.06)) * u) * env(u, 0.003, 0.3);
    for (const k of rocks) { const v = t - k.at; if (v > 0) s += k.a * Math.sin(2 * Math.PI * k.f * v) * env(v, 0.001, 0.03); }
    x[i] = s;
  }
  return normalize(x);
}

/** Phase 13: the pointer moves onto a button: a soft, short wooden tick. */
export function uiTick(sr) {
  const n = Math.floor(sr * 0.11), x = new Float32Array(n), r = noise(61); // tick ~15 ms, then silence
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    x[i] = Math.sin(2 * Math.PI * 1250 * t) * env(t, 0.0008, 0.009) + r() * 0.25 * env(t, 0.0005, 0.003);
  }
  return normalize(lowpass(x, sr, 4500));
}

/** Phase 13: a button is pressed: two bright bell notes, a fourth apart. */
export function uiConfirm(sr) {
  const n = Math.floor(sr * 0.42), x = new Float32Array(n);
  const bell = (u, f) => (u < 0 ? 0 : (Math.sin(2 * Math.PI * f * u) + 0.35 * Math.sin(2 * Math.PI * f * 2.76 * u) * Math.exp(-u / 0.05)) * env(u, 0.002, 0.12));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    x[i] = bell(t, 784) + 0.9 * bell(t - 0.07, 1046.5);
  }
  return normalize(lowpass(x, sr, 6000));
}

/** Phase 14 hold-to-charge: one step climbed. A short glassy chime that rises
 *  as it rings; played higher for each step (pitch), louder for the last. */
export function chargeStep(sr) {
  const n = Math.floor(sr * 0.3), x = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    phase += (2 * Math.PI * (660 + 220 * Math.min(1, t / 0.08))) / sr;
    x[i] = (Math.sin(phase) + 0.3 * Math.sin(2.01 * phase) + 0.12 * Math.sin(3.97 * phase)) * env(t, 0.004, 0.09);
  }
  return normalize(lowpass(x, sr, 7000));
}

/** Phase 14 hold-to-charge: the charging hum, made to loop seamlessly (every
 *  partial a whole number of cycles in 1 s). Played on a loop; its pitch and
 *  volume follow the charge (GameAudio.setHum). */
export function chargeHum(sr) {
  const n = sr, x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / n; // 0..1 over the loop
    const w = 2 * Math.PI * t;
    // 220 Hz with a fifth and a soft octave; 221 and 333 beat slowly against
    // them for a shimmering, glassy hum.
    x[i] = Math.sin(w * 220) + 0.5 * Math.sin(w * 221) + 0.35 * Math.sin(w * 330)
      + 0.25 * Math.sin(w * 333) + 0.15 * Math.sin(w * 440);
  }
  return normalize(x, 0.8);
}

/** Phase 14 overcharge gone wrong: the spell bursts in your hand. A cracking
 *  frost pop with a low thump. */
export function backfire(sr) {
  const n = Math.floor(sr * 0.5), x = new Float32Array(n), r = noise(97);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const thump = Math.sin(2 * Math.PI * (90 - 40 * t) * t) * env(t, 0.003, 0.08);
    const crack = r() * env(t, 0.001, 0.05) + r() * 0.4 * env(t - 0.04, 0.001, 0.07) * (t > 0.04 ? 1 : 0);
    x[i] = thump + 0.7 * crack;
  }
  return normalize(lowpass(x, sr, 5000));
}

/** Phase 14 puzzle 1: a brazier burning, looped (2 s, seamless): a low roar,
 *  a soft hiss and random crackles. Four play at once, one per brazier
 *  (GameAudio.setLoop), each at its own pitch; a frozen fire goes quiet. */
export function fireLoop(sr) {
  const n = Math.floor(sr * 2), m = Math.floor(sr * 0.25), total = n + m;
  const r = noise(211), rc = noise(977);
  const roar = new Float32Array(total), hiss = new Float32Array(total), crack = new Float32Array(total);
  for (let i = 0; i < total; i++) { roar[i] = r(); hiss[i] = r(); }
  lowpass(roar, sr, 160); lowpass(roar, sr, 240);
  lowpass(hiss, sr, 2500);
  for (let t = 0.01; ; ) {
    t += 0.02 + 0.1 * (rc() * 0.5 + 0.5);
    const start = Math.floor(t * sr);
    if (start >= total) break;
    const amp = 0.3 + 0.7 * (rc() * 0.5 + 0.5), decay = (0.002 + 0.008 * (rc() * 0.5 + 0.5)) * sr;
    for (let k = 0; k < decay * 6 && start + k < total; k++) crack[start + k] += rc() * amp * Math.exp(-k / decay);
  }
  const x = new Float32Array(total);
  for (let i = 0; i < total; i++) x[i] = roar[i] * 9 + hiss[i] * 0.5 + crack[i] * 0.45;
  // Seamless: the extra quarter second fades into the start, so the end runs on into it.
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = x[i];
  for (let i = 0; i < m; i++) { const f = i / m; y[i] = x[i] * f + x[n + i] * (1 - f); }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
  if (peak > 0) for (let i = 0; i < n; i++) y[i] *= 0.8 / peak;
  return y;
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
  // Phase 12 E6. Played at volume 1 at most (the boss's blows near 0.2,
  // under getting hurt), so you always hear yourself get hit.
  heavyStep: { make: heavyStep, volume: 0.41 },
  growl: { make: growl, volume: 0.37 },
  whoosh: { make: whoosh, volume: 0.39 },
  dash: { make: dash, volume: 0.36 },
  iceSmash: { make: iceSmash, volume: 0.63 },
  stalkerHiss: { make: stalkerHiss, volume: 0.51 },
  // Ice 10×: freezing and shattering (heard often: under the boss's blows).
  iceFreeze: { make: iceFreeze, volume: 0.4 },
  iceShatter: { make: iceShatter, volume: 0.5 },
  bossRoar: { make: bossRoar, volume: 0.67 },
  bossWarn: { make: bossWarn, volume: 0.41 },
  bossSlam: { make: bossSlam, volume: 0.68 },
  bossBolts: { make: bossBolts, volume: 0.36 },
  bossCharge: { make: bossCharge, volume: 0.68 },
  bossDeath: { make: bossDeath, volume: 0.56 },
  // Phase 13: menu buttons (quiet: you hear them right at your hand).
  uiTick: { make: uiTick, volume: 0.2 },
  uiConfirm: { make: uiConfirm, volume: 0.22 },
  // Phase 14: hold-to-charge steps (at your hand, like the menu sounds).
  chargeStep: { make: chargeStep, volume: 0.3 },
  // Looped while charging (GameAudio.setHum sets its level and pitch).
  chargeHum: { make: chargeHum, volume: 0.14 },
  backfire: { make: backfire, volume: 0.6 },
  // Phase 14 puzzle 1: looped, one per burning brazier (GameAudio.setLoop).
  fireLoop: { make: fireLoop, volume: 0.12 },
});
