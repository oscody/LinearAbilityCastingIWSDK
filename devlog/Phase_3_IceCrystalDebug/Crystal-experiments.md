# Crystal experiments (started 2026-12-03)

**Summary (2026-12-03, goal reached after 6 experiments):**

- **Best result:** one spell, close view, **13.1 ms and 13.5 ms** in two runs.
  The target was 13.9 ms (72 FPS) and the start was about 20 ms. Two
  overlapping spells: **15.9 / 16.2 ms**, down from about 30 ms. That is still
  2 ms over the target.
- **What worked (both kept, V2 only, in `src/v2/IceCrystalsV2.js`):**
  1. *Noise from a 3D texture* (exp 4): the crystal patterns are read from a
     ready-made noise texture instead of being recalculated for every pixel.
     About 3 ms. Look: cracks are a bit softer and more marbled.
  2. *Depth prepass* (exp 6): an invisible copy of the crystals draws first,
     so the expensive ice shading runs only on the nearest crystal surface at
     each pixel. About 2.5 ms for one spell and 4.5 ms for two. Look: the
     crystals look more solid and a little darker, and you no longer see
     crystals through each other.
- **What didn't work:**
  * Lower precision (exp 2 and 3) was fast but turned the crystals white and
    blocky.
  * Skipping switched-off lights (exp 1 and 5) helped by 1.2–1.7 ms every
    time and cannot change the look. It was still undone each time because
    the gain is smaller than the 2.5 ms noise margin. It is parked as a patch.
- **What to try next:**
  * ~~A wearer should check that both look changes are acceptable.~~ **Done
    2026-12-03: the owner tested in the headset and approved the look.**
  * ~~Add the parked light skip.~~ Done as experiment 7 (kept): one spell
    11.9 / 12.4 ms, two spells 14.8 / 15.6 ms, about 1 ms short of the target.
  * Foveated rendering, or running the headset at 72 Hz. Both are outside this
    crystal-only goal.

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
| 3 | Medium precision except the noise | 18.8 | 27.7 | Undone (no gain, look broke) |
| 4 | Noise from a 3D texture | **15.6** | **20.4** | **Kept** (look: softer cracks) |
| 5 | Exp 4 + skip switched-off lights | 14.5, 14.3 | 19.4, 18.5 | Undone (within noise) |
| 6 | Exp 4 + depth prepass | **13.1, 13.5** | **15.9, 16.2** | **Kept** (look: more solid) |
| 7 | Exp 6 + skip switched-off lights | **11.9, 12.4** | **14.8, 15.6** | **Kept** (owner's call, look unchanged) |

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

### 3. Medium precision except the noise: UNDONE (no gain, look broke)

- **What:** medium precision for the crystal shader, but the noise functions,
  the positions fed into them, and the vertex shader kept at full precision.
- **Look (checked before measuring):** the blocky pattern from experiment 2 was
  gone, but the crystals were still washed out nearly white. Screenshot diff
  **40.2%** of pixels (floor 0.64%). `images/crystal-exp3-mediump-except-noise.jpg`.
  So something besides the noise also needs full precision. The most likely
  part is the sky lighting (environment-map lookup), which over-brightens.
- **Numbers:** one spell 18.8 ms, two spells 27.7 ms: no better than the best
  (18.7 / 27.6), within noise.
- **What this proves:** experiment 2's ~3 ms gain came from running **the noise
  itself** at medium precision, and that is exactly the part that breaks the
  look. So the noise maths is the expensive part (about 3 ms), and lower
  precision is not a safe way to cut it. Next: make the noise itself cheaper.
- **Tool note:** the first measuring attempt for this experiment (and one for
  experiment 2) printed nothing and saved nothing. Cause unknown. The tool
  now always prints a final line if it ends without a result.

### 4. Noise from a 3D texture: KEPT (look changed a little)

- **What:** `src/v2/IceCrystalsV2.js` (hooked in `CastSystem.cast()` on the V2
  path) builds one tileable 3D noise field once, when the crystal shader is
  first compiled: 64x64x64 half-float, gradient (Perlin) noise repeating every
  16 noise units. The four noise calls in the ice shading (cracks: ridged x4,
  veins: fbm x3, rime: fbm x3, sparkle: x1) now read that texture, one read per
  octave, with the same octave counts, frequency steps and weights as before.
  The original simplex noise was recomputed from scratch for every octave.
  Tests check that the texture tiles seamlessly, stays in range, and that each
  replaced call exists exactly once in the original shader.
- **Numbers:** one spell **15.6 ms** (p95 19.4), two spells **20.4 ms**
  (p95 25.9). NEW BEST by 3.1 ms and 7.2 ms.
- **Look:** same crystals, colours, depth, rim glow and birth glow. The
  **cracks are softer and more marbled**, with fewer crisp web-like crack
  lines, because Perlin noise filtered from a texture has gentler ridges than
  computed simplex noise. Screenshot diff **14.8%** of pixels (floor 0.64%;
  the broken experiments were 40–50%).
  `images/crystal-exp4-texture-noise.jpg` vs `images/crystal-reference-before.jpg`.
  **Approved by the owner in the headset (2026-12-03).**
- **Watch:** one 66 ms frame in the close-view window (p95 was 19.4). Building
  the texture takes 262,144 noise samples on the headset's CPU at the first
  compile, which may cause a one-time stutter. If so, build it at load time.

### 5. Texture noise + skip switched-off lights: UNDONE (within noise)

- **What:** experiment 1's light skip, added on top of experiment 4. It cannot
  change the look (a light at zero adds exactly nothing). A quick 2D view
  confirmed the shader compiled and the crystals drew.
- **Numbers (two runs):** one spell 14.5 and 14.3 ms (0.4–0.6 ms from the
  target), two spells 19.4 and 18.5 ms. Against experiment 4 (15.6 / 20.4)
  that's about 1.2 ms and 1.5 ms better: within the 2.5 ms noise margin.
- **Why undone:** "keep only on NEW BEST". Its log entries are marked
  `excluded` so code that's no longer there doesn't set the bar.
- **Worth noting for the owner:** across four runs (experiments 1 and 5) the
  light skip has helped every time, by 1.2–1.7 ms, and it can't change the
  look. It is very likely a real gain that this noise margin can't confirm.
  Patch: `parked/crystal-exp5-lightskip-on-texture-noise.patch`.

### 6. Depth prepass: KEPT (target reached; look changed)

- **What:** `upgradeIceMeshesV2()` in `src/v2/IceCrystalsV2.js` (called in
  `CastSystem.cast()` on the V2 path) adds an invisible copy of each crystal
  mesh as a child. It has the same geometry and shares the same instance
  matrices, but a material that writes only depth, no colour, and it draws just
  before the crystals. The real ice shader then runs only where its surface
  is the nearest one. Before, it ran for every back face and every crystal
  hidden behind another, often several times per pixel. The ice vertex shader
  doesn't move vertices, so the depths line up exactly.
- **Numbers:** run 1: one spell **13.1 ms** (p95 15.6), two spells
  **15.9 ms** (p95 19.3). The scorecard tagged two spells NEW BEST (−4.5 ms).
  One spell came in at −2.5 ms, exactly on the noise edge. Run 2 confirmed it:
  13.5 / 16.2 ms. **Both runs pass the 13.9 ms target for one spell.**
- **Look:** same crystals, shapes and layout. They now look **more solid and
  a little darker green**. The pale glow from crystals behind showing through
  the front ones is gone, and so are the back walls seen through a crystal.
  Screenshot diff vs experiment 4: **18.9%** of pixels (floor 0.64%).
  `images/crystal-exp6-depth-prepass.jpg` vs `images/crystal-exp4-texture-noise.jpg`.
  **Approved by the owner in the headset (2026-12-03).**
- **Why kept:** NEW BEST on two spells, the target met twice, and no breakage.

### 7. Skip switched-off lights, on top of experiments 4 and 6: KEPT

- **Context:** after the goal finished, the owner tested the look and said go
  on with the two-spell case, starting with the parked light skip.
- **What:** the parked patch from experiment 5, re-applied as it was. It cannot
  change the look, because a light at zero adds exactly nothing.
- **Numbers (two runs):** one spell **11.9 / 12.4 ms**, two spells
  **14.8 / 15.6 ms**. Against experiment 6 (13.1 / 13.5 and 15.9 / 16.2), that
  is about 1.1 ms and 0.9 ms faster. The scorecard calls it within noise.
- **Why kept anyway:** across six runs over three experiments (1, 5 and 7),
  the light skip has been faster every time, by 1–1.7 ms, and it has zero
  look risk. That's a real gain that the 2.5 ms single-run noise margin is too
  coarse to confirm. Kept as the owner's next step, not as a NEW BEST.
- **Two spells:** now 14.8–15.6 ms, still about 1–1.7 ms over 13.9.
