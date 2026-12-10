# Phase 11: make it a game (2026-12-09)

Branch `Phase_11_Game` (from `Phase_10_Imps`: 6 spells with levels 0-10,
stone courtyard, imps that walk in and get hurt). Source of ideas and
numbers: PillowFort's Arcane Tempest Arena **v2**
(`open_source/PillowFort/v2/.../src/game.ts`, `config.ts`).

**Status: done 2026-12-09. The owner played it on the headset ("it worked well"); merged to master (8f388e8). Snare combo: keep for now, review in detail later (noted in Phase 12's plan, "Later").**

## Owner decisions (2026-12-09)

- **The vibe: run and don't get surrounded.** Imps that reach you stay and
  keep hitting you until you kill them or they kill you. They do not pop or
  go away after a hit.
- **You run with the stick** (locomotion already works: you slide at 5 m/s,
  imps walk at 2.2 m/s). Keeping your distance is the skill; the spells'
  minimum range stays as it is, because it's the reason to keep away.
- **Imps are solid: you can't walk through them.** Your stick can't carry you
  into an imp, the same as walking into a pillar. **Imps never push you**
  (moving the player without their input makes people sick: lessons 5.1, 6.2).
  A ring of imps boxes you in; you blast a gap to get out.
- Everything made in code (no model, image or sound files), as before.

## Assumed (owner can change any of these) [ASSUMED]

| Thing | Value | Source / why |
| --- | --- | --- |
| Your health | 100 | donor `PLAYER_MAX_HP` |
| Imp hit | 9 damage every 0.85 s while within reach | donor `game.ts:3464` |
| Safe window after a hit | 0.45 s (more imps can't stack in that time) | donor `damagePlayer`, `game.ts:1795` |
| Imp reach | hits when within 1.0 m of you; stands at 0.9 m (now 1.2 m) | close enough to feel, not in your face |
| Getting hit feedback | red flash at the edges of your view + controller buzz; never camera shake | lesson 6.2 |
| Wave size | 6 + 4 × wave (wave 1 = 10, wave 5 = 26) | donor `startWave` |
| Spawning | first 4 at once, then one every max(0.32, 1.05 − 0.07 × wave) s, from all 4 gates | donor; gates so they can come from two sides |
| Imp health | 100 × (1 + 0.115 × (wave − 1)) | donor's 52 + 6 × wave, scaled to our 100 |
| Imp speed | 2.2 + 0.15 × (wave − 1) m/s, never above 3.5 (you: 5) | a good player can always get away |
| Between waves | 4 s break (donor 1.8 s; VR needs longer to look around), +15 health | donor |
| Score | 10 per kill; best score saved on the device (`localStorage`) | donor |
| Game over | imps freeze, spells off, panel with score and a Restart button | donor |
| Snare combo (optional pass) | hit a snared imp: ×1.75 damage + a burst | donor `game.ts:811` |

Not in this phase (later): bruisers, stalkers, a boss (the donor's v2
enemies; they need glacier as a real wall first), music.

## How it is built (and why)

- **Solid imps: stop your movement, never push.** The locomotor owns your
  position and copies it onto the player every frame (`locomotion.js:227`,
  lesson 5.1), so we can't just write `player.position`. Two ways to try, in
  pass G1:
  1. **Cancel the step:** after the locomotor moves you, if your feet are
     now inside an imp's circle (imp radius 0.25 + you 0.3), move you back
     to its edge through the locomotor (`teleport` on the same frame). Only
     the part of your step that went *into* the imp is undone, so you can
     still slide along a ring of them. If an imp walks into you, nothing
     happens to you (it stops at 0.9 m by itself).
  2. **Fallback:** if (1) jitters or lags (the locomotor runs in a worker),
     clamp the stick input instead: remove the part of the slide direction
     that points into a nearby imp before the locomotor sees it.
  Walking in your real room can't be stopped (nobody can hold your body);
  that's fine, it only happens if you step on purpose.
- **Imp attacks** go in `impWalk.js` (pure, node-tested): an `attackCd` per
  imp in the pool, counting down; within reach and at 0 → hurt the player.
- **Player health and game state** in one small `GameState` component
  (health, wave, score, best, phase: playing / break / over), like
  `ImpState`, so tests and the ECS tools can read and set it.
- **Waves** replace the `wanted` test hook in normal play: a `WaveSystem`
  fills a spawn queue (a list of enemy names, only `'imp'` for now, so new
  enemies slot in later). `?imps=N` keeps working for perf tests.
- **HUD:** a small panel on the left wrist (health bar, wave, score) and a
  game-over panel in front of you with Restart. Built with the `iwsdk-ui`
  skill (UIKitML, spatialUI is already on).
- **Sound:** WebAudio, made in code, short and pooled: imp hit, imp pop,
  you hurt, wave start, game over.

## Passes (one per loop iteration)

Each pass: build → `check.sh` (tsc + tests) → reload on the Quest
(`?bench=off`) → picture and frame time → fix → log here → commit.

**Speed goal** (as Phase 10): one spell cast at level 10 with 60 imps ≤ 13.9
ms a frame on average; imps on their own ≤ 12 ms at 60. Nothing allocated in
`update()`.

| Pass | What | Done when |
| --- | --- | --- |
| G1 | **Solid imps** (try "cancel the step", fallback "clamp the stick") | node test: a player moving into a ring of 8 imps never ends up inside one, and can slide round its edge; Quest: push the stick into a ring, you stop; through a gap, you get out; no jitter you can see; frame time unchanged |
| G2 | **Imps hit you**: reach, 9 every 0.85 s, 0.45 s safe window, red edge flash + buzz, health, game over, restart (a debug key until G4) | node test: 3 imps in reach for 3 s do the expected damage; frame-stepped: health 0 → game over, imps freeze, spells off; Quest: standing still in a crowd kills you in about the expected time |
| G3 | **Waves**: spawn queue, all 4 gates, size/health/speed per wave, 4 s break + 15 health, score, best score | node test of the wave numbers; emulator: wave 1 clears → wave 2 starts; Quest: wave 5 (26 imps) with a level-10 spell ≤ speed goal |
| G4 | **HUD**: wrist panel + game-over panel with Restart | Quest picture of both; Restart starts wave 1 with full health; panel costs ≤ 0.5 ms |
| G5 | **Sound** (made in code) | 5 sounds play at the right moment, nothing allocated per sound; Quest frame time unchanged |
| G6 | **Snare combo** (optional; skip if the owner says so) | node test ×1.75 on snared imps; Quest: burst shows |
| G7 | **Play test**: bot plays 5 minutes + owner plays | no errors, no stuck imps, you can die and restart; report to the owner |

## Escape

- G1: if neither way blocks you without visible jitter after 5 tries, stop
  and ask the owner (option: walking into imps slows you instead).
- A pass that misses the speed goal gets up to 8 speed fixes; if it still
  misses, log it and say so in the report.
- The loop stops when G7 is done or every remaining pass has hit its
  escape. Then a report to the owner in simple terms.

## Log

**G1 (solid imps): done 2026-12-09, Quest-checked.**
- `src/imps/impBlock.js` (pure, node-tested): `blockMove` limits the stick's
  movement toward each imp to (distance − `blockReach`) / `blockLead` (0.7 m,
  0.15 s); sideways stays free, so you slide along a crowd. Nothing moves
  you. `ImpSystem.makeSolid` wraps the locomotor's `slide` (the slide system
  calls it every frame you hold the stick); `ImpState.blocked` counts
  frames limited.
- Imps now walk up to 0.9 m (`stopDistance`, was 1.2) and are never shoved
  inside 0.6 m (`personalSpace`, was 0.9 × stopDistance). It's smaller than
  `blockReach`, so walking at imps no longer pushes them aside, which is
  why you could walk through them before.
- **First try (stop at the edge) failed on the Quest:** the locomotor runs
  in a worker and keeps the last movement until a new one arrives, so one
  17 ms frame carried the head out of a ring of 8; pinned against the ring,
  the head shook ~2 mm a frame (4-26 back-and-forths in 0.5 s). The speed
  limit fixed both (lesson 5.12).
- Tests: 9 new (`tests/solid.test.mjs`): stopped at the edge, slides round
  at an angle, a ring of 8 traps you in 16 directions, a stalled worker
  (decisions every 0.15 s) still never takes you in, 1.6 m gap lets you
  out, 1.0 m doesn't, backing out always allowed, dying imps don't block.
  103 tests pass; tsc clean.
- Quest (`scripts/perf/solid-quest-test.mjs`, XR, worker locomotor, the
  stick driven through the same `slide` call, rooted imps):

  | Case | Result |
  | --- | --- |
  | ring of 8 at 0.9 m, pushed 8 ways for 1.5 s | trapped every way; closest 0.700 m; 0 back-and-forths, 1-3 mm drift in the last 0.5 s |
  | one imp straight ahead | stopped at 0.700 m |
  | 1.6 m gap | through (closest 0.80 m) |
  | 1.0 m gap | stopped at 0.700 m |
  | frame time | 11.1 ms throughout (same as before) |

- **Loophole:** teleport (right stick forward, arc) jumped you out of a
  ring; IWSDK 0.5.3 always registers it. **Owner 2026-12-09: turn teleport
  off.** `makeSolid` makes the shared locomotion input answer "not aiming" to
  `getTeleportActive`, so no arc and no jump; checked on the Quest (teleport
  system present, never active, no errors). Jumping doesn't get you out (the
  limit works in the air too).

**G2 (imps hit you): done 2026-12-09, Quest-checked.**
- `src/game/`: `gameSettings.js` (every number), `gameRules.js` (pure,
  node-tested: `impAttacks` counts down each imp's swing timer and lets
  every imp within 1.0 m swing; `takeHits` applies 9, then 0.45 s safe),
  `GameState.ts` (health, over, hitsTaken, deaths; test hooks `restart`,
  `godMode`), `HurtFlash.ts` (an inside-out sphere on the head, red only
  away from where you look, hidden when off), `GameSystem.ts` (after
  `ImpSystem`). `ImpPool` gained `attackCd`.
- Game over: `impField.frozen` (imps stand still, none walk in),
  `AimSystem.setDisabled(true)` (no aiming or casting; after it the trigger
  must come off first, so the restart pull can't cast), the view stays red,
  a long buzz. After 1.5 s a trigger pull restarts (until the G4 panel).
- **Found on the Quest:** 8 imps arriving together swung together, so the
  safe window cancelled all but one hit: surrounded hurt no more than one
  imp (dead 9.4 s after the first hit, 9 health a second). Each slot now has
  its own steady rhythm, 0.82-1.18 × 0.85 s (by slot, not random, so it's
  testable). Now 8 kill you in 5.9 s.
- Tests: 7 new (`tests/game.test.mjs`); 110 pass; tsc clean.
- Quest (`scripts/perf/hurt-quest-test.mjs`: 8 imps walk in from 3 m):

  | | Result |
  | --- | --- |
  | first hit | 0.9 s after they start walking |
  | dead | 5.9 s after the first hit, 12 hits (100 91 82 64 46 28 10 → 0) |
  | game over | imps frozen, 0 casts with a scripted cast held, red view on |
  | frame time | 11.2 ms before, 11.1 ms (p95 13.0) with the red view |
  | restart (hook) | health 100, imps cleared, red off, no errors |
  | picture | red at the edge of the view, an imp 0.9 m in front, 90 FPS |

- Not tested: the real trigger-pull restart, and the buzz (need a person).

**G3 (waves): done 2026-12-09, Quest-checked.**
- `src/game/waveRules.js` (pure, node-tested): `waveSize` 6 + 4w,
  `spawnGap` max(0.32, 1.05 − 0.07w), `impHealth` 100 × (1 + 0.115(w − 1)),
  `impSpeed` 2.2 + 0.15(w − 1) capped at 3.5; `Waves` runs break → burst of
  4 → the rest one at a time → (all in, none alive) → 4 s break + 15 health
  → next. 3 s before wave 1. The queue is a list of enemy kinds (only
  `'imp'`), and a full pool makes it wait rather than lose imps.
- `ImpPool` gained `speed` per imp; `ImpSystem.spawnAtGate(gate, health,
  speed)`. Gates take turns from a random one each wave. `GameSystem` runs
  the waves only in VR; score 10 a kill (from the pool's kill count); best
  score in `localStorage` (`arena.bestScore`), saved at each wave cleared
  and at game over. `GameState` gained `waves`, `wave`, `onBreak`, `left`,
  `score`, `best`.
- Waves are on by default; `?imps=N` or `?waves=0` (or `GameState.waves =
  false`) turns them off and the Phase 10 `wanted` hook back on. The G1/G2
  Quest scripts now switch waves off.
- Tests: 4 new; 114 pass; tsc clean.
- Quest (`scripts/perf/wave-quest-test.mjs`, god mode):

  | | Result |
  | --- | --- |
  | before entering VR | nobody walks in |
  | wave 1 | starts 2.9 s after entering; all 10 in by 8.8 s, from all 4 gates, health 100 |
  | cleared | health 50 → 65, score +100, best 100 saved and read back after a reload |
  | break | 4.0 s |
  | wave 2 | 14 imps, speed 2.35, health 111.5 |
  | wave 5, 13 walking | 11.1 ms (p95 12.5) |
  | L10 cast at ~7 m into wave 5 | meteor 11.1, thunder 11.3, beam 11.1, glacier 11.3 (at 11 m, its minimum), snare 11.1, **ice 16.5** (ice's own cost, Phase 10) |

- **For the play test (G7):** no spell killed anything in those casts. Wave
  5 imps have 146 health and level-10 spells do 60-100, so it takes two
  hits; they were also walking out of the landing spot. Balance to judge by
  playing, not changed here.
- **Test mistake, fixed:** the first wave-5 run waited for all 26 to walk
  in; by then they were beside the player, inside every spell's minimum
  range, so only one cast happened. Each spell now gets a fresh wave 5 and
  is cast 7 s in.

**G4 (HUD): done 2026-12-09, Quest-checked.**
- `public/ui/game-hud.uikitml` (wrist: health bar and number, wave and imps
  left or "Wave N in 3", score, best) and `public/ui/game-over.uikitml` ("The
  imps got you", wave reached, score, best or "New best!", "Play again").
  Plain divs, dark like each other; the Horizon kit's `Panel`/`Button` were
  dropped (white card, a button several times too big at this scale: seen in
  the isolated preview). Both registered in `src/assets.ts`, made in code.
- `src/game/GameHud.ts`: the wrist panel is a child of the left grip space
  (~10 cm wide, tilted toward you), hidden outside VR; the game-over panel
  is held by an empty entity (ray clicks need one) that waits under the floor
  and comes 1.3 m in front of you, along your gaze (pitch within ±30°),
  facing you, with `RayInteractable` only while shown. Texts are written only
  when a value changes. `GameState.breakLeft` added for the countdown.
- **Bug found on the Quest: a held trigger restarted the game by itself**
  1.5 s after dying (the right controller lay on its trigger; a player dies
  mid-cast holding it). Restart now needs the trigger let go, then pulled.
- The template's "Hello, Immersive Web!" panel is hidden in VR (`panel.ts`):
  it stood in the arena 2 m out and drew over the game-over panel. It still
  shows on the 2D page for "Enter XR"; the headset menu exits VR.
- **Wrong turn, for the record:** I first blamed the blank game-over panel on
  UIKit (hidden panels never laid out, then entities wrapping a panel). Both
  wrong: the game had already restarted (the trigger above) by the time each
  screenshot was taken. Logging the state at the moment of the screenshot
  found it (lesson 8.25).
- Tests: 114 pass (no new node tests: panels are runtime-only); tsc clean.
- Quest (`scripts/perf/hud-quest-test.mjs`):

  | | Result |
  | --- | --- |
  | wrist panel (moved in front of the eyes for the picture) | "64 / Wave 1, 10 left / Score 0, Best 100", readable |
  | game over panel | in the middle of the view, red edges, readable |
  | frame time | 11.1 ms with the wrist panel, without it, and with the game-over panel |
  | "Play again" | its click handler restarts: health 100, panel back under the floor, no errors |

- Not tested: the wrist panel's place on a real wrist, the ray click by a
  hand (controllers untracked on the desk).

**G5 (sound): done 2026-12-09, Quest-checked (except by ear).**
- `src/game/sounds.js`: six sounds made in code from seeded noise and sine
  waves (imp hit, imp pop, you hurt, wave start, wave cleared, game over),
  each faded out over its last 20 ms so none ends in a click. Volumes set by
  measured loudness (lesson 7.6): hurt and game over loudest, a hit quietest.
- `src/game/GameAudio.ts`: one AudioContext; every sound rendered into a
  buffer once at start; a compressor on the master. At most 4 of one sound at
  once and 40 ms apart; a hit on several imps in one frame is one louder
  sound; small pitch changes so repeats don't drone. Not positional (7.8).
  Wakes on any change of view and on every trigger pull until it runs; sleeps
  while the headset menu is up.
- `ImpPool.hits` counts spell hits (set in `hurtImp`), as `kills` already
  counted kills; `GameSystem` plays a sound when either goes up.
- Tests: `tests/sounds.test.mjs` (every sample finite and within ±1, each
  sound audible, no click at the end, same every load, the loudness order).
  116 pass; tsc clean.
- Quest (`scripts/perf/sound-quest-test.mjs`):

  | | Result |
  | --- | --- |
  | audio in VR | running, 48 kHz, 4 ms base latency |
  | frame time, quiet vs a 3 s storm of ~800 sounds | 11.2 ms vs 11.1 ms (p95 13.4 vs 13.2) |
  | wave fight (god mode, 14 s) | hit, pop and hurt sounds fire; game over plays once |
  | errors | none |

- Not tested: how it sounds (needs a person wearing the headset), and
  whether audio starts by itself in real use. It was already running before
  VR here, but the test script's commands count as a user gesture, so that
  proves nothing. The trigger-pull wake-up is there for that case.

**G6 (snare combo): built 2026-12-09, Quest-checked; misses the speed goal (not its own code).**
- `hurtImp` (`src/imps/impHits.js`): any spell hitting a held (rooted) imp
  does ×1.75 (`IMPS.comboDamage`) and starts a 0.35 s burst (`ImpPool.combo`):
  the imp swells 35% and glows teal (`ImpSystem.draw`). `ImpPool.combos`
  counts them; `GameSystem` plays a bright, louder hit for each.
- The snare's own 0.25 s drain ticks are marked `tick`: they can't combo with
  themselves, and they no longer count as hits. **Bug caught on the way:** G5
  would have played the hit sound four times a second while a snare held imps.
- Test: `tests/imps.test.mjs` (×1.75 on a held imp, plain once the hold runs
  out, ticks neither combo nor count). 117 pass; tsc clean.
- Quest (`scripts/perf/combo-quest-test.mjs`: 7 imps of 300 health in a
  cluster 8 m ahead, snare L10, then thunder L10 into the trap):

  | | Result |
  | --- | --- |
  | combo | all 7 held, 18 combo hits, 1760 health lost (thunder alone on the same imps: 665) |
  | burst | teal swell, clearly visible at 8 m (picture) |
  | idle, 7 imps | 11.2 ms |
  | burst held on 7 imps, no spells | 11.7 ms |
  | snare L10 alone / thunder L10 alone (no imps) | 12.2 / 12.7 ms |
  | **snare + thunder together** | **19.0 ms** (p95 24-27), the same with or without imps |

- **Speed:** the combo's own cost is 0.5 ms. What misses the budget is two
  level-10 spells on screen at once, which the combo asks the player to do.
  Until now that was treated as a two-player case only (owner, 2026-12-03).
  Making two spells fit is a spell-effects job, not this pass, so no speed
  fixes were tried here: **the owner decides** (keep the combo and make the
  pair cheaper later; keep it but only for lower levels; or drop it).
- Test note: the first combo of a fresh page sometimes fires no snare (the
  first `nextSpell` + cast); the second run is the measured one.

**G7 (play test): bot part done 2026-12-09, on the Quest; owner part to do.**
- `scripts/perf/play-quest-test.mjs`: a bot plays the real game (waves on,
  every spell at level 10) for 5 minutes. It runs from the imps with the same
  stick input the slide system sends (so imps stay solid), casts at the
  biggest group in range, switches spell every 20 s, and restarts 3 s after
  dying. It counts an imp as stuck if it is more than 2 m away, not held,
  and has moved under 5 cm in 4 s.

  | | Result |
  | --- | --- |
  | errors (systems and page) | none |
  | stuck imps | none, ever |
  | waves | up to wave 4; up to 22 imps at once |
  | casts / kills / combos | 111 / 119 / 1 |
  | died and restarted | once (at ~2.5 min, wave 4); score 570 saved as best |
  | hits taken | 15; stopped 45 frames of walking into imps |
  | frame time, each minute | 11.4-12.2 ms average, p95 13.9-17.8, 30-149 frames over 20 ms a minute (0.6-3%), worst 27-66 ms |

- The slow frames come with the spells (ice L10 alone is 16.5 ms, G3; a
  snare and a second spell overlap, G6), not with the imps or the game.
- Not tested by the bot (needs a person wearing it): how it feels to run
  from imps, the wrist panel on a real wrist, the "Play again" ray click,
  restart by trigger, the buzz, how the sounds sound, the held aim arc.
- Small thing seen: the score could pass "Best" mid-wave and "Best" only
  caught up when the wave ended or you died. **Fixed (owner: "go"):** the
  shown best now follows the score the moment it passes it; it is still
  saved only at wave end or death. Quest: score 700 over a saved 640 showed
  "Best 700" at once, storage stayed 640 until death, then 700.

**Starter panel back in VR (owner, 2026-12-09).** G4 had hidden the
"Hello, Immersive Web!" panel in VR. The owner wants it, with its "Exit to
Browser" button, in the middle of the arena: it now stands high above the
middle (0, 3.4, -2.2), tilted 34° down to face you, at scale 0.5
(`public/scenes/main.iwsdk.scene.json`, `src/panel.ts`). Quest: it shows in
VR with "Exit to Browser", up out of the way; the ray has no length limit,
so it can be clicked from anywhere it can be seen. Not tested: a real click
(controllers on the desk), and whether it can overlap the game-over panel
if you die looking up at it.
