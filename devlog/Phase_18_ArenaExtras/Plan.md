# Phase 18: arena extras (mana crystals and rune tiles)

Branch `Phase_18_ArenaExtras`, cut from `Integration_Thunder_Arena` on 2026-12-16. Written by Claude Code.

## What the owner asked (2026-12-16)

From the roadmap's "Arena extras: breakable pillars, exploding crystals, rune tiles":

- **Breakable pillars:** not built. The inner pillars hold puzzle 2's ice core, so breaking pillars breaks the puzzle.
- **Exploding crystals:** "make it something that's a part of the map".
- **Rune tiles:** "make it 10x better".

The ideas come from the PillowFort feature list (`devlog/Pillowfort/GooglePillowfort.md`, one line each). Ideas only; everything here is our own design and code.

## What was built

### Mana crystals

- A cluster of purple crystals grows round the foot of each of the four **outer** cover pillars (17 m out). The inner ring is the puzzle 2 climb, so it stays clear.
- Ice on a cluster lights it: a shard flying into it, a shard landing within 2.2 m, or an ice line (level 5+) standing across it.
- It flickers white for 0.5 s, then blasts: 100 damage to every enemy within 5 m (a plain imp dies), a 1.6 m push, and frozen enemies shatter for double.
- Then it is stumps. It grows back over 30 s and can't be lit until it is whole.
- No collider and no change to enemy paths: the crystals hug pillars the enemies already walk round.

### Rune tiles

- A 2.2 m rune is cut into the floor of each gate lane, 16 m out, where enemies walk in.
- Asleep it does nothing, even with enemies on it.
- Ice wakes it (a shard landing on it, a shard bursting on an enemy standing on it, or an ice line across its middle). Awake, it glows and a column of light stands on it (VR_BEST_PRACTICES 2.4: flat floor cues are hard to see from head height).
- The next enemy to step on it sets it off, hitting everything within 3.6 m:
  - **Frost rune** (north and south gates, blue snowflake): 25 damage, frozen 3.5 s, then slowed. It counts as ice, so Deep Frost makes it stronger.
  - **Storm rune** (east and west gates, violet bolt): 110 damage, a 2.4 m push, frozen enemies shatter.
- If nothing steps on it for 25 s it goes back to sleep at no cost (it flickers for its last 5 s).
- Once set off it is spent for 18 s. It draws itself back stroke by stroke, so how complete it looks is the countdown.

### How they work together

- Each crystal's blast reaches the rune of the gate beside it and wakes it. One shard at a crystal clears the lane and sets a trap for the next enemies.
- Freeze a group on a frost rune, then blow the crystal: the blast shatters them.
- Neither hurts the player.
- A new game regrows every crystal and puts every rune to sleep. Both stop while paused and at game over.

### Hints

Two one-time coach cards: "Purple crystals" (from the second wave, until you blow one up) and "The rune is awake" (the first time one wakes).

## Files

- `src/extras/arenaExtras.js`: the rules (pure, no three.js).
- `src/extras/extrasSpots.ts`: where they are, from `layout.ts`, and the game's one set.
- `src/extras/extrasShapes.js`: the tile and shard shapes as number arrays.
- `src/extras/ArenaExtrasSystem.ts`: drawing, sounds, stepping on the game clock.
- Hooks: `ShardSystem.ts` (shards report hits), `GameSystem.ts` (reset on a new game), `TitleSystem.ts` (pause), `index.ts`, `coachRules.js` and `CoachSystem.ts` (hints).
- `tests/arenaExtras.test.mjs` (15 tests), two more in `tests/coach.test.mjs`.

## Cost

- Always drawn: 1 instanced mesh for all 28 crystal shards, 4 flat rune tiles. 5 draw calls.
- Only while showing: a light column per awake rune, a blast dome per blast (0.45 s).
- No per-frame allocation. No new sound files: existing code-made sounds are reused at other pitches.
- **Not measured on the Quest yet.**

## Checked (2026-12-16, desktop browser)

- `tsc --noEmit` clean; 269 unit tests pass; `browser-play-desktop-full.mjs` 75/75; `coach-check.mjs` all OK.
- A real level 1 shard at a crystal: lit at once, blast about 0.5 s later, cluster to stumps, the north rune woke.
- Three enemies on an awake frost rune: stalker frozen 5.2 s, bruiser 1.7 s, imp 3.4 s, each 25 damage.
- A spent rune shows a partly drawn ring that fills as it recharges.
- Looked at: sleeping rune, awake frost and storm runes with their columns, a blast dome, crystal stumps.

## Still open

- **Quest check** (VR_BEST_PRACTICES rule 15): frame time, whether sleeping runes read from the platform, and whether the crystals look right in the headset.
- Tuning is a first guess: blast 100 damage / 5 m / 30 s regrow; runes 25 s awake / 18 s recharge.
- The sounds are borrowed from other events. Their own sounds would read better.
- ~~Crown ice (levels 9-10) lays no ice line, so it only triggers these where its effects land shards. Not checked.~~ Checked 2026-12-19: it did not. Fixed: the crown's ring lights crystals and wakes runes (`Open-issues-2026-12-19.md`).

---

# Damage numbers (owner 2026-12-17)

Owner: "when enemies are hit with a spell, a small counter shows how much health was taken away by each attack."

## What it does

- Every hit that takes health floats a number up from the enemy's head: the health that hit took.
- It pops in, rises about half a metre, and fades out in just under a second.
- A big hit (a shatter on a frozen enemy, or a snare combo) is gold and 1.4 times the size.
- It shows what the attack did, not what the enemy had left: 100 damage on an enemy with 20 health left shows 100.
- Hits on one enemy within 0.15 s add into one number, so a shard and the shatter burst it sets off read as one attack. A steady drain (the snare) counts up in one number.
- Crystal blasts and rune novas show numbers too, because they use the same hit function.
- Numbers face you and grow with distance, so they read the same near and far. They draw over everything.

## Where

- `src/imps/damageNumbers.js`: the rules (pure). `hurtImp` in `impHits.js` notes each hit in a 32-entry queue on the pool.
- `src/imps/DamageText.ts`: drawing. Digits 0-9 are painted once into a strip; one instanced quad per digit.
- `src/imps/ImpSystem.ts`: takes the queue each frame, steps and draws.
- `tests/damageNumbers.test.mjs` (11 tests).

## Cost

- 1 draw call, and only while a number is on screen. Up to 24 numbers at once.
- No per-frame allocation. No new font: the strip uses the same system font as the health label.
- The shader is warmed when VR starts, like the frozen shells.

## Checked (2026-12-17, desktop browser, headless)

- `tsc --noEmit` clean; 280 unit tests pass; `browser-play-desktop-full.mjs` 75/75; no console errors.
- Hit five enemies at 5 to 19 m with 25, 110, 7, 600 and a 100 shatter: the numbers read 25, 110, 7, 600 and a gold 200. All gone after a second, mesh hidden.

## Still open

- **Quest check**: size and legibility in the headset (`perMetre`, `minSize` in `DMG`), and the frame time with many numbers up.
- Nothing shows for damage to you; only for enemies.

---

# Damage numbers, "10x" pass (owner 2026-12-17: "all go")

Eight additions, all in the same one draw call.

1. **Colour by what did it.** Ice pale blue, storm rune yellow, crystal purple, shatter or combo gold, anything else white. An effect can name its own colour (`effect.tint`).
2. **Words on the big moments.** A small word over the number: `SHATTER!`, `COMBO!`, `FROZEN`, `KILL +10` (the score). A shatter that kills reads `SHATTER! +10`. When crystals and runes set each other off within 1.6 s, the second and later ones show `CHAIN x2`, `x3`...
3. **Size by how hard it hit.** 25 health is the plain size; each 10 times as much adds half again (limits 0.75 to 1.8). Bigger numbers also stay up to 1.6 times as long.
4. **Your own damage.** A red `-14` appears 1.3 m in front of your eyes, a little below eye level, and drifts away. It is placed in the world, not stuck to your head.
5. **Kill number.** The hit that kills doesn't fly: it swells where it is and is gone in 0.85 s.
6. **TOTAL.** Hits no more than 0.45 s apart count as one burst. If the burst hurt 3 or more enemies, `TOTAL 340` shows over the middle of them when it ends.
7. **Arc and scatter.** Each number starts a little to one side and flies off left or right (alternating), over the top and slightly back down.
8. **A switch.** "Damage numbers: On/Off" in the title and pause menus, remembered between visits (`localStorage` key `arena.damageNumbers`). The menu's small buttons are now two rows, because four in one row ran off the panel.

## Where

- `src/imps/damageNumbers.js`: all the rules, and the one shared `damageNumbers`.
- `src/imps/DamageText.ts`: digits, signs and words painted into one texture; one quad per digit or word.
- `src/imps/impHits.js`: `hurtImp` notes what each hit did (froze, shattered, combo, killed) and its colour.
- `src/extras/arenaExtras.js` (colours of the crystal and storm rune), `ArenaExtrasSystem.ts` (CHAIN).
- `src/game/GameSystem.ts` (your own damage, reset on a new game), `src/ui/TitleSystem.ts` and `public/ui/title.uikitml` (the switch).
- `tests/damageNumbers.test.mjs` (20 tests).

## Checked (2026-12-17, desktop browser, headless)

- `tsc --noEmit` clean; 289 unit tests pass; `browser-play-desktop-full.mjs` no failures; no console errors.
- Looked at: blue 25, purple 600, white 7, gold `SHATTER!` 200, `KILL +10` over a swelling 80, `FROZEN` over a 10, `TOTAL 220` after four enemies took 55 each, `CHAIN x3`, a red `-14`.
- Clicked the switch off: no numbers, hits still took health, `'0'` saved. Clicked it on again: `'1'` saved.
- Both menus fit with the extra row.

## Still open

- **Quest check**: all sizes, whether the small word line reads at range, where the red number sits in the headset, and the frame time in a crowd.
- A real crystal-to-rune chain was not played through; `CHAIN` was shown by calling it directly.
- Up to 32 numbers at once; in a very big burst the oldest give way.

---

# Quest check (2026-12-17, Quest 3, driven from the Mac)

How: the game tab in Quest Browser, in VR, driven over DevTools (no reload of the browser). The headset was **not worn and rested tilted 37.5 degrees up**, so frame times are not comparable with the level runs in `measurements/log.jsonl`, and nobody judged the look by eye. A simple auto-caster played: a cast every 0.65 s at the nearest enemy (shards at levels 2, 4, 5; ice lines at 7, 8), every 7th at a crystal.

## Frame time (XR frame interval, ms)

| Run | Mean | p95 | Worst | Over 14.5 ms | Draw calls |
| --- | --- | --- | --- | --- | --- |
| Arena, nothing happening, 12 s | 11.27 | 12.8 | 21.8 | 27 of 1076 | 63 |
| Torture: 12 enemies all hit every 0.3 s, 32 numbers up, 12 s | 11.55 | 14.9 | 35 | 58 of 1048 | 85 |
| Real play, wave 1 to 2, 50 s | 12.48 | 15.8 | 32.4 | 411 of 4040 | 169 (max 294) |
| Real play again after the fixes, 50 s | 12.50 | 14.8 | 23 | 287 of 4037 | 180 (max 306) |

- The idle arena matches the earlier level runs (11.16 to 11.23 ms), tilt caveat aside.
- In real play the cost is the spells (draw calls go from 63 to about 300), as before; the numbers peaked at 23 quads in one draw call.

## What worked

- No errors or page exceptions in any run. One old warning (`toNonIndexed` on an icosahedron, `src/assets/ProceduralGeometry.js:262`), not from this phase.
- The number shader was already built when VR started (0 programs added at the first hit).
- Crystals: one shard each from the spawn lit and blasted all four, and each woke the rune beside it.
- Frost rune with three enemies on it: all froze (imp 3.3 s, stalker 5.0 s, bruiser 1.5 s), three blue `25`s with `FROZEN`.
- A real chain: three enemies on the sleeping east rune, one shard at the crystal beside it: blast, rune woke, storm went off, three yellow `110`s and `CHAIN x2`.
- The pause menu drew in VR with the new button.
- Numbers drew crisply in a headset screenshot, through a boss standing in front of them.

## Found and fixed

1. **TOTAL almost never showed in a steady fight.** A burst only ended after 0.45 s with no hit, and in the torture run the hits never paused: 1 total in 12 s. Now a burst is also cut at 1.2 s (`DMG.totalMax`). Unit test added.
2. **The red "you were hurt" number could be out of view.** It was placed level in front of you; with the head 38 degrees up it was 52 degrees from the centre of view. Now it follows where you look: 14 degrees below centre in the same pose. Lesson 3.20 in VR_BEST_PRACTICES.md.
3. **The red number was small** (about 2.4 degrees tall in the screenshot). Raised from 5.5 cm to 7.5 cm.

## Not bugs, worth knowing

- In real play only 2 of 9 shots at crystals lit one. Enemies crowding the (standing still, unhurt) bot took the shards. A player who moves gets a clear line.
- TOTAL needs 3 enemies hurt in one burst, which wave 1 rarely gives: 0 or 1 a run.

## Still needs a person wearing it

- Whether sizes and colours read well in a real fight, and whether the word line is readable at range.
- Sleeping runes and crystal look from standing height; the red number's place with a level head.
- A level-headset frame-time run to compare with the log.

---

# Faster ice fire (owner 2026-12-18: "try it")

A first try, to be judged by playing.

| What | Was | Now |
| --- | --- | --- |
| Shard cooldowns, levels 1 to 5 | 0.5, 0.5, 0.6, 0.7, 0.9 s | 0.25, 0.25, 0.3, 0.35, 0.5 s |
| When a shard's cooldown starts | when it lands | when you fire |
| Charging, per level (`CHARGE.stepTime`, every spell) | 0.45 s | 0.3 s |
| Pillars (levels 6 to 8) and the crown | | unchanged, apart from charging faster |

- Measured in the desktop browser, tapping as fast as it will fire: 27 casts in 8 s, 0.3 s a shot (it was about 0.75 s).
- Full charge to level 8 takes 2.1 s, not 3.15 s. The overcharge window opens 0.6 s after that, as before.
- **Enemies and damage are not changed**, so the game is easier: a plain imp takes three level 1 shards, now under a second.
- `browser-play-desktop-full.mjs`: its "press during the cooldown" check pressed after 150 + 250 ms; now 60 + 100 ms.
- `tsc` clean, 291 unit tests, desktop play test and coach check pass.
- **Not tried on the Quest**: the feel, and the frame time with shards this fast.

## Faster fire: Quest check (2026-12-18, Quest 3, unworn, resting level at 7.6 degrees)

Does firing at the new rate cost frame time? Old and new rates back to back in one VR session, 18 s each, same view, fired by a script straight from the shard system. "Single" is a one-shard cast, "spray" the five-shard fan. Targets: eight imps standing 4 to 8.5 m ahead, replaced before each run.

| Run, into eight imps | Casts | Hits | Mean ms | p95 | Worst | Over 14.5 ms | Draw calls (max) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nothing happening | 0 | 0 | 11.12 | 11.8 | 20.8 | 2 of 1619 | 54 |
| Single, old rate (0.75 s) | 24 | 24 | 11.13 | 11.8 | 21.2 | 7 of 1618 | 58 (61) |
| Single, new rate (0.30 s) | 60 | 60 | 11.15 | 11.8 | 21.5 | 7 of 1616 | 59 (61) |
| Spray, old rate (3.0 s) | 6 | 30 | 11.12 | 11.8 | 23.1 | 1 of 1619 | 58 (64) |
| Spray, new rate (1.7 s) | 11 | 55 | 11.12 | 11.8 | 19.2 | 4 of 1619 | 59 (65) |
| Single, new rate, again | 60 | 60 | 11.14 | 11.7 | 22.5 | 5 of 1616 | 59 (61) |
| Single, old rate, again | 24 | 24 | 11.12 | 11.8 | 20.6 | 3 of 1620 | 58 (61) |
| Spray, new rate, again | 11 | 55 | 11.14 | 11.9 | 22.0 | 5 of 1617 | 59 (65) |
| Spray, old rate, again | 6 | 30 | 11.12 | 11.9 | 21.4 | 3 of 1619 | 58 (64) |

- **No cost.** Every run is 11.12 to 11.15 ms, the same as the idle arena, and no frame was over 25 ms. The difference between old and new (0.02 ms) is far inside the noise.
- The same runs with no targets gave the same answer (11.11 to 11.17 ms).
- Not covered: pillars cast sooner because charging is faster (they were the cost in the 2026-12-17 play run), and a full wave of walking enemies.
- Test note: a level shot fired at 1.1 m flies over a plain imp (1.0 m tall). The first try hit nothing; the shots were lowered to 0.8 m.

---

# Review fixes (2026-12-18): seven reported issues

| | Issue | Cause | Fix |
| --- | --- | --- | --- |
| P2 | Crystal hits depended on frame rate | only the shard's end point each frame was tested (a shard moves about a metre a frame at 30 fps) | the whole step is tested (`shardThrough`); the shard bursts where it went in |
| P2 | Rune woke or not by which side of an enemy you shot | the point where the shard touched the enemy was used | the enemy's own position and body size are used, as when one steps on an awake rune |
| P2 | Frost rune's slow ran out before the thaw | slow 2 s, freeze 3.5 s, both from the same moment | `slowAfter: 2`: slowed for 2 s after thawing |
| P3 | "The rune is awake" shown after it fired | the card went by the count of wakes | shown only while a rune is awake; it goes when the rune fires |
| P3 | A blast and the chain count carried into a new game | the system's own dome ages and chain counter were not reset | cleared when the rules reset |
| P3 | Numbers stayed on screen when switched off while paused | the imp system (stopped while paused) draws them | the menu asks it to redraw once |
| P3 | Shards lit crystals after game over | no check | crystals and runes ignore shards while the game is over |

- Five new unit tests (296 pass), `tsc` clean, desktop play test and coach check pass.
- Checked in a headless browser game: a shard along a crystal's edge lit it; an enemy at a rune's edge shot from outside woke it and it fired (freeze 3.3 s, slow 5.3 s left); numbers mesh 10 → 0 on the paused switch; no crystal lit after game over; no dome or chain after restart.
- Not checked on the Quest.
