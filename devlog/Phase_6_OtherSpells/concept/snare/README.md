# Snare ladder: Mark → Tether → Cage (proposal, Phase 9 pass K, 2026-12-06)

Grows through three **forms** with an **evolution** at 4 and 5, like ice and
Thunder v2. Circle-aimed: the trap is planted inside a circle on the floor
(seen edge-on in the sketches). Level 10 is the ported Voltaic Snare exactly
as the source has it (4.4 m circle, out to 20 m, 11.1 ms a cast on the Quest).
Side view, not final art.

- `overview.png`, `level-00.png` ... `level-10.png`.
- `make-sketches-snare.mjs`: draws them (shared code in `../sketch-lib.mjs`).

| Level | Form | What's new | Circle | Range |
| --- | --- | --- | --- | --- |
| 0 | Mark | a burnt circle of current on the floor, sparks round its edge | 1.4 m | 8 m |
| 1 | Mark | the leash of current races from your hand to plant it | 1.8 m | 10 m |
| 2 | Mark | arcs crawl round the rim | 2.2 m | 11 m |
| 3 | Mark | a thin column of current rises from the middle | 2.5 m | 12 m |
| 4 | **Tether** (evolution) | tendrils lash from the column to the rim: what's inside is held | 2.8 m | 13 m |
| 5 | **Cage** (evolution) | the full cage: filaments arch from the column top down to the rim | 3.2 m | 14 m |
| 6 | Cage | updraft: the air inside is pulled up into the pillar | 3.4 m | 15 m |
| 7 | Cage | the floor inside glows, veins of current | 3.8 m | 16 m |
| 8 | Cage | the snap: the ring slams out past its edge and pulls back | 4.0 m | 18 m |
| 9 | Cage | bigger, brighter, more filaments, motes | 4.2 m | 19 m |
| 10 | Cage | the full Voltaic Snare | 4.4 m | 20 m |

## What it would take to build

All parts **exist** in the ported snare (mark, leash, rim arcs, column,
tendrils, cage, updraft, field, snap). Levels switch them on one by one and
scale the circle (`zoneRadius`, which the circle aim already reads per level).
No new code expected; low speed risk (level 10 already passes).
