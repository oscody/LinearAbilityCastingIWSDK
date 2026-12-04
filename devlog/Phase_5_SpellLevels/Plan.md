# Phase 5: spell levels (ice)

Owner's idea (2026-12-03): the ice spell starts as basic crystals at level 0
and evolves, level by level, into today's full ice blast. Owner's direction:
level 0 has a **short range and a short cooldown**.

## How it works (design)

- Today's `settings.ice` stays the **top level**, unchanged.
- Each lower level is a short list of overrides on top of it
  (`settings.iceLevels`), so levels are data, not code.
- A cast keeps the level it was cast at, so changing level never alters
  a spell already on screen. The ice reads its numbers from its own merged
  copy (refreshed every frame without allocating), not from `settings.ice`
  directly; live tuning of `settings.ice` still shows on a standing field.
- Range, minimum range, cooldown and the arrow all come from the level.
- A cheaper level is also cheaper to draw: fewer crystals, no mist, less
  frost. Only the top level costs what Phase 3 measured.

## Suggested ladder (first draft, to tune in the headset)

| | Level 0: shards | Level 1: crystal field | Level 2: ice blast (today) |
| --- | --- | --- | --- |
| Range | 6 m | 10 m | 15 m |
| Cooldown after the ice has gone | 1 s | 3 s | 5 s |
| Crystals | 40, short (max 1.2 m), narrow band | 110, up to 2.2 m | 190, up to 3.1 m with the peak |
| Frost on the floor | small, fades fast | medium | full |
| Mist (invisible for now, parked in Phase 3) | off | half | full |
| Glitter / chips | few | some | full |
| Impact burst, shake, flash | none | small | full |
| Glow and light | dim | medium | full |

## Decisions (2026-12-03)

Owner: "let's do levels" (before the other five spells). Defaults taken,
to change if they feel wrong:
1. 3 levels (0, 1, 2), level 2 = today's spell.
2. Range and cooldown grow with level (owner: level 0 short range, short
   cooldown).
3. Test control: left **Y = level up, X = level down**, not while aiming,
   with a left-hand buzz; the panel shows `ICE L<n>` under the ring. (The left
   stick was the first idea, but it already walks.)

## Steps

1. Per-cast config: the ice reads a merged level config; level 2 identical
   to today (checked: same frame time, same look).
2. Level table + range/cooldown/arrow per level.
3. Test control to switch level, shown on the panel next to the ring.
4. Tune each level's look in the headset with the owner.
5. Measure each level on the Quest (expect lower levels cheaper).

## Build log

### Steps 1-3 (2026-12-03)

- `src/config/levels.js`: the level table, `maxLevel`, `levelOverrides`,
  `levelValue`. Tests: `tests/levels.test.mjs` (34 tests pass).
- `Ability.config` is now the cast's own merged config (`refreshConfig()` at
  spawn and every update, no allocation); top level = `settings.ice` itself.
  `IceAbility` reads `this.config` everywhere instead of `settings.ice`.
- `AbilityManager.cast` / `CastSystem.cast` take a level; `AimSystem` keeps a
  level per spell, aims with that level's range and minimum range, and cools
  down with that level's cooldown. `AimState.level` mirrors it.
- **Emulator, frame-stepped:** start at level 2 (15 m); X -> level 1 (aim
  10 m), X -> level 0 (6 m), X at 0 stays 0; a level-0 cast reported a
  cooldown of 5.82 s (ice gone after ~4.8 s + 1 s).
- **Emulator quirk, not ours:** a cast ends the emulator's VR session within
  a few frames, on master too (checked by stashing the Phase 5 changes). The
  Quest keeps its session through casts, so looks are checked there.
- Quest look check blocked: the headset lost tracking ("Finding position in
  room", room too dark), and the app waits in `World.create` until it is back.
