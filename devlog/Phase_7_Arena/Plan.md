# Phase 7 plan: a graybox arena built from code (2026-12-06)

Status: **steps 1-6 done 2026-12-06.** Steps 1-4 built on `Phase_7_Arena` (worktree);
steps 5-6 done on `Integration_Thunder_Arena` (Thunder v2 + arena), see "Results".
Not merged to master yet; the owner still has to walk it with the thumbstick.

Map sketch: [arena-map.svg](arena-map.svg) (top view + side view, drawn from the
numbers in this plan; pillar positions there are illustrative, the real ones come
from the seed).

## Owner decisions (2026-12-06)

- **Radius 24 m for now** (matches thunder's 24 m range). One arena, drawn whole.
- **To do later: enlarge to 50 m** and draw only the areas near the player.
  That design is kept below, under "To do: enlarge to 50 m".
- **Walkable.** The player can walk the whole floor with the thumbstick. The
  invisible collider covers the fighting floor and the platform; spawn is on top
  of the platform. Pillars and cliffs should also stop the player if that's cheap
  to do; if not, that's noted as a limit for now. Play-testing can still start
  standing on the platform.
- **Spells start at the player's real feet height.** The build found that cast
  origins force y = 0, so on the 0.3 m platform the start of each spell was hidden
  inside it. Owner chose to keep the platform 0.3 m and make the caster's end
  follow the ground height under the player (works for future raised spots too),
  rather than flattening the platform.
- **Built in a git worktree,** so it can't clash with the other Claude session
  working in the main checkout.
- **One agent, not a multi-agent workflow.** The steps depend on each other
  (layout → floor → pillars → sky) and the files are small, so splitting them
  saves little and risks the pieces disagreeing. The slow part (emulator +
  Quest) can't be split anyway.

## How it's being built

- **Where:** `/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK-arena`,
  branch `Phase_7_Arena`, made from `28a5621`.
- **Who:** one background agent does steps 1-4 below, in small commits. It keeps
  fixing until `npx tsc --noEmit` is clean and `node --test tests/` passes, adds
  `tests/arena.test.mjs`, and reports the arena's draw calls and triangles.
- **What it does not do:** run the dev server or browser (the other session owns
  them), steps 5-6, push or merge.
- **After it reports:** we review the diff (optionally with the
  `iwsdk-project-code-reviewer` agent), then do steps 5-6 together and merge.

## Why

The game idea (2026-12-06 chat): enemies come in waves through gates, and you
cast spells at the floor around you. Today the spells land on an 8 m board
(`src/scene-assets/ground-board.scene-asset.ts`, `BOARD_SIZE = 8`), but they reach
much further:

| Spell | `range` in `src/config/settings.js` |
|---|---|
| Ice | 15 m (line 241) |
| Thunder | 24 m (line 407) |
| Meteor | 20 m (line 589) |

So most of a cast lands off the board. A 24 m floor lets every ported spell
land at full range from the centre.

This phase builds a **graybox**: plain shapes, no art, just enough to stand in it
on the Quest and cast. Real art comes later (VR_BEST_PRACTICES 6.9: graybox first).

## The recipe (from `felixtrz/chinese-garden`)

The Chinese garden builds its whole world in code, with no model files. Same here:

1. **One layout file holds the plan as numbers.** Everything else reads from it.
   (Garden: `src/garden/layout.ts`.)
2. **One small builder file for each kind of thing.**
3. **Seeded random, never `Math.random`.** The same seed gives the same arena
   every time, and the editor and the game build the same thing. `assets.ts` runs
   twice, in two JS realms, so it must be deterministic (project CLAUDE.md;
   VR_BEST_PRACTICES 4.13). (Garden: `makeRandom` in `src/garden/util.ts`.)
4. **Merge everything into one mesh per material** when it is built, then freeze
   the matrices. (Garden: `Batch` in `src/garden/util.ts`.)
5. **A separate, simple invisible floor to walk on**, carrying
   `LocomotionEnvironment`. (Garden: `garden-collider`; VR_BEST_PRACTICES 5.5.)

**Licence:** chinese-garden is MIT. We may copy `makeRandom`, `noise2`, `fbm`
and `Batch` if we keep its copyright notice in the copied file
(VR_BEST_PRACTICES 10.4).

## Layout

```
            gate (N)
               |
     pillar  . . .  pillar
           .         .
 gate (W) .  [PLATFORM]  . gate (E)
           .         .
     pillar  . . .  pillar
               |
            gate (S)

 0 - 24 m   flat, clear fighting floor
 24 - 28 m  ring of broken pillars and rubble, gaps = gates
 ~32 m      low cliff ring, then a dark sky dome
```

| Part | Graybox version |
|---|---|
| Fighting floor | flat disc, radius 24 m, dark stone (today's `settings.environment.floorColor`) |
| Platform | low disc, radius 1.5 m, 0.3 m high, at the centre; the spawn point |
| Pillar ring | 8-12 plain boxes or cylinders at 24-28 m, some "broken" (shorter, tilted) by the seed |
| Gates | 4 gaps in the pillar ring (N, E, S, W) |
| Rubble | a few low boxes beside the pillars |
| Cliff ring | one low wall ring at about 32 m, so the world has an edge. Openings at the 4 gates (assumed in the map sketch, not yet decided) |
| Sky | keep the existing `DomeGradient` on the level root, made darker |

Everything stays **dark and low in colour**, so the spells are the brightest
thing on screen (VR_BEST_PRACTICES 2.2).

## Files

```
src/arena/
  layout.ts      the plan as numbers: radii, gate angles, pillar count, seed
  util.ts        makeRandom, noise, Batch (from chinese-garden, MIT notice kept)
  palette.ts     the 2-3 materials everything shares
  floor.ts       fighting floor disc
  platform.ts    centre platform
  pillars.ts     pillar ring + rubble, gaps at the gates
  cliffs.ts      outer wall ring
src/scene-assets/
  arena.scene-asset.ts           visible arena (merged)
  arena-collider.scene-asset.ts  invisible floor + platform for locomotion
```

`src/assets.ts` registers `arena` and `arena-collider`. The scene JSON swaps the
`Ground Board` node for two nodes: `Arena` (visible) and `Arena Collider`
(carries `LocomotionEnvironment`).

Keep the radii in `layout.ts` as named numbers, never repeated elsewhere, so the
50 m enlargement later is mostly a change to that file.

The gate angles in `layout.ts` are what the enemy spawner will read later, so
enemies and scenery always agree.

## Steps

1. **Layout + util.** `layout.ts`, `util.ts`. Unit tests: the same seed gives the
   same pillar positions; no pillar stands in a gate gap.
2. **Floor + platform + collider.** Replace the board. Check in the emulator that
   the player spawns on the platform (not inside it) and can't fall through
   (VR_BEST_PRACTICES 5.3: floor faces +Y; 5.6: spawn only once the floor exists).
3. **Pillars, rubble, cliffs.** Built, then merged with `Batch`.
4. **Sky and light.** Darken the `DomeGradient` and the IBL a little, so spells
   stand out. Change this only on the level root (VR_BEST_PRACTICES 2.6).
5. **Spells on the new floor.** Cast every ported spell at full range. Check that
   decals, frost and burns sit on the floor and don't flicker against it
   (z-fighting).
6. **Quest check.** See below.

## Budget

Rough Quest 3 budget at 72 Hz: under ~100 draw calls and ~100k triangles in
total (VR_BEST_PRACTICES 1.15). Spells and (later) enemies need most of that, so:

- **Arena target: 5 draw calls or fewer, 20k triangles or fewer.**
- **No real-time shadows from the arena** (1.16). If it looks flat, bake darkness
  into vertex colours later (2.7).
- No `InstancedMesh` under the `LocomotionEnvironment` node (5.4). The collider
  is plain meshes only.

## Checks before calling it done

- `npx tsc --noEmit` clean, all tests pass (VR_BEST_PRACTICES 8.11).
- Emulator: spawn on the platform, cast every ported spell to full range, no
  console errors.
- **Quest** (8.10), same build, same headset pose (1.20): draw calls and
  triangles; frame time with a thunder bolt out, board vs. arena.
- Record the numbers here, with the date.

## Open questions for the owner

1. ~~**Walking:** stand still on the platform, or allow walking?~~ **Answered
   2026-12-06: walkable** (see Owner decisions).

Not needed for the graybox, left for later:

2. **Order:** before or after the rest of Phase 6 (beam, meteor, snare, glacier)?
   This phase doesn't depend on them.
3. **Theme for the later art pass:** ruined stone ring at dusk (suggested),
   frozen lake, volcanic crater or storm island.
4. **Do enemies come only through the 4 gates,** or can they also appear inside?

## Results (steps 5-6, 2026-12-06, Quest 3, branch `Integration_Thunder_Arena`)

**Step 5, spells on the new floor.**
- Thunder (Spark, Arc, Storm) and ice cast across the floor out to full range
  (thunder 24 m, ice 15 m). Burns, scorch, frost and glacier sit on the floor
  with no flicker (decals 2 cm up, no depth write). Pictures:
  `quest-arena-ice-L10-15m.jpg`, `quest-arena-thunder-L8-20m.jpg`.
- On the platform: a Spark aimed 1 m ahead stops on the platform top (0.3 m)
  and burns there (fixed in the merge: hand bolts used to assume floor = 0).
- Limit: ice L4's frost spray stays on the flat floor, so where it reaches
  the platform's sloped edge it is hidden under the slope
  (`quest-arena-ice-L4-platform-edge.jpg`). Fine for the graybox.
- Meteor is not in the game yet, so it was not checked.

**Step 6, Quest numbers.**

| | Draw calls | Triangles |
|---|---|---|
| Arena (stone + dark + floor) | **3** | **~1,670** |
| Invisible walk collider | 0 (never drawn) | 1,008 (not drawn) |
| Whole scene, nothing cast | 25-26 | 32-43k (most is UI, hands, sky) |

Inside the target (5 calls, 20k triangles) by a wide margin.

Frame time (budget 13.9 ms):
- Fresh session: thunder L10 at 24 m and ice L10 at 15 m 11.1-11.7 ms; 60
  casts in a row with no creep in time, objects, geometries, shaders or memory.
- Long session (after hundreds of test casts, GPU slower): thunder L10 at 24 m
  14.6-15.1 ms with the floor, 13.1-13.4 with only the floor hidden; the
  pillars and cliffs cost nothing. A fresh session showed no floor cost at all.
  So the big lit floor costs up to ~1.8 ms when the GPU is busy. A cheaper
  floor material (Lambert) measured the same as today's in a fresh session, so
  it was not kept; retry it if the slow state comes back.
- Board vs arena: the board is gone on this branch, so "floor hidden" stands
  in for it.

**Not checked by me:** walking with the thumbstick (owner, in the headset):
the whole floor, onto and off the platform, pillars and cliffs.

## To do: enlarge to 50 m (later)

Owner's idea (2026-12-06): make the arena 50 m and **draw only the areas near
the player**, the trick from Messenger's terrain
(`/Users/bogle/Dev/VR/open_source/rea-messenger/REPORT.md`, "Terrain detail and
visibility"; VR_BEST_PRACTICES 1.17). Needs walking between areas.

**Layout:** three rings cut into pie slices, 17 chunks in all.
- Centre, 0-15 m: platform and open floor (1 chunk).
- Ring B, 15-35 m: open floor with a few cover rocks (8 slices).
- Ring C, 35-50 m: pillars, rubble and the cliff wall with the 4 gates (8 slices).

**How it draws only what is near (`ArenaChunkSystem`):**
- Merge **per chunk**, not per world. three.js culls whole objects, so one mesh
  covering 100 m is always "in view" and never culled.
- Each chunk has 3 detail levels: Near (everything, closer than ~15 m), Mid
  (simpler shapes, 15-35 m), Far (outlines only, more than ~35 m). These distances
  are guesses scaled up from Messenger's 6 / 12 / 20; tune them on the Quest.
- Pick a level by the distance from the head to each chunk's bounding sphere,
  with hysteresis (switch at 15 m going out, 13 m coming back) so borders don't
  flicker. Re-check only when the head moves ~0.5 m or turns.
- Swap levels by **attaching and detaching** meshes, not `visible = false`
  (VR_BEST_PRACTICES 1.8).
- Chunks out of view are skipped by three.js's frustum culling.
- **Not chunked:** the invisible collider (one mesh, never drawn) and the sky dome.

**Budget:** 15 draw calls or fewer and 25k triangles or fewer from any point.
17 chunks × 2-3 materials would be ~45 calls if all were drawn; culling and Far
levels must bring that down, or merge each ring's Far chunks into one mesh.

**Extra checks:** unit test that the 17 chunks cover the disc with no gaps; walk
centre → edge → back and watch level swaps; spell decals across chunk borders;
Quest draw calls at the centre, a gate and the edge, chunk system on vs. all Near.

## Later (not this phase)

- Art pass: shaped pillars, cracks and worn paths on the floor shader, cliffs
  with noise.
- `atmosphere-system`: the arena gets darker and stormier with each wave (idea
  from Lantern Ring's `src/atmosphere-system.ts`).
- Scorch and frost marks that stay longer, so the floor shows the fight.
- New arenas from a new seed and palette.
