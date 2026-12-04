# Mist experiments (started 2026-12-03)

## Summary (plain language)

- **Best result:** one spell went from **25.7 ms to 21.2 ms** per frame, two
  overlapping spells from **46.8 ms to 30.0 ms**. The picture is unchanged.
  The target (13.9 ms for one spell) was **not** reached.
- **Why the experiments stopped after 2 of 12:** the mist turned out to be
  invisible (see below). After experiment 2 it costs nothing to draw, so no
  further mist change can save more time. The remaining ~21 ms comes from the
  other effects (frost decals, crystals, shards, glitter, bursts), which are
  outside this mist goal.
- **Noise caveat (added later the same day):** identical code later measured
  19.3 / 21.2 / 21.4 ms for one spell, so run-to-run noise is about ±2 ms, not
  1.5. The **two-spell** gains (−6.8 and −10.0 ms) are clearly real; the
  **one-spell** gains (−2.4 and −2.1 ms) are near the noise and less certain.
- **What worked:** (1) checking the cheap soft-edge value before the costly
  noise, and (2) skipping the mist draw entirely while it cannot be seen.
- **What didn't:** nothing was tried and undone. The first attempt at (2)
  broke a test that guards the copied simulation code, so it was moved to
  `ParticleEngineV2` instead.
- **Decision (owner, 2026-12-03): keep the mist off for now.** Making it
  visible is parked as later work (see the plan's later-work list).
- **Original question:** should the mist be visible? Today it
  never is, because the depth texture it needs was never built. Fixing that
  brings the look back **and the cost back**, and then real mist optimisation
  would be needed.
- **Next:** find what makes up the remaining ~21 ms (frost is the main
  suspect from V16-B), then the overlapping-spells goal.

Goal: make the V2 mist cheaper to draw on Quest 3 until one spell (close view)
averages 13.9 ms per frame (72 FPS) or less, without cutting the mist's particle
count, size or lifetime and without touching `settings.js`. One change at a
time, each measured with `scripts/quest-measure.mjs` (see the
`quest-measure` skill). Starting point: one spell 25.7 ms, two overlapping
spells 46.8 ms (two baseline runs, `Session-2026-12-03.md`).

## Big finding before any change: the mist is invisible today

The mist's "soft edge" step reads a scene depth texture (`uSceneDepth`) that
**nothing ever creates**: it stays `null`. three.js then reads an empty texture
(depth 0), and the soft-edge math returns 0 for every mist pixel. So every mist
pixel is fully transparent and thrown away, **after** the expensive noise
pattern has been computed for it.

Proof on the Quest (2026-12-03): froze a spell with 1,093 live particles and
took a headset screenshot with the mist on, then with the mist mesh hidden.
Outside a capture glitch, only 0.19% of pixels differed, which is JPEG noise.
So the mist adds nothing visible today but still costs GPU time.

This is not a V2 bug: the original `ParticleSystem.js` has the same soft edge
and the same missing texture. The shards, glitter and burst spheres
(`BurstSphere.js`) use it too, so they are **probably** invisible as well. Only
the mist was checked with screenshots. That means the
looks approved earlier never included the mist. **Making the mist visible
again** (by creating the depth texture, or dropping the soft edge) **is a design
decision for the owner**: it changes the look and will add cost back. These
experiments keep today's look exactly.

## Experiments

| # | What was tried | One spell mean ms | Two spells mean ms | Kept? |
| --- | --- | ---: | ---: | --- |
| base | baseline, two runs | 25.7 / 25.9 | 48.0 / 46.8 | — |
| 1 | Check the soft edge before the noise | **23.3** (−2.4) | **40.0** (−6.8) | Kept |
| 2 | Skip the mist draw while it cannot be seen | **21.2** (−2.1) | **30.0** (−10.0) | Kept |

### 1. Check the soft edge before the noise: KEPT

- **What:** in `src/v2/ParticleSystemV2.js`, the fragment shader now computes
  the cheap soft-edge value (one texture read) first and drops the pixel if it
  would be invisible anyway. Before, it computed the noise pattern first and
  only then multiplied by the soft edge.
- **Why it's safe:** the final see-through amount is noise × fade × opacity ×
  soft edge. If the soft edge part is 0, the result is 0 whatever the noise
  says, so the picture is exactly the same.
- **Numbers:** one spell 25.7 → 23.3 ms (p95 43.4 → 34.9), two spells
  46.8 → 40.0 ms. Both tagged NEW BEST, well beyond the 1.5 ms noise.
  Report: `devlog/measurements/quest-v2-2026-12-03T13-28-00-633Z.json`.
- **What's left:** the mist is still drawn and depth-tested, and each pixel
  still runs the shader up to the texture read, so mist still costs something.

### 2. Skip the mist draw while it cannot be seen: KEPT

- **What:** `src/v2/ParticleEngineV2.js` now turns the mist material off
  (`material.visible = false`) whenever the scene depth texture is missing.
  Particles are still emitted and simulated with the same count, size and
  lifetime; they just are not sent to the graphics chip.
- **Why it's safe:** with no depth texture, the soft edge is 0 for every mist
  pixel (shown before experiment 1), so the mist cannot appear. The moment
  someone builds the depth texture, the mist is drawn again automatically.
- **First try failed a test:** putting the check inside the copied
  `ParticleSystemV2.flush()` broke the test that proves the copy simulates
  exactly like the original. Moved to the engine wrapper; all 21 tests pass.
  It uses `material.visible`, not `mesh.visible`, so CrystalBench's own
  mist on/off switch still works.
- **Numbers:** one spell 23.3 → 21.2 ms (p95 34.9 → 28.7), two spells
  40.0 → 30.0 ms. Both NEW BEST.
  Report: `devlog/measurements/quest-v2-2026-12-03T13-30-32-129Z.json`.
- **Meaning:** mist drawing now costs nothing. The ~21 ms left is everything
  else, so further mist experiments cannot reach 13.9 ms.
