# Phase 14: Earning your power

Branch `Phase_14_EarnPower`, from `master` at `a1053b7` (2026-12-14).

Today any level 0 to 10 is picked with X/Y at any time, so there is nothing
to work toward, and going from level 2 to 8 mid-fight takes six presses.
The owner asked (2026-12-14) to make switching easier and the whole thing
"10x better", then said "go" on the plan below.

## The idea in one line

How you cast picks the level, and playing earns the levels you can reach.

## 1. Hold longer for a stronger cast (first version built, not committed)

- Each spell's levels are grouped into **steps** by what the cast is:

  | Spell | Steps (levels) |
  | --- | --- |
  | Ice | Shards (0-4), Pillars (5-8), Crown (9-10) |
  | Thunder | Sparks (0-3), Storm (5-10) |
  | Beam | Bolts (0-3), Great beam (5-10) |
  | Meteor | Small (0-4), Big (5-10) |
  | Snare | Small (0-4), Large (5-10) |

- A press starts at the first step. Every **0.45 s** held climbs one step,
  up to the highest step you have opened. Each step casts the **highest
  level you have** in it.
- Each climb: a buzz (stronger on the last step) and a rising chime (made
  in code, `chargeStep`). The hand chip shows the level live
  ("Ice L4" → "Ice L7"); the shard line turns into the floor arrow.
- A step still cooling down is not climbed into. With ice, freeze with
  pillars, then hold again: it stays on shards, so you can shatter.
- Until levels are earned, the **X/Y level is the ceiling** ("unlocked up
  to"). Earning (part 3) will raise that ceiling instead.
- Thunder's Arc and the beam's Lance (level 4) are held casts that start on
  the press, so they are in no step. With the ceiling on 4, that spell
  works as before (no charging). To decide: give them their own button or
  gesture, or drop them from the ladder.
- `?debug=nocharge` turns it off (every cast uses the X/Y level, as before).

Code: `src/aim/chargeTiers.js` (steps, pure, tested in
`tests/chargeTiers.test.mjs`), `src/aim/AimSystem.ts` (`stepCharge`,
`ceiling`, `keyFor`), `src/game/sounds.js` (`chargeStep`),
`src/game/GameSystem.ts` (plays it), `src/debug/DebugFlags.ts`.

### Checked (2026-12-14)

- `tsc` clean; 193 tests pass (6 new).
- Desktop emulator, ice with ceiling 7: the press armed at level 4
  (shards); still held, it climbed to level 7, the floor arrow and the
  chip showed L7, and letting go raised the pillars. A second long hold
  while the pillars stood stayed on level 4 and fired shards (0.85 s
  shard cooldown). No console errors.
- **Not yet on the Quest:** the headset drew no frames (page stuck at
  "Loading 50%", lesson 8.33). Owner to try: the feel of 0.45 s per step,
  the chime and buzz, and whether the jump from shard line to floor arrow
  mid-hold reads well.

### Seeing the charge (owner 2026-12-14: "we have no way to know the ice is charging")

Built (owner chose ideas 1 and 2):

- **The aim grows.** The floor arrow fills with a bright core from the tail
  to the tip as the next step nears, and flashes (body, outline, tip
  rosette) on reaching a step. The shard line thickens and brightens as it
  charges. A new step's aim sweeps out again from the feet.
  (`AimIndicator.setCharge`, two new uniforms, 0 when not charging.)
- **The charge ring** (`src/aim/ChargeRing.ts`) around the right hand: one
  segment per open step (pale blue, bright blue, white). Reached steps are
  full, the next one fills, a step that can't be reached yet is grey. It
  flashes and pops bigger on each step, and glows steadily at full charge.
  Hidden when the spell has only one step open. One small quad, drawn over
  the controller.
- **Bug found and fixed:** charging into the crown while aiming 8 m away
  gave a red circle and a refused cast (the crown needs 7-10 m). A step the
  aim is too close for now counts as blocked, like one cooling down: the
  hold stays on pillars, the ring shows the crown grey, and letting go casts.

Checked in the desktop emulator (ice, ceiling 10): at 8 m the hold went
shards (L4) → pillars (L8) and stopped, ring with the third segment grey;
at 15.6 m it went on to the crown (L10, white circle), ring full; 2 casts,
0 refused. No console errors, 193 tests pass. Not yet on the Quest (the
headset drew no frames).

### Hum, overcharge and the world reacting (owner 2026-12-14: "do 6, 1, and for 3 frost creeps and enemies flinch or back away")

- **6, the charging hum** (`chargeHum` in `sounds.js`, a seamless 1 s loop;
  `GameAudio.setHum`; `GameSystem.chargeHum`). Rises through each step,
  jumps up at a new step (pitch 0.75 / 1.0 / 1.33), steady with a shimmer at
  full charge, a fast warble in the overcharge window. Silent when one step
  is open or when not charging. Sits under every other sound (the mix test
  now lets it, like the menu ticks).
- **1, overcharge** (`CHARGE.overWait 0.6 s`, `overWindow 0.5 s`,
  `overPower 1.5`, `backfireDamage 8`). After 0.6 s at full charge the ring
  pulses red and the arrow throbs; let go in that 0.5 s window and the cast
  does 1.5× damage (`Ability.power` scales every damage key in
  `refreshConfig`; reset per cast), with a bright crack and a long buzz.
  Hold past it and it backfires: no cast, 8 damage to you (none in god
  mode), a big frost burst at your feet, enemies near you knocked back, the
  `backfire` sound and the step's cooldown. Only with 2+ steps open.
- **3, the world reacts** (`src/imps/impScare.js`, tested). Frost (or the
  spell's own mark: arc burn, scorch, dust) spreads at your feet on the
  press and wider at each step (0.9 m, then +0.7 m a step; it also slows
  enemies standing on it, through `frostField`). Each step makes enemies
  within 4 m flinch: pushed back up to 0.35 m and their wound-up swing is
  lost (not the boss's). At full charge enemies within 3.5 m edge away
  (1.2 m/s at the centre). Both scaled by each kind's knock; frozen,
  dying, leaping and boss-attacking ones are left alone.
- **Bug found and fixed:** the ring drew the step you were on as empty (at
  the first step it was all faint track). The current step is now full and
  the next one fills.

Checked in the desktop emulator, frame by frame (ice, ceiling 6): held
1.25 s, the ring went red (overcharge window), letting go cast (1 cast,
0 refused). Held 2.1 s with the pillars ready: no cast, health 86 → 14
with 3 enemy hits counted (64), so the backfire took exactly 8. Frost
visible at the feet. 195 tests pass (2 new), no console errors. The hum
and the feel of the timings need the headset.

### Charge rumble (owner 2026-12-14: "feel the controller vibrate as I am charging")

`AimSystem.rumble`: while charging (2+ steps open) the right controller
gets a 65 ms pulse every 50 ms, so they join into one rumble. Strength
0.08 at the start, +0.22 as a step fills, +0.1 per step reached; at full
charge a slow throb (0.25-0.55); in the overcharge window a hard fast shake
(0.95 / 0.35). It pauses 90 ms after each step's own buzz (0.55, or 0.9 for
the last step) so the step still stands out. tsc clean, 195 tests pass. The
emulator can't vibrate: feel it on the Quest.

### Every level is a step (owner 2026-12-14)

"Start charging at 2: level 1 is a tap, unlocking 2 lets a hold reach 2, and
so on." `chargeTiers.js` now builds the steps from every built level from 1
up (`stepLevels`); thunder's Arc and the beam's Lance (level 4) are skipped.
Step time stays 0.45 s, so 1 → 10 takes about 4 s. For testing every spell
starts fully unlocked (`AimSystem.ceiling` defaults to the top level; the
dial shows L10); X/Y still move it. The ring shows one segment per level
with its colour running pale blue → white; the chime, hum pitch, rumble and
frost size follow how far up the hold you are, not the step number.

Emulator: ice with no presses showed L10; held, it read L1 → L2 → L4 → L7 →
L10 (crown circle, full 10-segment ring, frost at the feet); letting go cast
once, 0 refused. 194 tests pass, tsc clean.

### Fixes after the owner played it (2026-12-14)

- **"Charging gets stuck about 5 and shows nothing."** After a pillar or
  crown cast, ice levels 5+ wait out that cast (it cools down from when it
  has gone, so ~10 s after a crown). The hold sat on 4; held time piled up,
  then it leapt several levels at once when the wait ended. And the waiting
  level was drawn dark grey (0.35 × glow 0.18): invisible. Now held time
  stops just short of the waiting level, which fills in frosty grey as the
  wait runs out and pulses gently, then the hold climbs on as normal.
- **The ring's bottom was hidden** behind the spell chip on the controller
  (with 10 levels, that's levels 5-6), and the empty track was too faint to
  see how many levels were left. The ring now sits 8 cm above the hand, and
  the empty track is twice as bright.
- **"The death menu doesn't follow you."** It was placed once where you
  looked. It now follows your gaze like the title menu (IWSDK `Follower`,
  PivotY, re-aims past 30° or 0.6 m).

Emulator: crown cast, then hold again: stayed on L4 with level 5 filling
grey, then climbed one level at a time to L8 (no jump). Close-up showed the
whole ring above the controller. Died, turned the head 90°: the menu came
round in front. No console errors; 194 tests pass.

### To do later: one wait after a wall or crown (owner 2026-12-14)

Owner: "the wait should be a part of the cooldown or be the same as the
cooldown." Agreed plan, parked for later:

- **One wait, not two.** Today a pillar/crown waits while it is still out,
  then ~1 s more (`AimSystem` release: `lingers + cooldownSeconds()`).
  Change to `Math.max(lingers, cooldownSeconds())` so the cooldown runs
  while it is still out. Keep `DEBUG_NO_COOLDOWN`.
- **Show it on the head display.** While charging, the cooldown arc reads
  the first step's key (`'ice:shard'`), so it says ready while levels 5+
  wait. Make `cooldownLeft`/`cooldownTotal` follow the blocked next level's
  key while charging.
- **Keep "never two at once"** for walls and crowns (Quest frame time).
- If it still feels long: make the crown and walls disappear sooner.

### Buttons: B opens the spell menu, A jumps again (owner 2026-12-14)

Owner: "B should open the spell menu and A should go back to allowing you to
jump." The dial (tap, or hold and push the stick) moved from A to B in
`SpellDialSystem`. B's old "next spell" is gone (the dial does that job).
`enableJumping: true` in iwsdk.config.json turns IWSDK's own jump on A back
on (1.5 m, as in Phase 5). The controls list on the loading screen
(`index.html`) and the title's How to play (`title.uikitml`) now say
"B Spell menu" and "A Jump".

Emulator: B opened the dial. A jumped: player root read 1.66 m (0.31 platform
+ 1.5), then fell. The jump only showed once I walked; at rest the readout
didn't move (see VR_BEST_PRACTICES open questions). tsc clean, 194 tests pass.
Not yet on the Quest.

### Ice only for now (owner 2026-12-14)

Owner: "make this only for ice right now, disable the other spells." While
we build earning power (shrines, the claim moment, power on your hands,
picks that change how a spell works) for ice, `ENABLED_SPELLS = ['ice']` in
`AbilityManager.js` limits `PICKABLE_ELEMENTS`; the spell dial now uses that
list, so it shows only the Ice tile. The other spells are still built and
loaded, just not pickable: add them back to the list to turn them on.
Emulator: B opened the dial with only Ice in it. tsc clean, 194 tests pass.

### Ice shrine and the claim moment: storyboard for approval (2026-12-14)

Instead of cards, three ice shrines rise after a wave; reach into one, hold
the trigger, time slows, power pours up your arm, then a frost burst, and
frost stays on your glove. Storyboard and open choices:
`concept/shrine/README.md` (`overview.png`). Waiting for the owner's OK.

### Ice puzzles in the arena: sketches for approval (2026-12-14)

Owner moved from "puzzle at the shrine" to "something you do in the round to
unlock the power-up at the end", then: a puzzle in the map only ice can solve,
to show you're good with ice. Picked: freeze the braziers, ice stairs (with
the jump on A), the cracked seal (full charge only). One per wave, then
combined. Then the owner set the order by the ice ladder: braziers earn
shard levels (and the first pillar), stairs earn pillar levels, the seal
unlocks the Ice Crown. Sketches: `concept/ice-puzzles/README.md` (`overview.png`).
Biggest unknown: standing on ice (a collider added mid-game). Waiting for
the owner's OK.

### Puzzle 1 built: freeze the braziers (owner 2026-12-14: "lets do the first part regarding putting out the fire")

- **Rules** (`src/puzzles/firePuzzle.js`, tested in `tests/firePuzzle.test.mjs`):
  a shard flying into a brazier's fire (0.8 m of its axis, 1.0-3.3 m up) or
  landing within 1.3 m of it freezes it for 20 s; hitting it again restarts
  the 20 s. All four frozen at once: the altar opens. It turns ready when
  the wave is cleared; touch the crystal (either hand, 0.4 m) to claim.
  The next wave relights the fires after a claim. Dying loses an open altar.
- **Look** (`src/puzzles/AltarSystem.ts`): the fire goes out and ice spikes
  fill the bowl, shrinking over the last 3 s of the thaw; the floor glow
  turns icy. The flames stay one draw call: the shader picks each vertex's
  brazier by position (`brazierFrozen` in `src/arena/braziers.ts`). The altar
  (NNE, 9 m out, with a walk blocker) has 4 gems (orange = burning, blue =
  frozen), a fire ring while sealed, a small dim crystal when open, and a
  bright bobbing one with a glow when ready. Six draw calls in all.
- **Sound and feel:** freeze = ice freeze + smash, buzz; open = a chime and a
  step; ready = a high step; claim = a frost burst, a crack, a strong buzz.
  All reused code sounds.
- **Earning is on:** ice now starts at level 1 and each claim adds a level
  (`AimSystem.earn`); a new game starts back at 1. `?debug=unlocked` gives
  the old all-unlocked test setup. X/Y still move the level for tests.
- **Test hooks** on `GameState`: `freezeAll`, `altarReady`; read `fireFrozen`
  and `altar`.

Emulator: walked to brazier 1 and fired a level 1 shard: its fire went out,
ice in the bowl, `fireFrozen` 1. `freezeAll`: all four frozen, altar `open`
with the small crystal and an ice ring. `altarReady`: bright crystal.
Touched it: `[altar] claimed: ice level 2`, altar `spent`. No console
errors. tsc clean, 203 tests pass. Not yet on the Quest.

**Altar moved to the centre** (owner 2026-12-14: "the altar should appear at
the centre"). While sealed, the fire ring and the four gems lie on the spawn
platform, each gem toward its brazier. All four frozen: the stone (0.6 m)
rises out of the platform over 1.4 s with a grinding sound and a long buzz,
the crystal at ~1.35 m (chest height). After a claim it sinks back. The walk
blocker is gone: you spawn standing where it rises, so it isn't solid.
Emulator: seal on the platform; freezeAll + altarReady: stone up, bright
crystal; touched it: `[altar] claimed: ice level 2`, stone sank. tsc clean,
203 tests pass.

**Countdown ring and longer ice for a charge** (owner 2026-12-14: "when we
freeze the fire we should have an indicator ... circular to show how long
until the fire comes back"). Over each frozen brazier, at 3 m, a 1.3 m ring
turned to face you drains clockwise from the top as it thaws; in the last
3 s it goes orange and flashes faster. One instanced mesh, additive, one
draw call. Freeze time now depends on the shard's level (`freezeSeconds`):
L1 20 s, +5 a level (L4 35 s), +5 for an overcharge (40 s). A weaker hit
never shortens a stronger freeze. Emulator: froze the NW brazier with a L1
tap: a full ring that drained; near the end it was a sliver, orange, with
the fire coming back and the ice shrinking. No console errors; tsc clean,
205 tests pass (2 new). Not yet seen from the centre (21 m) on the headset.

**Frost lines and steam** (owner "go" on 10x ideas 1 and 2). A frozen
brazier sends a 0.32 m frost line racing along the floor (1.1 s) from the
brazier to its gem at the altar; it shrinks back toward the brazier as the
ice melts (length = time left), and stays full once the altar opens. One
merged mesh, 4 strips, picked per strip in the vertex shader. A fire put out
sends a 4 x 9 m steam column up for 2.2 s with a hiss (`stalkerHiss`),
billboarded, one instanced mesh. Written in AltarSystem, not BurstSphere:
its bursts are skipped on the Quest until the scene depth texture exists.
Emulator: from the centre the line reaches all the way out to the far brazier
and reads clearly; the first steam (2.4 x 7 m) was only a thin wisp at
21 m, so it was made bigger, and was then plain to see. Emulator 120 fps, no
console errors, tsc clean, 205 tests pass. Not yet on the Quest.

**Steam replaces the countdown ring** (owner 2026-12-14: "instead of
using that ring we can use the steam instead"). The ring is gone. When a
fire goes out the steam bursts up (as before), then holds as a plume over the
frozen brazier whose height follows the time left (full height down to 20%);
in the last 3 s it flickers orange as the fire comes back. When the altar
opens the plumes finish and fade (the timers no longer matter). One less draw
call. Bug on the way: the plume did not shrink because the hold age was read
back from a Float32Array (0.45 -> 0.4499999) and failed `>= 0.45` (lesson
4.21). Emulator, one brazier from ~7 m: tall after 3 s, about half at
~13 s, short near the end, orange in the last seconds. No console errors;
tsc clean, 205 tests pass.

**Review (owner: "review again for any bugs"), two fixed:**
1. A steam plume that had shrunk jumped back to full 9 m height while it
   faded (when the fire came back by itself, and every plume when the altar
   opened). Now it keeps its last height while fading.
2. Left Y (shown on the title as "Spell level up") raised the level with no
   limit, so you could reach ice 10 without the altar: earning did nothing.
   AimSystem now keeps what was earned (`earnedOf`) apart from the level you
   picked; X/Y move between the start level and what you earned, never past
   it. A claim earns the next level and switches to it. `?debug=unlocked`
   still opens everything. Emulator: Y at the start stayed at Ice L1; a
   claim gave `[altar] claimed: ice level 2`. tsc clean, 205 tests pass.

Left as they are (design questions, not bugs):
- An altar that is ready but not claimed stays ready into the next wave, so
  it can be claimed mid-wave.
- At the top level a claim still uses up the altar but gives nothing
  (logs "already at the top").
- Flame hits are checked only where the shard is each frame (~0.44 m
  steps against a 1.6 m wide flame), so a shard just clipping the edge can
  miss. A shard that misses the flame can still freeze the brazier by
  landing near it.

**10x: crush, reward, chill, fire sounds** (owner picked 1, 2, 3 and 4).
1. *Crush the crystal.* Hold a hand at the ready crystal (0.4 m) and squeeze
   the grip for 0.7 s; letting go lets it recover. A light buzz when your
   hand reaches it; while squeezing, the buzz builds, three rising steps,
   and the crystal shrinks, shakes and blazes. Crushed: it vanishes, an ice
   shatter, the whole mix ducks to near silence for 0.3 s (`GameAudio.duck`),
   then the frost blast: a thump, a ring racing out over the floor, and
   every enemy within 7 m freezes for 3 s (`hitCircle`, ice). Touching
   alone no longer claims.
2. *See what you earned.* The wrist chip grows and reads "L1 > L2" for 3 s
   (`SpellDialSystem.showEarned`); the hand you crushed with glows for the
   rest of the round, and the first cast after flares it with a sound and a
   strong buzz.
3. *Frozen fires chill enemies.* Within 5 m of a frozen brazier enemies walk
   slowed (the same slow as a hit); a faint frost disc with a bright rim
   shows the zone.
4. *Fires you can hear.* Each burning brazier plays a crackling fire loop
   (`fireLoop`, made in code, 2 s, seamless), each at its own pitch, louder
   near it. A frozen one goes quiet; with all four out the stone grinds up
   and, 0.6 s later, a chime.

Bugs on the way: (a) the chip pop did nothing at first: SpellDialSystem is
registered after AltarSystem, so `getSystem` in `init` was undefined
(lesson 4.22); now looked up at the claim. (b) The first-cast flare grew
the hand glow to ~0.7 m and washed out the whole view with the hand near
the face; now ~0.3 m. (c) My first flare code would have flared on every
cast; it now flares once.
Emulator: chill disc seen round a far brazier; touching without a squeeze
did not claim; squeezing crushed it (`[altar] claimed: ice level 2`), an
enemy nearby came out frozen in an ice shell; the chip read "L1 > L2" grown,
then "L2"; the hand glowed; the first cast flared. No console errors. tsc
clean, 206 tests pass (new: the loop seam test). Not yet heard or felt on
the Quest: the fire loops' loudness, the duck, the buzz build.

Known gaps: the coals under a frozen brazier stay orange (they are in the
arena's merged glow batch); the stone plinth reads very dark. Puzzle 1 keeps
giving +1 a claim past level 5 until the stairs puzzle exists.

## 2. Change spell with a hand movement (later)

B and the dial stay. Candidates: a flick of the left hand, or touching the
left palm to the right hand to cycle. Needs a sketch and a headset try.

## 3. Earning: pick an upgrade between waves (next)

- Start each run with every spell at ceiling 2 (shards and sparks only).
- After each cleared wave, a small panel offers **3 cards**, e.g. "Ice:
  Pillars unlocked", "Thunder +1 level", "Meteor: bigger blast". Point and
  pull to take one. Taking a card that opens a step plays a burst on the
  hand and "Ice: Pillars unlocked!".
- Ceilings reset on death or restart; the best wave stays saved.
- The spell dial shows each spell's ceiling ("Ice L4/10").
- `?debug=allpower` opens everything for testing.
- To decide: levels per card (1 or 2), and whether cards also hold small
  perks (cooldown, chain jumps) rather than only levels.

## 4. Combos as the reason to switch (with 3)

One combo per spell pair, each with a "COMBO" pop and sound:

- Ice + shards: freeze then shatter (built in Phase 13).
- Thunder through frozen enemies (chain lightning, already planned).
- Meteor on enemies held by snare.
- Beam melts ice for bonus damage.

## Order

1. Owner tries hold-to-charge on the Quest; tune the step time.
2. Earning cards (3), with the debug switch.
3. Thunder chain lightning + conduction (4).
4. Gesture spell change (2), after a sketch.

Each new spell level still needs its concept sketch approved first.

## Ice step test (puzzle 2, first piece) — 2026-12-14

One test spot at (0, -5): a hexagon frost mark on the floor. A line of ice pillars crossing the mark (or the `stepUp` hook) raises a 1.2 m six-sided ice step in 0.5 s. It stays 15 s, flickers orange for the last 3 s, then sinks in 1 s. Sounds: smash and thud on rise, a crack at the warning, a shatter on sink. Files: `src/puzzles/iceStep.js` (logic, 4 node tests), `src/puzzles/IceStepSystem.ts` (mesh, kinematic `LocomotionEnvironment`, sounds), GameState hooks `stepUp`, `stepStand` (test only: put the player on top) and read-only `step`.

Emulator results:
- The mark shows; `stepUp` raises the step (screenshot).
- Walking into it: blocked, the player slid round its side (it is solid, not a ghost).
- Standing on top (`stepStand`): player at y 1.21, steady.
- After 15 s it sank and carried the player down; back on the floor at 0.01 after the next stick move (emulator readout quirk).
- No console errors. tsc clean, tests pass.
- Not proven in the emulator: jumping onto it with A (the stick keeps walking while paused, so the timing couldn't be set up). Needs the Quest.

Still to test on the Quest: the jump onto it, the feel of the rise under your feet, and a real pillar line crossing the mark (needs ice level 5+, so `?debug=unlocked`).

Quest test (owner, 2026-12-14, `?debug=unlocked,nocharge`): a level 5+ pillar line across the mark raised the step, and the owner could stand on it. Working on the headset.

## Puzzle 2 complete: climb the broken pillar, carry the ice core — 2026-12-14

Owner: "okay complete puzzle 2". The open questions were answered with my
suggested defaults (owner didn't pick in the dialog): touch the altar with the
core to place it; dying sends it back to the pillar; the sketch as drawn.

How it plays:
1. The frost mark is now at the foot of the arena's one broken cover pillar
   (-7.07, -7.07), on the centre side, just clear of the plinth: step at
   (-5.77, -5.77). `src/puzzles/stairsSpot.ts` works it out from the layout.
2. A level 5+ pillar line across the mark raises the 1.2 m step (unchanged).
3. Jump onto the step, then across a 0.62 m gap up to the pillar top at
   1.94 m (too high from the floor: a jump is 1.5 m).
4. The ice core floats over the top (spins, bobs, glows, and a faint beam
   of light rises into the sky so you can find it). VR: hand at it, squeeze
   grip. Browser: stand by it on top, tap F (phone: the Claim button).
5. Carry it to the altar: touching the sealed altar sets it in and opens the
   altar (`firePuzzle.openWithCore`), with the same rise, chime and frost
   lines as the braziers. Claim after the wave as before.
6. Dying (a restart) puts a carried core back. A new wave after a claim
   puts a new core on the pillar.

Files: `src/puzzles/iceCore.js` (rules), `src/puzzles/IceCoreSystem.ts`
(look, take, carry, place, sounds, buzz; 3 draw calls), `stairsSpot.ts`,
`firePuzzle.openWithCore`, GameState `core` (read only) and test hooks
`coreTake`, `coreStand`. `tests/iceCore.test.mjs` (5 tests).

Collider change: the broken cover pillar's walking collider used to be one
box the width of the plinth (1.9 m), so its top would have had you standing
on air 0.7 m beyond the visible stone. Now a low box for plinth and base, and
an 8-sided column the size of the shaft whose top is the ground up there
(`brokenShaftBlockers` in `src/arena/pillars.ts`).

Bugs found while playing it in Chrome, fixed:
- A quick tap of F was lost (down and up between two frames). Presses are
  now recorded (`browserPlay.claimTapped`).
- The carried core filled a third of the browser view. Smaller, further out.

Checked:
- Browser (owner's Chrome, LAN address): the whole thing played through with
  the real game: cast, step up, jump to the step (1.21 m), jump to the pillar
  top (1.95 m), F took the core, walked it to the altar: placed, altar open;
  the claim with F; a new core after the next wave; dying while carrying.
- VR (emulator): grip took the core on the pillar top; walking past the
  altar with the stick placed it and opened the altar.
- `scripts/browser-play-desktop-full.mjs`: 60/60 (5 new puzzle 2 checks).
  Tests: 215 pass.
- Quest, `quest-map-measure` fight: 15.04 then 14.69 ms (best 14.41; the
  last runs were 14.44 / 14.56). No measurable cost. The 66 ms spike in the
  first run didn't come back.

Not done: the puzzle isn't tied to a tier, it's gated by itself (you need
pillar ice to raise the step). The braziers still open the altar too if you
drop back to shards. Owner to try the climb on the headset: the jump from the
step to the pillar top, by feel.

## Puzzles 1 and 2 together (2026-12-14)

Owner: "doing puzzle 1 when you ... have your spell at level 5 open the center with no crystal and doing puzzle 2 adding the crystal completes it ... because if you complete puzzle 1 it blocks you when completing puzzle 2".

- New altar state `empty` (`firePuzzle.js`). Below pillar ice (ice earned < 5) nothing changes: the fires open the altar with its crystal.
- With pillar ice (`needsCore`, set each frame by `AltarSystem` from `earnedOf('ice') >= FIRE_PUZZLE.pillarLevel`), freezing all four fires raises the stone with **no crystal**. Clearing the wave does nothing while it is empty; the fires stay out.
- The ice core opens a sealed **or** an empty altar (`firePuzzle.takesCore`), so doing puzzle 1 first never blocks puzzle 2. The core alone still opens a sealed altar.
- Tests: 3 new in `tests/firePuzzle.test.mjs` (218 pass). Browser (`?debug=unlocked`): fires out → empty stone, wave cleared still empty → core from the pillar (F) → crystal appears, altar open → claim → spent.

## Deep Frost: both puzzles in one wave (2026-12-14)

Owner: "a power up that make the ice spell freeze longer and do more damage".

- Earned by freezing the fires (altar rises empty, pillar ice only) **and then** setting the ice core in, in the same wave (`firePuzzle.both`). The core alone, or the fires alone, earn nothing extra.
- That crystal is a deeper blue (its shine halved so the blue shows); filling the empty altar plays an extra high shatter.
- Claim it and Deep Frost is on (`src/puzzles/deepFrost.js`): every ice hit (`effect.ice` in `hurtImp`: shards, glacier pillars, crowns, the claim blast) does **1.5x damage** and freezes and slows **2x as long**. Other spells unchanged.
- Lasts until the next "wave cleared" (so the whole next wave); a restart ends it. The claiming hand glows deeper blue and bigger while it is on. `GameState.deepFrost` reads it.
- Tests: `tests/deepFrost.test.mjs` (3); all 221 pass. Browser: fires → empty → core → deep-blue crystal → claim → `deepFrost: true`.
- Not yet seen: the hand glow in VR (the browser has no hand), and the feel on the Quest.

## Puzzle 2 10x: the core becomes the crystal, the guide line, carrying tension (2026-12-14)

Owner picked items 1, 2 and 4 from the 10x list.

1. **The core becomes the crystal** (`AltarSystem.drawSeat`): the stone has a slot on top (glowing and pulsing while it stands empty). Set the core in and the altar's crystal takes over at the core's exact spot and size (`iceCore.at`, `CORE_LOOK`): it drops into the slot (0.35 s, a heavy clunk + buzz), frost climbs the stone from foot to top (0.8 s), then the core grows up into the crystal (1.0 s). The glow waits for the grow.
2. **Guide** (`IceCoreSystem.buildGuide`): while the altar stands empty and the core is still on the pillar, a faint ice line runs across the floor from the altar to the broken pillar's foot, pulses flowing toward the pillar; the core's beam pulses brighter. Fades in/out over 0.8 s. One more draw call.
3. **Tension**: while you carry the core, imps walk 1.35x faster (`CORE_HURRY`, `impField.hurry` → `stepImps`), with a hiss when you take it. In VR you cast with your free hand: the core in the right hand moves casting to the left trigger and ray (`AimSystem.setCastHand`; an aim in progress is dropped). Take it with the left hand and the right keeps casting. The browser always casts as before.

Checked in the browser (`?debug=unlocked`): empty stone with the glowing slot; the guide line from the side; the seat sequence in 4 shots (drop, frost climbing, growing, final crystal). Tests: 2 new (set-in spot, hurry speed); 223 pass.
Not yet checked: left-hand casting and the hurry in VR on the Quest.

### Emulator play + review (2026-12-14)

Emulator, real controller input: Play on the title (right trigger) → ice level 5 (new `GameState.iceEarned` test hook) → fires frozen → altar `empty`, slot glowing, guide line to the pillar → `coreStand` hook → **right grip took the core** → right trigger: no aim; **left trigger: charge ring at the left hand** (free-hand casting works) → left stick walk to the altar → core set in, altar `open`. Console: no errors.

Code review (separate agent) findings and what was done:
- Fixed: the seat animation started in the stone's space while the stone was still underground (core alone on a sealed altar), so the core rose with the stone instead of falling; the start is now kept in world space.
- Fixed: a restart during the seat kept it playing on the sinking stone; it now stops when the altar isn't open/ready.
- Fixed: a core taken while the altar no longer needed it stayed in your hand for the rest of the wave (imps rushing, left-hand casting; forever with waves off). Now it can only be taken while the altar takes it, and goes back to the pillar if the altar opens another way (`iceCore.backToPillar`).
- Fixed: filling an empty stone played the "stone grinds up" sound and long buzz a second time; now only the core's clunk and a high ring.
- Fixed: with no left controller (hand tracking), casting stays on the right; the system's cleanup puts the imp speed and the casting hand back; two per-frame hand arrays hoisted.
- Not a bug: "the crush runs in every altar state": it only runs when `ready` (`AltarSystem` update).
- By design: the core first, then the fires, can't earn Deep Frost (fires must come first, as the owner described).
- Left as is: the spell chip on the right wrist can overlap the core held in the right hand (look on the headset).
Tests: 224 pass.

## The core alone leaves the fires burning; puzzle 2 moves each wave (2026-12-14)

Owner: "if you get the crystal without doing the fire it automatically did the puzzle 1 animation ... also the puzzle 2 was at the same location make that 10x better".

- **Core alone** (`firePuzzle.byCore`, `firesBurn`): setting the core in a sealed altar breaks only the altar's seal (ring turns icy, stone rises, the core becomes the crystal). The four braziers keep burning: flames, crackle, gems, no frost lines, no steam. A brazier you had frozen thaws as usual. They stay lit through the claim; the next wave starts afresh. Fires first still puts them out as before.
- **Puzzle 2 moves**: the inner cover ring (`COVER.climbRing`, radius 10) is now four broken pillars at the old one's height (`climbHeight` 1.743 m, top 1.94 m); the random draws are unchanged, so the rest of the arena is the same. `STAIRS` is now the spot in use (`STAIRS.spots`, `index`, `move`). Each new game and each new wave (the core coming back after a claim) it moves to a different pillar. The core and beam move at once; the beam flares wide and bright for 4 s with a chime ("over here"). The frost mark and ice step follow once the step is down (never under your feet). The guide line has a strip per pillar and shows only the current one.
- Tests: every climb pillar is checked for reach and collider ground (4 x 2), moving never repeats a pillar, the fires-stay-lit rules; 233 pass. Desktop browser test updated (with pillar ice the fires leave the altar empty, the core fills it, Deep Frost on): 63/63.
- Browser (`?debug=unlocked`): first game on the north-east pillar with the beam flaring; core alone → altar open, brazier still burning; claim + new wave → the core moved to the south-west pillar.
- Not yet seen: the moved spots on the Quest (the four pillars now look alike: broken, same height).

### Review of the moving puzzle 2 (2026-12-14)

- Fixed: a restart after a claim moved the core twice (GameSystem, then IceCoreSystem seeing placed → pillar), which could land it back on the same pillar. Now only GameSystem moves it: on a restart, and on a wave start that re-seals a claimed altar.
- Fixed: after the core moved, a step still standing at the old pillar kept the mark there for up to 15 s (no step at the new pillar). It now sinks at once (`iceStep.sinkNow`) and follows; ice lying across the old mark no longer holds it up.
- Fixed: after the core alone, ice hitting a still-burning fire burst with no effect. Ice now puts it out for a while as usual; it just opens nothing more (only a sealed altar opens on four).
- Fixed: a carried core sent back to the pillar vanished silently; now a shatter sound and a buzz.
- Checked fine: IWSDK's locomotor passes a kinematic ground's full matrix each frame (x/z moves included); imp obstacles and the collider read the cover list generically; the rest of the layout is unchanged.
Tests: 235 pass; desktop browser test 63/63.

## Tall climb pillars (two ice steps), two ruins (2026-12-15)

Owner: "i feel we have to much maybe 1 or 2 platforms ... some pillars should be higher and take more than 1 ice shard to get to the top so maybe 2 ice shards each at different level". Asked which platforms: the ruins (3 → 2).

- **Ruins:** `RUIN.angles` 67.5 and 247.5 (east and west, facing each other); the north-west one went. Its own random stream, so the others are unchanged.
- **Tall pillars:** `COVER.climbTall` makes the north-west and south-east climb pillars a metre taller (shaft top 2.94 m; the others stay 1.94 m). Out of reach from the low step (1.74 m up).
- **Two steps** (`iceSteps` in `iceStep.js`): the low step (1.2 m) and a high step (`highHeight` 2.2 m), each with its own frost mark, raised by its own ice line. At a tall pillar the high step stands where the low one would, by the pillar, and the low one 1.8 m further out (marks don't overlap). Climb: floor → 1.2 → 2.2 → 2.94, each under 1.25 m. At a short pillar the high step and mark are hidden. `IceStepSystem` runs one rig per step; when the core moves, standing steps sink and both marks follow once both are down. `stepStand` puts you on the highest step in use.
- One ice line that happens to cross both marks raises both: allowed, a reward for a good line.
- Tests: reach per pillar checks every climb (floor, steps, top), that a tall top is out of reach from the low step, and that the marks are apart; collider ground under both marks. 235 pass; desktop browser test 63/63.
- Browser: at a tall pillar both steps rose as a staircase; jumping at walking speed went low step (1.2) → high step (2.21) → pillar top (2.95) beside the core. At a short pillar only one step and mark.
- Not yet on the Quest.

## The ice step lasts as long as the ice (2026-12-15)

Owner: "the ice pillars for climbing the pillars should not last very long they should last as long as the ice spell is active".

- `ICE_STEP.stay` 15 s → 0.3 s grace, `warn` 3 → 0. The system already re-raised the step every frame an ice line's standing pillars cross its mark (the wall segment only covers pillars still solid), so the step now stands exactly while the ice does, and sinks 0.3 s after it goes.
- The `stepUp` test hook holds a step up 15 s with no ice (`raise(hold)`, `extra`), so tests can still stand on it.
- Browser, level 5 line across the low mark: ice up at 0.1 s, step up at 0.8 s, ice gone at 3.1 s, step sinking at 3.4 s, down at 4.4 s. About 2.6 s to use it.
- Design note for the owner: a tall pillar needs both steps at once. With ~2.6 s per step, two separate casts (charge ~1.8 s to level 5, 1 s cooldown) can't overlap; one line laid across both marks can. Tests 235 pass; desktop 63/63.

### Review of tall pillars and the short-lived step (2026-12-15)

- Fixed: a wall a bruiser or the boss smashed still counted as ice over a mark until its slot was freed, holding the step up. `crossedBy` now skips broken walls.
- Hardened: a step not used at this spot (the high one at a short pillar) is parked 10 m under the floor, and every step is buried from the moment it is built. Hidden ground is still walkable in IWSDK (the locomotor reads the matrix, not `visible`), and an unused step had kept its old spot just under the floor, at first the spawn.
- Test: the ground round each step's foot is clear (six rays at the column's edge), as the far step now stands 1.8 m further out.
- Left as is (design, owner to choose): one line across both marks raises both steps. The crack warning is unused now that `warn` is 0.
- Browser console: no errors on a fresh load (two earlier ones came from a Chrome extension's messaging, not the game). Tests 235 pass; desktop 63/63.

---

# Fix: the fires relight after a claim (owner 2026-12-18)

Owner, after playing on the Quest: "in between round 1 and 2 the fire doesn't reset."

## What was happening

- The fires only relit when a new wave started **and** the crystal had already been claimed.
- The break between waves is 4 seconds, too short to walk to the altar and crush the crystal.
- So the claim usually came after round 2 had begun, and the fires stayed out for the whole of round 2. They came back at round 3.
- Checked in the browser as a level 1 player: claimed in the break, the fires relit at wave 2; claimed one second into wave 2, they stayed out all wave.

## The fix

- The fires relight **3 seconds after the claim**, whenever that is (`FIRE_PUZZLE.relight`). The 3 seconds leave room for the crush and its blast.
- A wave starting still relights a spent altar if the 3 seconds are not up.
- So a late claim no longer costs you that round's puzzle: freeze the four fires again in the same round and the next crystal is ready when the round is cleared.

## Unchanged, by design

- An **unclaimed** crystal waits, with the fires out, for as long as you leave it. Nothing is lost by waiting.
- With pillar ice (level 5+), four frozen fires leave the altar empty until the ice core is set in. That also persists across rounds.

## What else moved

- Puzzle 2's core still moves to another pillar at the wave after a claim. `GameSystem` now counts claims for this, since the altar may already be sealed again by then.
- The claiming hand still glows until the next wave starts (`firePuzzle.fresh`), not only while the altar is spent.

## Checked (2026-12-18, desktop browser, headless)

- Claimed in wave 2: spent for 3 s, then sealed with four fires burning. Froze them again in wave 2: open, then ready when wave 2 was cleared. The core's pillar moved at wave 3.
- Claimed in the break: fires back as wave 2 began.
- `tsc` clean; 291 unit tests pass (1 new); desktop play test and coach check pass.
- **Not yet seen on the Quest.**
