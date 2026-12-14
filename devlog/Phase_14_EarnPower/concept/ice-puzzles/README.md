# Ice puzzles in the arena (proposal, 2026-12-14)

Owner: "some sort of interactivity with the map, some sort of puzzle only the
ice can solve to show proficient with the ice power." Picked 1, 2 and 3 of:
freeze the braziers, ice stairs, the cracked seal (also offered: freeze the
water, bounce shards off crystals). Solve the wave's puzzle and the altar
opens; claim the power at the end of the wave (`../shrine/`). Not final art.

- `overview.png`: all frames. `00-arena-map.png` to `04-4-ladder.png`: one each.
- `make-sketches-ice-puzzles.mjs`: draws them.

| Puzzle | What you do | Ice skill it proves | Real numbers used |
| --- | --- | --- | --- |
| 1 Freeze the braziers | freeze all 4 braziers before the first thaws (20 s each) | aim at range, moving round the arena | braziers 1.5 m tall, 21 m out (`BRAZIER` in `src/arena/layout.ts`); ice range 8.5-10 m |
| 2 Ice stairs | raise the ice step at the frost mark by the broken pillar, jump onto it, jump to the pillar top, take the ice core, carry it to the centre altar | placing ice exactly | jump 1.5 m (IWSDK default); broken cover pillar at (-7.1, -7.1), top 2.04 m; step 1.2 m, stays 15 s |
| 3 Cracked seal | break an ice wall with a full charge; weaker hits crack it and it heals in 5 s | charging under pressure | the charge ceiling (top unlocked level) |

**The puzzles follow the ice ladder** (owner 2026-12-14: "freeze the fire to
open the altar to get a stronger version of the spell, then later waves
create the pillar ... until we unlock the ice crown"). Each puzzle uses the
ice you have now to earn the next form:

| Your ice | Puzzle | Claim at the altar |
| --- | --- | --- |
| Shards, L1-4 | freeze the braziers | the next shard level; the 4th gives the first pillar (L5) |
| Pillars, L5-8 | ice stairs | the next pillar level, up to L8 |
| Best charge, L8 | the cracked seal | the Glacial Crown (L9), then L10 |

(This replaced a wave-by-wave plan the owner didn't need.)

**Open now, claim later** (owner 2026-12-14: "you open the altar but it only
activates at the end of the round"): solving the puzzle opens the altar and
shows its crystal, glowing but out of reach. When the last enemy falls it
lights up fully and you claim it (`../shrine/`, frames 4-6). If you die
first, you lose it.

## New work it needs

- **Braziers:** a hit test for ice on the 4 braziers, a frozen look, a thaw
  timer, the seal's 4-light counter. Small.
- **Ice stairs:** the first ice you can stand on. The locomotion collider is
  built once at load; a step that appears and goes needs a solid the player
  can land on. Needs a check of what IWSDK 0.5.3's locomotor allows (adding
  and removing a collider mid-game, in the worker). The biggest unknown.
  Also the ledge itself (raised ground, like the platform).
  Owner 2026-12-14: no new ledge. Use the real broken pillar instead; an ice
  core on top is carried to the centre altar (the altar moved to the centre).
  The ice step itself works on the Quest (see Plan.md).
  Built 2026-12-14 (Plan.md, "Puzzle 2 complete"): place the core by touching
  the altar with it; dying sends it back to the pillar.
- **Seal:** a breakable ice wall that knows which level hit it. Small to medium.

## Open questions

- Settled: stairs only come once you have pillars (the ladder order).
- Thaw (20 s), step (15 s) and heal (5 s) times are guesses for the first test.
