# Phase 10: imps (2026-12-07)

Branch `Phase_10_Imps` (from `Integration_Thunder_Arena`: 6 spells with levels
0-10, stone courtyard). Source of ideas and numbers: PillowFort's Arcane
Tempest Arena (`devlog/Phase_8_ArenaGame/Review.md`, "Suggested order" steps
1-2; `devlog/Pillowfort/GooglePillowfort.md`).

**Status: done 2026-12-07 (I1-I5 built, tested, Quest-checked). Open: ice L10 speed (28.2 ms, ice's own cost), held arc and held lance untested with imps (need a person), close-imp stall (answered by Phase 11: run, solid imps).**

## Owner decisions (2026-12-07)

- Scope: **imps walk in, and every spell can hurt them.** Not in this phase:
  waves, your health and getting bitten, score, sound (review steps 3-6).
- Look: **placeholder shapes** (a capsule with two glowing eye dots). Looks
  come later; this phase is about behaviour and speed.
- Run: plan first, then a loop once the owner OKs this plan.
- Everything made in code (no model or image files), as in Phase 8.

## Assumed (owner can change any of these) [ASSUMED]

| Thing | Value | Why |
| --- | --- | --- |
| Imp size | 0.5 m wide, 1.0 m tall | the source's imp is 1.35 m on a top-down screen; in VR a smaller imp reads as "swarm" and hides less of the floor where spells land |
| Speed | 2.2 m/s (source 4.55, slow imps 2.2 m/s while slowed: ×0.45) | 24 m to cross the arena in ~11 s; leaves time to aim |
| Health | 100 | source's imp |
| Count | test with 30 and 60 alive at once (review step 1) | 60 is the stretch target |
| What they do at you | stop 1.2 m away and wait (no biting yet) | biting is step 4, a later phase; 1.2 m keeps them out of your face (comfort) |
| Spawning | a test switch keeps N imps alive: one walks in at a random gate whenever one dies | waves are step 3, a later phase |
| Damage per spell | source numbers at level 10, about 40% at level 0, a `damage` key per level row | see table below |

Source damage (level 10 here): Ice 48 + slow 2.4 s; Thunder 68, chains to 3
more for 42; Meteor 120 in its circle, knocked back; Beam pierces everything on
its line; Snare roots (can't move) and drains while inside; Glacier pushes
imps out of the ice and slows them, 18 damage.

## How it is built (and why)

- **One `ImpSystem`, not one entity per imp.** VR_BEST_PRACTICES rule 3:
  every object costs CPU time even when it shares its geometry, and RTSVR's
  aliens proved it. So imps are rows in fixed typed arrays (position, heading,
  health, slow timer, root timer, flash timer, alive), 64 slots made at start,
  and drawn by **one `InstancedMesh`** (1-2 draw calls for all of them). Its
  root is made with `world.createTransformEntity`, and it is not under a
  `LocomotionEnvironment` (rule 9). Nothing is allocated in `update()`.
- **Walking:** head for the player's position on the floor (the camera's
  x/z, so it works with locomotion and real walking), steer round the cover
  pillars (`COVER` in `src/arena/layout.ts`) and stay inside the courtyard
  wall, keep apart from neighbours (a small grid, so 60 imps don't check
  every pair), stand at the floor height (`groundHeightAt`).
- **Spawning:** at the 4 gates (`GATES` + `compassToXZ`), just outside the
  pillar ring, then walk in.
- **Hits:** a small set of pure functions in `src/imps/impHits.js`:
  hit a line (start, direction, length, width), a circle (centre, radius) and
  a ring (centre, inner and outer radius). Each spell calls one of them at
  its damage moment with values from **its own level settings** (range,
  width, `zoneRadius` and so on), so a level 0 spell hits a small area and a
  level 10 one a big area. Tested in node, like `levels.test.mjs`.
- **Feedback:** a red-white flash on hit, a blue tint while slowed, a green
  tint while rooted, and a short pop (the existing burst service) when one
  dies. All per-instance colours: no new materials, no new lights (lesson
  1.23), no camera shake (rule 10).
- **Test hooks:** `?imps=30` (or 60) keeps that many alive; the perf scripts
  get an `IMPS=` option so every Quest measurement can run with imps on the
  field.

## Passes (one per loop iteration)

Each pass: build → `check.sh` (tsc + tests) → reload on the Quest → picture
and frame time → fix → log here → commit.

**Speed goal** (as Phase 9): one spell cast at level 10 with 60 imps walking
≤ 13.9 ms a frame on average, ≤ 2 frames over 25 ms per cast. Imps on their
own (nothing cast) ≤ 12 ms at 60.

| Pass | What | Done when |
| --- | --- | --- |
| I1 | Imp pool and drawing: 60 capsules standing at the gates | 1-2 draw calls for all imps; Quest idle frame with 30 and 60 imps measured against no imps |
| I2 | Walking: spawn at gates, walk to you, round pillars, apart from each other, stop at 1.2 m | Quest: 60 walking ≤ 12 ms; no imp walks through a pillar, the wall or you (checked by script over 60 s); `ImpSystem.update` timed |
| I3 | Hit functions (line, circle, ring), damage, slow, root, death, respawn, tints | node tests for every shape; frame-stepped check that a kill frees the slot and a new imp walks in |
| I4 | Spells hurt imps, one spell per sub-pass: **Ice** (shard line + shatter splash, frost spray), **Thunder** (bolt line, forks, chain to nearby imps), **Beam** (line; the held lance hurts while it sweeps), **Meteor** (circle at the landing, knock back), **Snare** (root inside the circle while it lasts, small drain), **Glacier** (the ring of blades hurts and pushes out as the wave reaches each imp) | per spell: `damage` added to every level row + test; Quest: level 0 and level 10 kill or hurt the imps they cover, frame time with 60 imps ≤ goal |
| I5 | Bug hunt and spam: every spell at levels 0, 4 and 10 into 60 imps, fast casting, imps reaching you | no stuck imps, no lost slots after 5 minutes, speed goal met; final report to the owner |

## Escape

- A pass that misses the speed goal gets up to 8 speed fixes; if it still
  misses, log it, lower the imp count for that case, and say so in the report.
- A spell whose hits can't be made to match what you see after 3 tries is
  logged and skipped; the loop moves to the next spell.
- The loop stops when I5 is done, or when every remaining pass has hit its
  escape. Then a report to the owner in simple terms.

## Log

(empty)

**I1 (imp pool and drawing): built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- `src/imps/`: `impSettings.js` (every number), `ImpPool.js` (64 slots in
  typed arrays, spawn/kill allocate nothing, node-tested), `ImpSystem.ts`
  (one root entity, 2 instanced meshes: bodies with a per-imp colour,
  eyes 2 per imp; no new lights), `ImpState.ts` (ECS test hook: `wanted`,
  `alive`, `spawned`, `killed`; also `?imps=N`).
- 3 new tests (`tests/imps.test.mjs`); 76 pass.
- Emulator: `ecs set-component ImpState.wanted 60` → `alive: 60`. Screenshots
  timed out: the managed browser runs at 1 fps (a CrystalBench tab running in
  the background), so no picture and no frame time from it.
- At build time the Quest was not connected, so the 30/60-imp
  frame time was owed; measured later (see "Quest check": 11.1 ms with 60
  imps, the same as none).

**I2 (walking): built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- `src/imps/impWalk.js` (pure, node-tested): head for the player's floor
  position, steer sideways off pillars ahead (`lookAhead` 2.5 m), slow ×0.45
  while slowed, stand still while rooted, stop at 1.2 m, push apart (every
  pair: 64 imps = 2,016 pairs, no grid needed), hard push out of pillars,
  cover, gateposts, rubble and braziers, stay inside 27.5 m. `ImpState.wanted`
  now keeps that many alive, one walking in at a random gate every 0.15 s.
- Tests (node, on the real arena layout, 1/72 s steps): one imp from each
  gate arrives and stops at 1.2 m; an imp aimed straight at a cover pillar
  goes round it (never more than 2 cm inside); 60 imps for 35 s: never 5 cm
  inside a pillar, inside the wall, never closer than 0.35 m to each other,
  crowd gathers round the player; slow and root work. 81 tests pass.
- Emulator: `wanted` 60 → alive 5, 10, 16 and `nearest` 19.4 → 17.2 → 14.7 m
  over 30 s (the managed browser is at 1 fps, so slow).
- Quest (measured later, see "Quest check"): 60 walking = 11.1 ms, same as none; `ImpSystem` 0.2-0.33 ms.

**I3 (hits, damage, death): built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- `src/imps/impHits.js` (pure, node-tested): `hitLine`, `hitCircle`,
  `hitRing` (an imp counts when any part of its body is inside),
  `hurtImp` (damage, longest slow and root win, knock-back, 0.12 s flash),
  `nearestImps` (for chains and forks).
- Death: the burst service is off until the scene depth texture exists
  (`BurstSphere.spawn` returns early), so a dying imp pops by itself in the
  instanced mesh: swells 25%, shrinks to nothing, glowing, over 0.3 s; it
  takes no more hits and stops walking; then its slot frees and the `wanted`
  hook walks a new one in. Counted once in `ImpState.killed`.
- Tints per instance colour: blue slowed, green rooted, white flash.
- 5 new tests; 86 pass.

**I4 Ice: built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- Plumbing for every spell: `src/imps/impField.js` (spells find the pool
  there; no-ops without one), `FrontHits` (each ability instance owns one,
  reset at every cast, so a front sweeping over an imp across several frames
  hits it once), `hitCone`, `impOnSegment` (a projectile's whole step is
  checked, so a fast shard can't skip past an imp between frames).
- Shard (0-3): bursts on the first imp it touches (backed up to the touch
  point) or on the floor; damage to that imp and everything in `splash`.
  Frost spray (4): imps in the cone out to the front take `dps` in 0.1 s
  ticks and are slowed. Glacier (5-10): imps in the band (its width where
  the front is) take `damage` as the front crosses them, slowed, pushed
  0.4 m; the end cluster hits a circle.
- [ASSUMED] damage, changed from the plan's "source at level 10": the
  source's 48 is a 0.5 s bolt; our level 10 is a 5 s field, so it kills
  (100). Ladder: shard 34/40/40×2/48 with splash 0/1.0/1.0/1.3 m and slow
  1.2-2.4 s; spray 120/s for 0.55 s (66) + slow; glacier 60/65/75/85/92/100,
  slow 2.4 s. Level 0 never kills in one hit, level 10 always does.
- Tests: ladder test, segment sweep; 88 pass.

**I4 Thunder: built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- The bolt hurts a strip `hitWidth` either side as its front travels (spark
  and storm alike), then a circle `hitRadius` where it lands. Fork, chain
  hops and sky strikes each hurt a circle where they land (×0.6 damage ×
  their pop). **Chain hops now jump to the nearest imp not yet hit within
  5.2 m** (the source's rule), else on along the floor as before. The held
  arc (4) hurts what it touches, `arcDps` in 0.1 s ticks. The thunderclap
  (8+) knocks imps out 1.2 m within 60% of its ring, 15 damage.
- Ladder: spark 30/40/40/45 (strip 0.3 m), arc 80/s, storm 55-75, level 10
  80 (source 68). Cooldowns are short (0.3-0.5 s), so no level one-shots
  except with extras. Test added; 89 pass.

**I4 Beam: built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- It pierces: the leading edge hits every imp on its line once (`damage`,
  strip `hitWidth`), then while it burns every imp on the line takes `dps`
  in 0.1 s ticks. The held lance (4) follows the hand, so sweeping it burns
  whatever it crosses.
- Ladder: ray 25-40 + 40-50/s (strip 0.25-0.3 m), lance 20 + 60/s, Nova
  45-60 + 50-60/s (strip 0.6-0.85 m). Level 0 under 50 total, level 10 over
  100. Test added; 90 pass.

**I4 Meteor: built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- Blast where it lands: full `damage` inside half of `blastRadius`, half
  damage out to the edge, everyone thrown outward `knock` metres. The
  glowing crater burns imps standing in it (`burnDps` in 0.25 s ticks).
- Ladder: ember 30-45 (0.8-1.3 m), boulder 60 (1.8 m, big knock), meteor
  65-95, level 10 100 in 3 m with a 1.6 m throw. Test added; 91 pass.

**I4 Snare: built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- While the trap stands, every imp inside its circle (the ring as it opens)
  is held still (root refreshed each 0.25 s tick, runs out ~0.5 s after the
  trap collapses) and drained `dps`. Level 0 (Brand) only burns; it holds
  from level 1. Ladder 15-30/s; a level 10 trap drains ~78 over its 2.6 s,
  so it holds a pack for the other spells rather than killing on its own.
  Test added; 92 pass.

**I4 Glacier: built 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- As the sheet snaps open, the blades come up through the ring band
  (`ringWidth` inside the rim): each imp there is hurt, slowed and thrown
  outward, once a cast. Imps deep inside the crown are left alone (the
  crown is a wall, not a floor). Ladder: frost 15 (small slow) → thorns
  30-40 → wall 55 → crown 60-85, level 10 90 with a 1.4 m throw and 3 s
  slow. Test added; 93 pass.
- **I4 done for all six spells.**

**I5 Bug hunt: done 2026-12-07; Quest-checked 2026-12-07 (see "Quest check" below).**
- Spam test (`tests/imps.test.mjs`): 60 walking imps kept alive for 40 s
  of play while every hit shape (line, circle, ring, cone, shard sweep,
  chain-nearest) lands every 0.25 s with random damage, slow, root and
  knock, plus a front sweeping the whole time. No NaN, no imp past the
  wall or inside the player, no negative timers, kills = deaths, and
  every spawned imp is accounted for. 94 tests pass.
- Emulator: page reloads clean with all six spells wired, no errors. The
  managed browser runs at 1 fps (another tab is benchmarking), so casting
  there is not a fair test; casting into imps waits for the headset.
- Known gaps (by design, logged): a thunder spark that ends in the air
  still hurts along its floor line; an imp slot freed and reused mid-cast
  counts as already hit for the rest of that cast (harmless).
- Owed on the Quest at the time: every pass's picture and frame time.
  Done the same day: see "Quest check" below (speed goal met by every spell
  but ice L10).

## Quest check (2026-12-07, Quest 3 over USB, unworn, 90 Hz)

URL `https://localhost:8081/?bench=off&vfx=v2&imps=60`. Script:
`scripts/perf/imp-quest-test.mjs` (a pack of 30 placed where each cast
lands, the other 30 refilling from the gates; frame interval per cast
window; `NOIMPS=1` repeats the same casts with no imps).

**Bug found and fixed:** a first run without `?bench=off` froze the game
mid-test (casting stopped, imps stood still, frames still drew). The old
CrystalBench debug probe, on by default, walked every live spell as if it
were ice and threw on a meteor (`ability.meshes is not iterable`); a throw
in a system stops the whole loop (lesson 8.21). It now only visits ice.
That probe also fires its own casts and changes settings every 24 s, which
made the first numbers garbage (lesson 8.24).

| | 60 imps (ms mean / p95) | no imps | killed / hurt (pack of 30) |
|---|---|---|---|
| standing, no spell | **11.1 / 12.4** | 11.1 / 12.2 | |
| ice L0 / L4 / L10 | 11.2 / 11.1 / **28.2** | 11.1 / 11.1 / 23.0 | 0·0* / 0·12 / 30·0 |
| thunder L0 / L4 / L10 | 16.6† / 11.1 / 12.5 | 29.1† / 11.1 / 12.9 | 0·10 / 0·0* / 5·25 |
| beam L0 / L4 / L10 | 11.1 / 11.1 / 12.8 | 11.1 / 11.1 / 14.0 | 0·8 / 0·10 / 8·12 |
| meteor L0 / L4 / L10 | 11.1 / 11.3 / 13.6 | 11.1 / 11.2 / 12.9 | 0·4 / 0·14 / 12·16 |
| snare L0 / L4 / L10 | 11.2 / 11.1 / 12.1 | 11.2 / 11.1 / 12.1 | 0·12 / 0·28 / 0·30 |
| glacier L0 / L4 / L10 | 11.1 / 11.1 / 13.5 | 11.1 / 11.2 / 14.9 | 0·22 / 0·28 / 0·31 |

- **60 imps cost nothing measurable:** `ImpSystem` 0.2-0.33 ms CPU a frame;
  frame time with 60 imps equals no imps (90 Hz, 11.1 ms).
- **Speed goal (level 10 + 60 imps ≤ 13.9 ms):** met by thunder, beam,
  meteor, snare, glacier. **Ice L10 misses (28.2 ms), but it misses without
  imps too (23.0 ms):** ice's own cost at 9 m, not the imps'. Not fixed here.
- † first thunder cast of the run each time (shader warm-up), not repeatable.
- \* hand-fired forms (shard, held arc) fly from the controller, which lay
  untracked on the desk (hand at the world origin, pointing at the floor),
  so they missed the pack. Fired from chest height straight at three imps,
  shards hit as designed: L0 34 to the one struck; L1 40 + 40 splash to
  both neighbours; L3 two shards, 96 to all three. The held arc and lance
  still need a person holding a controller.
- Pictures (in-headset): 60 imps round the player at 90 FPS; a pack of 30
  at 8 m; a level-10 meteor crater in the pack (12 of 30 killed).
- **Seen in the pictures, for the owner:** imps stop at 1.2 m and fill the
  whole view, hiding your own spells landing. Stopping further out (2.5-3 m)
  may play better. Not changed: owner's call.

## Bot play session (2026-12-07, Quest 3, unworn)

`scripts/perf/imp-play-bot.mjs 150`: 60 imps kept alive; the bot casts
the next spell on a 14-step playlist (levels 2-10, head-aimed forms only,
real cooldowns) at the densest group it can reach, as soon as it's ready.

- 2.5 min, ~70 casts, ~380 kills. No errors, no freeze, no imp stuck on a
  pillar (stuck = free imp >2.5 m away that hasn't moved 5 cm in 3 s).
- Frame rate by 10 s window: 86-90 FPS most of the time; 59-76 FPS in
  windows where the bot chained big spells back to back (glacier 10 + ice
  7 + snare 10). The bot overlaps different spells faster than one player
  aims, so this is a worst case.
- **Design problem found:** once a wave arrives, every imp stands 1.1-3 m
  from the player (count at the end: 36 under 2 m, 24 at 2-3 m, none
  further). Most spells refuse targets that close (`minRange`: beam,
  meteor 3 m; ice 2.5; thunder 2; glacier 7-10), so the pack around you
  can only be hit by snare. In the last 10 s the bot found nothing it
  could cast at. Owner decision needed (see report).
- Owner 2026-12-07: **leave it for now.** Options offered: imps pop on
  reaching you (recommended), imps stop at ~4 m, or lower spells' minimum
  range.
