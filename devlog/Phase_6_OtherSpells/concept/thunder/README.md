# Thunder (Storm Lance) level ladder: concept sketches (2026-12-06)

Side-view sketches of the thunder ladder, in the same style as the ice ones
(`devlog/Phase_5_SpellLevels/concept`). Not final art; the real effect is 3D and
seen first person. **This ladder is already built** (`src/config/levels.js`,
`thunder`) and was checked on the Quest at levels 0, 5 and 10; the sketches are
for the owner to judge it and ask for changes.

- `overview.png`: all levels on one sheet.
- `level-00.png` ... `level-10.png`: one per level.
- `make-sketches-thunder.mjs`: draws them (edit the `L` table and rerun with
  `node devlog/Phase_6_OtherSpells/concept/thunder/make-sketches-thunder.mjs`).

| Level | Name | What's new | Range | Cooldown |
| --- | --- | --- | --- | --- |
| 0 | Spark | one thin filament, small floor burns | 10 m | 0.3 s |
| 1 | Jolt | two filaments, sparks off the bolt | 11 m | 0.3 s |
| 2 | Fork | three filaments, fanning out at the end | 12 m | 0.35 s |
| 3 | Arc | four filaments, dark scorch marks stay on the floor | 14 m | 0.4 s |
| 4 | Charged | five filaments, glowing motes hang in the air | 15 m | 0.4 s |
| 5 | Storm Lance | six filaments, more sparks at the strike | 16 m | 0.45 s |
| 6 | Smoke | seven filaments, smoke off the scorched floor | 18 m | 0.45 s |
| 7 | Debris | eight filaments, chips kicked off the floor | 20 m | 0.5 s |
| 8 | The ring | + the shockwave ring where it lands | 21 m | 0.5 s |
| 9 | Nine filaments | wider ring, brighter flash and light | 22 m | 0.5 s |
| 10 | Storm Lance (full) | exactly `settings.thunder` | 24 m | 0.5 s |

Quest frame time (one bolt, 10 m ahead): level 0 ~11.1 ms, level 5 ~11.6 ms,
level 10 ~12.5-13.3 ms (budget 13.9 ms). See `../../Plan.md`.

**Not in this ladder (ideas for the owner):** ice got new *forms* at 4 and 5 (Shard →
Frost → Glacier). Thunder only grows. Possible form changes if wanted: a **chain**
that jumps from the strike point to a second spot (level 4), or a **storm** that
calls bolts down from above along the line (level 8). Both need new code.
The burst spheres (hand flash, impact shell) come back with the scene depth texture.
