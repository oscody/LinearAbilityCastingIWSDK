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

**B2 (Beam speed loop): done 2026-12-06. Goal met twice: 13.8 / 13.8 ms,
0 frames over 25 ms** (3 casts 10 m ahead; from 28.6-30.9 ms).

| Pass | Change | Cast mean |
|---|---|---|
| hunt | hide smoke → 13.7; everything else ±1 ms | 28.2 |
| 1 | `cheapSmoke` (one noise octave, as thunder) | ~20 |
| 2 | no steam within `smokeClear` 3 m of the caster (puffs at your feet grew ~3.5 m round your head) | 16.3-16.6 |
| 3 | orb filaments 2 noise octaves, not 4 (~2 ms: the orb is ~0.4 m from the eyes); steam half the puffs at twice the opacity (`smokeRate` 90 → 45, `smokeOpacity` .07 → .13, impact puff 55 → 28) | **13.8, 13.8** |

- Also: a first-cast shader compile (the `DUSTRING` floor mark) fixed by
  adding it, and `CRACK` for meteor, to the VR warm-up. Now 0 programs
  compiled during casts.
- Hand 0.35 m in front of the eyes (new `debugHold.fwd`, env `FWD`) vs at
  the eyes: no difference (17.0 vs 16.6 before pass 3).
- Spot checks after: thunder L10 at 24 m **11.2 ms** (was 11.5-11.7), ice
  L10 casts 2-3 **13.2 / 12.8**. Ice's *first* cast compiled 5 shaders and
  ran at 26 ms: ice's material is upgraded on its first cast by design
  (`CastSystem` comment), pre-existing, not from beam. **For the owner:**
  warm ice too?
- Look: `quest-beam-after-speed.jpg` vs `quest-beam-port.jpg`: the same.
  Panel FPS with a beam frozen on screen: 70 (was 31). **Owner to check
  worn:** the steam (fewer, denser puffs; none at your feet) and the orb.
- Measurement traps found (lessons 8.20 changed, 8.21 new): a hide stub
  without `shake.rumble` threw and stopped every system while frames kept
  drawing (runs read as free); and two game tabs were open, so reloads hit
  the hidden one. The harness now refuses runs where casts didn't fire;
  `qreload` follows one tab and waits for a new `timeOrigin`. The pass-1 and
  pass-2 numbers may have come from the stale tab; pass 3's are confirmed on
  fresh code.

**M1 (Meteor port): done 2026-12-06.** `MeteorAbility`, `MeteorMaterial`,
`VolumetricFireMaterial`, `RibbonGeometry` from the source, plus:
- Thrown from the real hand to `endHeight` above the floor arrow's end, on
  the source's arc (`setPose`, `_launchPoint`, `_arcPoint`).
- **The fire would have been invisible:** its ray march clips on the scene
  depth texture, which doesn't exist here, so every pixel was discarded.
  New `uUseDepth` uniform: off while there's no texture, and the hull's own
  depth test on instead (hides it behind walls and the floor).
- The trail faced IWSDK's *local* `camera.position`; now the camera's world
  position.
- Soft fade off without a depth texture (4 particle systems); fire drawn in
  one pass (`forceSinglePass`); `this.config` everywhere; warmed at start
  (`prepareWarm`: one tiny rock under the floor, no fire).
- Quest: rock, lava seams and the volume fire trail all show
  (`quest-meteor-port.jpg`); 0 shaders compiled during casts (107 → 107).
- **Too slow:** 3 casts 10 m ahead, 3 s windows: **37.1 and 34.8 ms mean,
  209 and 229 frames over 25 ms**.

**M2 (Meteor speed loop): done 2026-12-06. Goal met twice: 12.2 / 12.5 ms,
0 / 2 frames over 25 ms** (3 casts 10 m ahead, 3 s windows; from 34.8-37.1).

| Pass | Change | Cast mean |
|---|---|---|
| hunt | hide smoke → 15.4; others ±1 | 36 |
| 1 | smoke: `cheapSmoke`, none within `smokeClear` 3 m of the hand, half the puffs (`smokeRate` 70 → 35, `burstSmoke` 70 → 35) at about twice the opacity (.12 → .22) | 15.9-16.9, ~11 frames over 25 per cast |
| hunt 2 | every part hidden: still a ~100 ms frame. Logged frames: **every frame while the rock flies was ~100 ms**. The `.trailMesh` hide had done nothing (the spell sets its visibility each frame); hiding the fire by `material.visible`: **11.6 ms in flight, 0 over 25** | |
| 2 | fire trail never within `trailClear` 3 m of the hand (its hull is a ~7 m wide camera-facing strip: at your face every pixel ray-marched the volume), and `trailSteps` 35 → 16 | **12.2, 12.5** |

Live trials (in-flight mean): 35 steps 56-66 ms; octaves 3: no gain; 14
steps: 33-48; clear 2 m: 18.6; clear 4 m: 15.2; clear 4 + 20 steps: 14.1;
**clear 3 + 16 steps: 13.4-14.5**; clear 3 + 20: 14.8-15.7.
(`scripts/perf/meteor-flight.js` via `scripts/perf/qrun.mjs`.)

- Also: first-cast compiles gone (fissure passes now drawn 1 m under the
  floor in the VR warm-up): 104 → 104 programs.
- Spot checks: thunder L10 at 24 m 11.4 ms, beam 13.8 ms, 0 over 25.
- Look: `quest-meteor-after-speed.jpg` vs `quest-meteor-port.jpg`. **Look
  changes for the owner:** the fire starts 3 m from your hand (the rock's
  first 3 m have no flame behind it; the launch flash covers it), it is a bit
  grainier (16 samples), and the smoke is fewer, denser puffs.

**Z0 (circle aim): done 2026-12-06.** `ZoneIndicator` from the source
(`three` → `@iwsdk/core`); `AimSystem` shows it instead of the arrow for
spells whose `ELEMENT_META.cast` is `zone` (Snare, Glacier), sized by the
spell's `zoneRadius` at its level, with the dashed reach ring round the
caster. Same aim maths as the arrow (the source's design: an area spell works
from the far end of the line), and the cast gets the hand pose through
`floorPose()`, so each area spell can draw its streak from the hand.
- Port changes: sits on the real ground (`setGround(groundHeightAt)`: the
  arena floor at the target, the platform under the caster) instead of a
  fixed 3.5 cm; both quads drawn once (`forceSinglePass`); compiled at start
  and drawn in the VR warm-up with the arrow.
- Quest (aim switched to snare by script, held 10 m ahead): the circle shows
  on the floor, the arrow doesn't, 90 FPS (`quest-zone-aim.jpg`).

**S1 (Snare port): done 2026-12-06.** `SnareAbility` + `SnareMaterial` from
the source, aimed with the circle (Z0):
- The leash (the source's own "streak") leaves the real hand (`setPose`)
  and clings to the real ground; the trap's centre and field sit on the
  ground at the target (`floorY`), not at y = 0.
- Soft fade off without a depth texture (cage + 4 particle systems); cage
  and field drawn once (`forceSinglePass`); `this.config` everywhere (the
  materials take it through their state); warmed at start (`prepareWarm`
  fades it out).
- Quest: cage, rim arcs and field (`quest-snare-port.jpg`), the leash
  racing from the hand (`quest-snare-leash.jpg`). No errors.
- Speed as ported: 3 casts at 10 m, **13.7 / 14.1 ms, 0 frames over 25**.

**S2 (Snare speed): done 2026-12-06. 11.2 / 11.1 ms, 0 frames over 25**
(3 casts at 10 m, fresh page, 0 shaders compiled during casts).
- Hunt: hiding smoke → 11.1 (idle); cage −0.6, decals −0.9, field and
  particles ~0.
- One change: `cheapSmoke` on snare's smoke, as on the other three.
  Smoke only, the cage and field are untouched; **owner to check the smoke
  worn** (as for thunder).

**G1 (Glacier port): done 2026-12-06.** `GlacierAbility`, `GlacierMaterial`,
`FrostFieldMaterial` from the source, on the circle aim:
- Crown centre, frost field and curtain on the real ground (`floorY`);
  launch flash from the real hand (`setPose`); the frost front that races
  from the caster along the floor is the "streak".
- Soft fade off without a depth texture (curtain + 4 particle systems);
  field and curtain drawn once; `this.config` everywhere; warmed at start
  (`prepareWarm`: one tiny crystal of each shape under the floor).
- Quest: the crown of crystals, frost along the path
  (`quest-glacier-port.jpg`), no errors, 0 shaders compiled during casts.
- **Too slow:** 3 casts at 10 m, 4.5 s windows: **42.5 / 42.3 ms, ~95
  frames over 25 per cast**.

**G2 (Glacier speed): done 2026-12-06. One cast 13.9 / 13.7 ms (was ~42).**
Part hunt (3 casts at 10 m): hiding the mist took it to 14.7 ms, the floor
marks to 17.6; both together 11.9 (idle 11.1). Crystals, field, curtain and
small particles cost little.
- **Mist:** cheap smoke (one octave), none within 3 m of the caster along the
  front, and smaller, fewer, more opaque puffs (`mistSize` 1.1 → 0.6,
  `mistRate` 240 → 70, `mistOpacity` 0.055 → 0.24, `burstMist` 70 → 35).
  Halving the count alone did nothing; the size was the cost.
- **Frost marks (bug, all frost users):** each frost patch bakes a texture
  into a 64 MB cache, but the texture stayed parked on the dead, pooled
  decal. Glacier lays ~120 patches a cast, so the cache filled within a few
  casts and new patches fell back to the slow live shader (615 of 1,280 on
  one page), worse the longer the page ran. `FrostCacheV2` now frees a dead
  decal's texture for the next bake: 0 fallbacks, 30 MB in use. Test added.
- **Fewer patches:** `trailFrostRate` 2.2 → 0.9, rime collars on 15% of the
  ring blades (new `frostCollarChance`, source 0.5), `rimeRate` 3 → 1.2.
- FROST decals added to the VR warm-up (also used by ice).
- **Harness:** the resting right controller held its trigger and fired extra
  casts ("4 of 3 casts fired"). New test-only `AimSystem.debugIgnorePad`,
  on during perf runs. `.name` hides now hide the material too (the spell
  sets the object's visibility every frame). `scripts/perf/config-trial.js`
  tries settings live on the Quest without a reload.
- Runs, 3 casts 11 s apart: 14.0 (0 over 25), 13.9 (0), 13.7 (1). Spot
  checks after the decal change: beam 12.1, meteor 11.9, snare 11.2.
- **Look changes for the owner:** less, smaller cold mist, none at your feet;
  fewer frost patches along the path and round the blades. Crown unchanged
  (`quest-glacier-after-speed.jpg`).

**K (concept sketches): done 2026-12-06.** In
`devlog/Phase_6_OtherSpells/concept/<spell>/`, each with a sketch per level,
`overview.png`, its script and a README (ladder table, ranges, what each
level would take to build). The four scripts share `concept/sketch-lib.mjs`
(the Thunder v2 look). Every ladder grows through three forms with the
evolution at 4-5; level 10 is the ported spell.
- **Beam:** Ray (0-3) → Lance (4, held and swept: new code, like Thunder's
  live wire) → Nova (5-10).
- **Meteor:** Ember (0-3, no fire volume: cheap) → Boulder (4, chunks skid
  on: new) → Meteor (5-10). A second meteor is left as an idea, not a level.
- **Snare:** Mark (0-3) → Tether (4) → Cage (5-10); all parts exist.
- **Glacier:** Rime (0-3, frost then thorns) → Wall (4, rises as a wave) →
  Crown (5-10); all parts exist.
- Not approved yet: the owner asked the loop not to stop, so Loop 2 builds
  these ladders as drawn. Anything the owner changes later is a settings edit
  in `levels.js` (or new code for the held lance and the chunks).

**L-B (Beam levels): done 2026-12-06.** `LEVELS.beam` (11 rows) as sketched:
Ray 0-3 (flash, charge orb, hot spot, coils), Lance 4 (held), Nova 5-10
(column, discs, burn line + steam, molten, dust and shock rings, full).
- New in `BeamAbility`: `coils`/`rings`/`orbSize` 0 hide those parts;
  zero-size floor marks are skipped; `burstSmoke` (level-only); the held
  **Lance** (`form: 'lance'`: `steer`, `letGo`, `holding`, burns dragged
  under the moving end, up to `lifetime` 2.5 s); `visibleDuration`, so the
  cooldown starts when the beam has gone (owner rule: never two of your own
  spells up at once). Level 10 now cools 3.6 s from the cast (2.0 on screen
  + the source's 1.6), not 1.6.
- `AimSystem`: `lance` is a held form like thunder's `arc` (`isHeldForm`).
- Tests: every key real, top = `settings.beam`, one new part per level,
  width/range/cooldown grow.
- Quest, 2 casts per level, at each level's range: **11.1 ms (L0) ... 12.1
  ms (L10), 0 frames over 25, 0 shaders compiled.** Pictures:
  `quest-beam-L0.jpg` (thin ray), `-L4-lance.jpg` (held, swept right),
  `-L7.jpg` (column, discs, coils).
- **Bug hunt:** changing level (left X/Y) while holding a lance or thunder's
  arc made the release fire a second cast on top of the held one (the
  release checked the new level's form). Fixed: what is held decides. Spam at
  L0/L5/L10: never more than one beam on screen.

**L-M (Meteor levels): done 2026-12-06.** `LEVELS.meteor` (11 rows) as
sketched: Ember 0-3 (pop, fire tail of embers and sparks, scorch + smoke,
ember spray), Boulder 4 (a real rock on a high arc, the chunks skid on),
Meteor 5-10 (fire trail + two cracks, crater smoke, shockwave ring, heavy,
quake, full).
- New: `fireTrail: false` (level-only) keeps the ray-marched fire off below
  level 5, so the low levels never pay for it; zero-size cracks, ring and
  scorch are skipped; `GroundFissures.spawn` takes `arms` (it read
  `settings.meteor` directly, so a level couldn't change it);
  `visibleDuration` (cooldown from when it has gone).
- The old "spells without levels" test used meteor as its example; it now
  uses a made-up block, since every ported spell has levels.
- Quest, 2 casts per level at each level's range: **11.1-11.4 ms, at most 1
  frame over 25 per cast** (the landing frame at L4/6/8/9), 0 shaders
  compiled. Pictures: `quest-meteor-L0.jpg` (small glowing rock),
  `-L4.jpg` (chunks round the landing), `-L5.jpg` (the fire trail).
- Spam at L0/L5/L10: never more than one meteor on screen. **Cooldown at
  L10 is now 5.0 s from the cast** (the crater burns and withdraws for ~4 s;
  source cooldown 0.9 from the cast): for the owner to judge.

**L-S (Snare levels): done 2026-12-06.** `LEVELS.snare` (11 rows) as
sketched: Mark 0-3 (burnt circle, leash, live rim, thin spire), Tether 4
(tendrils to the rim), Cage 5-10 (cage, updraft, charged floor, snap +
shock rings, storm cage, full). The circle grows 1.4 → 4.4 m (`zoneRadius`,
which the circle aim already reads per level).
- New: `snapOvershoot` and `burstSmoke` (level-only, source 0.16 and 40),
  no ring at `shockRadius: 0`, no leash burns at `trailRate: 0`,
  `visibleDuration` (cooldown from when it has gone).
- Quest, 2 casts per level: **11.1 ms at every level, 0 frames over 25, 0
  shaders compiled** (the snare is cheap since S2). Pictures:
  `quest-snare-L0.jpg` (small circle, behind the HUD), `-L4.jpg` (ring, thin
  column, tendrils), `-L8.jpg` (tall cage, veins).
- Unlike the sketch, the real "cage" is a funnel opening upward (the
  source's column flare), not a dome over the circle.
- Spam at L0/L5/L10: one trap on screen at most. Cooldown at L10 is now 4.9
  s from the cast (on screen ~3.5 s + the source's 1.4).

**L-G (Glacier levels): done 2026-12-06.** `LEVELS.glacier` (11 rows) as
sketched: Rime 0-3 (frost ring, frost path, thorns, thorn ring), Wall 4
(tall blades leaning out, rising nearest first), Crown 5-10 (skirt, light
in the blades, cold air + snow, shatter + shock ring, glitter, full). The
circle grows 2.0 → 4.6 m.
- New: `spikeCount: 0` allowed (frost only at L0-1), no ring at
  `shockRadius: 0`, no frost path at `trailFrostRate: 0`, `visibleDuration`.
- **Cast close, the big levels are too slow.** L10 at 7 m: 21 ms a frame;
  at 10 m: 13.7. L6 at 5 m: 17.6; at 7 m: 12.6. Hiding
  parts showed it is the blades + mist + curtain together filling the view,
  not one part; fewer blades or no mist each saved only 1-3 ms. Fix: a
  minimum cast distance per level (`minRange`): 0 m at L0-4, 7 at L5-6, 9 at
  L7, 9.5 at L8, 10 at L9-10 (settings `minRange` 10, source 0). The aim
  refuses nearer spots with the usual buzz.
- Two first-cast stutters fixed (2 frames over 25 ms each): the frost
  cache's bake shader now compiles in the VR warm-up (`FrostCacheV2.warmBake`;
  the warm-up frost decal was retired before it was baked), and the frost
  field is drawn in the warm-up (it was hidden until a cast landed).
- Quest, 2 casts per level at its nearest allowed distance: L0-4 11.1-11.8
  ms, L5 11.8, L6 12.7, L7 13.1, L8 13.1, L9 13.6, **L10 13.9**; 0-1 frames
  over 25; 0 shaders compiled. Pictures: `quest-glacier-L0.jpg` (frost
  ring, left), `-L4.jpg` (wall), `-L8.jpg` (crown, mist).
- Spam at L0/L4/L8/L10: one crown on screen at most. Cooldown at L10 is now
  8.2 s from the cast (the crown stands ~6.8 s).
- Tool fix: `config-trial.js` edited the spell's per-level copy, which is
  stale after a cast at another level, so a whole round of trials changed
  nothing. It now edits the settings block and takes `LEVEL`.

**Loop 2 done: all four spells have levels 0-10.**
