# Roadmap after Phase 12 (2026-12-10)

Where the VR spell game stands after the enemies phase, what is missing, and the order we agreed to work in. Written by Claude Code from our session on 2026-12-10.

Related: `devlog/Pillowfort/GooglePillowfort.md` (the feature checklist), `devlog/Phase_12_Enemies/Plan.md`, `devlog/Phase_13_StartScreens/Plan.md`.

## Where we are (Phase 12, enemies)

Branch `Phase_12_Enemies`, not merged to master yet.

- Built: bruiser (smashes ice, wound up swing you can dodge), stalker (marks the floor and leaps on you), boss (slam, bolts, charge, angry at half health, wrist health bar, every 3rd wave).
- Sounds for the new enemies are made in code. I compared them with the PillowFort v2 sound files, played the game, and kept the code ones.
- Fixed: the plain game address used to start an old ice benchmark that cast ice by itself and hid the spell readout. The plain address is now the game, with the V2 effects by default.
- Bot play test on the Quest (5 minutes): no errors, no stuck enemies, all sounds fire, about 11.7 ms a frame.

### Still to do in Phase 12

**Closed 2026-12-19** (`Open-issues-2026-12-19.md`): wave 1 is imps only, the boss's health is 15 (timed with a bot). The list below is kept as it was.

- Wave 1 still has every enemy kind including the boss (left from testing). Switch to the real mix: imps first, bruiser from wave 2, stalker from wave 3, boss every 3rd wave.
- The boss seems too slow to kill (2500 health in wave 1, spells do 60 to 90 a hit). Measure damage per spell, then lower its health if needed.
- ~~Find one 1.9 second freeze seen in the bot test~~: not a game freeze. The bot logged its own 1.8 s wait after a death as one frame (fixed in the bot, 2026-12-12).
- Bot play test again, then I play a final round.
- Report, then decide on merging to master.

## The start of the game (Phase 13, built 2026-12-10 to 12-12)

Was missing on 2026-12-10; now built and checked on the Quest from code (details and the owner's hand checks still open: `devlog/Phase_13_StartScreens/Plan.md`).

- **Loading screen:** built (S0/S1/S4). Shows from the first paint; the bar fills inside the Enter VR button (~9.4 s on the Quest dev server); the camera drifts behind it.
- **Title screen / UI:** built. Our own title (Play, How to play, Exit) replaces the IWSDK sample panel and follows your gaze; a Menu button below the left hand opens a pause menu; a spell dial on A and an always-on spell chip on the right hand (spell, level, imps left); a new game-over screen with your best wave; a head HUD (health bar, cooldown arc). The floating test readout is FPS only now and is off for players: turn it on with "Debug panel" on the title or pause menu (or `?debug=panel`). Settings moved to Polish (later).
- **Tutorial:** built 2026-12-15 (Phase 17, `devlog/Phase_17_Guides/Plan.md`): first-game lesson, one-time hints, Hints on/off. Checked on the Quest 2026-12-19 (`Phase_19_Dash/Plan.md`); no glowing controller buttons.

Reference for the look: the PillowFort v2 title screen (dark navy panel, gold border, gold title in the MedievalSharp font, a one line story, a controls list, a big Start button). `/Users/bogle/Dev/VR/open_source/PillowFort/v2/arcane-tempest-arena-20b4a651-fadd-4559-a44b-a28619f60238/index.html`. It has no real loading screen.

## Options after Phase 12

1. **Earning your power:** start at low spell levels, level up from kills or cleared waves, maybe pick an upgrade between waves. Today any level 0 to 10 is picked with X/Y, so there is nothing to work toward.
2. **Escapes when surrounded:** Thunder pulse (shockwave around you) and Blink dash (teleport to a clear spot).
3. **Polish:** death sounds for bruiser and stalker, music, bigger hit effects, the boss stunned when it charges into a pillar.
   - **Settings panel (owner, 2026-12-12: polish, later).** Opened from the pause menu and the title screen; Back returns. Rows with − / + buttons: volume (0–100 %, a sound plays on change), turning (snap or smooth, IWSDK `TurnSystem.turningMethod`), snap angle (30/45/90°), smooth turn speed (slow/normal/fast), comfort vignette (off/low/high, `SlideSystem.comfortAssist`). Saved in localStorage like the best score and applied at start. Defaults: snap 45°, volume 90 %, vignette low. Left-handed mode and a music volume wait (left hand touches aim, dial and Menu button; there is no music yet).
4. **Arena extras:** exploding crystals and rune tiles built 2026-12-16 (Phase 18, `devlog/Phase_18_ArenaExtras/Plan.md`), Quest-checked 2026-12-17 and 2026-12-19. Breakable pillars dropped: the inner pillars hold puzzle 2's ice core.
5. **Two players casting against each other** (planned since 2026-12-03). Biggest job; we have never built multiplayer.
6. **Speed check of the snare combo:** snare plus thunder measured 19 ms a frame, over budget.

## Agreed order

- **Done: title screen and loading screen**, based on the PillowFort v2 look (Phase 13, 2026-12-10 to 12-12), plus pause menu, spell dial and label, new game over.
- Finish Phase 12 (the list above) and merge.
- Tutorial: built (Phase 17), Quest-checked 2026-12-19. (Spell UI on the hand and the test readout off for players: done in Phase 13.)
- Earning your power, then escapes.

## UI ideas from Project Flowerbed (owner, 2026-12-10)

Donor: Meta's IWSDK showcase `/Users/bogle/Dev/VR/Learning/felixtrz/ProjectFlowerbed` (`src/ui/`, `public/ui/`). Ideas only; we build our own.

- **Yes, soon:** a spell label above the hand ("Thunder L5") for about 2 s after switching spell or level (Flowerbed's tool chip).
- **Liked, later:** a spell dial: a round menu that opens from the controller, picked by pointing, touching or flicking the stick (Flowerbed's tool dial). The hand-tracking version (a button on the wrist like a watch) is for later still.
- Other borrowings proposed: one panel helper (pop in/out, hover tick and buzz, click chime and buzz, hidden panels skip work: Flowerbed saved ~1 ms/frame), and a title panel that follows your gaze lazily.

### Proposed UI order (2026-12-10, waiting for the owner's go)

1. **Done (Phase 13 S4).** **Start screens polish:** panel helper (pop, hover tick/buzz, click chime/buzz, hidden panels skip work), title follows your gaze lazily, progress bar inside the Enter VR button, slow camera drift behind the loading screen.
2. **Done (Phase 13 S7).** **Hand spell label** ("Thunder L5", ~2 s after a switch).
3. **In-game help:** arrows for enemies behind you, wave banner with 3-2-1, spell ready ring on the hand.
4. **Pause menu** (done in Phase 13 S5/S6). **Settings** moved to Polish (owner, 2026-12-12).
5. **Tutorial: built (Phase 17)**, except the glowing buttons (Flowerbed pattern: one card, steps wait for the real action, glowing button hints, skippable, first play only).
6. **Spell dial: done (Phase 13 S7/S8**, owner asked for it early; rides with you, hold A + flick). Hand-tracking wrist button later.
7. **Game-over screen in the new style: done (Phase 13 S9).**
