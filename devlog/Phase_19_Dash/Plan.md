# Phase 19: Dash

Owner, 2026-12-18: "lets implement dash". Owner's choices: a quick slide (not a blink, not through enemies), on a click of the left stick, limited by stamina that holds two dashes.

## What it does

- **Controls:** click the left stick in (headset), Shift (desktop), a Dash button (phone).
- **Direction:** the way the stick is pushed; with the stick at rest, the way you look.
- **Distance:** about 4 m in about 0.45 s (14 m/s for 0.28 s, eased by the locomotion engine).
- **Stamina:** holds two dashes. It waits 0.8 s after a dash, then one dash comes back every 2.5 s. Shown on the orange arc in the view (built in Phase 13, hidden until now); in the browser, a small orange bar at the bottom.
- **Stops at** walls and enemies. No protection from damage while dashing.
- **Feedback:** a rising whoosh (made in code), a left-hand buzz; a soft tick and short buzz when there is no stamina. Headset: the walking comfort vignette closes to 0.85 for the dash.
- Off while paused, on the title screen and after game over. A new game fills the stamina.
- A hint card ("Dash") after the first kill, and a line on the how-to-play screen.

## Files

- `src/player/dashRules.js` (rules, node-tested), `src/player/DashSystem.ts` (controls, movement, bar).
- `src/game/sounds.js` (`dash`), `src/browser/` (Shift, Dash button), `src/ui/` (hint card, pause list), `public/ui/title.uikitml`.

## Checks

- 304 unit tests (5 new), `tsc` clean, desktop play test and coach check pass.
- Desktop browser, headless, enemies off:

| Check | Result |
| --- | --- |
| Dash with no keys | 3.89 m the way you look |
| Dash with D tapped | 4.28 m to the right |
| Third dash at once | refused, counted |
| Enemy 2.5 m ahead | stopped after 1.41 m |
| Nine forward dashes | stopped at the wall (z -24.6), no pass-through, no drift after |
| Dash while paused | none |

- **Quest: not checked.** The headset refused to start VR ("NotSupportedError: The specified session configuration is not supported"); a Guardian dialog had been in front earlier. Open: the stick click, the vignette and comfort at 14 m/s, the orange arc, frame time. The hint cards' Quest check (Phase 17) is open for the same reason.
