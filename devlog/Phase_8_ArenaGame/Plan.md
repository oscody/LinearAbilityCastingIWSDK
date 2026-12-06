# Phase 8 plan (2026-12-06)

Branch `Phase_8_ArenaGame` (from `Integration_Thunder_Arena`). Source reviewed in
[Review.md](Review.md): Arcane Tempest Arena (PillowFort).

Two parts, in this order (owner, 2026-12-06):
- **Part A: map makeover.** Turn the Phase 7 graybox into a ruined stone
  courtyard at dusk, the look of the source's map.
- **Part B: the game loop** (imps, spells that hurt, waves, player health,
  score, sound): the "Suggested order" in Review.md. Planned in detail after A.

## Owner decisions

- **Everything is made in code, like Phase 7 and the concept sketches.**
  (2026-12-06.) No image files, no model files, nothing copied from the source:
  it is a picture of what we want, read for ideas and numbers only. Textures
  are painted by code from a seed, shapes are built by code, the same way
  `src/arena/` already builds the graybox. This also means the source's licence
  doesn't matter for Part A.
- Keep our round 24 m floor, platform and 4 gates (Review.md "The map").

## Rules for every part of the makeover

1. **Seeded and deterministic.** `assets.ts` runs twice (editor + runtime), so
   every texture and shape comes from `makeRandom(seed)` and pure functions:
   no DOM, no `<canvas>`, no `Math.random`, no timers (project CLAUDE.md;
   VR_BEST_PRACTICES 4.13). Textures are filled into a typed array and made a
   `DataTexture`.
2. **Bake, don't compute per pixel.** The floor fills half the view and
   already costs up to 1.8 ms when the GPU is busy (Phase 7 step 6). So
   patterns are painted once into a texture at load and read with **one
   texture lookup**; no noise in the floor shader, no normal or roughness
   maps. Depth is painted in (light top edges, dark joints), as the source's
   hand-painted textures do.
3. **Merged.** Everything goes through `Batch` (one mesh per material), then
   `freeze`. No shadows. No real lights: glow is painted or emissive.
4. **Layout numbers live in `layout.ts`** only, as in Phase 7.
5. **Each step is measured** on the Quest against the graybox **in the same
   session, interleaved and repeated** (VR_BEST_PRACTICES 1.20), with a
   thunder L10 bolt at 24 m.

## Budget for the finished arena

| | Graybox now | Makeover limit |
|---|---|---|
| Draw calls | 3 | **8** |
| Triangles | ~1,700 | **30,000** |
| Textures | 0 | **2, 1024 px max**, with mipmaps (~5.6 MB GPU each, uncompressed) |
| Frame time, thunder L10 at 24 m | baseline | **within 0.5 ms** of the graybox, same session |

## Steps

**A0. Look sheet for approval** (like the spell concept sketches).
A script draws, from the same code and seed, a sheet with: a floor texture
swatch, a stone texture swatch, a pillar, a brazier, and a top view of the
whole arena. Owner approves before A1. Plus one editor render of the arena
from the platform (`scene_render_file`).

**A1. Painted flagstone floor.** `src/arena/textures.ts`:
- Slabs of 1-2 cells on a 0.5 m grid (a 4 m tile; rings round the platform
  were dropped: a tiling texture can't follow circles), each slab a slightly
  different grey, mossy dark-green joints, a few
  cracks and chips, light top edge and dark bottom edge painted in.
- Repeats seamlessly, with mipmaps and anisotropy so far slabs don't shimmer.
- Paved right up to the wall (look only; the fight still aims to 24 m). Soft
  light/dark patches in the floor's vertex colours (a ring mesh, ~1.5 m
  apart) so the 4 m tile doesn't read as a grid from above.
- Measure the paint time on the Quest (0.37 s per texture on the Mac). If it
  is too slow, paint at 512 px or spread it over frames.
- Burns, frost and scorch still read clearly on it (spells stay the
  brightest thing, VR_BEST_PRACTICES 2.2): check with a screenshot.
- Tests: same seed gives the same texture (hash); the texture tiles (left
  edge matches right edge).

**A2. Stone blocks for walls and pillars.** A second texture: brick courses
with cracks and moss (or one atlas holding both A1 and A2, so the arena keeps
one textured material). Box UVs scaled so blocks are the same size everywhere.

**A3. Courtyard wall with battlements.** A ring wall about 2.6 m high just
outside the pillar ring, with broken battlements, gaps at the 4 gates (gate
arches or tall posts either side). The cliffs stay behind it as the far edge.
The walk collider stops the player at the wall.

**A4. Pillars from code.** Base, collar, shaft, a faintly glowing rune band
(emissive, no light), cap, rubble at the foot; some broken by the seed.
Ring pillars get the new shape, and **4-8 new pillars inside the floor** as
cover, kept out of the gate lanes (`gateClearance`) and out of the 3 m round
the platform. Tests: none in a gate lane, none near the platform, same seed
same places.

**A5. Braziers.** 4 braziers (stand, bowl, embers) between the gates. Flame:
a few crossed quads with an animated flame shader (additive, small). Warm
glow: a soft additive orange disc on the floor round each brazier (all 4 in
one mesh; it can't be painted into a tiling texture), no PointLight. Check the flame shader cost (it is small on screen).

**A6. Centre ring and finishing.** A faint glowing ring around the platform;
darker corners baked into vertex colours where pillars and walls meet the
floor (fake shadow, VR_BEST_PRACTICES 2.7); tune the sky dome and IBL so the
stone reads at dusk.

**A7. Quest check.** Draw calls, triangles, texture memory; frame time vs. the
graybox (rule 5); pictures from the platform in 4 directions; owner walks it
in the headset.

Each step: `check.sh` (tsc + tests), a screenshot on the Quest, commit, a line
in the log below.

## Escape rule

If the textured floor costs more than 0.5 ms (same-session A/B) and a cheaper
material (Lambert, or unlit with the light painted in) doesn't fix it, keep
the paint on the walls and pillars and put the floor back to plain colour
plus painted joints in vertex colours, and tell the owner.

## Log

**A0 (look sheet): done 2026-12-06, waiting for the owner's OK.**
`lookdev/overview.png`, made by `lookdev/make-look-sheet.mjs` (paints the
textures with `src/arena/textures.ts`, renders `lookdev/preview.html` on the
real layout and seed in headless Chromium).
- Textures are the real code (tests: `tests/arena-textures.test.mjs`, same
  seed same pixels, no seam). 0.37 s and 0.33 s to paint at 1024 px on the Mac.
- Preview: 6,720 triangles; 14 draw calls as drawn, ~7 once the glowing parts
  share one material.
- Proposed cover pillars (4 at 10 m, 4 at 17 m) stay 2.5 m clear of the gate
  lanes; braziers (21 m, between gates) 4.2 m clear.
- Fixed while making it: lintels floated (now rest on the gateposts, south one
  fallen); dark gap between floor edge and wall (paved to the wall); floor
  tile repeated visibly from above (vertex-colour patches).

**A0 approved by the owner (2026-12-06): "start building it".**

**A1 (painted floor): done 2026-12-06.** `floor.ts` paves a ring mesh out to
the wall (`PAVED_RADIUS` 28.9 m) with world UVs and vertex-colour patches
(`PAVING` in `layout.ts`); `palette.ts` makes the painted `DataTexture`
(sRGB, mipmaps, anisotropy 4). New setting `paintedFloorTint` (white)
replaces `floorColor` for the floor, which would have darkened the paint to
near black.
- Quest: painting takes **0.84 s** at 1024 px (0.21 s at 512), once at page
  load. Fine at load; never paint during play.
- Quest cost, thunder L10 at 24 m, painted vs plain, 3x interleaved:
  11.3 / 11.5 / 11.5 vs 11.3 / 11.3 / 11.2 ms: **about +0.15 ms** (limit 0.5).
- Looks darker than the Mac preview (game lighting is dimmer): tune in A6.
  Picture: `quest-A1-floor.jpg`.
- Trap: the first Quest reload didn't happen (`qreload` reported "ready" from
  the old page). Check the page's uptime (`performance.now()`) after a reload.

**A2-A6 (stone, wall, pillars, braziers, ring, sky): done 2026-12-06.**
- `Batch` now carries UVs and vertex colours, with world box-UVs
  (`uv: 'box'`) and the fake contact shadow (`ao`, `STONE_AO`).
- New: `walls.ts` (wall segments, battlements, buttresses, ruined ones),
  `braziers.ts` (stands, coals, flames, floor glow, blockers), cover pillars
  and gate arches in `pillars.ts`, centre ring in `platform.ts`. All numbers
  in `layout.ts` (`WALL`, `COVER`, `BRAZIER`, `CENTRE_RING`, `LINTEL`,
  `PILLAR_PARTS`, `STONE_AO`); the new parts use their own random stream so
  the Phase 7 pillars and rubble didn't move.
- Collider: walls, cover pillars and braziers block the player; the gates
  stay open.
- Sky: a faint dusk band on the horizon (`DomeGradient.equator`).
- Built arena: **6 draw calls, 11,484 triangles** (limits 8 / 30,000);
  collider 1,896 triangles (never drawn). Budget test raised to 8 / 30k.
- Bugs found on the Quest: flames stood still (the scene clones the arena and
  the clone drops `onBeforeRender`: now a shared `flameTime` uniform advanced
  by `StageSystem`); the centre ring was far too bright (dimmed twice).

**A7 (Quest check): done except the owner's walk, 2026-12-06.**
- Frame time, thunder L10 at 24 m, makeover parts shown vs hidden (3x
  interleaved): **11.5 / 11.6 / 11.7 shown vs 12.4 / 12.4 / 12.7 hidden**. The
  makeover makes frames cheaper (the wall hides the sky and cliffs).
- Ice L10 at 15 m, same A/B: 18.0 / 18.0 shown vs 17.9 / 17.5 hidden: no
  difference. The 18 ms is the test stacking four glaciers 3 s apart with the
  cooldown cleared (12 s in the game); a single cast is 11.7-12.7 ms. Watch
  this for 2-player duels.
- Pictures: `quest-makeover-N.jpg`, `-NE.jpg`, `-S-gate.jpg` (fallen arch),
  `-brazier.jpg`.
- **Still to do: the owner walks it with the thumbstick** (wall, cover
  pillars and braziers should stop you; the gates should not).
