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

| Pass | What | Check |
| --- | --- | --- |
| S0 | Measure the load on the Quest: what you see and for how long, step by step | timings logged |
| S1 | **Loading screen** (the page): title, a progress bar moved by real loading steps, then an "Enter VR" button and the controls when ready | Quest: shows from the first paint, bar moves, button enters VR; no error |
| S2 | **Title screen in VR** (replaces the IWSDK sample panel): title, story line, Play, How to play, Exit to Browser. Waves wait for Play; spells are off while it is up | Quest picture; Play starts wave 1; trigger on Play casts nothing |
| S3 | Game over gets "Title screen" as well as "Play again" | Quest: back to title, then play again |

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
