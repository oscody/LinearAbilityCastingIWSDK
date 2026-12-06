# Phase 6: the other spells

**Started:** 2026-12-06. Branch `Phase_6_OtherSpells`.

The source has six spells. Only ice was ported (Phases 3-5). This phase brings the
others over one at a time, each checked before the next.

## Owner decisions (2026-12-06)

- **Thunder first.** It is the smallest, and it is aimed as a line like ice.
- **Right B cycles spells.** Two short buzzes on a switch, and the panel shows the
  spell's name. Each spell keeps its own level and its own cooldown.
- **Full power first.** Each spell comes over exactly as the source has it.
  Levels come later, once it runs fast enough on the Quest.

(Numbering: the 2026-09-22 port plan called this Phase 5 and the UI Phase 6.
Phase 5 became ice spell levels, so the other spells are Phase 6 here.)

## Order

| # | Spell | Aim | Status |
|---|---|---|---|
| 1 | Thunder (Storm Lance) | line | **ported, seen in the emulator**; Quest check pending |
| 2 | Beam (Nova Beam) | line | to do |
| 3 | Meteor (Cinder Fall) | line | to do (large: volumetric fire shader) |
| 4 | Snare | circle | to do; needs the ZoneIndicator (circle aim) |
| 5 | Glacier | circle | to do; overlaps ice levels 5-10, decide what makes it different |

## Step 1: Thunder

**What changed**
- `src/abilities/ThunderAbility.js` and `src/materials/LightningMaterial.js` copied
  from the source with only `three` → `@iwsdk/core`, plus port notes.
- `AbilityManager`: thunder registered; `PORTED_ELEMENTS` lists the spells that
  exist; `warm(element)` builds one instance up front.
- `CastSystem`: builds thunder and compiles its shaders at start, so the first
  bolt can't hitch. `cast()` takes the spell's name.
- `AimSystem`: right B = next spell (not while aiming); release casts the chosen spell.
- `PerfSystem` panel: shows `THUNDER READY` / `ICE L10 READY` (no level for a
  spell without levels). Not seen yet: the panel only appears with `?bench=off`.
- Lightning material: `forceSinglePass` (it was transparent + double-sided, so drawn
  twice; additive, so one pass looks the same).

**The big catch: Thunder was invisible at first.** The floor burns showed, but not
the bolt, sparks, motes, smoke or debris. They all use the "soft particle" fade,
which reads a scene depth texture the port never builds, so the fade is 0
everywhere. This is the same cause as the invisible ice mist
(`Phase_3_IceCrystalDebug/Mist-experiments.md`).

Fix, for thunder only, so ice looks exactly as before:
- `softFade()` in `common.glsl.js`: a fade distance of 0 or less now means "no soft
  edge". Every existing (positive) value behaves as before.
- The bolt and thunder's four particle systems use their source fade distances only
  while a depth texture exists, else 0. When the depth texture is built (D2) they
  get the original look back by themselves.

**Not fixed, shared with ice:** the burst spheres (`BurstSphere.js`, the flash
at the hand and the shell at the impact) still use a fixed 0.6 m fade, so they are
still invisible for both spells. Making them visible changes ice's look as well, so
that is the owner's call.

**Checked (emulator, 2026-12-06):** B switches ice → thunder (level shows 0, its own
0.5 s cooldown); the trigger fires it; bolt, sparks, burns and ground ring show
(`images/emulator-thunder-bolt.png`); it finishes cleanly; no console errors.
`tsc` clean, 36 tests pass.

**Testing note:** in the emulator's `xr set-gamepad-state`, B is button **4**, not 5
(VR_BEST_PRACTICES 8.17).

**Still to check on the Quest:** how it looks worn, frame time while a bolt is out,
and whether the bolt starting at a fixed point (1.28 m up, 0.55 m in front of
your feet, as in the source) feels right, or should leave from your real hand.

### Quest check (2026-12-06)

Loaded over USB (`https://localhost:8081/?bench=off&vfx=v2&work=cache`), cast by
script (`debugHold`), headset unworn.

- **Works:** B switches to thunder; the panel reads `THUNDER READY`, then counts
  down. The bolt, sparks, floor burns and ground ring all show
  (`images/quest-thunder-bolt.jpg`; two bolts there, the first still fading).
- **No new shaders compiled during casts** (63 programs before and after), so
  building thunder at start works.
- **Too slow.** Frame time between XR frames, aimed 10 m ahead, 1.2 s window per bolt:

  | Window | Mean | p95 | Worst | Frames over 25 ms |
  |---|---|---|---|---|
  | Idle | 11.6 ms | 14.4 | 19.1 | 0 |
  | Bolt 1 | 15.0 ms | 20.0 | 23.7 | 0 |
  | Bolt 2 | 22.7 ms | 31.5 | 39.9 | 12 |
  | Bolt 3 | 22.6 ms | 33.6 | 43.6 | 13 |

  The 90 Hz budget is 11.1 ms (72 Hz: 13.9 ms). A bolt roughly doubles frame time.
  Not yet known which part costs most: the bolt's wide glow (9 filaments x 2 passes,
  starting 0.55 m in front of the face, so it covers a lot of screen), the smoke
  (large, non-additive), or the sparks. Next: hide one part at a time and re-measure.
