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

---

# Dodge window and the perfect dodge (owner 2026-12-18)

- **Dodge window:** for 0.25 s from the start of a dash, attacks miss you; after a dodge nothing hurts for 0.35 s.
- **Perfect dodge:** dash when an attack is about to land (within 0.25 s) and:
  - the dash is given back (stamina +0.5, no wait),
  - your next ice cast within 5 s does 1.5 x damage (on top of an overcharge),
  - DODGE! in gold in front of your eyes, a bright chime, a doubled buzz. One reward a dash.
- "About to land" (`attackComing`): an imp in reach whose swing is due, a bruiser's or boss's raised swing about to fall, a stalker about to land on you. The boss's slam, bolts and charge only count through the window.
- **Taught by:** a "Dodge with the dash" card (after you have dashed once and then get hurt), a "Dodged!" card on the first dodge, "or dash as it lands" added to the bruiser, stalker and boss slam warnings, and "A dash dodges" on the how-to-play screen.

## Found while checking

The first version rewarded only a hit that landed inside the window. In a browser fight (six imps round the player, dashing whenever ready) that gave 0 dodges in 8 dashes and 42 hits taken: the dash is out of reach before the blow falls. Hence the "about to land" rule above.

## Checks

- 308 unit tests (4 more), `tsc` clean, desktop play test and coach check pass.
- Browser fight, headless:

| Check | Result |
| --- | --- |
| Standing in six imps, no dash, 6 s | 11 hits, 99 health lost |
| Dashing whenever ready | 2 dodges in 4 dashes (4.2 s), DODGE! shown, stamina given back |
| A dash with nobody near | no dodge, stamina 1 to 0.5 |
| Ice cast after a dodge, then a plain one | 60 damage, then 40 |

- **Quest: not checked.** The Guardian dialog is in front on the headset again and VR will not start.
- Open: whether dodging is too easy when surrounded (a swing is nearly always due, so most dashes there are free).
