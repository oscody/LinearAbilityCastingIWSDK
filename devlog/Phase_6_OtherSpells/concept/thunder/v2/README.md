# Thunder ladder v2: Spark → Arc → Storm (proposal, 2026-12-06)

**Why a v2.** The owner: the ice ladder shows growth (one shard → frost → a field
of pillars), but thunder v1 (built, one folder up) only gets *bigger*: the same
ground bolt with more filaments. v2 tells a story the way ice v2 does: three
**forms** with an **evolution** at 4 and 5, so each step feels like a new power.
Not final art; side view, the real effect is 3D and first person.

- `overview.png`: all levels on one sheet.
- `level-00.png` ... `level-10.png`: one per level.
- `make-sketches-thunder-v2.mjs`: draws them (edit the `L` table, rerun with
  `node devlog/Phase_6_OtherSpells/concept/thunder/v2/make-sketches-thunder-v2.mjs`).

| Level | Form | What's new | Like ice's |
| --- | --- | --- | --- |
| 0 | Spark | a small spark from your fingertips to where you point | one shard |
| 1 | Spark | hits harder: a burn and a spray of sparks | shard shatters |
| 2 | Spark | the spark forks and hits two spots | two shards |
| 3 | Spark | chain: after it hits, it jumps on to a 2nd and 3rd spot | frost trail |
| 4 | **Arc** (evolution) | live wire: hold the trigger, an arc stays between hand and floor; sweep it to drag burns | frost spray |
| 5 | **Storm** (evolution) | the Storm Lance: today's bolt along the ground (3 filaments) | first pillar |
| 6 | Storm | heavier: more filaments, scorch stays, motes | a few pillars |
| 7 | Storm | sky strike: clouds gather, a bolt from the sky slams the end point | the wave |
| 8 | Storm | thunderclap: shockwave ring where it lands, the ground shakes | shockwave |
| 9 | Storm | rolling storm: sky strikes rain down one after another along the line | shatter |
| 10 | Storm | the storm: everything | everything |

Ranges on the sketches (6-22 m) are guesses; cooldowns get set when it is built
(short for Spark, longer for Storm, as with ice).

## What it would take to build

| Part | Levels | Work |
| --- | --- | --- |
| Storm Lance (ground bolt) | 5, 6, 10 | **exists** (today's thunder, its levels become rows 5-10) |
| Spark from the hand | 0-3 | new, small: the same lightning shader, drawn from the real hand to where it points (like the ice shards use the hand aim) |
| Fork, chain hops | 2, 3 | new, small: more short bolts from the hit point |
| Live wire | 4 | new, medium: the first *held* spell (the arc follows the hand while the trigger is down, instead of firing on release) |
| Sky strike, rolling storm | 7-10 | new, medium: the same bolt drawn from high above straight down, on a timer along the line; a dark cloud glow overhead |

Every new piece reuses the lightning shader and the floor burns that already run
at 12.5 ms, so the speed risk is low, except the rolling storm (several bolts at
once), which needs its own Quest check.

**Status: built** (owner said yes, 2026-12-06): see `../../../Plan.md` step 4.
Differences from the sketches: Storm fires from the real hand too (owner's
call); no clouds overhead; ranges are Spark 6-9 m, Arc 7 m, Storm 12-24 m.
