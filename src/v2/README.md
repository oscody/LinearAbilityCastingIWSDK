# Ice VFX v2 experiment

The original `src/particles/ParticleSystem.js`, `src/effects/GroundDecals.js`,
`src/abilities/IceAbility.js`, and authored settings are preserved. This directory
contains independent copies of the two effect implementations, plus opt-in wiring.
This is not a second application scaffold.

**Since 2026-12-10 a plain URL is the normal game** (you cast, the readout
shows), the same as `?bench=off`, **with V2 effects** (`?vfx=original` for the
untouched originals). The original ice benchmark suite, which used to start on
a plain URL, now needs `?bench=on`.

- `ParticleSystemV2.js`: original particle implementation with an alternative
  SMOKE mask. Two animated 2D value-noise octaves replace three 3D simplex octaves.
  Only `ice.mist` uses this copy, through `ParticleEngineV2.js`.
- `GroundDecalsV2.js`: original decal implementation with an alternative FROST
  normal. The original snow height, ragged coverage, alpha, glints, colours, patch
  radius, growth, and lifetime remain. Analytic value-noise gradients approximate
  the relief normal instead of two additional full snow-height evaluations.
- `cheapNoiseV2.glsl.js`: signed 2D value noise and its analytic gradient.
- `VfxVersion.ts`: explicit URL opt-in; no settings preset is overwritten.
- `FrostCacheV2.js`: opt-in extension of the approved V2 frost. It bakes static
  coverage noise, snow height and normal slope once per spawned patch, then
  samples that texture. Growth, lifetime, colour, animated glints and particle
  settings stay live and unchanged. Finite texture resolution can soften detail.

These are appearance-intent approximations, not pixel-identical shader results.
Mist's noise pattern and frost's lighting detail change. Visual approval in the
headset remains required, especially for close views and moving heads.

## URLs

- `?bench=v2`: forward/reverse comparison of original shader paths, mist v2,
  frost v2, both v2, no mist/frost, and no cast. Two casts per 12-second window.
- `?bench=remaining`: forward/reverse subtraction from both-v2 to isolate the
  remaining mist, frost, shards, glitter, shockwaves, bursts, and crystals.
- `?vfx=v2&bench=off`: both-v2 with the benchmark disabled; the existing automatic
  six-second debug casting continues. Original counterpart: `?bench=off`.
- `?vfx=v2&bench=off&work=cache`: **new cached-frost candidate**, labelled
  `V2 • CACHED FROST` in the headset. The approved V2 URL above remains available.
- `?vfx=v2&bench=off&work=grid`: earlier, slower frost-grid experiment; not
  recommended. Mist pruning is also experimental and still defaults to off.
- `CastSystem.setVfxV2(mist, frost)` switches shader uniforms without recompiling
  or changing simulation settings. It requires one of the v2 opt-in URLs.

Manual `bench=off` URLs run isolated casts. The first cast waits for a five-second
baseline. After a cast, the next one waits for the ability plus every decal,
particle, burst, fissure, light, flash and shake to retire naturally, then waits
another five seconds for FPS to settle. The HUD shows `EFFECT ACTIVE`,
`WAITING FOR FULL CLEANUP`, or the countdown to the next run. Automated benchmark
suites keep their explicitly controlled cast schedules, including intentional
overlap conditions.

Benchmark CURRENT uses the copied implementations' original shader branches;
the normal original URL still uses the entirely untouched original modules.
Tests check the copies' unchanged simulation, vertex shaders, and frost coverage.

## FPS in the headset

Both manual URLs show a head-locked readout labelled ORIGINAL or V2. The large
number is app FPS over the latest half-second; the smaller lines show the last
completed five-second average and p95/worst frame intervals in milliseconds.
Higher FPS is better; lower frame intervals are better. These are application
frames, not the headset compositor's refresh rate. Visibility changes reset the
sample so taking the headset off does not become part of the next average.

The automated benchmark shows the condition, run number, live FPS and time left.
It keeps the previous run's average FPS and p95/worst visible below the current
run. The V2 comparison ends with original and V2 averages together. A new run
shows a dash until real timing samples arrive. The display itself has a small
rendering cost; compare configurations with the same display enabled.

## Repeat on the connected Quest

Run `npx tsc --noEmit`, `node --test tests/*.test.mjs`, and `npm run build` first.
With the project open in Quest Browser and an ADB developer connection:

```sh
adb -s <quest-serial> forward tcp:9223 localabstract:chrome_devtools_remote
node scripts/quest-benchmark.mjs <unused-result-stem> --v2
node scripts/quest-benchmark.mjs <another-unused-result-stem> --remaining
```

The scripts do not configure proximity or move the headset. Keep the headset worn
or explicitly manage and restore any temporary keep-awake override. The benchmark
rejects loss of visible XR. Do not take screenshots or serialize large ECS
snapshots during scored performance windows.

Stationary tests establish repeatable comparisons, not moving-gameplay approval.
For worn validation, compare original and v2 close-up and at standing height,
turn both directions, and test two overlapping casts. Record head motion, p95,
worst, visible particles, and visual defects. Do not call this complete merely
because average frame intervals improve; the 90 Hz target is 11.1 ms.

The worn-test runner requires an explicit operator confirmation:

```sh
node scripts/quest-v2-validation.mjs <unused-baseline.json> --baseline --worn
node scripts/quest-v2-validation.mjs <unused-v2.json> --worn
```

It records three roughly 20-second scenarios (close view, turning, overlap),
head poses, full-frame mean/p95/worst, and whether substantial turning and two
active casts were actually observed. `--stationary` is a diagnostic dry run,
not a substitute for worn validation. The runner restores its profiler and
casting control in `finally`. Visual approval still needs the wearer.

## Cached-frost comparison

```sh
node scripts/quest-v2-optimize.mjs <unused-cache-result.json> --cache
node scripts/quest-v2-optimize.mjs <unused-residual-result.json> --cache-residual
node scripts/quest-frost-cache-visual.mjs <unused-image-stem> <quest-serial>
node scripts/quest-frost-cache-visual.mjs <unused-solo-stem> <quest-serial> --solo
node scripts/quest-isolated-cycle.mjs <unused-cycle-report.json>
```

The cache comparison runs approved procedural frost / cached frost / cached /
procedural for singles, then overlaps. The residual test keeps cached frost on
and toggles only mist visibility for four overlap windows; mist simulation and
emission continue and visibility is restored afterwards. This is diagnostic
removal, not a shipped quality setting. Both use direct page CDP on port 9223.

The visual runner requires the cached-frost page already running in visible XR.
It pauses before casting, advances 103 fixed 1/72-second frames in small batches,
and captures actual Quest screenshots without advancing simulation between A/B.
`--solo` temporarily hides the other VFX objects, then restores them. FPS shown
in paused screenshots is **not performance evidence**; use the timed reports.

Cache maps are RGBA16F, 256 square for trail patches and 512 square for impact
patches larger than 5 m radius, with no mipmaps. Resources follow the existing
decal pool and are rebaked for each new seed. A 64 MiB texture-data budget or
unsupported float render targets falls back to procedural frost rather than
dropping patches. This budget excludes driver overhead. Tests used about
43–45 MiB at peak with no fallback. Disposal releases pooled cache targets.
New bakes run inside the next world update, not inside an external toggle;
this avoids using the XR render target outside an active frame.

The frame probe ignores offscreen renders as separate frames. Full intervals
still include baking; update timing includes bakes performed during update.
Its GPU/render fields cover only the main scene submission, not all GPU passes.
Quest GPU timer queries were unavailable in these runs.
