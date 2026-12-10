# Phase 12: new enemies (2026-12-09)

Branch `Phase_12_Enemies` (from `master` after the Phase 6-11 merge, 8f388e8).
Phase 11 gave us a game: imps come in waves, are solid, keep hitting you,
and you run. The owner played it on the headset: "it worked well". This
phase adds the donor's other enemies so the waves stop being all the same.

Source of ideas and numbers: PillowFort's Arcane Tempest Arena **v2**
(`open_source/PillowFort/v2/.../src/game.ts`: `startWave` 562, `spawnImp`
1457, `damageImp` 1655, `updateStalker` 3115, boss 2690-2870). The donor
loads `.glb` models; **we build every body in code** (owner rule).

**Status: plan written, waiting for the owner's approval.**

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
- **The glacier becomes a wall** (E2): while the Glacial Crown stands, its
  ring is a barrier imps and stalkers can't cross (they go round or wait);
  bruisers and the boss smash through it, which breaks it early. This is
  what the donor's plan said had to come first.

## Passes

| Pass | What | Check |
| --- | --- | --- |
| E0 | **Look sketches**: bruiser, stalker, boss built in code, pictured next to an imp and you (scale) | owner approves the look |
| E1 | **Kinds**: `kind`, radius, damage per slot; drawing per kind; solid blocking and hits use each body's size; points per kind | node tests; Quest: a mixed crowd, frame time |
| E2 | **Glacier wall**: the crown's ring blocks imps and stalkers; bruisers and the boss break it | node tests; Quest: imps stop at the ring |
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

## Questions for the owner (answer before E0)

1. All three (bruiser, stalker, boss), or start with fewer?
2. Boss every 3rd wave, like the donor?
3. The boss's barrage fires slow bolts at you that you sidestep. OK in VR,
   or only ground attacks (slam, charge)?
