# Phase 15: Map polish

Branch `Phase_15_MapPolish`, from 1540cb7 (Phase 14). Not merged.

**Goal (owner, 2026-12-14):** make the map much better, in looks and mood and
in places to play, without costing frame rate or breaking the game. Looks were
checked in the emulator, frame time on the Quest. The owner reviews after.

## What changed, round by round

| Round | Commit | What | Draw calls | Quest fight frame |
|---|---|---|---|---|
| 1 | 6f53236 | Night sky: stars, Milky Way band, moon with halo, two mountain ridges. Painted once into a cube texture at load. | +1 | shown 14.41 / 14.49 vs hidden 14.51 / 14.32 ms: free |
| 2 | c1ccedc | Fake light on the stone: blue moonlight on faces toward the moon, warm flickering firelight near each brazier, which turns frost-blue when the brazier is frozen. Per vertex, no real lights. | 0 | on 14.45 / 14.53 vs off 14.69 / 14.67 ms: free |
| 3 | c8f5007 | Three low ruin platforms (0.9 m top) to jump onto, each with a half-height step, a column stub and a glowing rune border. Enemies walk round them. | 0 | 14.56 / 14.78 ms: noise |
| 4 | 8e292d1 | Floor wear painted into the floor colours: worn lanes from each gate, moss near the wall, scorch round the braziers. | 0 | about 15.1 ms, but see the drift note |
| 5 | 7d67176 | Swaying blue banners with a glowing ice rune on every 4th wall segment. | +1 | shown 14.85 vs hidden 14.69 ms: noise |
| 6 | a9998b2 | Eight broken towers on the skyline, 45-60 m out, with faint blue slit windows; one is framed in each gateway. | 0 | 14.73 / 15.14 ms |
| 7 | 30d2b4f | A half-raised iron portcullis in each standing gate arch (enemies still walk under it). | 0 | 14.60 / 14.61 ms |
| 8 | 4606a57 | A ring of sixteen glowing glyphs on the floor round the spawn. | 0 | 14.87 / 14.94 ms |

Idle (ARENA window) stayed at 11.1-11.3 ms the whole time: the headset is
pinned at 90 Hz when nothing happens.

Tried and dropped:
- **Fog.** Barely visible at this scale; not kept.
- **Live sky shader.** Cost about 0.4 ms in fights; baking it once into a cube
  texture made it free.
- **Finer floor mesh (44 x 224).** For sharper floor wear. Its cost couldn't be
  told apart from the headset warming up, and the wear reads fine on the
  original 20 x 128 mesh, so it was dropped.

## How it was measured

`scripts/quest-map-measure.mjs --label "..."`: on the Quest tab already in VR,
starts a game with god mode and no enemies, puts the player on the spawn,
casts once to warm up, then records 15 s idle (ARENA) and 25 s with a cast
every 4 s (FIGHT). Results go to `devlog/measurements/log.jsonl`
(kind `map/no-enemies`, or `map/enemies` with `--enemies`).

Lessons from doing this:
- With enemies, identical runs swung 1.6 ms. Without them, about 0.2 ms.
- Over an hour the same build drifted 0.3-0.5 ms slower (headset warming up),
  so a change is only compared with a run next to it on the same page.
- The idle frame says nothing: it is pinned at 11.1 ms.

`scripts/map-shots.sh <name>` takes six emulator views (spawn, north, above,
southeast, brazier, ruin) into `shots/`.

## Final before/after on the Quest

Old map (1540cb7) and new map (4606a57), taking turns on one headset
session, no enemies, FIGHT window mean:

| Pair | Old | New |
|---|---|---|
| 1 | 14.35 | 14.98 |
| 2 | 14.45 | 14.76 |
| 3 | 14.74 | 15.02 |
| 4 | 15.10 | 14.98 |
| 5 | 14.65 | 14.99 |
| **Mean** | **14.66** | **14.95** |

**The new map costs about 0.3 ms per frame in fights (about 2%).** Each
round on its own measured as noise, but together they add up. With enemies
(one run each, noisy): old 13.84, new 13.98 ms. Idle is unchanged
(11.1-11.2 ms, pinned at 90 Hz). Draw calls went from 106 to 109 and
triangles from about 215k to 220k in the fight view.

Where it comes from: the map after round 3 (c8f5007) measured the same as
the map now (14.63 / 15.19 vs 14.57 / 14.65 ms), so rounds 4-8 are free and
the cost is in rounds 1-3 (sky, stone light, ruins). Narrowing it further
would need runs quieter than the 0.3 ms being looked for.

If the owner wants that 0.3 ms back, the first things to try: turn off the
stone light (round 2) and measure; then the ruins (round 3).

## Pictures

In `shots/`: `r0-before-*` is the map before this phase; `r8-final-*` is the
map after round 8. The per-round shots are there too.

## Open

- ~~The ruin platforms are new places to stand. In a real fight, check that
  enemies don't get stuck on them and that standing on one feels fair.~~
  Checked 2026-12-19: nobody got stuck, but it was a safe spot (0 hits). Fixed:
  enemies reach further at a player on high ground (`Open-issues-2026-12-19.md`).
- Puzzle 2 (broken pillar and ice core) is built (2026-12-14, see Phase 14 Plan.md), was waiting on the owner's
  answers.

## Owner review (2026-12-14)

- Banners cut to one ("we dont need so much of these ... maybe like 1"): the
  one on the wall nearest north, left of the north gate, ahead of the spawn
  (`BANNER.facing` in `src/arena/banners.ts`; was every 4th wall segment).
  Same one draw call, fewer triangles.
