# Phase 13: loading screen and title screen

Branch `Phase_13_StartScreens`, from `Phase_12_Enemies` (Phase 12's last
steps are still open: normal wave mix, boss health, the 1.9 s freeze, final
play test). Roadmap: [../Roadmap.md](../Roadmap.md).

## Owner decisions (2026-12-10)

- Work on the title screen and the loading screen now, based on PillowFort
  v2's look (`open_source/PillowFort/v2/.../index.html`: dark navy panel, gold
  border, gold title in MedievalSharp, a one-line story, a controls list, a
  big Start button; v2 has no real loading screen).
- Name: **Arcane Tempest Arena**.
- Font: MedievalSharp (OFL), **loaded from Google Fonts**, no font file in
  the repo. Nothing else copied from v2: the look is rebuilt in CSS and
  UIKitML.

## Passes

| Pass | What | Status (2026-12-12) |
| --- | --- | --- |
| S0 | Measure the load on the Quest: what you see and for how long, step by step | done, Quest |
| S1 | **Loading screen** (the page): title, a progress bar moved by real loading steps, then an "Enter VR" button and the controls when ready | done, Quest |
| S2 | **Title screen in VR** (replaces the IWSDK sample panel): title, story line, Play, How to play, Exit to Browser. Waves wait for Play; spells are off while it is up | done, Quest (buttons pressed from code) |
| S3 | Game over gets "Title screen" as well as "Play again" | done, Quest |
| S4 | Panel pop, button tick/chime/buzz, only visible panels updated; title follows your gaze; loading bar inside Enter VR; camera drift | done, Quest (sounds and buzz not felt yet) |
| S5 | Pause menu (Resume, How to play, Restart, Title screen, Exit) | done, Quest; opened by ☰ at first, replaced in S6 |
| S6 | **Menu** button below the left hand opens the pause menu | done, Quest from code; **owner approved** |
| S7 | Spell dial on A (point, touch or flick) and the spell label above the right hand; jumping off | done, Quest from code |
| S8 | The dial rides with you while running; hold A, flick, let go | done, Quest from code |
| S9 | New game-over screen: stat tiles, bar toward your best wave, only buttons restart | done, Quest from code; **owner approved** |

**Everything above works when driven from code on the Quest.** Still to
check with the owner's hands: button sounds and buzz, no spell on a menu
press, the dial's stick up = Ice and touch distance, a quick A tap, a
trigger pull as you die. Owner approval still open for S7/S8 (dial, label).

## Log

**S0 (load measured) + S1 (loading screen): done 2026-12-10, Quest-checked.**
- Before: a blank page for the whole load.
- `index.html`: the screen is plain HTML and CSS, so it shows on the first
  paint. Look: v2's navy panel, gold border, gold MedievalSharp title,
  Spectral text (both from Google Fonts). A small inline script moves the bar
  while the game's files arrive (to 45%).
- `src/ui/loadingScreen.ts`: the real steps move the bar on
  (`loadingStep`, each leaves a `load:<step>` performance mark). When ready
  it shows the Quest controls and **Enter VR** (`world.launchXR()`), plus
  "or look around in the browser". Hidden in VR, back when you leave. A
  failed start shows the error on the screen.
- Quest load (dev server, 138 files):

  | step | time |
  | --- | --- |
  | screen up | 0.1 s |
  | game code arrived | 4.7 s |
  | world built | 8.3 s |
  | systems registered | 8.8 s |
  | ready (Enter VR) | 9.4 s |

- Enter VR clicked on the Quest: in VR, screen hidden; after leaving VR the
  screen is back and the button works again. Fonts loaded. Pictures (taken
  from the page itself): `pictures/loading-quest.jpg`,
  `pictures/loading-ready-quest.jpg`.
- Seen: the IWSDK sample panel still shows top left in the browser (S2
  replaces it). The managed dev browser runs at 1 FPS in the background, so
  page pictures come from the Quest page over CDP (`Page.captureScreenshot`).

**S2 (title screen in VR) + S3 (game over → title): done 2026-12-10,
Quest-checked (buttons pressed from code; a real ray press is for the
owner).**
- `public/ui/title.uikitml` (asset `title-panel`): v2's look in UIKitML:
  navy panel, gold border, MedievalSharp title, Spectral text, gold Play,
  How to play (opens the controls list, including "step out of glowing
  rings, lanes and marks"), Exit to Browser. Fonts from Google Fonts TTF
  URLs.
- `src/ui/TitleSystem.ts` replaces the IWSDK sample panel (`panel.ts`,
  `welcome.uikitml` and the scene's `welcome-panel` node, with its
  ScreenSpace corner copy in the browser, are gone). Two modes:
  - title: 1.9 m in front at eye height. Waves off and spells off every
    frame. The FPS readout is hidden (it sat over Play).
  - playing: up high where the owner put the old panel (0, 3.4, −2.2,
    tilted 34°), showing the name and Exit only.
  Hidden in the browser. Play = fresh game (`GameSystem.restart()`, now
  public), waves on, spells on (the aim still waits for the trigger to be
  let go, so the press on Play casts nothing).
- Game over gets **Title screen** next to Play again (`GameHud`).
- Test URLs skip the title, as before: any `?bench=`, `?imps=N`,
  `?waves=0`, or `?title=0` (`SKIP_TITLE`), so the Quest scripts still work.
- Bug on the way: placed when VR starts, the panel landed 5.4 m off: the
  first VR frames still have the browser camera's pose. Now it re-places
  itself for the first 45 frames → 1.9 m.
- UIKit look: dark CSS colours show much lighter on the panel (navy
  `rgba(15,19,30)` came out about `(71,76,94)` in the preview, as if the
  colour is read as linear and brightened). The panel uses near-black
  values instead (`rgba(3,4,8)`) to look like v2's navy.
- Quest (plain URL):

  | check | result |
  | --- | --- |
  | 2D page | title panel hidden, loading screen ready |
  | Enter VR, 10 s | title 1.9 m ahead, 0.1 m under eye height; waves off, wave 0, 0 imps, spells off |
  | How to play | controls list opens; button reads "Hide controls" |
  | Play | panel up high; waves on, wave 1 starts, spells on, readout back |
  | game over → Title screen | field cleared (0 imps), wave 0, waves off, title in front |

  170 tests pass; tsc clean; 90 FPS on the title. Pictures:
  `pictures/title-preview.png`, `title-vr.jpg`, `title-how-to-play-vr.jpg`,
  `game-over-title-button-vr.jpg`.
- Left: the game-over panel still has the Phase 11 red style, not v2's.
  The owner presses the buttons with the real ray.

**S4 (start screens polish, after Meta's Project Flowerbed): done
2026-12-10, Quest-checked.** Ideas only from
`/Users/bogle/Dev/VR/Learning/felixtrz/ProjectFlowerbed/src/ui/`; our code.
- `src/ui/PanelKitSystem.ts`: every menu panel registers with it.
  - Pop: grows in with a small bounce (0.18 s), shrinks away (0.12 s).
  - Buttons: hover = soft tick + light buzz in the pointing hand; press =
    bell chime + stronger buzz. New code-made sounds `uiTick`, `uiConfirm`
    (quieter than everything else; the sounds test now says so).
  - Replaces IWSDK's PanelUISystem update (walks the whole scene every
    frame, new Set each frame, updates hidden panels) with: update only
    registered panels that can be seen.
- Title follows your gaze with IWSDK's built-in `Follower` (PivotY, 30°,
  0.6 m, speed 3) instead of being placed once. Snaps for the first 45 VR
  frames (browser pose, S2 bug), then glides.
- Game over pops in and out; hidden while you play (it used to wait under
  the floor, visible and updated every frame).
- Loading screen: the bar fills inside the Enter VR button ("Loading 45%"),
  which turns gold and says Enter VR when ready; controls shown from the
  start; the camera slowly looks side to side behind the panel
  (`LoadingDriftSystem`, ±35° over 40 s) until VR starts or the screen
  closes.
- Quest (plain URL):

  | check | result |
  | --- | --- |
  | loading | button read Loading 15%, 50%, 90%, then gold Enter VR |
  | drift | camera yaw −0.26 → −0.66 rad in 5 s; courtyard moves behind the panel |
  | enter VR | title 1.92 m ahead at eye height, Follower + RayInteractable |
  | turn 90° (player rig turned from code) | title glided back to 0° off your gaze, 1.92 m |
  | pop | scale 1.22 → 1.26 → 1.25; game over shrank and hid |
  | panel update cost | ours 0.03 ms/frame vs IWSDK's 0.15 (295 scene objects; Flowerbed saw ~1 ms with a bigger scene) |

  170 tests pass; tsc clean. Pictures: `pictures/loading-button-ready-quest.jpg`,
  `loading-drift-quest.jpg`, `title-follow-vr.jpg`.
- Not checked from code: the hover tick/buzz and press chime/buzz need a
  real ray: for the owner.
- Tooling: the Quest also had the arena worktree open on :8082 (it has
  CastSystem too), and `connectQuestPage` picked it. It now prefers :8081.

**S5 (pause menu on ☰, owner 2026-12-10): done, Quest-checked except the
real ☰ press with the new code.** Owner: "instead of the VR exit floating
above the center, a button we can press that opens the menu with all the
details". Owner chose the left ☰ Menu button and pausing.
- The floating name + Exit panel during play is gone. ☰ during play opens
  the title panel in front of you as a pause menu: "Paused", **Resume**
  (gold), How to play, **Restart**, **Title screen**, Exit to Browser, hint
  "Press the Menu button to resume". ☰ again or Resume closes it. Not
  during game over (its own panel is up). Opening the Quest's own menu
  pauses too.
- Pause = `stop()` FrameUniform, Cast, Shard, Imp, Game systems; aim stays
  disabled. Resume = `play()` them.
- ☰ arrives as left `buttons[12]` (owner pressed it 4 times with a listener
  on: `left #12`); IWSDK's profile says 7, so the raw button is read.
- Quest (plain URL, from code):

  | check | result |
  | --- | --- |
  | play, wave 1 | 11 imps moving |
  | pause | menu 1.92 m ahead; 5 systems stopped; imps still for 1.5 s; aim off |
  | resume | systems running, imps moving, aim on |
  | pause → Restart | fresh wave 1, running |
  | pause → Title screen | title, wave 0, 0 imps, systems running |

  170 tests pass; tsc clean. Picture: `pictures/pause-menu-vr.jpg`.
- For the owner: press ☰ for real during a wave (open and close), and try
  the Quest's own menu button during play (should pause).

**S6 (Menu button below the left hand, owner 2026-12-10): done,
Quest-checked from code.** Owner: "I don't want it to be the [☰] button,
use a button below the left hand that opens it and pauses the game".
- `public/ui/menu-button.uikitml` (asset `menu-button`): a small navy pill,
  gold border, three gold bars and "Menu" (22 × 8 cm authored, shown
  ~7 cm wide). Hangs 7.5 cm below the left controller, turned to face your
  eyes. Shown only while playing (not on the title, in the pause menu, at
  game over, in the browser, or with no left controller).
- Point with the right hand and pull the trigger: pause + menu (S5).
- ☰ no longer does anything (removed). Opening the Quest's own menu still
  pauses.
- AimSystem: a trigger press that starts with the right ray on a panel is a
  click, not an aim, so pressing Menu (or any menu button) casts nothing on
  letting go. Not yet checked with a real ray.
- Quest: button visible with RayInteractable, 8 cm from the left grip; a
  click sent to the button → paused (5 systems stopped, imps still), button
  hidden; Resume → running, button back; Title screen → button hidden.
  170 tests pass; tsc clean. Picture: `pictures/menu-button-preview.png`.
- For the owner: press it with the real ray during a wave; check no spell
  fires when you let go; say if it should sit somewhere else on the hand.
- Owner 2026-12-10, after S6: "that's good" (Menu button and pause menu kept as built).

**S7 (spell dial + spell label, owner 2026-12-10): done, Quest-checked
from code.** After Project Flowerbed's tool dial and tool chip (ideas only).
- `public/ui/spell-dial.uikitml`: six round tiles on a ring (Ice on top,
  clockwise Thunder, Meteor, Beam, Snare, Glacier) with colour dot, name and
  level; hub names the spell in focus and its full name ("Storm Lance").
  Gold ring on the spell you have now.
- **A** during play opens it ~22 cm in front of the right controller,
  facing you (~24 cm wide). Pick: point + trigger, touch a tile with the
  right controller + trigger, or flick the right stick toward it and let go.
  A again closes. While open: aim off, right-stick turning stopped
  (`TurnSystem.stop()`), game keeps running. Closes on pause/game over.
- A used to **jump** (IWSDK default `locomotion.jump` on A):
  `enableJumping: false` in iwsdk.config.json.
- `public/ui/spell-label.uikitml`: "● Thunder L5" 11 cm above the right
  hand, facing you, for 2 s after the spell or its level changes (dial, B,
  X/Y); pops in and out.
- `src/ui/SpellDialSystem.ts`.
- Quest (plain URL, from code):

  | check | result |
  | --- | --- |
  | jumping | SlideSystem enableJumping false |
  | B (nextSpell) | thunder; label up, 2 s timer |
  | open dial | open, focus on current spell, aim off, turning stopped |
  | click Meteor tile | meteor; dial closed; label up; aim + turning back |
  | flick down-left, let go | focus Snare (4), picked |
  | level change (5) | label up |

  170 tests pass; tsc clean. Pictures: `pictures/spell-dial-preview.png`,
  `spell-label-preview.png` (headset shots were blocked: the controllers
  were resting against the headset).
- For the owner: A to open, all three ways of picking (the stick's
  up/down direction and touch distance are untested with real hands).

## S8 — the dial rides with you; hold A, flick, let go (2026-12-11)

Owner: running and pressing A felt weird; the dial opened and they ran past
it. Cause: the dial was put down once at a fixed spot in the world.

- **Rides with you**: at open the dial's offset from the player is kept;
  each frame it is placed at player position + that offset
  (`followPlayer()`). It follows the body, not the hand, so touch picking
  stays steady. Turning is already stopped while it is open.
- **Hold A, flick, let go**: A held over 0.3 s (`HOLD`) and let go picks
  the tile the right stick points at; with the stick in the middle it
  closes with no change. A tap (under 0.3 s) leaves it open as before
  (point, touch, flick, A again to close).
- Quest: the browser would not start a VR session from code this time (no
  session after three tries, headset probably not worn), so tested in the
  desktop emulator with emulated controllers:

  | check | result |
  | --- | --- |
  | hold A | dial opens |
  | left stick forward 2 s, A still held | player moved ~11 m; dial moved with it (z −0.53 → −11.77), still in front of the right hand |
  | right stick toward Thunder, let go of A | Thunder picked, dial closed, "Thunder L10" label |
  | hold A, stick centred, let go | dial closed, spell unchanged |
  | game over while open | dial closed |

  A real short tap couldn't be timed through the emulator tools (each call
  is slower than 0.3 s). 170 tests pass; tsc clean. Picture:
  `pictures/spell-dial-after-run-emulator.png`.
- For the owner on the Quest: run and open the dial; hold-flick-release;
  a quick tap still leaves it open.

## S9 — new game-over screen (2026-12-12)

Owner: "go" on the restyle, after reviewing Flowerbed (it has no game over;
its menu gave the ideas: stat tiles, a bar toward the next goal).

- `public/ui/game-over.uikitml` rewritten in the title/pause style: navy,
  gold border, MedievalSharp heading "The imps got you" (soft red), a row of
  three tiles (Wave, Score, Best score; "New best score!" in gold), a bar
  toward your best wave, gold **Play again** and dark **Title screen**.
- Best wave: new `GameState.bestWave`, saved in localStorage
  (`arena.bestWave`) when you die. The HUD remembers the best before this
  run, so the bar shows "Your best: wave 6 / This run reached wave 4 of 6"
  or, beating it, a full gold bar "New best: wave 7! / Your old best was
  wave 6" ("First run: wave N" the first time).
- The trigger-anywhere restart is gone (`GAME.restartDelay` removed): only
  the buttons restart, like the other menus, so a pull held as you die
  can't start a game by accident.
- Tested in the desktop emulator (the Quest browser was closed):

  | check | result |
  | --- | --- |
  | die in wave 1, first time | "First run: wave 1", full gold bar, bestWave 1 saved |
  | trigger pulled pointing at the floor | still game over |
  | Play again | health 100, game on |
  | die again in wave 1 | "Your best: wave 1 / This run reached wave 1 of 1" |
  | Title screen | panel pops out, title shown |

  170 tests pass; tsc clean. Pictures: `game-over-v2-preview.png`,
  `game-over-v2-first-run-emulator.png`, `game-over-v2-your-best-emulator.png`.
- For the owner on the Quest: read it at real size; check a pull as you die
  doesn't restart.

- Owner (2026-12-12): "this is good" (S9 approved).

**S8 + S9 on the Quest (2026-12-12, from code).** Enter VR worked again
after the Quest Browser was reopened (it had refused every session with
NotSupportedError; a bare `requestSession('immersive-vr')` now opens).

| check | result |
| --- | --- |
| S8: dial open, player slid 1.28 m | dial's offset from the player unchanged (0.001, 0.947, −0.22) |
| S8: hold A, stick toward Thunder, let go | Thunder picked, dial closed |
| S8: tap (under 0.3 s) | dial stays open |
| S8: hold, stick centred, let go | closed, spell unchanged |
| S9: die before wave 1 | panel up: Wave 0, Score 0, Best score 570, "Your best: wave 1", "The imps got you before the first wave"; 88 FPS |
| S9: Play again | over false, health 100, playing, panel hidden |
| S9: die again → Title screen | title mode, panel hidden |

Picture: `pictures/game-over-v2-quest.jpg` (a resting controller covers the
right side). Still for the owner's hands: button sounds and buzz, no spell
on a menu press, stick up = Ice, touch distance, a pull as you die.

## S10 — head HUD after Subspace Hunter (2026-12-12)

Owner: "implement like in the game Subspace Hunter" (study and pictures:
`/Users/bogle/Dev/VR/open_source/REA/Subspace_Hunter/HOW_IT_WORKS.md`,
`ui/04_health_bar.png`, `ui/03_stamina_mana_arcs.png`; ideas only). Owner's
answers: **fixed to the view exactly as in SH** (against lesson 3.6, lazy
follow: owner's choice), both arcs built with the left one hidden until the
dash, fade on, health removed from the wrist, wave number in the diamond.

- `src/ui/HeadHudSystem.ts` (plain meshes on the camera, drawn over the
  world, no UIKit; canvas text redrawn only on change):
  - **Health bar** 0.51 m ahead, up-left, tilted 0.2 rad: frosted glass
    frame and glow, pointed fill that slides 25 %/s, green → orange under
    51 % → red under 21 %; diamond with the wave number; "40 / 100" under it.
  - **Arcs** framing the view's middle (r 11.5 cm, ±50°): right blue =
    current spell's cooldown (full = ready), left orange = stamina, built
    but hidden (`staminaEnabled`) until the dash.
  - Fade: in over 0.3 s on a change, out over 1 s after 7 s without one.
    Shown only while playing in VR (not title, pause, game over, browser).
- `src/ui/hudRules.js` + `tests/hudRules.test.mjs` (colour steps, slide,
  fade, cooldown fill): 174 tests pass; tsc clean.
- Low health (SH's red view edge): `GameSystem` keeps the hurt flash at
  0.18 under 51 % and 0.38 under 21 % (`GAME.lowHealthOrange/Red`); a hit
  flashes over it. SH also changes music; we have none.
- Wrist panel: health row removed (boss bar, wave, score stay).
- Quest (from code): health set to 40 → bar slid 1 → 0.74 in ~1.5 s, then
  0.40, orange; cooldown 4 s → blue arc partly filled; stamina arc hidden.
  Frame 11.1 ms mean (p95 13.2) with the HUD vs 11.1 (p95 12.9) without.
  Picture `pictures/head-hud-quest.jpg` (the left controller rested against
  the headset, so the Menu button fills the middle; the "21 FPS" is the
  capture itself).
- For the owner: how it feels fixed to the view in a fight; size and spot
  of the bar and arcs; the red edge at low health. The test readout still
  floats below the middle of the view (hiding it is a separate job).
- Owner (2026-12-12): "make them see through". Every HUD part now draws at
  55 % of its opacity (`SEE_THROUGH`), and the glass frame, glow and arc
  tracks are fainter still. Quest picture:
  `pictures/head-hud-see-through-quest.jpg`.

### S10 follow-ups and S11 spell chip (2026-12-12, not committed yet)

- Owner: the health bar is level now (`BAR_TILT` 0.2 → 0).
- Owner: the mana arc sits further out of the middle (`ARC_R` 0.115 → 0.16 m; `ARC_HALF` 50° → 38° so it stays about the same length). The stamina arc mirrors it.
- **S11, owner:** an always-on spell chip on the right controller, like the left wrist panel: spell dot and name, a gold spell-level pill ("L10"), and a skull with the imps left. It replaces S7's 2-second pop-up label. It hides on the title, at game over and outside VR. `public/ui/spell-label.uikitml`, `src/ui/SpellDialSystem.ts`.
- Checked: tsc clean, 174 tests pass, the panel preview (`pictures/spell-chip-preview.png`), and the emulator in play (`pictures/spell-chip-emulator.png`: "Ice L10, 13", the same as the wrist's "13 left"). The chip hid at game over and came back on restart.
- Not checked yet: the Quest. In the emulator the controller's handle can cover part of the chip.
- **Owner: test readout.** The spell part (cooldown ring, "ICE L10 READY") is gone from the floating readout; it keeps the FPS counter, the 5-second average, p95 and worst. It is off by default and shows with `?debug=panel` (`DEBUG_PANEL` in `src/debug/DebugFlags.ts`, used in `src/core/PerfSystem.ts`). The `[perf]` console reports run either way. Checked on the Quest from code: 1 readout with `?debug=panel`, none on the plain address. `src/aim/CooldownRing.ts` is unused now.
- **Owner: debug panel switch in the menu.** The title and pause menus have a "Debug panel: Off/On" button next to Exit (`public/ui/title.uikitml`, `TitleSystem`). It calls `PerfSystem.setPanel()`, which remembers the choice on the device (`localStorage` `arena.debugPanel`); `?debug=panel` still turns it on. The readout shows only while you play with the switch on; with it off there is no canvas drawing. Picture: `pictures/title-debug-switch-preview.png`. Checked on the Quest from code: off at start → click → on and saved "1" → visible in play → click off → hidden in play, saved "0". Left off.
- **Owner: the menu didn't appear right away on entering VR.** Cause: Enter VR turned on after 4 frames, before the VR title panel was built; its fonts (MedievalSharp, Spectral) come from fonts.gstatic.com and the panel waits for them. Quest, cache off: Enter VR 8.2 s, in VR 9.1 s, menu 23.4 s (14 s of empty courtyard). Fix: `TitleSystem.built`; the start-up tick in `src/index.ts` waits for it (bar shows 95% "Writing the menu…", 30 s backstop). After: Enter VR 10.8 s with the menu built, menu 0.55 s after the session started. Possible next step: serve the two fonts from `public/` to shorten the wait (owner to decide). VR_BEST_PRACTICES 3.16.
- **Owner: after picking a new spell, the old one stayed lit on the dial.** Cause: the tiles had a CSS `.tile:hover`, and the dial closes under the ray when you click, so the hover never cleared; the code's own focus light then added a second lit tile. Fix: no `.tile:hover`; opening the dial darkens every tile and lights the current spell (`TILE_DARK`/`TILE_LIT` in `SpellDialSystem`). Checked on the Quest from code: pick Thunder → reopen → only Thunder lit (`pictures/spell-dial-one-highlight-quest.jpg`). On the way: a `/* */` note in the dial's style block stopped the dial loading at all; caught by the same test and moved to the header. VR_BEST_PRACTICES 3.17, 3.18.

### Whole-game review (2026-12-12, owner asked; not committed yet)

Four read-only reviewers (game loop and enemies; menus, input and HUDs; spells; effects and arena). I checked each top finding against the code before fixing it.

**Fixed:**
1. B, X and Y changed spells on the title, pause, game over and with the dial open (`AimSystem`: only while the aim is on and in VR).
2. Dying with the dial open re-armed the aim at game over (`SpellDialSystem.close`).
3. Leaving VR mid-game left the game running in 2D: now it pauses (`TitleSystem`; not for test URLs that skip the title).
4. Cooldowns ran during the pause menu, so Resume gave a free recast (`AimSystem.paused`, set by `TitleSystem`).
5. Restart and the title screen left the last spell running into the new game (`GameSystem.restart` calls `CastSystem.clearAll()` and the new `ShardSystem.clear()`).
6. Ice shards and spray ran on real time and kept hurting imps with the headset off (`ShardSystem` uses `frame.uDelta`).
7. From about wave 18 the 9th bruiser or stalker was invisible but still hit you (`PER_KIND` 8 → `IMPS.max`).
8. After going back to the title, the wrist stayed on "Get ready" (`GameHud` watches `waves`).
9. After a restart the head health bar slid up from empty and showed red (`HeadHudSystem` starts at the real health when it appears).
10. Quitting from the pause menu lost the best score and wave (`restart` saves them when the game isn't over).
11. Three arrays made every frame (`HealthBars`, `BossMarks`, `LeapMarks`).

**Run 1, bot on the Quest (12 min, extended bot with page-error traps):**
- 0 errors (system updates, window errors, promise rejections, `console.error`).
- All 7 fix checks passed: pause freezes cooldowns; pause/resume; restart clears spells and shards; best kept on quit (570 at quit, best 860); full health shown at once; title turns off waves and aim.
- 0 stuck enemies; every sound heard; 11.7 ms mean, p95 15 ms.
- Reached wave 3, not 4: wave 1 still carries the test boss (`firstWaveExtras`).
- The 1.9 s freeze again (worst 1,883 ms).

**Run 2 (20 min):** 0 errors; reached wave 4, then sat 8 min on the pause menu: the game paused itself (headset focus lost, S6 pause-on-blur, by design) and the bot never pressed Resume, so the "stuck" enemies were frozen, not stuck. The 1.9 s "freeze" came right after each bot death: the bot's own 1.8 s wait before restart, logged as one frame (VR_BEST_PRACTICES 8.32; fixed in `scripts/perf/play-bot-quest-test.mjs`). Not a game freeze.

**Run 3 (bot resumes self-pauses, fair frame clock): wave 4 cleared.** 0 errors (system updates, window, promises, console.error), 0 stuck, 0 self-pauses, every kind killed (75 imps, 4 stalkers, 6 bruisers, 4 bosses), every sound heard, 11.6 ms mean, p95 15.1 ms. Worst frame 699 ms, about 1 s after the first ice cast: ice is not in the start-up shader warm-up (`WARMED` in `CastSystem`), so its V2 shaders compile on the first cast. Next fix, needs its own Quest measurement.

**Open, owner to decide (from the review):**
- Wave 1 still includes the test boss, bruiser and stalker (`firstWaveExtras`): remove?
- A small hit's 0.45 s safe window also blocks a following boss slam/charge/bolt: let the bigger hit through?
- Ice shards and glitter particles never show (soft fade with no depth texture, like the other spells already handle): turn them on (changes the ice look, costs frame time)?
- Thunder hits imps at its end point 1.6–2.2× (thunderclap and last sky strike skip the "already hit" mask): intended?
- A third spell inside 2 s cuts off the oldest with no fade (`MAX_CONCURRENT = 2`).
- Ground marks and the aim arrow sit at floor height, so they are hidden under the 0.3 m platform.
- Perf leads to measure: 23 particle systems drawn every frame even when empty; ground marks never culled.

### First-cast stalls (2026-12-12, owner: fix the stall after the first ice cast)

Measured on the Quest: a fresh VR session, one cast at an imp within 9 m, `renderer.info.programs` before and after, and every frame over 30 ms.
- **Before:** the first ice cast (L7) built 2 programs (the V2 depth prepass and ice's particles), a 40–48 ms frame; the first shard shot (L2) built the trail program, a **127 ms** frame; the first hit on you built the hurt flash program about 1 s later.
- **Fix:** ice joins the start-up warm-up with its V2 upgrade applied before compiling (`CastSystem` `WARMED`, `AbilityManager.warm(element, before)`); the shard trail and spray are drawn at zero strength for 3 frames after `sessionstart` (`ShardSystem.warmInXR`); the hurt flash too (`HurtFlash.warm`).
- **After:** no new programs and no frame over 30 ms on the first cast of ice L2, L4, L7 (line and wall), thunder, beam, meteor, snare and glacier.
- The 0.7 s frame from bot run 3 did not repeat in any of these tests; the ice and shard compiles were the real, repeatable part. VR_BEST_PRACTICES 1.12 (extended).

**Run 4 (after commit af19903's fixes):** the page was reloaded about 9 min in (wave 3): at 21:31:58 Android killed the browser's page process ("isolated not needed", no crash or low-memory-killer line), and the page reloaded 10 s later. Cause unknown. Runs 1–3 played 12–20 min without it. **Run 5** logged memory each minute to look for a leak; the owner stopped it after 34 s (heap 167 MB, 122 geometries, 22 textures, 141 programs). Open: rerun with the memory log to see if the page reload repeats.

### One ice colour (2026-12-12, owner: "make them all 1 color, the glacier color works best")

- **Change:** the ice spell's crystals (pillars, line and wall, and the shard trails, which use `colorRim`) take the Glacial Crown's palette: deep `#0e4a66` (crown glass), body `#57f0ff` (crown cyan edge), rim `#8f9bff` (crown violet edge), core `#a8f4ff` (crown core). `src/config/settings.js`, `ice` block; the old values are in the comment there. A brighter deep blue (`#0a5f99`) with a white rim was tried and looked paler, further from the crown.
- **Picture (Quest):** `pictures/ice-glacier-one-colour-quest.png`: crown on the left, pillars on the right. Same blue-cyan family now, but the pillars keep their frosty, speckled surface (the material's veins and cracks), while the crown is clear glass with white tips. Colour alone can't make them look identical.
- **Cost (Quest, same session, wave 1 with 12-13 imps, three L10 casts each, 1077 frames):**

  | | mean | p95 | worst | frames over 13.9 ms |
  |---|---|---|---|---|
  | ice L10, old colours | 11.9 | 14.8 | 24.7 | 131 |
  | ice L10, crown colours | 12.1 | 15.6 | 22.7 | 167 |
  | glacier L10 (unchanged, for noise) | 11.4 / 11.7 | 14.3 / 15.2 | 21.8 / 99.4 | 62 / 94 |

  The same within noise (the unchanged crown moved as much between runs). Colours are only shader values: same program, same work. The one 99 ms crown frame happened once and was not repeated. `scripts/quest-measure.mjs` refused to run (headset resting tilted 15 degrees up), so these are in-game timings, not the benchmark.
- Not committed (owner).

### Ice and Glacier as one branch (2026-12-13, owner)

Owner: "glacier would be level 10 for ice and 9 is the current level 10 ice and work back ways, also level 5 is still the ice blast."
- **Ladder, first version (replaced below):** 0-3 shards, 4 frost spray, 5 first pillar (unchanged), 6 the wave (old 7), 7 + shockwave (old 8), 8 denser (old 9), 9 full ice (old 10, exactly `settings.ice`), **10 the Glacial Crown** (glacier's top level: its circle aim, range, cooldown and look). Old 6 ("a few pillars") was cut to make room. `src/config/levels.js` (`{ cast: 'glacier' }` on row 10, `borrowedSpell()`), `src/aim/AimSystem.ts` (a `cast` getter: range, circle, cooldown and the cast use the borrowed spell; the level, cooldown slot and chip stay ice's).
- The wrist-twist wall starts at ice 6 now (the wave; was 7): `src/config/iceWall.js` `acrossFrom: 6`.
- **Owner, same day: "the ice pillars should still create a wall when hand turn sideways for level 6, 7, 8, 9 and 10 should be the glacier at different levels".** Ladder now: 0-3 shards, 4 spray, 5 first pillar, 6 the wave (old 7), 7 + shockwave (old 8), 8 full ice (old 10, exactly `settings.ice`), **9 the crown at glacier level 9, 10 the crown at glacier level 10**. Old 6 ("a few pillars") and old 9 ("denser and brighter", nearly the same as full ice) were cut. The wrist-turn wall works on 6, 7 and 8 (`acrossFrom: 6`; the crown levels never lay a wall). Row 9 is `{ cast: 'glacier', castLevel: 9 }`.
- The Glacier tile is still on the dial (nothing removed). Open for the owner: keep it, or drop it now that ice 10 is the crown.
- Checked: tsc clean, 174 tests pass (levels tests updated: 9 is full ice, 10 borrows glacier, shockwave from 7). Desktop preview loads with no errors.
- **Not yet checked on the Quest:** the Quest page stopped at "Loading 50%" (World.create never finished) on every load this morning, also on a fresh navigation. All 136 files had arrived by 7 s, the internet and the VR check work, and the desktop preview loads the same code fine, so it looks like the Quest browser's state (last night's run 4 ended with Android killing its page process). Restarting the Quest browser would also close the arena worktree's :8082 tab, so it was left for the owner.
- Not committed.
- **Checked on the Quest (2026-12-13):** ice 9 and 10 cast the crown with the circle aim (`pictures/ice-9-10-crowns-quest.png`); ice 6, 7 and 8 with the wrist turned lay the pillars across as a wall (`across: true`; `pictures/ice-6-wall-quest.png`, `ice-8-wall-quest.png`).
- The "Loading 50%" stall was not the code: the Quest browser was in the background (Obsidian in front), so the page drew no frames (0 `requestAnimationFrame` calls in 2 s) and IWSDK's `World.create` never finished. `adb shell am start -n com.oculus.browser/.BrowserActivity` brought it back (144 frames in 2 s) and it loaded at once. VR_BEST_PRACTICES 8.33.

### Ice stacking test (2026-12-13, owner: "remove the cooldown for ice and test how much ice can be cast repeatedly before lowering fps")

- **Test switch:** `?debug=nocool` (`DEBUG_NO_COOLDOWN` in `src/debug/DebugFlags.ts`): no cooldowns, and up to 10 spells on screen instead of 2 (`AbilityManager.maxConcurrent`, normally `MAX_CONCURRENT = 2`). Used with `?debug=panel` so the FPS readout shows.
- **Stacking (Quest, one cast a second, wave 1, imps walking; mean frame ms, 13.9 = 72 fps):**

  | ice level | 0 on screen | 1 | 2 | 3 | 4 | 5 |
  |---|---|---|---|---|---|---|
  | 10 (crown) | 11.5 | 12.5 | 16.9 | 23.2 | 28.7 | 33.5 |
  | 9 (crown) | 11.4 | 12.1 | 15.5 | 16.8 | 17.3 | 20.3 (6 on screen: 21.6) |
  | 8 (full ice) | 11.5 | 16.6 | 21.1 | 25.6 | 29.4 | 32.1 |
  | 7 | 11.1 | 13.6 | 20.1 | 25.0 | 27.9 | 32.9 |
  | 6 | 11.1 | 12.1 | 15.6 | 19.4 | 22.5 | 24.9 |

  One at a time holds 72 fps at 6, 9 and 10 (7 is on the edge); two at once is 15.5-21 ms (48-64 fps) at every level. Level 8 misses even alone.
- **One cast, second by second:** L6 and L10 cost about 1 ms while up and are back to 11.1 ms at 7-8 s, while the floor frost is still there: **the lingering frost costs nothing**. L8 costs ~20 ms while up and **43 ms (23 fps) for two seconds at 6-7 s, when its 140+ pillars shatter**: a real spike to fix.
- **Today's wait between casts** (cooldown starts after the floor frost has gone): L0-3 1.9-3.0 s, L4 4.6 s, L5 8.9 s, L6 13.2 s, L7 13.9 s, L8 14.7 s; the spell itself is gone after 1.6-2.5 s (L0-3), 1.1 s (L4), 4.8 s (L5), ~6 s (L6-8).
- Proposal sent to the owner (shorter cooldowns, counted from when the spell has gone, not the frost). Not changed yet.

### Shorter ice cooldowns, tested (2026-12-13, owner: "shorten them and test it out to what is fair and balanced")

- **Change:** an ice cooldown now counts from when the spell itself has gone, not its floor frost (`IceAbility.visibleDuration`: pillars; `ShardSystem.fire`: the shard's flight; `ShardSystem.spray`: the last puff). Cooldowns: L0-1 0.5 s, L2 0.6, L3 0.7, L4 0.9, L5-8 1 s (`levels.js`, `settings.ice.cooldown` 5 -> 1). Real waits now: L0-3 0.8-1.0 s (was 1.9-3.0), L4 2 s (4.6), L5 5.7 s (8.9), L6-8 6.4 s (13-15). Crowns (L9-10) unchanged: 7.8-8.2 s.
- **Test 1, wave 1 with god mode (40 s a level):** smooth at every level (mean 11.1-11.9 ms), but unfair: imps crowd your feet, closer than pillars (2.5 m) or crowns (10 m) can be aimed.
- **Test 2, a fixed field (`?waves=0`, 12 standing imps with 100 health, 6 at 5-8.5 m and 6 at 12.5-15 m, each back 1 s after dying; cast as soon as ready at the nearest legal imp, the farthest for crowns; 40 s a level):**

  | ice level | wait s | casts | hits | kills | damage/s | mean ms | % frames over 13.9 |
  |---|---|---|---|---|---|---|---|
  | 0 | 0.8 | 51 | 48 | 13 | 40 | 11.1 | 2 |
  | 1 | 0.8 | 50 | 50 | 16 | 42 | 11.1 | 2 |
  | 2 | 0.9 | 44 | 64 | 20 | 54 | 11.2 | 2 |
  | 3 | 1.0 | 38 | 58 | 18 | 50 | 11.7 | 9 |
  | 4 | 2.0 | 20 | 0 | 0 | 0 (test can't aim it) | 11.4 | 6 |
  | 5 | 5.7 | 8 | 9 | 4 | 12 | 11.5 | 7 |
  | 6 | 6.6 | 6 | 10 | 3 | 13 | 13.7 | 45 |
  | 7 | 6.4 | 7 | 17 | 5 | 25 | 19.1 | 92 |
  | 8 | 6.5 | 6 | 15 | 15 | 38 | 20.0 | 81 |
  | 9 | 7.8 | 5 | 0 | 0 | 0 (test can't aim it) | 12.9 | 29 |
  | 10 | 8.2 | 5 | 0 | 0 | 0 (test can't aim it) | 13.1 | 35 |

  The spray (L4) follows the resting controller, and the crown hits only imps on its ring, not in its middle, so the test missed with both: those rows say nothing about their damage.
- **What it shows:** shards (0-3) are smooth and strong (40-54 damage/s). Pillar levels 5 and 6 are weak (12-13 damage/s: about one imp per cast every 6 s), and 7-8 drop the frame rate whenever used regularly (19-20 ms, 81-92% of frames slow), which is the pillars' own cost (one L8 cast alone is ~20 ms, 43 ms while it shatters). Balance between levels can't be fixed by cooldowns alone without that cost coming down.
- Not committed. Owner decisions asked: see the report of 2026-12-13.

### Level 4 is a spray of ice shards (2026-12-13, owner: "for 4 I want the spray to be ice shards")

- Level 4 fires **five shards fanned out over 0.5 rad (14° each side)**, each shattering into spikes where it lands: `{ form: 'shard', range: 10, cooldown: 0.9, shard: { count: 5, fan: 0.5, speed: 34, shatter: true, size: 0.9, damage: 40, splash: 0.8, slow: 2.0 } }`. New `fan` option in `ShardSystem.fire`; up to 12 shards and 48 spikes at once (were 6 and 24). The old frost-cone spray code stays in `ShardSystem` (unused now).
- Quest: one cast puts 5 shards in the air at -14°, -7°, 0°, 7°, 14°. Fixed field, 40 s: **L3 55 damage/s, L4 70 damage/s** (87 hits, 27 kills), both smooth (11.7 / 11.1 ms mean). Wait between casts 1.2 s.
- tsc clean, 174 tests pass (the level test now expects 5 shards at level 4). Not committed.

### Review of today's changes (2026-12-13, owner: "review for any bugs or issues")

Fixed:
- `AimSystem.cast` made a new object each call, several times a frame (a per-frame allocation): `borrowedSpell` now fills a reused object.
- The level-4 fan makes 30 spikes a cast, and the last cast's are often still up at the next (1.2 s wait, 1.5 s spikes): with 48 slots the later shards landed without spikes. `MAX_SPIKES` 72.

Open (not bugs in the code, decisions or known costs):
- Ice 9-10 and the Glacier tile keep separate cooldowns, so you can cast a crown from each back to back (two crowns, ~17 ms).
- Levels 7-8 are heavy (19-20 ms when used often); level 8's shatter is 43 ms for 2 s.
- The old frost-cone spray code is unused now.
- `?debug=nocool` turns off every spell's cooldown, not only ice's (a test switch).
- Uncommitted change from outside this session: every spell now starts at its lowest level (`AimSystem.level`, `SpellDialSystem`), so a new game starts with ice 0 (one shard).
- tsc clean, 174 tests pass.

### Frost slows, pillars and crowns freeze, by enemy kind (2026-12-13, owner)

Owner: "as long as the glacier or frost is active and the enemies are on it they should be frozen or moving slow", then "the ice pillars and the crowns, the enemies should be frozen by it; enemies have different levels of weakness to the ice freezing them".
- **Frost on the floor slows** (`src/imps/frostField.js`): every frost patch any spell lays is recorded (CastSystem wraps its decal `spawn`, 256 fixed slots, 80% of the radius, 90% of the life); each frame ImpSystem keeps every enemy standing on one slowed (the usual × 0.45 speed), and for 0.3 s after it steps off. Cleared with the spells on restart.
- **Ice pillars and crowns freeze** (`ImpPool.freeze`, set in `hurtImp` from the hit's `freeze`): a frozen enemy doesn't walk, swing, wind up or leap, isn't pushed by others, stays inside the ice it was caught in (`impWalk`, no `pushOut` while frozen), and turns pale ice blue. Shards and the other spells don't freeze.
- **Freeze time** = the level's `freezeTime` × the kind's `iceWeak` (`enemyKinds.js`): stalker 1.5, imp 1, bruiser 0.5, boss 0.2. `freezeTime`: ice 5 1.0 s, 6 1.3, 7 1.6, 8 2.0; glacier 0-10 0.4 to 2.5 s (ice 9 = 2.2, ice 10 = 2.5).
- **Quest:** ice 7 wall over one of each kind: imp 1.6 s, stalker 2.4, bruiser 0.8, boss 0.3; the frozen imp moved 0 m (it moved 0.88 m before the wall push-out fix); all four were slowed on the frost afterwards. Crown (ice 10) on its ring: imp 2.5 s, stalker 3.75, bruiser 1.25, boss 0.5.
- tsc clean, 179 tests pass (5 new: frost slowing, freeze by kind, no swing while frozen). Not committed.

### Ice 10× (2026-12-13, owner)

Freeze then shatter, the ice shell and thaw ring, sounds and buzz, each enemy's ice personality, and level 7-8 cost (cached frost now the default). Ice shards got their own cooldown so shattering is possible. Full log, measurements and the bug review: `Ice10x.md`. Not committed.
