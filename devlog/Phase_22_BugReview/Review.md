# Phase 22: bug review (2026-12-19)

A read of the whole game for bugs: four reviewers in parallel (game loop and
enemies; aiming, casting and movement; puzzles and UI; spell effects), each
finding checked against the code before it was listed. Nothing here has been
tried on the headset yet.

## Fixed

| # | Bug | Cause | Fix | Proof |
| --- | --- | --- | --- | --- |
| 1 | A jump during a dash made every later standing jump throw you the dash's way at 14 m/s | The dash's `slide` wrapper wrote the dash speed into the vector it was handed; the standing-jump fix hands in one shared zero vector | `dashSlide` in `src/player/dashRules.js` sends its own vector; `src/core/StandingJumpFix.ts` re-zeroes its vector each jump | `tests/dash.test.mjs` (2 tests) |
| 2 | The gates and the back of the wall were safe spots | Enemies stop 27.5 m from the centre with a 1.0 m reach; you can walk out a gate to 32 m | For melee, your head counts as at most `GAME.wallReach` (0.5 m) past the enemies' line (`meleeSpot`, `src/game/gameRules.js`) | `tests/game.test.mjs`: at 28.6, 29.5 and 31 m, 0 reaches before, 5 or more hits in 20 s after |
| 3 | Pausing mid-walk or mid-dash did not stop you | The locomotor's worker keeps the last movement for 0.5 s | `pause()` in `src/ui/TitleSystem.ts` ends the dash (`dash.stop()`) and sends a zero slide | Desktop browser: one 1.5 m/s push carried 0.6 m with no pause, 0 m with the pause (twice each) |
| 3b | Restarting mid-dash left the dash speed in the locomotor | `dash.reset()` ran before "was it dashing" was read | `src/player/DashSystem.ts` reads it first | by reading |
| 4 | The "ready again" double buzz fired straight after an ice wall or crown, not when it was ready | It was set for the wall's cooldown but checked against the pressed step's (a shard, ready at once) | `src/aim/AimSystem.ts` keeps the buzz's own ready time (`readyBuzzAt`) | by reading; no test (system code) |
| 5 | Spells took the raw frame time | `CastSystem` did not cap it as the other systems do | Capped at 0.1 s (`MAX_SPELL_STEP`, `src/abilities/CastSystem.ts`), the same as the enemies' step | by reading; no test (system code) |

Tests: 326 of 326 pass. `tsc --noEmit` clean.

## To check on the Quest

- Dash, jump inside the dash, then stand still and jump: you go straight up.
- Walk out through a gate with imps following: they stop at their line and still hit you.
- Pause (Menu button) while pushing the stick, and mid-dash: on Resume you are where you paused.
- Cast an ice wall: one "fired" buzz at the cast, then the double buzz only when the wall can be cast again.

## Found, not fixed

Worth fixing:
- The cooldown arc in the view shows the shard's wait, never the ice wall's (`src/aim/AimSystem.ts`, `pressKey`). Left as it is: the charge ring already shows a locked step filling.
- Boss within 1.1 m of its 27.5 m line ends a charge after one frame (`src/enemies/bossAttacks.js:170`).
- A touchscreen laptop is treated as a phone: no mouse or keys (`src/browser/browserPlay.ts:17`). Not checked on a device.
- Pausing with the spell dial open leaves turning on in the pause menu (`src/ui/SpellDialSystem.ts:249`).

Small:
- A fatal backfire can be undone by a heal on the same frame (`src/game/GameSystem.ts:117`).
- Boss bolts in the air still hurt after the boss dies.
- "New best score!" on a tie (`src/game/GameHud.ts:161`).
- The claiming hand's glow goes out at the next wave start, about 3 s later.
- Shards test only their end point against a brazier: misses at low frame rates (0% at 72 fps, up to 37% at 36 fps).
- Shards treat the floor as flat (the platform, pillars and ruins don't stop them).
- A very quick Cast tap in the browser can be lost (not latched like Dash and Claim).
- The ice wall stops blocking 0.6 s before its pillars sink.
- Ice levels 5 to 7 glow settings are dead keys (`src/materials/IceMaterial.js:205`).
- The title menu never shows in browser play if it takes over 30 s to build.
- Leap marks are capped at 8 (9 stalkers from wave 23).
- Per-frame allocations in the spell files, mostly ice (`IceAbility.js:490`, `:173`).
- Play log (`?debug=log`): chunks can arrive out of order; the column list is lost if the first send fails.

Dormant until the other spells are pickable again:
- Beam and thunder front damage runs up to 2 m past the visible end (`src/abilities/Ability.js:245`).
- A thunder bolt aimed over the imps still hurts those under it.
- Damage-over-time ticks drop their remainder: about 90% at 72 fps, 75% at 30 fps.
- Meteor chunks vanish mid-sink at levels 4 to 7.
