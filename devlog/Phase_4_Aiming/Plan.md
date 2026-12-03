# Phase 4 plan: aiming (2026-12-03)

Status: **approved 2026-12-03.** Owner's choices: hold the trigger to aim,
let go to fire; right hand; the spell starts at the player's feet.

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

- **Where you point:** the floor is the flat plane y = 0, so the aim point is
  worked out directly from the right controller's pointing ray (see step 1
  below for why this replaced an invisible `RayInteractable` floor collider).
- **Where the spell starts:** the player's feet (the head position dropped to
  the floor), as in the original, where it started at the character's feet.
- **Fire:** right controller. Hold the trigger to aim (arrow shows), let go to
  fire. Pointing closer than 2.5 m turns the arrow red and a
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

## Build log

### Step 1: where the right controller points (done 2026-12-03)

- **Code:** `src/aim/aimMath.js` (pure maths: `floorHit`, `resolveAim`, ported
  from the source's `_resolve()`), `src/aim/AimSystem.ts` (reads the right
  controller each frame), `src/aim/AimState.ts` (the live aim as an ECS
  component, so tools can read it with `ecs query`; best practices 4.9).
  Registered in `src/index.ts`; `AimState` is in `src/components.ts`.
- **Tests:** 5 new maths tests (`tests/aim-math.test.mjs`); typecheck and all
  29 tests pass.
- **Emulator check** (right controller held at 0.25, 1.5, -0.4):

  | Pointing at | hasHit | valid | distance | Notes |
  | --- | --- | --- | ---: | --- |
  | floor 5 m away (3, 0, -4) | yes | yes | 5.02 | heading 2.498 rad, as calculated |
  | floor 30 m away | yes | yes | 15.00 | clamped to ice range |
  | floor 60 m away | yes | yes | 15.00 | clamped |
  | floor 12 m ahead | yes | yes | 12.06 | |
  | floor 1.5 m away | yes | **no** | 2.50 | inside the 2.5 m minimum: refused |
  | the sky | **no** | no | - | keeps the last heading, like the original |
  | right at sky, left at floor | **no** | no | - | the left hand is ignored |

- **Changed approach:** the first version used one large invisible floor
  collider with `RayInteractable` and IWSDK pointer events. Its reported floor
  point seemed to stick after big moves. The real cause (found later) was the
  emulator, not the collider, see below. The plain plane maths was kept anyway:
  it can't go stale, works at any distance (the collider stopped at its edge),
  isn't blocked by UI panels (the welcome panel caught far shots), and costs a
  few multiplies. It tests nothing in the scene, so it's not a Raycaster.
- **Emulator trap:** `xr look-at` turns a controller **only the first time**
  after entering VR. Later calls report a new orientation but the controller
  doesn't move. `xr set-transform` with an explicit rotation always works.
  Also, the emulator's page reloads on every code save (Vite), which exits VR;
  enter VR again before testing.
- **Seen in passing:** the app's perf log reports `foveation: 1` in the
  emulator. IWSDK may already turn foveated rendering on. Check on the Quest
  before the foveation to-do (`Session-2026-12-03.md`, Later work).

### Step 2: the arrow (done 2026-12-03, waiting for the owner's look check)

- **Code:** `src/effects/AimIndicator.js` is the source's arrow copied
  unchanged except the `three` import and one line: `forceSinglePass = true`
  (best practices 1.10: a flat additive quad looks the same drawn once, and it
  stops three drawing it twice and redoing setup every frame). `AimSystem`
  holds the right trigger state (`armed`), sweeps the arrow out and back with
  the source's `reveal` timing (0.055 s), and creates and compiles the arrow's
  shader at startup so the first aim can't hitch (1.11, 1.12).
- **Test hook:** `AimSystem.debugHold = {x, z}` holds a pretend aim with the
  trigger "held", for scripts on an unworn headset. Null in normal play.
- **Emulator:** trigger held: `armed` true, `reveal` 1, arrow drawn from the
  feet to the aim point. Too close (1.7 m): arrow turns red. Trigger released:
  `reveal` 0, arrow hidden.
- **Quest (unworn, scripted aim 5 m ahead):** `images/step2-arrow-quest.jpg`.
  The arrow draws as in the original: a glowing white-blue outline, a small
  rosette at the tip, a dark faint wash inside. 89 FPS on the panel while it
  showed (no spell active).
- **Owner to judge:** brightness, size (shaft 0.84 m wide, head 2.7 m wide, as
  in the original desktop version), and whether it reads well.

### Step 3: letting go fires (done 2026-12-03)

- **Code:** `AimSystem.release()`. While the trigger is held, the system keeps a
  copy of what the arrow shows (start, direction, distance, legal or not).
  Letting go fires **exactly that** through `CastSystem.cast()`, the source's
  contract. A refused release (too close, or not pointing at the floor) gives
  two short soft buzzes on the right controller; a fired one gives one firmer
  buzz (best practices 6.7: a yes and a no, never a popup). Counters `casts` and
  `rejects` are in `AimState` for tests.
- **Why "what the arrow showed":** the first version fired the aim of the
  release frame. On the Quest test that frame had already lost the aim, so a
  legal shot was refused. A real player has the same risk (the hand wobbles,
  or the ray leaves the floor as the finger lifts).
- **Emulator:** hold at 6 m then let go: `casts` 1. Hold at 1.7 m then let go:
  `rejects` 1, nothing fired.
- **Quest (unworn, scripted aim):** aim 6 m ahead and let go: one ice spell,
  starting at the player's feet (-4, 0, -6), direction (0.69, 0.72) exactly
  matching the aim. Aim 1.5 m ahead and let go: refused, nothing fired.
- **Not checked yet:** the buzzes. Nobody was holding the controller; that
  needs the owner (step 6).

### Bug: "the spell sometimes fires without letting go" (owner, in the headset, 2026-12-03)

Three possible causes, all fixed:

1. **The automatic test spell (Phase 3) was still on.** It fires a spell by
   itself, sideways, every few seconds after the last one fades. This was the
   likely cause. It now runs only with `?debug=cycle` (`src/debug/DebugFlags.ts`;
   the HUD line about it shows only then). This is step 5 of the plan, done
   early. Quest check: 0 spells fired by themselves in 25 s; aiming still fires.
   Scripts that drive that cycle (`scripts/quest-isolated-cycle.mjs`) need the
   page opened with `?debug=cycle`. The measuring tools fire their own spells
   and don't need it.
2. **Trigger flicker.** A finger resting near the click point could flicker
   pressed / not pressed, and "not pressed" counts as letting go. Now the
   trigger must pass **halfway** to start aiming and drop **below a quarter**
   to fire. Emulator: 0.4 from rest doesn't aim; 0.8 then 0.4 doesn't fire;
   0.8 then 0.1 fires.
3. **Controller tracking lost while aiming.** Losing the controller used to
   count as letting go. Now it **cancels** without firing, and you must lift
   your finger and press again before a new aim starts (a returning controller
   is trusted only after 0.25 s, because it can report "trigger at zero" for
   its first instant). Emulator: press, disconnect, reconnect still holding,
   let go: nothing fires; a fresh press and release fires.

### Measuring tool: headset tilt

The first measurement after these changes read 11.1 ms (one spell) and
12.3 ms (two spells), suspiciously fast. The spells were there; the resting
headset had been put back **tilted 22 deg upward** (head 0.98 m instead of
0.89 m), so it saw less of the ice on the floor. That run is marked excluded.
`quest-measure` now prints the head tilt and height, and excludes any unworn
run tilted more than 8 deg, with a warning to rest the headset level.
**Step 5's "same numbers" check is waiting for the headset to be set down
level, facing forward.**

### Bug: "at max length the arrow turns red and freezes" (owner, in the headset, 2026-12-03)

- **Cause:** aiming farther means raising the hand. Once the pointing ray is
  level or points up, it never meets the floor, so the code said "not
  pointing at the floor": the aim became illegal (red) and kept the last
  floor point (frozen). The source never had this case: a mouse cursor is
  always over the ground.
- **Fix:** `aimTarget()` in `aimMath.js`. A ray that misses the floor now aims
  1 km out in the hand's compass direction, which `resolveAim` clamps to the
  ability's range, so the arrow stays legal at maximum range and follows the
  hand. Only a ray within ~3 deg of straight up or down (no compass direction)
  still has no target.
- **Checked:** a new test, and in the emulator with the trigger held: raised
  above the horizon ahead, to the left, and behind-right all gave 15 m, legal,
  with the heading following the hand.

## Guide: `vr_examples/target-practice` (owner's pointer, 2026-12-03)

Felix's IWSDK gun game (`/Users/bogle/Dev/VR/Learning/felixtrz/vr_examples/target-practice`,
`src/weapon.ts`, `how_the_gun_and_projectile_work.md`, `.claude/journal/lessons.md`).
What it does, and what it means here:

| target-practice | This project | Action |
| --- | --- | --- |
| Trigger read from the holding hand's gamepad each frame (`getButtonDown` for semi-auto, `getButtonPressed` + time for full-auto) | Right gamepad trigger value with hysteresis (hold to aim, let go to fire) | Keep ours: hold-and-release needs the analog value to avoid flicker (owner's bug) |
| Cooldown as a time stamp: fire only if `now >= nextFireTime`, then push it forward (`weapon.ts:117-128`) | Step 4, not built yet | **Adopt** this pattern for step 4 |
| Shooting refused while the game isn't `PLAYING`, read from a shared signal | No game state yet | Later (levels / rounds); keep the hook point in mind |
| Hitscan from the gun muzzle with a manual `Raycaster`, with a comment naming why the framework primitive doesn't fit (lessons.md:67) | Floor plane maths instead of `RayInteractable`, reason written in `AimSystem.ts` | Same principle; already done |
| Pooled visual effects (16 rings, 16 traces), no allocation per shot | The spell is the effect; arrow made once at startup | Already fine |
| Effects tick after the system that triggers them | `AimSystem` runs after `CastSystem` | **Check** the cast's first frame isn't a frame late (it fires the next frame; invisible at 72-90 Hz, note only) |
| "VR feedback must be exaggerated; first recoil values were invisible" (lessons.md:191) | Buzzes 0.6 / 60 ms (fire) and 2 x 0.3 / 25 ms (refuse) | **Owner to judge in step 6**; expect to raise them |
| Sound on every shot (`AudioSource` + `AudioUtils.play`) | No sound yet | Later (audio pass) |
| Testing: `ecs_pause` -> set trigger -> `ecs_step(1)` -> screenshot, for anything sub-second; hard reload + re-enter XR after every edit | We used real-time waits | **Adopt** for step 4 and later visual checks |

### Step 4: cooldowns (done 2026-12-03)

- **Rule, as in the source's `App.armAbility()`:** after a cast, that spell
  can't be aimed until `settings[element].cooldown` seconds of real time have
  passed (ice 0.4 s, a placeholder until spell levels exist). Each spell has
  its own cooldown, stored as a "ready at" time (target-practice's
  `nextFireTime` pattern).
- **VR feel:** pressing too early gives one short "not ready" buzz (the
  source showed a "Not ready" toast) and no arrow. Holding on starts the aim
  the moment the spell is ready, with no second press. Cooldowns of 1 s or
  more buzz once when they end; shorter ones don't, or every cast would buzz.
- **State for tests:** `AimState.cooldown` (seconds left) and `notReady`
  (refused presses). A future cooldown display (Phase 6) can read `cooldown`.
- **Emulator, frame-stepped** (`ecs pause`, set the trigger, `ecs step`, the
  target-practice method):

  | Action | Result |
  | --- | --- |
  | press, let go | fired, cooldown 0.4 s |
  | press again at once | no aim, notReady 1, cooldown 0.386 |
  | hold 10 more frames | still no aim, still notReady 1 (one buzz per press) |
  | hold 20 more frames | aim starts by itself, cooldown 0 |
  | let go | fired (2) |
  | two taps during the next cooldown | notReady +2 |
  | wait, press, let go | fired (3) |

### Step 5 speed check (2026-12-03, not settled)

- Run `quest-v2-2026-12-03T19-33-46-942Z` (commit e34f40c, aiming + cooldowns,
  auto test spell off): close view 11.5 ms mean / 13.0 p95, two spells 13.3 /
  16.3. **Excluded:** the headset rested 13 deg tilted up (limit 8); the best
  runs it is compared with were at about 1 deg. Numbers look no worse, but a
  level run is still needed.
- Two earlier attempts failed in the validation step (page reload never
  reported VR within 60 s); the same steps by hand worked, and the third try
  ran. Cause unknown; rerunning works (same as the earlier blank-output case).

### Ice cooldown set to 60 s (owner's request, 2026-12-03)

`settings.ice.cooldown` 0.4 -> 60, so the cooldown is easy to feel in the
headset. A cooldown this long also triggers the "ready again" buzz (1 s or
more). Emulator, frame-stepped: cast -> 60.0 s; press at 1 s and at 59 s ->
refused (notReady +1 each); press at 60 s -> aims and fires. The speed tests
call `CastSystem.cast` directly, so they are not slowed by it.

### Ice cooldown = time until the ice is gone + 5 s (owner's request, 2026-12-03)

- Replaces the 60 s test value. `settings.ice.cooldown` is now 5 and means
  "seconds after the ice has fully disappeared". `IceAbility.visibleDuration`
  works the on-screen time out from the ice settings: travel
  (distance / speed + 0.04 s ease-in), then the later of the crystals
  (lifetime 3.6 + shatterDelay 0.6 + sinkTime 1.0 = 5.2 s) and the broad frost
  patch laid at impact (`frostLife * 1.3` = 9.1 s). The frost is the last
  thing to go, so a cast lasts about 9.2 s (close) to 9.7 s (15 m), and the
  cooldown is about 14.2-14.7 s. Other spells (none aimable yet) keep the
  source's rule: cooldown counted from the cast.
- `CastSystem.cast` now returns the spawned ability so `AimSystem` can read it.
- Emulator, frame-stepped, 6.22 m cast: cooldown 14.38 s (formula: 0.279 +
  9.1 + 5). Runtime screenshots at 3 s (crystals and frost up), 9 s and 9.6 s
  (cast area empty; the crystals on the right are CrystalBench's, not the
  cast). The frost fades out before its 9.1 s removal, so the visible end is
  a little earlier than the formula; the cooldown errs long, never short.

### "I didn't feel the ready buzz" (owner, headset, 2026-12-03)

Read from the Quest page afterwards (CDP): 2 casts, 6 "not ready" presses,
ice cooldown still 4.2 s from ready, page out of VR and hidden, game clock
stopped at 43.3 s.
- **After cast 2:** VR was left 4.2 s before the spell was ready. The game
  clock (and the cooldown) only runs while the app is in VR, so the buzz never
  came. Expected, not a bug.
- **After cast 1:** the ready buzz must have been sent (cast 2 was only
  possible after it), but at 0.4 strength for 40 ms, likely while the trigger
  was held (the aim starts at the same moment), it wasn't felt.
- **Change:** the ready buzz is now the strongest one, 0.9 for 90 ms, twice
  (target-practice lesson: VR feedback needs to be exaggerated).
- **Not checked:** whether the Quest controller buzzes at all. A probe that
  re-entered VR from the script timed out (page hidden), so the owner's report
  on the fire buzz is the test.
- **Confirmed on the Quest (owner, after reloading):** the strong double
  "ready" buzz is felt. The old one (0.4 x 40 ms) was sent 5 times in an
  earlier session and never felt, so weak haptics are effectively invisible.

### Step 5 speed check, second try (2026-12-03, still not settled)

- Run `quest-v2-2026-12-03T21-20-01-066Z`: close 11.4 / 13.1 p95, two spells
  13.6 / 16.5. Excluded again: tilted 12.5 deg up at 0.9 m. A check just
  before it said -4 deg, but it read the page out of VR, where the camera is
  the desktop default, not the headset. Both runs were at the same real pose.
- `quest-measure` preflight now reads the tilt in VR and refuses before the
  5-minute run, saying which way to tip the headset.
- Owner: the buzzes are fine for now, the arrow is fine for now; asks for a
  **visual cooldown indicator**.

### Visual cooldown indicator: a ring on the FPS panel (owner's choice, 2026-12-03)

- `src/aim/CooldownRing.ts`: one quad with a small shader, a child of the
  head-locked FPS panel (right side). It fills clockwise from the top while
  the ice recharges, turns bright when ready, flashes white at "ready" and red
  when a press is refused. Per frame it is a few uniform writes; the panel's
  canvas shows the whole seconds left inside the ring and "ICE" / "ICE READY"
  below, redrawn when the second changes (about one extra upload a second
  while cooling; otherwise the panel still redraws twice a second).
- `AimSystem.cooldownTotal` (the last cast's full cooldown) gives the fill.
- The ring lives on the panel, so it shows only in manual viewing
  (`?bench=off`), like the panel. A real spell bar comes later.
- **Quest, scripted cast 6 m out:** ring at 13 s (fill starting), 4 s (about
  70%), and ready ("GO", "ICE READY"), at 90 FPS, worst 12.2 ms with the
  ring on. Images: `images/cooldown-ring-13s.jpg`, `-4s.jpg`, `-ready.jpg`.
- **Seen, not investigated:** the 5-s window that held the first cast after a
  page reload showed a 169 ms worst frame (likely the ice compiling on first
  use); later windows were normal.

### Step 5 speed check: done (2026-12-03)

Headset level (-2.4 deg; the best runs were at +1.4 deg), same pose for both:

| Code | Close mean / p95 | Two spells mean / p95 |
| --- | --- | --- |
| Phase 4 (dee47c7: aiming, cooldowns, ring) | 13.1 / 15.4 | 16.2 / 19.7 |
| Before Phase 4 (5772063 `src`, A/B) | 12.8 / 15.2 | 16.2 / 19.6 |

- **Phase 4 costs nothing measurable:** 0.3 ms on one spell, 0 on two,
  inside the run-to-run noise (the exp7 run and its rerun differed by 0.5).
- The +1.1 ms against the 11.9 best is the pose: 4 deg more downward sees
  more ice. Comparisons only hold at the same pose; for the next change, A/B
  it against this pose rather than the old best.
- One spell passes (13.1 < 13.9). Two spells is the multiplayer case (see
  the owner's design note) and stays over budget, as before.
