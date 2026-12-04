# Frost experiments (2026-12-03)

## Summary (plain language)

- **Result: stopped early, before changing any frost code.** A measurement
  with the frost completely hidden showed that removing *all* of the frost
  still leaves one spell at about **19 ms per frame**, about 5 ms over the
  13.9 ms target. The frost only costs about **1.7 ms** today, so no frost
  change can reach the target. This is the goal's early-stop clause.
- **Best result:** unchanged from the mist work: one spell about 19–21 ms,
  two overlapping spells about 30 ms (same code measured several times; see
  the noise note).
- **What worked:** the cached-frost mode (`work=cache`, built 2026-10-02)
  already made the frost cheap. Its per-pixel work is now one texture read plus
  a little lighting and sparkle math.
- **What didn't:** nothing was tried and undone. No frost change was made.
- **Also learned:** the same code can measure up to ~2 ms apart between runs
  (19.3 / 21.2 / 21.4 ms), more than the 1.5 ms the tool allowed for. The
  tool's noise threshold is now 2.5 ms.
- **What to try next:** find what makes up the remaining ~19 ms. It is not the
  mist (free since mist experiment 2) and not the frost (~1.7 ms). Idle, with
  no spell, the headset runs at about 11.1 ms (90 Hz), so a spell adds about
  8 ms from the other parts: the ice crystals (the largest objects, with a
  transparent ice material), the moving lights, the shards, glitter, bursts
  and shockwaves. The next step is the same hide-one-thing diagnostic for each
  (`--hide-frost` shows how), starting with the crystals and the lights.

## Measuring setup changes (before any experiment)

- **Pinned cached frost.** Every earlier score used `work=cache` only because
  the Quest tab's address happened to contain it. `quest-measure` now always
  passes `--param work=cache`, so runs stay comparable.
- **New diagnostic `--hide-frost`.** Frost patches are still created but not
  drawn. These runs are logged as their own kind (`v2/stationary/diag-no-frost`)
  and never count as a best.

## Measurements

All V2, headset unworn, cached frost, commit `5faec8e` (no frost code changes).

| Run | One spell mean / p95 / worst ms | Two spells mean / p95 / worst ms |
| --- | --- | --- |
| Frost shown, run 1 | 19.3 / 25.7 / 33.2 | 29.7 / 39.4 / 53.8 |
| Frost shown, run 2 | 21.4 / 29.3 / 38.5 | 31.2 / 40.7 / 51.1 |
| (mist exp 2, same code) | 21.2 / 28.7 / 40.1 | 30.0 / 37.8 / 44.9 |
| **Frost hidden**, run 1 | 17.9 / 24.0 / 31.9 | 26.9 / 35.1 / 42.3 |
| **Frost hidden**, run 2 | 19.9 / 27.0 / 33.7 | 28.6 / 37.1 / 44.4 |

- Frost shown averages ~20.6 ms; frost hidden averages ~18.9 ms. **Frost cost
  is about 1.7 ms** for one spell, about 2.9 ms for two.
- **Proof the target can't be reached through frost:** with zero frost, one
  spell is 17.9–19.9 ms, which is 4.0–6.0 ms above 13.9 ms.
- Reports: `devlog/measurements/quest-v2-2026-12-03T13-54-30-228Z.json`,
  `…13-55-48-708Z.json` (hidden), plus the two repeats logged right after them
  in `devlog/measurements/log.jsonl`.
