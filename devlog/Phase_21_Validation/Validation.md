# Phase 21: is "four elements, two hands" the right core?

2026-12-19. The idea is section 17 of `devlog/Phase_20_MagicRules/Design.md`. The pass and kill
lines are in `Assumptions.md`, written before any test ran.

## Answer so far

**Not as it stands.** With the spells that exist and today's numbers, one pair wins everywhere and
two of the three two-hand spells are never worth joining hands for. Both come from one cause that
can be changed (how often each spell can be cast), so the idea is not dead, but it is not ready to
build. The gesture itself, the frame time and real players are all still **untested**.

## What was tested

| # | Assumption | Result | How sure |
| --- | --- | --- | --- |
| 1 | Joining hands is worth doing | **Passes for 1 of 3 pairs.** Fire + air (lightning) helps in 7 of 9 waves. Ice + earth (the wall) helps in 0 of 9. Fire + earth (meteor) in 2 of 9. Not killed. | simulated |
| 5 | No one pair wins everywhere | **Killed.** Ice + air is the fastest (within 5%) in 18 of 18 cells. | simulated |
| 2 | The gesture does not fire by accident | waiting for 3 baseline runs | untested |
| 6 | Two hands casting fits the frame budget | headset preflight failed: nobody was wearing it | untested |
| 3, 4, 7, 8 | New players find it; left hand while moving; comfort; guessing a pair | need five players | untested |

## The raw numbers (simulated; 17,280 waves a run, 60 fights a cell, waves 1 to 9, two bots)

Seconds from one cast to the next at 8 m (cooldown plus time on screen, as `AimSystem` counts it):

| Spell | Seconds | Damage |
| --- | --- | --- |
| Ice shard (level 1) | 0.25 | 40 |
| Beam, as air (level 1) | 1.07 | 30 + 40 a second |
| Meteor, as fire (level 1) | 1.40 | 35 |
| Snare, as earth (level 1) | 2.03 | 15 a second |
| Lightning, two hands (thunder 5) | 0.50 | 55 |
| Meteor, two hands (meteor 5) | 3.42 | 65 |
| Ice wall, two hands (ice 5) | 4.75 | 60 |

Mean over waves 1 to 9, each pair played its best way:

| Hands | Seconds to clear a wave | Health lost a wave | Fastest in |
| --- | --- | --- | --- |
| Ice + air | 42.3 | 31.4 | 18 of 18 cells |
| Ice + earth | 47.5 | 30.5 | 9 |
| Ice + fire | 50.6 | 33.3 | 6 |
| Today: ice, one hand | 58.4 | 38.3 | (not a pair) |
| Fire + air, joining for 2 or more | 85.8 | 49.0 | 1 |
| Air + earth | 101.3 | 54.5 | 0 |
| Fire + earth | 123.4 | 58.4 | 0 |

Three more runs to see how much the choices matter:

| Run | Assumption 1 | Assumption 5 |
| --- | --- | --- |
| Two-hand spells at level 8 | same: only fire + air (9 of 9 waves) | ice + air best in 78% of cells: fails, not killed |
| No time to join hands | same: only fire + air (9 of 9) | ice + air 89%: fails, not killed |
| 0.7 s to join hands | fire + air 4 of 9 | ice + air 100%: killed |

## What the numbers say

- **Any hand holding ice wins.** The ice shard fires four to eight times as often as the other
  one-hand spells for the same damage. The three pairs with ice take the top three places.
- **The second hand adds little to ice:** 58.4 s with one hand, 42.3 s with the best second hand.
- **Joining hands pays only when the two-hand spell is quick.** Lightning comes back in 0.5 s and
  is worth it. The wall (4.75 s) and the meteor (3.42 s) lock both hands for too long.
- **How long joining takes matters.** At 0.7 s even lightning drops from 7 waves to 4.

## How far to trust the simulator

- It runs the game's own rule files (enemies, walking, hits on you, waves, hit shapes, spell
  numbers). The player is a bot, and each spell is its hit code only.
- One check against the real game: a boss alone took 14 s in the game and 12.0 s here, so it runs
  about 14% fast. [measured against one number only]
- One-hand spells stay at level 1 on every wave. In the real game they would grow.
- The first new-player bot stood still and lost every wave from 3 on with every loadout, which
  compared nothing. After a 3-fight trial I gave it slow movement (3 m/s). This was changed
  before the full run, not after.
- Air's push and earth's block do not exist, so air and earth are weaker here than the idea means
  them to be. Blizzard, steam and rockslide are not built and not simulated.

## What was built (all switched off unless asked for)

- `?debug=log`: one row a frame to `devlog/playlogs/` on this Mac (head, hands, triggers, sticks,
  casts, hits, health, frame time). Checked end to end in a browser; not yet run in the headset.
- `scripts/playlog-report.mjs`: runs in numbers, and how often the hands came together.
- `scripts/sim/combat-sim.mjs` and `scripts/sim/verdict.mjs`: the simulator and the check.
- Tests: 322 of 322 pass, 9 of them new.

**Not built:** the two-hand fake. It waits for the baseline logs, as planned.

## What is cut

- Building two-hand casting now.
- Blizzard, steam and rockslide, until the first seven spells are balanced.
- The five-player sessions, until assumption 2 has a number and the fake exists.

## One recommendation

Record the three baseline runs (`PlayerScript.md`, Session 1, about 30 minutes). They give the
first real data on the game, answer assumption 2, and cost nothing to build. Decide about
re-balancing how often each spell fires only after that.

## Blocked

- **Headset measurement:** `PREFLIGHT FAILED: VR is not rendering`. It needs the headset worn or
  the browser in front. The headset was put back as it was.
- **IWSDK's own test browser will not start** since the dev server restarted (a missing Playwright
  browser build). The game still loads in the headset. Fixing it means a download:
  `npx playwright install`.
