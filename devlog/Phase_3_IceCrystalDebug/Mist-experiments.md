# Mist experiments (started 2026-12-03)

**Summary:** _(written when the experiments finish)_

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
