# Phase 12: new enemies (2026-12-09)

Branch `Phase_12_Enemies` (from `master` after the Phase 6-11 merge, 8f388e8).
Phase 11 gave us a game: imps come in waves, are solid, keep hitting you,
and you run. The owner played it on the headset: "it worked well". This
phase adds the donor's other enemies so the waves stop being all the same.

Source of ideas and numbers: PillowFort's Arcane Tempest Arena **v2**
(`open_source/PillowFort/v2/.../src/game.ts`: `startWave` 562, `spawnImp`
1457, `damageImp` 1655, `updateStalker` 3115, boss 2690-2870). The donor
loads `.glb` models; **we build every body in code** (owner rule).

**Status: approved by the owner 2026-12-09; E0 next.**

## Owner decisions (2026-12-09)

- **All three enemies**: bruiser, stalker, boss.
- **Boss every 3rd wave**, like the donor.
- **Boss bolts are OK** in VR (the barrage stays).
- **The wall is the ice spell, not the Glacier crown.** Ice's pillars
  (levels 5-10, the Glacier form) become solid: imps and stalkers can't
  walk through them; bruisers and the boss smash through.
- **From ice level 7, the line can go across** (a fence in front of you)
  instead of straight ahead (a lane). **You choose by twisting the wrist**
  while aiming: hand flat = straight ahead, hand on its side = across; the
  floor marker turns into a bar across to show it.
- **Snare combo: keep it for now, review it in detail later** (see "Later").
- **Looks (E0) OK "for now"** (lineup-v1).
- **Health bars over every enemy, imps too** (owner, 2026-12-09): a bar
  appears on the first hit and stays until it dies; it drops at once and a
  lighter chunk shows the damage, then shrinks away over about half a
  second; each kind its own colour (imp red, stalker purple, bruiser
  orange, boss magenta, the boss's bigger).

## What the donor has, in plain words

| Enemy | What it is | Donor numbers (w = wave) | What you do about it |
| --- | --- | --- | --- |
| **Bruiser** ("Stonebound") | a big, slow stone brute | health 260+35w (5× an imp), speed 2.45, hits 24 (imp 9), barely pushed back (×0.24) | it smashes straight through glacier ice; keep away and wear it down |
| **Stalker** ("Shadow") | a fast, thin shadow that **jumps** at you | health 95+14w (1.8×), speed 5.35, hits 15 | every ~3.5 s it glows for 0.58 s with a mark on the floor where it will land, then appears there; **snare cancels the jump**, ice slows how often it jumps |
| **Boss** ("Obsidian Warden") | a 3.85 m giant, every 3rd wave, with a few escorts | health 1150+240w (22×), speed 2.15, hits 26 | three telegraphed attacks: **slam** (a 6.2 m ring on the floor, 1.15 s warning), **barrage** (a fan of slow bolts you sidestep), **charge** (a lane on the floor, then it rushes 16.5 m/s; snare slows it 65%). At half health it gets angry: shorter warnings. Killing it gives +25 health |
| Runner / Brute | a small fast imp / a big tough imp | runner speed 5.65, brute health 125+15w | (optional: they're just imps with other sizes) |

Waves in the donor: wave 1 is all imps; from wave 2, about 0.9w bruisers
(at most 6) and 0.85w+1 stalkers (at most 7) are mixed in; every 3rd wave
is a boss wave (boss first, with fewer others). Points: bruiser 120,
stalker 75, boss 500 (imp 25).

## Assumed numbers (our scale: an imp has 100 health and hits 9)

| | Health | Speed m/s | Hit | Body radius | Height | Points |
| --- | --- | --- | --- | --- | --- | --- |
| imp (now) | 100, +11.5%/wave | 2.2 → 3.5 | 9 | 0.35 | 1.2 | 10 |
| bruiser | 500 | 1.6 | 22 | 0.65 | 2.2 | 50 |
| stalker | 180 | 3.6 | 14 | 0.35 | 1.6 | 30 |
| boss | 2500 (+20%/boss wave) | 1.5 | 25 | 1.1 | 3.6 | 200 |

Speeds are lower than the donor's (its 4.5-5.4 m/s is fine on a screen, too
much running at you in VR: we already use 2.2-3.5). All numbers live in
one settings file so they can be tuned after you play.

## How it is built (and why)

- **One pool, a `kind` per slot.** Bruisers, stalkers and the boss stay in
  the imp pool (`ImpPool.kind`, plus per-slot radius and damage), so
  hits, solid blocking, waves, score and the HUD work for all of them
  without copies. Each kind is drawn by its own instanced mesh (one draw
  call per kind), as imps are now.
- **Bodies made in code** from simple shapes, low-poly like the imps:
  bruiser = wide stone block with heavy arms and a glowing crack; stalker
  = thin dark shape, hunched, purple eyes, see-through while it jumps;
  boss = tall obsidian figure with glowing purple seams. Sketches first
  (pass E0) so you approve the look before anything is built on it.
- **Warnings on the floor**, not in the air: rings and lanes drawn on the
  ground (one cheap decal each) so you can read them while running.
- **Ice becomes a wall** (E2): while ice pillars stand (levels 5-10) they
  are solid to imps and stalkers, which go round or wait; bruisers and the
  boss smash through, breaking those pillars early. From level 7 a twist
  of the wrist lays the line across instead of ahead. The pillars stand
  about 5 s as a wall [assumed; the donor's wall stands 7.5 s].

## Passes

| Pass | What | Check |
| --- | --- | --- |
| E0 | **Look sketches**: bruiser, stalker, boss built in code, pictured next to an imp and you (scale) | owner approves the look |
| E1 | **Kinds**: `kind`, radius, damage per slot; drawing per kind; solid blocking and hits use each body's size; points per kind | node tests; Quest: a mixed crowd, frame time |
| E1b | **Health bars** over every enemy (imps first, the new kinds as they come): shown once hit, a trailing chunk, colour per kind; three draw calls for all of them | node tests (trail); Quest: picture + frame time with 30 hurt imps |
| E2 | **Ice wall**: ice pillars (L5-10) block imps and stalkers, bruisers and the boss break them; from L7 a wrist twist lays the line across | node tests (blocking, twist → across); Quest: imps stop at a fence, picture + frame time |
| E3 | **Bruiser**: slow, tough, hard to push, smashes ice; joins waves from wave 2 | node tests; Quest: picture + frame time |
| E4 | **Stalker**: jumps at you after a 0.58 s floor mark; snare cancels, ice slows the jumps | node tests (jump timing, cancel); Quest |
| E5 | **Boss**: every 3rd wave; slam, barrage, charge with floor warnings; angry at half health; boss health bar on the wrist panel; +25 health when killed | node tests per attack; Quest: a boss wave |
| E6 | **Sounds** for the new enemies (made in code): bruiser steps and smash, stalker jump, boss attacks and death | tests as G5 |
| E7 | **Play test**: bot 5 minutes to a boss wave, then the owner plays | no errors, no stuck enemies; report |

**Speed goal:** a boss wave (wave 6: boss + escorts) at **13.9 ms or less**
on the Quest with no spell up, and no worse than today with one spell.
Each new kind adds one or two draw calls, not one per enemy.

## Escape

- E0: if the owner doesn't like a look after 3 rounds of sketches, build
  that kind with a placeholder body and ask again later.
- A pass that misses the speed goal gets up to 8 speed fixes; if it still
  misses, log it and say so in the report.
- Optional runner/brute are skipped unless the owner asks.
- The loop stops when E7 is done or every remaining pass has hit its
  escape. Then a report to the owner in simple terms.

## Later (not this phase)

- **Review the snare combo in detail** (owner, 2026-12-09: keep for now).
  It needs two spells on screen at once: snare L10 + thunder L10 measured
  19 ms on the Quest, each alone ~12.5 ms (Phase 11 G6). To look at: why
  the pair costs so much (overdraw?), whether to make the pair cheaper,
  limit the combo to lower levels, or change how it's triggered.
- Runner / brute (resized imps), music.

## Log

**E0 (looks): first sketch 2026-12-09, waiting for the owner.**
- `src/enemies/enemyBodies.ts`: the three bodies built in code from boxes,
  cylinders and spheres, each as a solid part and a glowing part (two draw
  calls per kind, however many are on the field).
- Picture on the Quest (`scripts/perf/lineup-quest.mjs`, 6 m away):
  `concept/lineup-v1.jpg`. Left to right: imp (1.2 m, for scale), stalker
  (1.6 m, thin shadow, purple eyes and claws), bruiser (2.2 m, stone, orange
  crack and eyes), boss (3.6 m, obsidian, purple seams, horned crown,
  shoulder spikes).
- First try had the glowing crack and seams sunk inside the bodies; moved
  out to the surface. The test now takes the game's own components rather
  than importing them again: after a branch switch, a fresh import of
  `GameState.ts` was a second copy and threw "already exists".

**E2 (ice wall): done 2026-12-09 (owner: "go", ahead of E1), Quest-checked.**
- `src/imps/iceWalls.js`: up to 6 walls, each a strip on the floor (segment
  + radius). `wayRound`: if a wall is between an imp and you, it heads past
  the nearer end (on its own side; once past the end, round the corner to
  your side). `pushOut`: an imp is never inside one. Used by `stepImps`
  (`impField.walls`).
- `src/abilities/IceAbility.js`: while its pillars stand (levels 5-10) a
  line holds a wall slot covering the stretch where pillars taller than
  0.9 m have risen, as wide as the band there (×0.8, the gaps between
  pillars); freed when they sink. Ankle-high crystals near you don't count.
- **Across** (`src/config/iceWall.js`, `aimMath.acrossLine`/`twisted`,
  `AimSystem`): from ice level 7, a wrist twist (the hand's sideways axis
  tipped past 0.6 up or down, back below 0.45) lays a 7 m fence across,
  centred where you aim; the floor arrow lies across to show it. The fence
  stands full height all along, pillars spread evenly, 0.6 m half-width.
- **Bug found by the test, fixed:** imps walked to a point past the end of
  the fence on their side, but the line from there to you still clipped
  the end, so they were sent back to the same point and stood there (0 of
  10 got round). Once past an end they now aim round the corner.
- Tests: `tests/iceWall.test.mjs` (8: distances, slots, way round, push
  out, a crowd of 10 behind a 7 m fence never inside it and 8+ reach you
  round the ends, the fence's place, the twist's on/off gap). 125 pass; tsc
  clean.
- Quest (`scripts/perf/wall-quest-test.mjs`, 12 imps walking in from 12 m,
  ice cast 6-8 m out; picture `concept/ice-fence-v1.jpg`):

  | | wall | imps inside the ice | reached you in 5 s | frame time |
  | --- | --- | --- | --- | --- |
  | L7 across (twisted) | 6.8 m fence | 0 | 4 of 12 (round the ends) | 11.3 ms (p95 13.9) |
  | L10 lane | 5.0 m, 1.6 m wide | 0 | 2 | 11.8 (p95 15.0) |
  | L7 lane (not twisted) | 4.5 m | 0 | 2 | 11.3 (p95 13.5) |

  Wall slots all freed afterwards; no errors. Being solid costs nothing.
- **Not tested: the twist with a real controller in a hand.** On the desk
  the headset tracked hands, not controllers (lesson 8.18), and a resting
  hand reads as twisted (-0.89). With a controller held normally its
  sideways axis is level (ahead); a 90° wrist turn tips it up (across).
- The wall stands as long as the spell's own pillars: 2.8-3.6 s by level,
  not the 5 s assumed in the plan. Tune after playing.
- Bruisers and the boss smashing through comes with them (E3, E5).
- **Fence marker (owner, 2026-12-10):** keep the sideways floor arrow; no
  bar-with-posts marker.

**E1b (health bars): done 2026-12-09 for imps, Quest-checked.** The new
kinds get theirs (colour and size per kind) as they are built.
- `src/imps/barRules.js` (rules, node-tested) and `src/imps/HealthBars.ts`
  (drawing): a bar over every hurt imp, from its first hit until its death
  pop; it turns to face your head (yaw only). The fill drops at once; a
  lighter chunk holds through the 0.12 s hit flash, then shrinks at 1.6 bar
  a second (a 40% hit is gone in ~0.25 s), and a new hit holds it again.
  Three instanced meshes (back, chunk, fill): three draw calls for all bars.
  `ImpPool` keeps `maxHp` and `trail` per slot (reset on spawn).
- Named `barRules.js`, not `healthBars.js`: on the Mac's case-blind disk
  TypeScript took `healthBars.js` and `HealthBars.ts` for the same file.
- Tests: `tests/healthBars.test.mjs` (5). 130 pass; tsc clean.
- Quest (`scripts/perf/bars-quest-test.mjs`: 30 hurt imps 4-9 m ahead,
  small hits every 0.4 s; picture `concept/health-bars-v1.jpg`): 30 bars,
  **11.2 ms with them, 11.1 without** (p95 13.2 / 13.3). No errors.
- First picture: the dark back (#14121a) vanished against the night sky,
  leaving bits of red; now #3a3440 and a little bigger (0.6 × 0.085 m).
- **To judge in the headset:** the bars float at about eye height, so a
  crowd's bars line up along the horizon and the far rows run together.
  Near ones sit clearly over their heads.

**E1 (enemy kinds): done 2026-12-09, Quest-checked.** Owner: "go and test it
in the quest; for now make all enemies show on round 1".
- `src/enemies/enemyKinds.js`: `KIND`/`KINDS` (size, health × an imp's,
  speed, hit, points, how far spells push it). The imp's size comes from
  `IMPS` (0.25 m, 1.0 m tall: smaller than the plan's table said).
- All kinds live in the imp pool (`ImpPool.kind`, `radius`, `height`,
  `damage`, `points`), so spells, walls, waves, score, sounds and health
  bars already work for them. Each body's own size is used by: every spell
  hit shape and shard (`impHits.js`), walking (stops further out, bigger
  spacing, the heavier one holds its ground, pillars/ice/arena limits),
  blocking you (`impBlock.js`), and their reach (`impAttacks`). Your hurt
  is the biggest hit that frame (`takeHits(..., damage)`). Score = each
  kind's points.
- `src/enemies/KindMeshes.ts`: the E0 bodies drawn instanced, body + glow
  per kind, up to 8 of a kind; tinted by hits, slow, root and the death pop
  like imps. Health bars: colour and size per kind, set over each kind's
  own height.
- **Test setting (temporary):** `GAME.firstWaveExtras = ['stalker',
  'bruiser', 'boss']` lead wave 1. Empty it when the real mix comes in.
- They only walk and hit for now. The stalker's leap (E4), the bruiser
  smashing ice and shrugging off snare (E3), the boss's attacks and wrist
  bar (E5) are still to come.
- Tests: `tests/enemyKinds.test.mjs` (7) + a wave-1 test. 138 pass; tsc
  clean.
- Quest (`scripts/perf/kinds-quest-test.mjs`, a real game, god mode;
  picture `concept/kinds-in-game-v1.jpg`): wave 1 brought 10 imps, 1
  stalker, 1 bruiser, 1 boss. After 14 s the stalker had reached you (1.0
  m), the bruiser and boss were still walking in (8.8 and 9.9 m: slow, as
  meant). **11.1 ms (p95 13.2).** Killing all 13 with one hit added 380
  points, as expected (10 × 10 + 30 + 50 + 200). No errors.

**E3 (bruiser): done 2026-12-10, Quest-checked.** Owner: "go".
- **Smashes ice** (`KINDS.smash` 0.9 s; boss 0.6): a bruiser doesn't go
  round; pressed against a standing ice wall (`wallTouching`) it stops,
  winds up, and breaks it (`Walls.smash`; a broken wall blocks nobody).
  The ice that owns it sees `broken` and shatters at once (FADE). The
  whole line breaks, not just a stretch. Imps and stalkers still go round.
- **Shrugs off snare** (`rootShare` 0.5, `rootSlows`): a root lasts half as
  long on it, and while held it walks on at the slow speed instead of
  standing still. (The combo ×1.75 on a rooted target still applies.)
- **Wind-up swing** (`windup` 0.55 s; boss too): in reach it raises its
  arms first; the hit lands when the wind-up ends only if you're still
  within its reach + `GAME.dodge` (0.3 m). Stepping back dodges it.
- **Looks:** winding up a swing or a smash, it leans back and its stone
  heats toward its orange glow.
- **Waves:** from wave 2, floor(0.5 × wave) bruisers, spread through the
  queue, never in the opening burst (`GAME.bruiserFrom`,
  `bruisersPerWave`; wave 2: 1, wave 4: 2, wave 6: 3). Wave 1 still has
  the test extras.
- Smash sound: a deep, loud imp-hit crack for now (E6 makes a real one).
- Tests: 5 new (wind-up and dodge, snare, smash and walk on while imps go
  round, slot reset, bruisers per wave). 143 pass; tsc clean.
- Quest (`scripts/perf/bruiser-quest-test.mjs`; picture
  `concept/bruiser-windup-v1.jpg`):

  | check | result |
  | --- | --- |
  | bruiser + 6 imps vs an L7 fence 5.5 m out | reached the ice at 0.69 s, smashed it 0.90 s later, then walked up to you (1.3 m); 0 frames with anyone inside the ice; 11.5 ms (p95 14.0) |
  | snare L5 on a bruiser and an imp, 1 s | bruiser walked 0.71 m (root 0.37 s); imp 0.23 m (root 0.74 s), all of it before the snare landed |
  | 4 bruisers + 20 imps walking in | 11.1 ms (p95 13.1, worst 15) |

  No errors.
- **To judge in the headset:** whether the lean-back warning is easy to
  see in time. It's a 0.32 rad lean plus the colour heating up; the body
  is one merged mesh, so the arms can't lift on their own.

**E4 (stalker): done 2026-12-10, Quest-checked.** Owner: "go".
- `src/enemies/stalkerLeap.js` (`LEAP`, `stepLeaps`, `cancelLeap`): every
  3.5 s (first 0.8 s after it walks in), a stalker 2.5-7.5 m from you with
  no ice between marks a spot 1 m short of where you stand, crouches and
  glows for 0.58 s (donor), then leaps there in a 1.3 m arc (0.32 s).
  Landing, it hits you (14) if you're within 1.45 m of the spot; step away
  to dodge. It doesn't also swing while marking or in the air.
- **Snare cancels the leap** (any root, `hurtImp`): in the air it drops
  where it is and waits a full 3.5 s. Slowed (ice), its timer runs at half
  speed.
- **Hit and run (found on the Quest):** the first build never leapt. At
  3.6 m/s it reached you before its first leap was ready, and from 1 m
  it's too close to leap, so it only punched. Now, while its leap
  recharges, it keeps about 4.5 m off and backs away if closer
  (`LEAP.hold`, `backSpeed`). Node: from 15 m it lands on you 3+ times in
  12 s and is within 2 m under 25% of the time between leaps.
- `src/enemies/LeapMarks.ts`: the mark is a purple ring closing in from
  twice its size onto the landing circle (the countdown), with a faint
  disc. Two draw calls, only while a stalker marks or leaps. The body
  lifts by `ImpPool.lift`; its health bar follows.
- Waves: from wave 3, floor(0.4 × wave) stalkers, spread through the
  queue (`GAME.stalkerFrom`, `stalkersPerWave`).
- Tests: 8 new. 151 pass; tsc clean.
- Quest (`scripts/perf/stalker-quest-test.mjs`; picture
  `concept/stalker-mark-v1.jpg`, the mark on your feet):

  | check | result |
  | --- | --- |
  | a stalker 6 m ahead | marked at 0.79 s, 0.59 s of mark, 0.33 s in the air, 1.3 m peak; landed on you, 1 hit counted |
  | snare cast the moment it marks | leap cancelled, no hit |
  | 4 stalkers leaping + 20 imps | 11.1 ms (p95 13.1, worst 22), 6 leaps |

  No errors.

**Dodge check on the Quest, 2026-12-10** (owner: "can u move the player
around in testing"). `scripts/perf/dodge-quest-test.mjs` moves you with
the same stick input the slide system sends (`locomotor.slide`) while the
headset sits on the desk; god mode, hits counted.

| case | moved | result |
| --- | --- | --- |
| stalker, stand | 0 | landed 1.0 m from you: hit |
| stalker, step 1.5 m aside when the ring appears | 1.55 m | 1.84 m from the landing: **missed** |
| bruiser, stand | 0 | hit |
| bruiser, step 1.2 m back at the wind-up (first build) | 1.23 m | **still hit**: it walked after you during the wind-up (1.55 m away, reach + dodge 1.7) |
| same, after the fix | 1.23 m | 2.4 m away: **missed** |

- **Bug fixed:** a bruiser (or the boss) winding up now plants its feet
  (`impWalk`: `held` while `windup > 0`). The node dodge test had moved
  you but never let the bruiser walk, so it passed. It now walks it too.
  151 pass; tsc clean.

**E5 (boss): done 2026-12-10, Quest-checked (no picture yet).** Owner: "go".
- `src/enemies/bossAttacks.js` (`BOSS`, `stepBoss`, `Bolts`): every 5.5 s
  (first 4 s after it walks in) the boss stops and does one attack, each
  with a warning first. It watches you while it warns.
  - **Slam** (you within 3 m): a ring 3.5 m round it fills in for 1.15 s,
    then hits (25) if you're inside. Smaller than the donor's 6.2 m so you
    can slide out from where it stands (~0.6 s).
  - **Bolts** (further): it rears back 0.75 s, then throws 5 bolts in a
    60° fan at where you are (6.5 m/s, chest height, 12 each). Step
    sideways between them. Ice stops them.
  - **Charge** (5 m or more, taking turns with bolts): a lane on the floor
    points at you for 1 s, then it rushes 11 m/s (donor 16.5) to 3 m past
    where you were (22 if it runs into you). Snare slows the rush to 35%;
    it crashes through ice.
  - **Angry** below half health: warnings × 0.72, attacks × 0.7 as often,
    7 faster bolts; its body glows, the floor warnings turn red, the wrist
    says "Angry!".
- Hits go in the same running count as a stalker landing
  (`ImpPool.landHits`), so the safe window and god mode work as before.
  While it attacks it doesn't walk or swing.
- `src/enemies/BossMarks.ts`: slam ring + filling disc, charge lane +
  fill running toward you, small ring at its feet for the bolts, and the
  bolts. Four instanced meshes, drawn only while something is up.
- **Wrist panel:** a magenta boss bar under your health, shown while a
  boss is alive (`GameState.boss`, `bossAngry`).
- **Killing it** gives +25 health (`GAME.bossHeal`) with a buzz.
- **Waves:** every 3rd wave the boss walks in first and the rest of the
  wave is halved (`GAME.bossEvery`, `bossWaveShare`). Wave 1 still has
  the test extras.
- Sounds: stand-ins until E6 (a low crack as it starts an attack; the
  wave-cleared chime when it dies).
- Tests: `tests/boss.test.mjs` (11: each attack hits standing and misses
  when dodged, slam timing, ice stops bolts, snare slows the charge, the
  charge breaks ice, angry, no walking mid-attack, kill, boss waves).
  162 pass; tsc clean.
- Quest (`scripts/perf/boss-quest-test.mjs`, player moved by the stick
  input, god mode):

  | case | moved | result |
  | --- | --- | --- |
  | slam, stand | 0 | hit |
  | slam, step back | 2.32 m | 4.35 m from it: **missed** |
  | bolts, stand | 0 | 1 bolt of 5 hit |
  | bolts, sidestep after the throw | 1.25 m | **all missed** |
  | charge, stand | 0 | hit |
  | charge, step aside in the warning | 2.18 m | **missed** |
  | boss attacking + 2 bruisers + 13 imps | | **11.1 ms** (p95 13.2, worst 20), 3 attacks, 10 bolts |
  | boss at 40% | | wrist 0.40, angry; killed: +25 health (50 → 75), wrist bar gone |

  No errors. Speed goal (13.9 ms) met.
- **No picture:** the headset showed the room (passthrough) instead of the
  game while the session ran, probably its boundary on the desk. To retake
  once the headset is set right.
- **On the way, a Quest gotcha (lesson 8.29):** the browser had been closed
  in the headset, so the page got no frames and the game never started.

**Sound source (owner, 2026-12-10):** try sounds made in code first; the owner
reviews them, then decides between these, PillowFort v2's sound files (only
if the owner made that game), or free sounds found online.

**E6 (sounds): done 2026-12-10, Quest-checked (not by ear: owner to review).**
- `src/game/sounds.js`: 11 new sounds made in code from seeded noise and
  sine waves: heavy step, growl, whoosh, ice smash, stalker hiss, boss roar,
  boss warning, slam, bolts, charge, boss death. Volumes set by measured
  loudness so a boss blow (~0.2) stays under getting hurt (0.23).
- `src/enemies/enemySounds.js` (`EnemyEars`, pure, node-tested): compares
  each enemy with last frame and queues what to play, with nothing
  allocated per frame. A new arrival is taken in silently, except the boss,
  which roars.
  - Bruiser: a growl as its arms go up, a whoosh as they come down, a step
    every 1.15 m it really walks. Only the loudest step of a frame plays,
    quieter with distance (silent at 18 m).
  - Stalker: a hiss as it marks the floor, a high whoosh as it jumps, a thud
    as it lands (no thud if the snare stops it).
  - Boss: a roar walking in and again turning angry. Each attack starts with a
    warning swell, pitched by attack (slam low, charge high). Then come the
    slam boom, the bolts zap or the charge stomps. Its swing is a lower
    growl and whoosh, its steps a lower thud every 1.7 m, and it has a death
    roar with rubble.
  - Ice: a crash when a wall is smashed, a small high crack when a bolt hits one.
- `GameSystem`: the three stand-ins are gone (smash crack, boss attack crack,
  wave chime on the boss's death); it plays the ears' queue.
- Tests: `tests/enemySounds.test.mjs` (8). 170 pass; tsc clean.
- Review page (not in the repo): each new sound next to the matching v2
  file, served from the scratchpad and opened in Chrome.
- Quest (`scripts/perf/enemy-sound-quest-test.mjs`, god mode; sounds
  counted only while audio runs):

  | case | heard |
  | --- | --- |
  | bruiser walks in 12 m and swings, 9 s | 9 steps, 2 growls, 2 whooshes |
  | bruiser vs an ice wall | steps, 1 ice smash |
  | stalker leap | hiss, whoosh, landing thud |
  | boss walks in + slam | roar, warning, slam |
  | boss bolts / charge | warning, bolts / warning, charge |
  | boss angry, then dies | roar, death |
  | boss attacking + 2 bruisers + 13 imps | **11.3 ms** (p95 14.1; E5 11.1) |
  | empty field, quiet vs 2 new sounds every frame (540 played) | 11.2 vs 11.2 ms |

  No errors. Speed goal met.
- Still to come: separate death sounds for the bruiser and stalker (now the
  imp pop), music (later).

**Fix (owner report, 2026-12-10): ice casting by itself, spell readout gone.**
- Cause: the owner opened the plain URL (no `?bench=off`). There, the old
  Phase 4-5 ice benchmark (CrystalBench) took control and cast ice on its
  own schedule, and the head-locked readout (FPS, spell, level, countdown)
  was only built with `?bench=off`.
- Fix (`src/v2/VfxVersion.ts`): a plain URL is now the game, the same as
  `?bench=off`. The original ice suite needs `?bench=on`. 170 tests pass;
  tsc clean.
- Quest, plain URL: no benchmark, readout up ("ICE L10 READY"). In 25 s
  only one cast, fired by a trigger release.
- Owner: V2 effects are now the default on the plain URL (play what we
  measure); `?vfx=original` brings back the originals, and the `on`/`frost`
  benchmark suites keep them. Quest, plain URL: readout "V2 • LIVE VIEW",
  90 FPS (p95 12.0 ms); no benchmark.

**Owner (2026-12-10): played it; the sounds made in code are good: keep
them** (no v2 files, no downloads).

**E7 (play test), part 1: the bot, 2026-12-10.**
`scripts/perf/play-bot-quest-test.mjs` (plain URL, V2): 5 minutes of real
play. It walks with the locomotor's input, casts every spell in turn (levels
4-10) at the nearest enemy and dodges (slam ring, charge lane, bolts, stalker
mark, wound-up swing). Real health for 2 lives, then god mode.

| | result |
| --- | --- |
| waves | **never left wave 1**: died at 1:44 and 2:18; then ~100 s on the boss alone without killing it |
| enemies | 30 imps, 3 stalkers, 3 bruisers killed; boss 0 kills; **no stuck enemies** |
| dodges | slam 2, charge 18, bolts 21, leap 12, swing 11; 56 hits taken |
| casts | ~17 of each spell |
| sounds | all new ones heard at their moments |
| frame | 11.7 ms mean (p95 14.8, p99 19.5), 193 of 25 744 over 20 ms, **one 1.9 s freeze** (probably a restart) |
| errors | none |

To fix: wave 1 still has every kind including the boss (the E1 test mix,
`GAME.firstWaveExtras`). The wave-1 boss (2500 health) seems too slow to
kill (to measure per spell). Find the 1.9 s freeze. A check of damage per
spell on the boss stalled: the headset slept, so VR couldn't start.
