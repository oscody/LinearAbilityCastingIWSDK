# Phase 9: the other powers (2026-12-06)

Branch `Phase_9_OtherPowers` (from `Phase_8_ArenaGame`, f369a67: Thunder v2 +
arena makeover). Same routine as Thunder (`devlog/Phase_6_OtherSpells/Plan.md`
steps 1-4, `concept/README.md` "The routine for each spell").

Source: `/Users/bogle/Dev/VR/open_source/LinearAbiltyCastingThreeJS/src`
(`abilities/BeamAbility.js` 989 lines, `MeteorAbility.js` 1,081,
`SnareAbility.js` 856, `GlacierAbility.js` 1,319, their materials, and
`effects/ZoneIndicator.js` for the circle aim). Settings for all four already
live in `src/config/settings.js`.

## Owner decisions (2026-12-06)

- **Order:** Beam, Meteor, Snare, Glacier.
- **From the hand:** Beam and Meteor leave from the real hand like Thunder;
  Snare and Glacier are planted where you aim (circle aim), with a short
  streak from the hand to show where.
- **Glacier stays its own spell and keeps its name** (ice levels 5-10 are also
  called Glacier; that's accepted).
- ~~Sketches: all 4 at once, then stop for the owner's OK.~~ **Changed
  (2026-12-06, owner away): "run while I'm gone and not stop until it
  completes all the spells".** The loop draws the sketches (ladders growing
  through forms, per the owner rule) and goes straight on to build every
  level of every spell. The owner reviews everything at the end; any ladder
  can still be redone then.
- **Never stop early:** if a spell hits its escape (speed loop stuck, or a
  port that won't run), log it, list it for the owner, and move to the next
  spell or pass.

## Loop 1 (this loop): port + speed, then sketches

One pass per iteration, in this order. Each pass: build it, `check.sh` (tsc +
tests), test on the Quest (screenshot + frame time with the perf harness),
fix bugs, commit, log here.

| Pass | What |
|---|---|
| B1 | **Beam port** at full power from the hand: `BeamAbility` + `BeamMaterial` (`three` → `@iwsdk/core`), registered, warmed at start (no shader compile on first cast), B cycles to it, fires on release. Quest: visible, no errors, frame time. |
| B2 | **Beam speed loop** until one full-power cast is fast enough (goal below). |
| M1 | **Meteor port** from the hand (lobbed on its arc from the hand). Includes `MeteorMaterial`, `VolumetricFireMaterial`, `GroundFissures` if used. |
| M2 | **Meteor speed loop.** |
| Z0 | **Circle aim:** port `ZoneIndicator`; the hand ray picks a point on the floor within range, the circle shows there while the trigger is held; a short streak from the hand on cast. |
| S1 | **Snare port** on the circle aim. |
| S2 | **Snare speed loop.** |
| G1 | **Glacier port** on the circle aim. |
| G2 | **Glacier speed loop.** |
| K | **Concept sketches for all four** (`devlog/Phase_6_OtherSpells/concept/<spell>/`: a sketch per level 0-10, overview, script, README), each ladder **growing through forms** with an evolution around 4-5 like ice and Thunder v2 (owner rule). Then **stop and ask the owner**. |

**Speed goal (per spell, same as Thunder):** one cast at full power, aimed at
its full range, headset still: mean frame time **≤ 13.9 ms** and **≤ 2 frames
over 25 ms** per cast, 2 runs in a row. Ice and Thunder must not get slower
(spot-check ice L10 and thunder L10 after each spell).

**Speed loop method:** hide one part at a time, re-measure, fix the biggest
cost. Prefer fixes the eye can't see; a fix that changes the look is listed for
the owner with before/after headset pictures. At least 2 runs per change;
same-session A/B (VR_BEST_PRACTICES 1.20).

**Escape:** a spell's speed loop stops after 8 passes with no progress, or when
only look-changing fixes remain: log it, move on to the next spell, and list it
for the owner. If a port can't be made to work at all (e.g. a shader that
won't run on the Quest) after 3 tries, that spell is written up and skipped;
the loop goes on with the next one.

After K the same loop continues with Loop 2 (no stop).

## Loop 2 (same loop, straight after K): levels

Passes L-B, L-M, L-S, L-G (one spell each, can take several iterations):
levels 0-10 from the sketched ladder (`levels.js` + tests), every level
checked on the Quest (look + frame time: level 10 ≤ 13.9 ms mean, ≤ 2 frames
over 25 ms per cast), bug hunt (spam, switch spell mid-cast, cooldowns), like
Thunder pass G.

**Stop:** only when all four spells' levels are done (or each has hit its
escape and been written up). Then report to the owner in simple terms.

## Log

**B1 (Beam port): done 2026-12-06.** `BeamAbility.js` + `BeamMaterial.js`
from the source (`three` → `@iwsdk/core`), plus port notes:
- Fires from the real hand to the floor arrow's end (`setPose`, the same
  route as thunder's Storm: `floorPose()`), landing `endHeight` (1 m) above
  the floor there. `_axisPoint` is a plain lerp, as the shader draws it.
- Soft fade off while there is no scene depth texture (the thunder bug), for
  the beam passes and its 4 particle systems.
- `forceSinglePass` on the six additive, double-sided passes.
- Reads `this.config` (level-merged settings) everywhere, ready for levels.
- Registered; built and compiled at start with thunder (`WARMED` in
  `CastSystem`); `prepareWarm()` fades it out so the warm-up draws nothing.
- Quest: visible and correct (`quest-beam-port.jpg`), no shader compiled
  during casts (97 → 97 programs), no errors.
- **Too slow:** idle 11.1 ms; 4 casts 10 m ahead, 2.2 s window each:
  **28.6 and 29.5 ms mean, 214 and 210 frames over 25 ms**. Cast 1 ~21 ms,
  later casts ~32 ms (the harness's hand is at the eyes, as for thunder, so
  the beam's start fills the view).
- Harness: `scripts/perf/spellperf.mjs <element> [hide] [casts] [level]
  [dist]` (any spell; hide `m0`..`m5` meshes, particle names, decals,
  bursts, flash, lights, shake).
