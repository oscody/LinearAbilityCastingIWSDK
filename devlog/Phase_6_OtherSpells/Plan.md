# Phase 6: the other spells

**Started:** 2026-12-06. Branch `Phase_6_OtherSpells`.

The source has six spells. Only ice was ported (Phases 3-5). This phase brings the
others over one at a time, each checked before the next.

## Owner decisions (2026-12-06)

- **Thunder first.** It is the smallest, and it is aimed as a line like ice.
- **Right B cycles spells.** Two short buzzes on a switch, and the panel shows the
  spell's name. Each spell keeps its own level and its own cooldown.
- **Full power first.** Each spell comes over exactly as the source has it.
  Levels come later, once it runs fast enough on the Quest.

(Numbering: the 2026-09-22 port plan called this Phase 5 and the UI Phase 6.
Phase 5 became ice spell levels, so the other spells are Phase 6 here.)

## Order

| # | Spell | Aim | Status |
|---|---|---|---|
| 1 | Thunder (Storm Lance) | line | **ported, seen in the emulator**; Quest check pending |
| 2 | Beam (Nova Beam) | line | to do |
| 3 | Meteor (Cinder Fall) | line | to do (large: volumetric fire shader) |
| 4 | Snare | circle | to do; needs the ZoneIndicator (circle aim) |
| 5 | Glacier | circle | to do; overlaps ice levels 5-10, decide what makes it different |

## Step 1: Thunder

**What changed**
- `src/abilities/ThunderAbility.js` and `src/materials/LightningMaterial.js` copied
  from the source with only `three` → `@iwsdk/core`, plus port notes.
- `AbilityManager`: thunder registered; `PORTED_ELEMENTS` lists the spells that
  exist; `warm(element)` builds one instance up front.
- `CastSystem`: builds thunder and compiles its shaders at start, so the first
  bolt can't hitch. `cast()` takes the spell's name.
- `AimSystem`: right B = next spell (not while aiming); release casts the chosen spell.
- `PerfSystem` panel: shows `THUNDER READY` / `ICE L10 READY` (no level for a
  spell without levels). Not seen yet: the panel only appears with `?bench=off`.
- Lightning material: `forceSinglePass` (it was transparent + double-sided, so drawn
  twice; additive, so one pass looks the same).

**The big catch: Thunder was invisible at first.** The floor burns showed, but not
the bolt, sparks, motes, smoke or debris. They all use the "soft particle" fade,
which reads a scene depth texture the port never builds, so the fade is 0
everywhere. This is the same cause as the invisible ice mist
(`Phase_3_IceCrystalDebug/Mist-experiments.md`).

Fix, for thunder only, so ice looks exactly as before:
- `softFade()` in `common.glsl.js`: a fade distance of 0 or less now means "no soft
  edge". Every existing (positive) value behaves as before.
- The bolt and thunder's four particle systems use their source fade distances only
  while a depth texture exists, else 0. When the depth texture is built (D2) they
  get the original look back by themselves.

**Not fixed, shared with ice:** the burst spheres (`BurstSphere.js`, the flash
at the hand and the shell at the impact) still use a fixed 0.6 m fade, so they are
still invisible for both spells. Making them visible changes ice's look as well, so
that is the owner's call.

**Checked (emulator, 2026-12-06):** B switches ice → thunder (level shows 0, its own
0.5 s cooldown); the trigger fires it; bolt, sparks, burns and ground ring show
(`images/emulator-thunder-bolt.png`); it finishes cleanly; no console errors.
`tsc` clean, 36 tests pass.

**Testing note:** in the emulator's `xr set-gamepad-state`, B is button **4**, not 5
(VR_BEST_PRACTICES 8.17).

**Still to check on the Quest:** how it looks worn, frame time while a bolt is out,
and whether the bolt starting at a fixed point (1.28 m up, 0.55 m in front of
your feet, as in the source) feels right, or should leave from your real hand.

### Quest check (2026-12-06)

Loaded over USB (`https://localhost:8081/?bench=off&vfx=v2&work=cache`), cast by
script (`debugHold`), headset unworn.

- **Works:** B switches to thunder; the panel reads `THUNDER READY`, then counts
  down. The bolt, sparks, floor burns and ground ring all show
  (`images/quest-thunder-bolt.jpg`; two bolts there, the first still fading).
- **No new shaders compiled during casts** (63 programs before and after), so
  building thunder at start works.
- **Too slow.** Frame time between XR frames, aimed 10 m ahead, 1.2 s window per bolt:

  | Window | Mean | p95 | Worst | Frames over 25 ms |
  |---|---|---|---|---|
  | Idle | 11.6 ms | 14.4 | 19.1 | 0 |
  | Bolt 1 | 15.0 ms | 20.0 | 23.7 | 0 |
  | Bolt 2 | 22.7 ms | 31.5 | 39.9 | 12 |
  | Bolt 3 | 22.6 ms | 33.6 | 43.6 | 13 |

  The 90 Hz budget is 11.1 ms (72 Hz: 13.9 ms). A bolt roughly doubles frame time.
  Not yet known which part costs most: the bolt's wide glow (9 filaments x 2 passes,
  starting 0.55 m in front of the face, so it covers a lot of screen), the smoke
  (large, non-additive), or the sparks. Next: hide one part at a time and re-measure.

## Step 2: make Thunder fast enough (measure-and-fix loop)

**Owner request (2026-12-06):** "use a loop and fix it", then do the levels.

**Goal.** One full-power bolt (the top level), aimed 10 m ahead, headset still:
mean frame time during the bolt **≤ 13.9 ms** (72 Hz budget, the same target as
ice), and **no more than 2 frames over 25 ms** per bolt. Idle today is 11.6 ms.

**Ground rules**
- Measure on the Quest only, at least 2 runs per change. Never trust one worst
  frame (VR_BEST_PRACTICES 8.16).
- First find the cost, then fix it: hide one part at a time and re-measure.
- Prefer fixes the eye can't see (draw once instead of twice, fewer hidden
  particles, a cheaper shader path with the same look). A fix that **changes the
  look** is listed for the owner, with before/after headset screenshots.
- Ice must not get slower or look different.

**Harness:** `thunderperf.mjs` (scratchpad; copy into `scripts/` once stable):
fires 5 bolts 2.7 s apart, 10 m ahead, and reports mean / p95 / worst / frames over
25 ms for each 1.2 s bolt window, plus idle, plus shader programs before and after.
An optional "hide" list turns one part off in the page before the run.

**Parts to hunt (one at a time):** bolt glow pass · bolt core pass · sparks · motes ·
smoke · debris · floor burns and scorches · the point light · the screen flash.
(Bolt 1 ran at 15 ms but bolts 2 and 3 at 22.7 ms. Scorches live 6.5 s and smoke
2.2 s, so leftovers piling up from the previous bolt is suspect number one.)

**Loop, one pass per iteration**
1. Measure (baseline or the last change).
2. If the goal is met twice in a row: stop, write it up, ask the owner to look.
3. Otherwise pick the biggest remaining cost and make one change.
4. Type check, tests, commit, log the numbers here.

**Escape (so the loop can't spin forever):** stop and report if 8 passes give no
progress, or if the only remaining fixes change the look. In that case the
owner decides what may change.

## Step 3: Thunder levels (0-10)

Same system as ice (`src/config/levels.js`): level 10 = today's full spell
(`settings.thunder`); lower levels are short lists of overrides. No new code
forms yet (ice had Shard and Frost); thunder levels only change settings.
**Proposed ladder, which the owner can change:**

| Lv | Name | What changes |
|---|---|---|
| 0 | Spark | 1 thin filament, 10 m, small floor burns, no smoke, no ring, dim light |
| 1 | Jolt | 2 filaments, 11 m, sparks along the bolt |
| 2 | Fork | 3 filaments that fan out more at the end, 12 m |
| 3 | Arc | 4 filaments, 14 m, burns + dark scorch marks |
| 4 | Charged | 5 filaments, 15 m, motes hang in the air, brighter |
| 5 | Storm Lance | 6 filaments, 16 m, more sparks at the strike (the impact shell returns with the depth texture) |
| 6 | | 7 filaments, 18 m, smoke off the scorched floor |
| 7 | | 8 filaments, 20 m, debris chips |
| 8 | | + the shockwave ring at the end |
| 9 | | 9 filaments, 22 m, stronger flash and light |
| 10 | Storm Lance (full) | exactly `settings.thunder`, 24 m |

**Code needed**
- `ThunderAbility` and `LightningMaterial` read `this.config` (the level-merged
  settings, as ice does) instead of `settings.thunder`.
- `levels.js`: a `thunder` list; tests: the thunder ladder grows (range,
  filaments) and every override names a real thunder setting.
- X / Y already change the level of whichever spell is selected; the panel
  shows `THUNDER L5` once thunder has levels.
- Check on the Quest: levels 0, 5 and 10 look right, and none is slower than 10.

### Loop log

Each row is the mean frame time over five bolt windows (1.2 s each), on the Quest,
aimed 10 m ahead. "Over 25" = frames over 25 ms across all five bolts.

**Pass 1, part hunt (2026-12-06).** Baseline twice: 21.7 / 20.6 ms (idle 11.1).
Then one part hidden per run:

| Hidden | Bolt mean | Over 25 |
|---|---|---|
| nothing (baseline) | 21.7 / 20.6 | 53 / 43 |
| bolt glow pass | 21.5 | 50 |
| bolt core pass | 19.6 | 37 |
| sparks | 21.4 | 49 |
| motes | 22.6 | 73 |
| **smoke** | **12.6** | **3** |
| debris | 21.3 | 46 |
| floor burns + scorches | 17.3 | 9 |
| burst spheres | 19.8 | 29 |
| screen flash | 19.8 | 45 |

**The smoke is almost the whole cost.** It is faint (6% opacity) but each puff is
a quad up to ~2.4 m wide, about 110 alive at once, and every pixel of every puff runs
three layers of 3D noise (`fbm3`). Floor burns are second (~4 ms).

Also: the first run compiled 7 shader programs during the casts (56 → 63), so
building thunder at start misses some parts. A first-bolt hitch; fix in a later pass.

**Pass 1 fix:** `cheapSmoke` option in `ParticleSystem` (one noise octave instead
of three), used by thunder's smoke only. Ice's mist is unchanged.
Result: **13.9 / 14.1 ms** (over 25: 15 / 14). Look check pending.

**Pass 2: shaders compiled on the first bolt (2026-12-06).** Logged which programs
appeared during casts: the bolt's two passes, three floor-mark types (scorch, arc,
shockwave), the storm burst, and one more (probably the aim arrow). **Shaders
compiled before VR starts are not the ones VR uses** (VR draws both eyes in one pass,
a different program), so the start-up compile in `CastSystem.init` did nothing for VR.
Fix: a VR warm-up in the first frames of a session (`CastSystem.warmInXR`, and the
arrow and line in `AimSystem`). Two traps on the way:
- warm-up decals at the player's feet were out of view, so never drawn → moved 3 m
  ahead of the eyes;
- the first VR frames have a long time step, so a decal spawned before
  `decals.update` was aged out in the same frame and never drawn → the warm-up runs
  after the services update.

Result: **no programs compiled during casts** (64 → 64 on the first run). Bolt mean
14.1 / 14.0 ms, over 25 ms: 14 / 9 (about 2-3 per bolt). Goal not met yet.

**Pass 3: what was left (2026-12-06).** Part hunt again, one run each: hiding floor
burns → 11.9 ms, hiding burst spheres → 12.2 ms, everything else ~14 (no change).
The burst spheres are **invisible today** (they fade by the missing depth texture,
like the mist), yet cost ~2 ms a bolt. Fix: `BurstSystem.spawn` skips bursts while
no scene depth texture exists. Nothing visible changes, for ice either (its bursts
were invisible too), and they come back by themselves with the texture.

Result: **12.6 / 12.5 ms, 0 frames over 25 ms** (two runs). **Step 2 goal met
twice.** From 21.7 / 20.6 ms at the start.

**Ice check (2026-12-06).** `quest-measure` refused to run (headset resting 11 deg
up). Instead the same script cast ice (level 10) at one fixed pose. Four early runs
read 16.2-17.6 ms against 13.5-14.1 on master, and bisecting pointed at the burst
skip. But an A/B of only `BurstSphere.js`, back to back after fresh reloads, read
13.6 / 14.0 ms (bursts on) against 13.5 / 13.8 (bursts off): **ice is not slower.**
The slow runs came from a page session that took over 3 minutes to start (cause
unknown). Thunder re-checked in the good session: **12.3 / 12.7 ms, 0 over 25.**

**Look check:** `images/quest-thunder-after-speed-loop.jpg` (one bolt, frozen) next
to `images/quest-thunder-bolt.jpg` (before; two bolts). Bolt, burns and ring look the
same. The smoke is too faint to tell apart in a screenshot; **owner to confirm
worn.** Panel FPS with a bolt frozen on screen: 88 (was 44).

**Step 2 done.**

### Step 3 done (2026-12-06): Thunder levels 0-10

- `ThunderAbility` reads `this.config` (level-merged) instead of `settings.thunder`;
  the bolt material gets the same config through its sync state.
- `levels.js`: the thunder ladder from the table above (level 10 = `{}`, exactly
  `settings.thunder`). Tests: the top is the settings block, every key is real,
  range grows, filaments and cooldown never shrink, the ring first appears at 8
  (38 tests pass).
- X / Y change thunder's level when thunder is selected; the panel reads
  `THUNDER L0` ... `THUNDER L10`.

**Quest (same session, 5 bolts each):**

| Level | Bolt mean | Over 25 ms |
|---|---|---|
| 0 | 11.9, then 11.1 | 0 |
| 5 | 11.6 | 0 |
| 10 | 15.4, then 13.3, 12.5 | 3, 0, 0 |

(The first level-10 run is the outlier; two repeats are inside the goal.)

Screenshots: `images/quest-thunder-level-00.jpg` (one thin filament, small burns),
`-05.jpg` (six filaments), `-10.jpg` (full bolt and ring). In the level-5 shot the
white bands are the aim arrow: the headset had switched to **hand tracking**, and a
pinch counts as the trigger, so a hand in view of the unworn headset was aiming and
casting. Not a bug, but it leaks into scripted shots.

**Owner to check worn:** how levels 0-10 feel, whether the ladder is right, and the
smoke (one noise octave now).

## Concept sketches for every spell (owner rule, 2026-12-06)

Every spell gets a concept folder like ice's: see `concept/README.md` for the
routine (port → speed loop → sketches approved → levels) and the first-draft
ladders for Beam, Meteor, Snare and Glacier. Thunder's sketches:
`concept/thunder/overview.png`.

## Step 4: Thunder v2 ladder, Spark → Arc → Storm (owner said yes, 2026-12-06)

Build the approved concept (`concept/thunder/v2/`) as a loop: one piece per
pass, each pass = build → `tsc` + tests (`check.sh`) → Quest check (look +
frame time) → commit → log here.

**How it fits the code (no new spell class):** the lightning shader draws a bolt
between any two points, so every v2 form is the same bolt pointed differently.
- `ThunderAbility` learns a *hand pose* (the real hand and a 3D target) passed
  through `AbilityManager.cast(..., pose)`. `_axisPoint` becomes a plain lerp
  between hand and target (matches the shader exactly).
- **Extra bolts**: 3 more bolt slots per thunder instance (own glow + core
  materials, same shader so no new compiles). Used by fork, chain hops and sky
  strikes; each slot lives ~0.3 s. Up to 6 extra draw calls, only while in use.
- Level-only keys (like ice's `form`): `form: 'spark' | 'arc'`, `fork`,
  `chain`. New real setting: `skyStrikes` (full = 5, so level 10 stays exactly
  `settings.thunder`).
- Spark and Arc aim with the hand line (like ice's shard), Storm with the floor
  arrow. Arc is the first **held** spell: the cast starts on press, follows the
  hand while held (max 2 s), ends on release; cooldown counts from release.

| Pass | Piece | Done when |
| --- | --- | --- |
| A | hand pose + Spark 0-1 (bolt from the real hand to where it points) | spark visible from the hand on the Quest, ≤ 12 ms |
| B | extra bolt slots + Fork (2) + Chain (3) | two spots / hops visible, no new shader compiles |
| C | Arc 4: live wire held from the hand, burns follow the sweep | holds, follows, lets go, no stuck bolt |
| D | Storm 5-6: today's bolt, re-laddered | matches the sketch |
| E | Sky strike 7, thunderclap 8 | bolt from the sky at the end point, ring at 8 |
| F | Rolling storm 9-10 | strikes roll down the line; level 10 ≤ 13.9 ms mean, ≤ 2 frames over 25 ms per cast |
| G | Full Quest sweep 0-10 + bug hunt (spam casts, switch spells mid-cast, hold arc into cooldown) | every level checked, numbers logged |

**Escape:** if a piece can't reach its goal after 3 passes, log why, leave it
out (row stays like v1) and tell the owner, rather than looping forever.
Clouds overhead are optional: only if level 10 has time left in the budget.

### Step 4 loop log

**Pass A (hand pose + Spark 0-1): done.**
- The whole v2 ladder is now the data in `levels.js` (rows 2-10 carry `fork`,
  `chain`, `skyStrikes` for later passes); new setting `skyStrikes: 5`; 39 tests pass.
- `ThunderAbility.setPose()`: Spark fires from the real hand to where its ray
  meets the floor (or `range` along it, in the air: no floor marks then).
  `_axisPoint` is now a plain lerp between the ends (same as the shader).
- Aim: Spark/Arc use the hand line like ice's shard; always legal.
- Bugs found on the Quest and fixed: (1) big blue wedges near the hand where the
  bolt points away from the eye; (2) a flat square glow bar at the hand. Shader:
  thin edge-on segments, taper the first 30 cm (lesson 2.11). Spark kinks
  calmed (`jitter 0.18`, `pinch 0.3`) so it reads as a clean zap close up.
- Quest, 5 sparks at 5 m: **L0 11.1 ms, L1 11.1 ms** (the 90 fps cap), 0 frames
  over 25 ms, no new shaders (63 → 63).
- Watch in pass G: once, a frozen first cast had its group hidden and a hand
  7 m away; not reproduced (the headset had been moved, maybe a real pinch).
  **Explained in pass C** (the VR warm-up hid a pooled instance in use).
- Picture: `images/quest-thunder-v2-spark-L1.jpg`.

**Pass B (extra bolts + Fork 2 + Chain 3): done.**
- 3 extra bolt slots per thunder cast (own small ribbon, glow + core, same
  shader: still 63 programs) and a queue of up to 8 bolts that take turns.
  The cast stays alive until its last extra bolt has gone; the main bolt
  keeps its own hold-and-fade timing (`_mainFade`).
- Fork: a second spark from the hand, beside the first. Chain: two hops arc
  along the floor from the hit, each with a burn and sparks.
- Bug found and fixed: level 3 still forked. The reused merged settings kept
  level 2's `fork` key (lesson 4.16, `Ability.refreshConfig`).
- Quest, 5 casts at 5 m: **L2 11.2 ms** (1 frame over 25 ms in 5 casts),
  **L3 11.1 ms** (0), no new shaders.
- Pictures: `images/quest-thunder-v2-fork-L2.jpg`, `quest-thunder-v2-chain-L3.jpg`.

**Pass C (Arc 4, the held live wire): done.**
- The first held spell: the cast starts on the press, follows the hand while
  the trigger is down (`ThunderAbility.steer`), ends on release (`letGo`) or by
  itself after 2 s; cooldown (0.5 s) counts from the release. A lost controller
  lets go too. While held: burns where it touches the floor (every 0.25 s or
  every 0.5 m it moves), sparks there, a rumble and a light hum in the hand.
- Bugs found and fixed: (1) **the VR warm-up hid a cast**: its last frame hides
  the warmed pooled instance, and a cast in the first frames of VR was using
  it, so that cast stayed invisible (the pass A mystery; lesson 1.12 extended).
  (2) Spark streaks shed right at the hand looked like blue wedges close to
  the eye: hand-fired bolts now shed only from their last two thirds.
- Checked on the Quest: one hold = one cast; the wire follows a 50° sweep;
  letting go blows it out (gone in < 1 s); holding past 2 s ends it and it
  does not restart until a new press; a short tap works.
- Quest: **held sweep 11.2 ms** (p95 12.7-13.3, 0 frames over 25 ms, 3 runs);
  taps 11.5 ms; no new shaders.
- Test harness note: after a page reload the Quest browser sometimes stays in
  2D and `launchXR` hangs; entering VR through `questthunder.mjs` works.
- Picture: `images/quest-thunder-v2-arc-L4.jpg`.

**Pass D (Storm 5-6): done.** No code: rows 5 and 6 are the old ground bolt
re-laddered (3 filaments and burns at 5; 6 filaments, scorch and motes at 6).
- Quest, 5 bolts at 10 m: **L5 11.1 ms, L6 11.2 ms**, 0 frames over 25 ms, no
  new shaders. Pictures: `images/quest-thunder-v2-storm-L5.jpg`, `-L6.jpg`.
- Owner question: Storm still left the source's fixed "hand" point (1.28 m
  up, 0.5 m ahead), while Spark and Arc leave the real hand. **Owner: "should
  come from hand"** -- done in pass E.

**Pass E (Storm from the hand, Sky strike 7, Thunderclap 8): done.**
- Owner's call: Storm fires from the real hand too; it still aims with the
  floor arrow and lands just above the arrow's end (`endHeight`).
- Sky strikes: extra bolts from 12 m up, straight down, 3 filaments; each
  lands with sparks, a burn, a light punch, a small jolt and flash. One slams
  the end point at 7 and 8 (the ring at 8 is the existing shockwave); 4 and 5
  roll down the line at 9 and 10, nearest first, 0.15 s apart.
- Bug found and fixed: Storm's six filaments from the hand drew blue wedges
  right at the eye again. Every bolt now grows in thinly over its first 80 cm
  (was 30 cm).
- Quest, 5 casts at 10 m: **L7 12.3 ms** (0 over 25 ms), **L8 12.9 ms** (1 in
  5 casts), no new shaders. First look at 9/10 (pass F): L9 13.8, L10 13.3.
- Test harness: after a reload the page reloads itself once more a few seconds
  later (and drops out of VR), so wait ~10 s before testing.
- Picture: `images/quest-thunder-v2-sky-L7.jpg`.

**Pass F (Rolling storm 9-10 + speed): done.**
- First numbers: L9 13.6-13.8 ms (casts up to 14.8), L10 13.3-13.6.
- Hide one part at a time (L9): flash, sparks: no change; smoke −1.2 ms;
  **all decals −2.5 ms**. By decal type (L10): electric burn (ARC) −2.2 ms,
  scorch and ring ~0. Fewer burns (`arcRate` 0.6) did not help: the cost is
  per pixel, not per burn.
- Fixes: (1) sky strikes no longer add their own burn + scorch (they land on
  the already-burnt line; small gain); (2) the ARC decal shader does 5 noise
  lookups per pixel instead of 11 and discards pixels outside the burn's edge
  before the vein noise (the shared `ridged()` always ran 4 octaves).
  Lesson 1.18 extended.
- Quest, 5 casts at 10 m, twice each: **L9 12.3 / 12.5 ms, L10 13.0 / 12.6 ms**
  (goal ≤ 13.9 met twice), at most 2 frames over 25 ms in 5 casts, no new
  shaders. The burns look the same.
- Picture: `images/quest-thunder-v2-storm-L10.jpg` (hand bolt, sky strikes,
  ring, burns).

**Pass G (full Quest sweep + bug hunt): done. Step 4 complete.**
- First sweep was invalid: a screenshot freeze from pass F was still on, so
  no spell updated (everything "11 ms", ice "20 ms" from frozen leftovers).
  `thunderperf.mjs` now undoes any freeze before measuring.
- Quest, 5 casts per level, one session (5 m for 0-4, 10 m for 5-10):

  | Level | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | ms | 11.1 | 11.1 | 11.1 | 11.1 | 11.5 | 11.1 | 11.2 | 12.1 | 13.1 | 12.9 | 13.9 / 12.8 / 13.2 |
  | over 25 ms | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 / 0 / 0 |

  Level 10 is under 13.9 ms in all three runs, but the margin is thin when it
  is cast every 3 s (casts get slower one after another, 11.8 -> 13.9: the
  smoke and sparks of earlier casts still in the air). One cast alone:
  11.8-12.3 ms. One shader compiled once on an early cast in one session; not
  reproduced, no slow frame.
- Bug hunt (`questbugs.mjs`): 8 casts of 9/10 with no cooldown 0.2 s apart;
  all 11 levels back to back; switch to ice mid-cast; a held Arc retired by
  two other casts while held (lets go, cooldown starts); Arc held past 2 s
  (no restart). Afterwards: nothing active, no visible thunder groups or extra
  bolts, nothing queued, **0 errors**.
- Ice unchanged: L0 11.1 ms, L10 13.2 / 13.3 ms (was 13.5-14.0).
- Owner to try worn: the feel of each form (Spark aim, Arc hold and sweep,
  sky strikes), and whether the hum while holding the Arc is welcome.

## Integration: Thunder v2 + Phase 7 arena (2026-12-06)

Owner: "create an integration branch and do the work there". Branch
`Integration_Thunder_Arena`, made from `Phase_6_OtherSpells` (54cb740), with
`Phase_7_Arena` (e1ff4c1) merged in. Neither source branch was changed; the
arena worktree (`../LinearAbilityCastingIWSDK-arena`) was left alone.

- One conflict, `ThunderAbility._axisPoint`: kept the v2 lerp between the
  hand and impact points; the arena's platform lift (`casterY`) is already in
  `_handPoint`, so both changes survive.
- Follow-up so the v2 hand forms respect the arena's ground height: a Spark or
  Arc aimed at the platform stops on its top (0.3 m), not inside it; "grounded"
  and every floor mark, chain hop and sky-strike point use `floorY()`.
- The arena's `caster-height` test lends Thunder's `_handPoint`/`_impactPoint`
  to its plain Ability (the v2 axis calls them). 57 tests pass, tsc clean.
- Quest, in the arena (feet on the platform, 25 draw calls idle): Thunder L0,
  L4, L8 11.1 ms; **L10 11.9 / 12.0 ms**; ice L10 11.1 ms; 0 frames over 25 ms,
  no new shaders. A Spark aimed 1 m ahead lands on the platform top, grounded.
  Frame time depends on how much floor burn fills the view (the headset sat
  higher and level here than in pass G), so compare in the same pose.
- Picture: `images/quest-integration-arena-thunder-L10.jpg`.
- Not done: arena steps 5-6 from its own plan (`devlog/Phase_7_Arena/Plan.md`),
  push, merge to master.
