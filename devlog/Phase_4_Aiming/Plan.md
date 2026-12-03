# Phase 4 plan: aiming (2026-12-03)

Status: **draft, waiting for the owner's answers** to the three questions at the end.

## What Phase 4 is

Right now a spell fires by itself every few seconds (the debug cycle). Phase 4
lets the player aim and fire it with a Quest controller:

1. Point the controller at the floor.
2. An arrow appears on the floor, from your feet to where you point.
3. Let go (or press) to fire the ice spell along the arrow.

Only the ice spell exists in this port, so choosing between spells waits for
Phase 5 (the other five spells) and Phase 6 (the spell bar UI). The circle
indicator (`ZoneIndicator`) is only used by Snare and Glacier, so it also moves
to Phase 5, where it can actually be tested.

## What already exists

- The original `AimController` (222 lines, in the three.js source at
  `/Users/bogle/Dev/VR/open_source/LinearAbiltyCastingThreeJS/src/input/`)
  sends one message: `cast(origin, direction, distance)`. `CastSystem.cast()`
  already takes exactly that, so **the spell code does not change**.
- `AimIndicator` (340 lines): the glowing arrow, one shader on one flat quad.
  Its settings (`settings.aim`) are already in this project's `settings.js`.
- Ice: range 15 m, minimum 2.5 m (closer is refused), cooldown 0.4 s
  (placeholder; real cooldowns and spell levels are planned).

## How it will work

- **Where you point:** the floor board gets one large invisible collider with
  `RayInteractable` (project rule: no hand-made `Raycaster`; best practices 1.3:
  one big collider, not many). IWSDK's pointer events give the exact floor point
  (`event.point`). The collider reaches past the 8 m board to the 15 m range.
- **Where the spell starts:** the player's feet (the head position dropped to
  the floor), as in the original, where it started at the character's feet.
- **Fire:** the trigger. Pointing closer than 2.5 m turns the arrow red and a
  fire attempt gives a short "no" buzz instead of a popup (best practices 6.7).
- **Cooldown:** after a cast, the arrow can't show again until the cooldown
  ends. A small buzz when it's ready again. (Visual cooldown display comes with
  the Phase 6 UI.)
- **The debug cycle:** moves behind a URL switch (`?debug=cycle`) instead of
  being deleted, because the headset measuring tool and the benchmarks rely on
  fixed, repeatable casts. With no switch, only the player fires spells.

## Steps (each one tested before the next)

| # | Step | How it's checked |
| --- | --- | --- |
| 1 | Invisible floor collider + aim maths (no visuals yet) | Emulator: point the controller, freeze the game, check the numbers (point, direction, distance) |
| 2 | Port the arrow (`AimIndicator`) and show it while aiming | Emulator screenshot, then a headset screenshot |
| 3 | Fire with the trigger; red arrow + buzz under 2.5 m | Emulator: fire, confirm the spell lands where the arrow pointed |
| 4 | Cooldown | Emulator: fire twice fast, the second is refused until the cooldown ends |
| 5 | Debug cycle behind `?debug=cycle`; measuring tool updated | `quest-measure` still works and gives the same numbers |
| 6 | **On the Quest:** you aim and fire; arrow cost measured | Your judgement in the headset + `quest-measure` |

Every step: `tsc`, tests, and nothing allocated per frame.

## Lessons from `VR_BEST_PRACTICES.md` that apply

- **2.1** See-through things can blink out for a frame on the Quest. The arrow
  is see-through, so watch for blinking in step 6.
- **2.2** Additive glow can turn white over bright areas. The floor is dark, so
  it should be fine; check in step 6.
- **2.4** Flat things on the floor can be hard to see. The arrow is big and you
  look down at it while standing, so it should read; check in step 6.
- **1.11 / 1.12** Create the arrow and its shader at startup, not on the first
  aim, so the first aim doesn't hitch.
- **1.18** A big see-through shape over the floor costs drawing time. The arrow
  can be 15 m long, so measure it in step 6.
- **6.2 / 6.7** No camera shake; use controller buzzes for "fired", "refused"
  and "ready".
- **8.4** The ray only hits things under the interactable object. Hidden
  meshes still catch the ray, so the collider must not block the floor or UI
  in ways we don't want.
- **8.10** Not done until it works on the headset.

## Questions for the owner

1. **Hold or click?** (a) Hold the trigger to show the arrow, let go to fire
   (recommended: one finger, fast, feels like throwing). (b) Click once to
   show the arrow, click again to fire (the original desktop style).
2. **Which hand aims?** Right (recommended, left stays free for moving), left,
   or either hand.
3. **Where does the spell start?** At your feet (recommended, like the
   original) or at your hand.
