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
- Crown ice (levels 9-10) lays no ice line, so it only triggers these where its effects land shards. Not checked.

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
