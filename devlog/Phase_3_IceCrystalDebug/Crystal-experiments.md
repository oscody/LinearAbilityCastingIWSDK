# Crystal experiments (started 2026-12-03)

**Summary:** _(written when the experiments finish)_

Goal: make the V2 ice crystals cheaper to draw on Quest 3 until one spell
(close view) averages 13.9 ms or less. Never change the number, size, shape,
placement or timing of the crystals, never change `settings.js`, keep the fog
off. Changes live under `src/v2/` and only the `vfx=v2` path uses them; the
original `IceMaterial.js` and `IceAbility.js` stay untouched.

Why the crystals: with everything hidden the Quest holds 11.1 ms; crystals
alone 16.1 / 21.7 ms; crystals + lights 18.5 / 26.4 ms
(`Part-hunt-2026-12-03.md`).

## Facts found before experimenting

- **Shadows are off** in the renderer (`shadowMap.enabled = false`), so the
  crystals' `castShadow` costs nothing.
- **"Back faces and front faces in two passes" already happens.** three draws
  any transparent `DoubleSide` material as a back-face pass and then a
  front-face pass (`forceSinglePass` is false). Nothing to gain there.
- **Per crystal pixel**, the ice patch computes about 11 octaves of 3D simplex
  noise (cracks: ridged ×4, veins: fbm ×3, rime: fbm ×3, sparkle: ×1), then
  full PBR lighting: the environment map plus a loop over all 6 pooled point
  lights, most of which sit at intensity 0. All of this runs twice (back and
  front faces).
- Scores to beat: same-code runs measured 19.3 / 20.1 / 21.2 / 21.4 ms for one
  spell (best 19.3) and 29.7 / 29.7 / 30.0 / 31.2 ms for two spells.
  "NEW BEST" needs more than 2.5 ms below the best.

## Experiments

| # | What was tried | One spell mean ms | Two spells mean ms | Kept? |
| --- | --- | ---: | ---: | --- |
| 1 | Skip point lights that are switched off | 18.7, 18.8 | 28.1, 27.6 | Undone (within noise) |
| 2 | Medium precision for the whole crystal shader | 15.9 | 22.5 | Undone (look broke) |

### 1. Skip point lights that are switched off: UNDONE

- **What:** a V2 wrapper (`src/v2/IceCrystalsV2.js`, hooked in
  `CastSystem.cast()` on the V2 path) changed the crystal shader's light loop
  to skip any point light whose colour × intensity is zero. Such a light adds
  exactly nothing, so the picture cannot change; no screenshots were needed.
  A test checked that only the point-light loop changed. Confirmed on the Quest
  that both crystal sets used the new shader.
- **Numbers (two runs):** one spell 18.7 and 18.8 ms; two spells 28.1 and
  27.6 ms. Against the average of the unchanged runs (20.5 / 30.2 ms), that is
  about 1.7 ms and 2.3 ms faster, which is probably a real but small gain. It
  does not beat the best run (19.3 ms) by the 2.5 ms noise margin, so it never
  scored NEW BEST.
- **Why undone:** the rule is "keep only on NEW BEST".
- **Kept for later:** the full code is in
  `parked/crystal-exp1-lightskip.patch.txt`. It may be worth combining with
  another change, where the total gain clears the noise margin.

## How look changes are checked

A spell is frozen in the headset with the same crystals every time: random
numbers are seeded, the spell is cast from a fixed point in a fixed direction,
the game loop is paused and stepped exactly 72 frames (1 s), then a headset
screenshot is taken. Doing this twice with no code change gave **0.64%** of
pixels differing by more than 24 grey levels (average difference 1.74 of 255).
That is the noise floor: a real look change has to stand well above it.
Reference: `images/crystal-reference-before.jpg` and `…-repeat.jpg`.

### 2. Medium precision for the whole crystal shader: UNDONE (look broke)

- **What:** set the V2 crystal material to `precision = 'mediump'`. The Quest's
  GPU does 16-bit maths about twice as fast as 32-bit.
- **Numbers:** one spell **15.9 ms** (p95 20.0), two spells **22.5 ms**
  (p95 30.2). Scored NEW BEST by a wide margin.
- **Look:** badly broken. The crystals turned almost white and flat, the dark
  green-blue depth disappeared, and blocky square patterns replaced the fine
  cracks and veins. Screenshot diff: **49.9%** of pixels changed (floor 0.64%).
  `images/crystal-exp2-mediump.jpg` vs `images/crystal-reference-before.jpg`.
- **Why:** the 3D noise behind the cracks, veins, rime and sparkle relies on
  32-bit precision (its permutation maths works on numbers up to ~83,000).
  At 16 bits it falls apart, cracks and veins fill every pixel, and the glow
  terms push the crystals to white.
- **Why undone:** a broken look is not acceptable, even though it was fast.
  Its log entry is marked `excluded`, so it never counts as the best score.
- **Learned:** precision is a big lever (about 3 ms one spell, 5 ms two). The
  next experiment keeps the noise at full precision and lowers only the rest.
