# Phase 17: Guides and hints

**Goal (owner, 2026-12-15):** "we need to add instructions and guides to
assist the player with how to play and hints".

## What it does

- **First game:** one card at a time: Move, Aim, Cast, then "Here they come".
  Each waits until you really do it, or ends after 20 s (15 s for the last) so
  nobody is stuck. The first wave waits for the first three.
- **Hints, once each, the first time they matter:**
  - Warnings (red, replace a calmer card at once): bruiser swing, stalker
    leap, boss slam, boss bolts, boss charge. Low health is red too, but waits.
  - Goals: the four fires, the open altar, claiming the crystal, charging, the
    ice core, carrying it, Deep Frost.
  - Tips: held too long, shattering frozen enemies, cooldown, can't cast there.
- **Wording** differs for VR, desktop and phone.
- **Hints: On/Off** on the title and pause menus. Off skips the lesson; on
  again starts it over. Seen hints are kept in localStorage (`arena.hintsSeen`,
  `arena.hintsOn`).
- **How to play** also explains the goal, powering up, charging, warnings and
  (VR) the grip.

## Files

- `src/ui/coachRules.js`: every card's text, order and timing. Edit hints here.
- `src/ui/CoachSystem.ts`: draws the card and reads the game.
- `src/game/GameSystem.ts` (`holdWaves`): the first wave waits.
- `tests/coach.test.mjs`; `scripts/coach-check.mjs` (`desk`, `phone`, `vr`:
  pictures); `scripts/coach-live.mjs` (the real game).

`?hints=0` turns it off for tests. It is also off wherever the title is skipped.

## Test and review loop, 2026-12-15 to 16

`scripts/coach-live.mjs` plays the real game: every enemy's attack, both
puzzles, menus, dying, a phone lesson by touch, the emulated headset, and a bot
that plays to wave 4 with the mouse. Each bug was seen failing first (the wrist
countdown: seen in its text), then fixed:

| Bug | Fix |
|---|---|
| `startWave` above 1: no lesson cards, so the first wave waited forever | "before the first wave" instead of "wave 0" |
| VR: standing still finished Move (head sway added up to 5.7 m in 9 s) | walking counts in 0.3 m steps |
| A second warning was missed while one was up | it takes over after 1 s if the first attack is over |
| Restart from the pause menu kept the last game's card | a new game starts the coach afresh |
| Hints off and on: tips about old events | counts start again from that moment |
| A tip could cut into the lesson while the wave waited | the lesson ranks above goals and tips |
| "Wave 1 in 3" stood still on the wrist while waiting | no countdown until it runs |

Turning hints on again in the middle of a game: hints at once, the lesson in
the next game.

## Open

- **Not tried on the Quest:** text size, card place, gaze follow, frame time.
- Not built from the roadmap idea: glowing buttons on the controllers.

---

# Thirteen more hint cards (owner 2026-12-18)

The owner saw no hint for the fires, the runes or charging from round 2 on. Those three cards exist, but every card shows once per device and is then saved as seen. The Quest's saved list already held `fires`, `rune`, `charge` and 19 others. Still open: cards that repeat each game until the thing is done; a fires card during a fight; a rune card before one is woken.

New cards for things nothing explained:

| Card | Shows when |
| --- | --- |
| `pillars` | ice reaches the pillar level; ticks off at a full-charge cast |
| `fence` (headset only) | ice reaches the wall level (6) |
| `deepFrostHow` | a break, with pillar ice, Deep Frost not on |
| `boss`, `newBruiser`, `newStalker` | the first time one is alive |
| `overcharge` | a cast let go at full charge, before the red window |
| `chain` | a crystal blast wakes a rune |
| `runeKinds` | a rune goes off |
| `regrow` | a crystal grows back |
| `relight` | a frozen fire thaws while the altar is sealed |
| `numbers` | a kill after the first wave, numbers on |
| `waveHeal` | a break with health below full |

New counters feed them: `AimSystem.fullCasts`, `arenaExtras.chains`, `firePuzzle.thaws`.

- 299 unit tests, `tsc` clean, desktop play test and coach check pass.
- **Desktop browser play-through (headless):** all twelve browser cards came up on their real trigger (a shard kill, spawned stalker / bruiser / boss, a shard into a crystal, an enemy on the woken rune, a 2 s freeze thawing, the 30 s regrow, levels earned to 6, a real held full-charge cast, a break at 60% health). The wall card correctly stayed hidden. No page errors.
- **Quest: not checked.** A Guardian (boundary) dialog was in front on the headset, so VR would not start; that needs a person.
