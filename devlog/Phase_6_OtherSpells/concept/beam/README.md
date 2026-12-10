# Beam ladder: Ray → Lance → Nova (proposal, Phase 9 pass K, 2026-12-06)

Grows through three **forms** with an **evolution** at 4 and 5, like ice and
Thunder v2. Level 10 is the ported Nova Beam exactly as the source has it
(26 m, 13.8 ms a cast on the Quest after the Phase 9 speed pass). Side view,
not final art; the real effect is 3D and first person.

- `overview.png`: all levels on one sheet. `level-00.png` ... `level-10.png`: one each.
- `make-sketches-beam.mjs`: draws them (edit the `L` table and rerun with
  `node devlog/Phase_6_OtherSpells/concept/beam/make-sketches-beam.mjs`).
  Shared drawing code: `../sketch-lib.mjs`.

| Level | Form | What's new | Range |
| --- | --- | --- | --- |
| 0 | Ray | a thin ray of light from your hand to where you point, for a moment | 8 m |
| 1 | Ray | the charge orb gathers in your hand first | 9 m |
| 2 | Ray | it burns a hot spot into the floor | 10 m |
| 3 | Ray | golden coils wind round the ray | 12 m |
| 4 | **Lance** (evolution) | hold the trigger: the beam stays on; sweep it to drag a burn across the floor | 10 m |
| 5 | **Nova** (evolution) | the Nova column: wide, bright, coils round it | 14 m |
| 6 | Nova | shock discs race down the beam | 16 m |
| 7 | Nova | a burn line scorched along the floor, steam off it | 18 m |
| 8 | Nova | wider at the target, the floor there glows molten, sparks | 20 m |
| 9 | Nova | brighter, more discs, a dust ring where it lands | 23 m |
| 10 | Nova | the full Nova Beam | 26 m |

Cooldowns are set when the levels are built: at least as long as the beam
lasts, so one player never overlaps their own casts (owner rule).

## What it would take to build

| Part | Levels | Work |
| --- | --- | --- |
| Nova column, coils, discs, scorch, steam, dust ring | 5-10 | **exists** (the ported beam; levels switch parts off and shrink the radius) |
| Thin ray, orb, hot spot | 0-3 | small: the same beam with a tiny radius, no sheath or discs; the orb exists |
| Held, swept lance | 4 | medium: the first held beam. The beam follows the hand while the trigger is down (like Thunder's live wire, level 4) |

Speed risk is low: level 10 is the most expensive and already passes.
