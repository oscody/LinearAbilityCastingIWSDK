---
name: quest-measure
description: Measure ice VFX frame time on the physical Quest 3 (close view, turning, two overlapping spells) and report mean/p95/worst against the 72 FPS budget. Use after every mist/frost/particle/shader performance change, when asked to benchmark or re-measure on the Quest, or as the check inside a /goal performance loop.
---

# quest-measure

One command does the whole headset measurement and prints the numbers. The
`/goal` evaluator cannot run commands or read files, so **the printed result
table must be copied into your reply verbatim** every time.

## Run

```bash
source ~/.nvm/nvm.sh >/dev/null 2>&1; nvm use 22 >/dev/null
command node scripts/quest-measure.mjs --label "<what changed since the last run>"
```

`command node` skips the shell's lazy nvm `node` function. Takes about 90 s.

Flags:
- `--label "..."` (required): one line describing this experiment, e.g.
  `"mist: half-res offscreen target"` or `"baseline before mist work"`.
- `--baseline`: measure the untouched original effects instead of V2.
- `--worn`: only when a person is actually wearing the headset. Default is a
  stationary diagnostic run, which turns the proximity sensor off so the
  headset keeps drawing frames unworn.

When completely done measuring for the session:
`command node scripts/quest-measure.mjs --restore` (proximity sensor back on,
port forwards removed).

## What it does

1. Preflight: picks the Quest (USB first), wakes it, forwards `:8081` (app) and
   `:9223` (DevTools), finds the tab actually running `CastSystem` (other apps can
   share :8081), clicks through the self-signed certificate warning, brings the
   tab to the front, enters VR, and proves the headset is drawing XR frames.
2. Runs `scripts/quest-v2-validation.mjs`: one warmup cast, then three ~20 s
   windows: CLOSE_VIEW (a spell every 6 s), TURNING, TWO_OVERLAPPING_CASTS (a
   second spell 2 s after each first).
3. Saves the full report in `devlog/measurements/`, appends a summary line to
   `devlog/measurements/log.jsonl` (label, commit, `+dirty` if `src/` has
   uncommitted changes), and prints a table plus the change versus the previous
   best run of the same kind.

## Reading the result

- The target is **13.9 ms mean** frame interval (72 FPS). `PASS`/`FAIL` is on the mean.
- Compare a change only against runs of the same kind (`v2/stationary` vs
  `v2/stationary`); the script already does this.
- Noise: identical code measured 25.7 / 25.9 ms in one pair of runs but
  19.3 / 21.2 / 21.4 ms in another, so a change needs to beat the best by more
  than 2.5 ms to count. Smaller changes are tagged `(within noise)`: rerun at
  least once before keeping or reverting. Only `NEW BEST` counts as a win.
- `--hide <parts>` is a diagnostic: the listed parts still spawn and move but
  are not drawn, which measures their draw cost. Parts: `frost`, `shockwaves`,
  `crystals`, `lights`, `shards`, `glitter`, `bursts`, and `emit-mist`,
  `emit-shards`, `emit-glitter` (no particles created at all). Comma-separated.
  Hiding one part at a time misleads when the cost is spread out; to find a
  part's own cost, hide everything **except** that part.
  Logged as their own kind (`.../diag-no-<parts>`); never counts as a best.
  `--hide-frost` still works as an alias for `--hide frost`.
  Every run pins `work=cache` (cached frost), as all logged runs used.
- The headset currently renders at 90 Hz (preflight saw ~91 XR frames/s), so
  13.9 ms is the 72 FPS floor, not the display's 11.1 ms frame.
- `overlap actually observed: false` means the overlap row is invalid.
- TURNING is only meaningful with `--worn` and a person turning; unworn it is a
  second close-view sample.
- CPU frame mean is a few ms; the rest of the interval is GPU (fill-rate) time.
- These numbers are **not visual approval**. A change that passes can still make
  the mist look worse; a wearer has to sign off on looks.

## When preflight fails

It exits with code 2 and prints `PREFLIGHT FAILED` plus a `FIX:` line. Do not
retry blindly: Guardian prompts, a sleeping or covered display, and a closed
browser need a person. Report the FIX line to the user and stop.

## Rules for performance experiments

- One change per run. Label it precisely.
- Never reduce mist particle count, size or lifetime, and never edit
  `src/config/settings.js` or the original (non-`v2`) effect files.
- `npx tsc --noEmit` and `command node --test tests/*.test.mjs` must pass before measuring.
- Keep a change only if it beats the previous best beyond noise; otherwise
  revert it and say so with the numbers.

## Headset tilt (unworn runs)

The result line prints `head pitch` and height. An unworn headset resting
tilted sees less of the floor and measures faster. Runs tilted more than 8 deg
are excluded from best scores automatically, with a warning. Rest the headset
level, facing forward, before measuring.
The preflight now reads the tilt in VR and stops before the run if it is over
the limit, saying which way to tip it. Don't check tilt yourself out of VR:
the page's camera is then the desktop default, not the headset.

The Phase 3 automatic test spell is off by default since Phase 4. Open the
page with `?debug=cycle` only for scripts that drive that cycle.
