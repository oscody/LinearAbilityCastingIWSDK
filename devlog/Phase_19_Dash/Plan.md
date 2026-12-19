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

---

# Quest check and remaining fixes (2026-12-18 to 19)

Owner: "run in a loop and fix the remaining issues and test them out, you make the decision and document it".

## Why Enter VR did nothing

- The Quest browser was stuck. It refused every VR request at once, even a bare one from no game code, with "NotSupportedError: The specified session configuration is not supported". The log showed it never asked the headset's VR system.
- **Decision:** restart the Quest browser (`adb shell am force-stop com.oculus.browser`, then open the page). VR started first try. Closing the browser's windows is not enough.
- Not the game's button, the network address or the boundary dialog (it was no longer in front).

## Decisions and fixes

| Issue | Decision | Result |
| --- | --- | --- |
| Dodging too easy when surrounded (Quest: 8 dashes in 10 rewarded, so dashes never ran out) | After a rewarded dodge, no new reward for 3 s (`DASH.dodgeRest`). Attacks still miss in the window. | Quest, same fight: 3 rewarded in 6 dashes |
| Dash length changed with a slow frame (Quest: 5.6 m on a 134 ms frame, 4.31 m otherwise) | Step the dash timer with the real frame time | 4.31 m on every later Quest dash |
| A hint that timed out was gone for good (the owner never saw fires, runes or charging again) | Cards that ask you to do something (`again`) are not saved until done; they come back once in each later game. Ten cards: claim, charge, carry, core, fires, crystal, floor runes, dash, dodge, pillars. | Quest: dash card ran out, was not saved, came back next game, saved after a dash |
| The charge card ticked off after any two casts | It now wants a charged cast (`AimSystem.chargedCasts`) | Quest: stayed up through three plain casts |
| The fires hint only showed in the short break | Also shows in a fight from the second wave on | Quest: up 0.9 s into wave 2 |
| Nothing said floor runes exist until one was woken | New "Floor runes" card in a fight from the second wave | Quest: shown, ticked when a rune was woken |
| `coach-live.mjs` "core" check failed | The test's own timing (the pillar card is up 12 s ahead of it); the test now marks the pillar card seen first | ALL OK |

Not built, by decision: glowing controller buttons and dash ideas 3 to 10. The owner asked what they would do, not to build them.

## Quest results (Quest 3, in VR, unworn, driven over the cable)

| Check | Result |
| --- | --- |
| Dash | 4.31 m, vignette 0.85, orange arc drops to half, third dash refused, refilled in 6 s |
| Frame time | idle 11.37 ms; four dashes 11.11 ms; nine-second fight with six imps 11.42 ms mean, worst 23.6 ms |
| First dash after a page load | no slow frame (the one 134 ms frame did not repeat) |
| New and changed cards | fires, floor runes, dash, dodge, dodged, charge: all shown and readable |
| The 13 cards from Phase 17 | all 13 shown (the regrow card 30 s after a blast, as designed) |
| Review fixes from Phase 18 | a shard blew a crystal and woke a rune by shooting it; the other five rely on their unit tests |
| Page errors | none |

- Desktop: 311 unit tests, `tsc`, desktop play test 75/75, `coach-check` and `coach-live` all pass.
- **Not checked:** a real click of the left stick (the test presses the dash from a script; the stick was seen connected), and how the dash feels worn. Both need a person in the headset.
- The headset's saved hints, settings and Obsidian were put back. The game tab is open at `https://192.168.4.61:8081/`.
