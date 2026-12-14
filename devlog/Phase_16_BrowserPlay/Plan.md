# Phase 16: Play without a headset (desktop and phone)

On branch `Phase_15_MapPolish` (owner, 2026-12-14: "do it on this map, I
reviewed it").

**Goal (owner):** play the game on a desktop and a phone, as
felixtrz/chinese-garden and felixtrz/lantern_ring can. Ideas only from
those two; no code copied.

## Owner's choices

- **Desktop:** hold the mouse button to aim and charge where you look, let
  go to cast (the trigger in VR). Click once to lock the mouse for looking.
- **Phone:** a joystick under the left thumb, swipe to look, a big Cast
  button (hold, release), and small buttons.
- **Menus:** the same 3D panels as in VR, in front of the camera, clicked or
  tapped. Health bar and wave panel on screen.

## How to play it

On the start screen: **"or play in the browser"**. On a computer or phone
with no VR, it is the main button: **"Play in the browser"**.

| | Desktop | Phone |
|---|---|---|
| Look | Click to lock the mouse, then move it | Swipe on the right side |
| Walk | W A S D or arrows | Joystick: touch the left side |
| Jump | Space | Jump |
| Cast | Hold left button, let go | Hold Cast, let go |
| Spell level | E up, Q down | + and − |
| Claim at the altar | Hold F at the crystal | Hold Claim (shows near the crystal) |
| Pause | Esc | ☰ |

"How to play" in the menu shows the list for the device you're on. "Leave
game" goes back to the start screen. Entering VR ends browser play.

## How it works

- `iwsdk.config.json`: `locomotion.browserControls` turns on IWSDK's own
  browser walking (keys and a standard gamepad), walls and floors as in VR.
- `src/browser/browserPlay.ts`: shared state (active, touch, trigger, claim,
  level step), plus `playingHere()` and `inBrowserGame()`. The systems that
  used to ask "are we in VR?" now ask `playingHere()`: AimSystem,
  GameSystem (waves), HeadHudSystem, GameHud, TitleSystem, AltarSystem.
- `src/browser/BrowserPlaySystem.ts`: start and stop, mouse lock and look
  (yaw and pitch on the camera), keys, the centre dot and "Click to look
  around" hint. Walking is off in menus and behind the start screen.
- `src/browser/touchControls.ts`: the phone layer. The joystick feeds IWSDK
  as a pretend standard gamepad (`navigator.getGamepads` patched), so
  walking is IWSDK's own.
- AimSystem: in the browser, the aim ray is the middle of the screen, and
  thrown forms leave from a pretend right hand (0.22 m right, 0.3 m down).
- GameHud: the wave panel sits on the left wrist in VR and in the lower left
  of the view in the browser.
- The title and game-over menus follow the camera in the browser. The title
  menu snaps into place for 30 frames when browser play starts: it used to
  glide in from the start screen's drifting view for over 3 s, moving under
  the mouse (lesson 3.10).

Not done: the spell dial (B in VR) has no browser button yet. Only ice can
be picked today, so nothing is lost; add one when a second spell opens.

## Checks

- `npx tsc --noEmit`: clean. `node --test tests/*.test.mjs`: 210 pass. Two
  failures from Phase 15 rounds 4 and 8 were fixed on the way (bare
  numbers in `floor.ts` and `platform.ts` that belong in `layout.ts`).
- `scripts/browser-play-check.mjs` (Playwright, headless with the GPU on,
  against the dev server). Pictures in `shots/`.
  - Desktop: start → 3D menu Play click → mouse locked → look turned 0.29
    rad → W walked 5.8 m the way you look → held mouse armed the aim →
    release cast the ice line → waves and a boss came → E raised the level.
  - Phone (844 x 390, touch): tap Play on the 3D menu → touch controls on →
    stick walked 7 m → swipe turned 0.4 rad → Cast held aimed and cast.
  - Pause, How to play (desktop list), Leave game (start screen back) and
    starting again all worked.
- Game over (desktop, health set to 0): the mouse is let go, the
  game-over panel shows in front of you (`shots/desk-6-game-over.png`);
  "Play again" restarts at full health and one click locks the mouse
  again; "Title screen" goes back to the title menu.
- VR in the emulator: enter VR, Play, spawn view unchanged.
- Quest, in VR after the change: fight frame 14.44 / 14.56 ms, the same as
  before (map/no-enemies).

Lesson from testing: Playwright's default headless browser drew 2.5 fps
here and lost held clicks on the 3D menu; with the GPU on it ran at 60 fps
and everything worked (lesson 8.38).

## For the owner to try

- Desktop: open `https://localhost:8081/` in Chrome, "or play in the
  browser".
- Phone: on the same Wi-Fi, open `https://192.168.4.61:8081/`, turn the phone
  sideways, "Play in the browser". It's a self-signed certificate, so the
  phone will warn first.
- Things I couldn't judge without hands on it: mouse and swipe look speed,
  button sizes on a real phone, and whether the cooldown arc (right of the
  centre) is too big on a flat screen.

## Full desktop test (2026-12-14)

`scripts/browser-play-desktop-full.mjs`: 55 checks, all passing on two runs
in a row. It covers: start screen (keys don't walk behind it), title menu,
How to play, Debug panel, Play (the click doesn't cast), mouse lock and its
hint and dot, look and the up/down limits, Esc pause (keys don't walk),
Resume and re-lock, W/D/arrows, standing and running jumps, a wall and the
open east gate, E/Q levels down to 0 (the shard), hold to aim, release to
cast, a press during the cooldown refused, a hit and the hurt flash, the FPS
readout, imps walking in and hitting, the altar (ready, near, hold F claims,
not near when away), game over (mouse let go, panel, no walking, Play
again, Title screen), Leave game and starting again, entering and leaving
VR from browser play, a smaller window, and no page errors.

Bugs it found, all fixed:

1. **Jumping from standing still never worked, in VR too.** IWSDK 0.5.3's
   locomotion engine sleeps when you stand still on static ground; `jump()`
   sets the upward speed but leaves the engine's "resting on static ground"
   flag and its last-input time, so the next engine step goes back to sleep
   before you leave the ground. Running jumps worked (walking keeps it
   awake). On the Quest in VR, a raw jump after standing still: 0.35 m ->
   0.35 m. With the fix: 0.37 m -> 1.72 m -> 0.35 m. Fix:
   `src/core/StandingJumpFix.ts` sends a zero slide just before each jump
   (it wakes the engine), without touching the package.
2. **A menu opened while looking up or down was out of view**, and you can't
   look round in menus. The view now levels out in menus.
3. **The debug FPS readout sat 2 m away in the browser** (it hung off the
   headset's head, which doesn't follow the browser camera). It follows the
   camera in the browser now.

Test-only lessons: the emulator can't check a jump with screenshots (each
command takes about 1 s, longer than the jump), so jumps were checked by
recording the player's height inside the page.
