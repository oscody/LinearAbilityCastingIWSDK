# Open issues sweep (2026-12-19)

Owner: "run in a loop and fix the remaining issues and test them out, you make the decision and document it ... I mean all remaining issues" (the whole `devlog/`).

I read every plan for lines marked open, not checked, not done or to do. Each one is in a table below: fixed, checked, left for a person, or not an issue.

The dash, dodge and hint fixes from the same day are in `Phase_19_Dash/Plan.md`.

## Fixed

| Issue | Where it was noted | Decision | Check |
| --- | --- | --- | --- |
| Wave 1 was led by a stalker and a bruiser (a test mix from 2026-12-09) | Roadmap, Phase 12 | `firstWaveExtras` emptied. Wave 1 is imps only; bruisers from wave 2, stalkers from wave 3, boss every third wave (the mix was already in the code). | Quest: a real wave 1 held imps only |
| The boss had a test health value (5, a fifth of the real 25), and 25 "seems too slow to kill" | Roadmap, Phase 12, `enemyKinds.js` | Health 15. | A bot that never misses and shoots only the boss (wave 3, level 1 ice): 23 s at 25, 14 s at 15, 5.5 s at 5. A person misses and has the rest of the wave, so 15 is roughly 30 to 40 s. The play bot got through the boss wave. |
| Standing on a ruin platform was a safe spot: imps and bruisers never hit you | Phase 15 ("check that standing on one feels fair") | Enemies reach 1.7 m further at a player standing more than 0.4 m above the floor (`GAME.highGround`, `reachAt`). Applies to pillar tops too. | Browser, 20 s, 8 enemies: imps 0 hits before, 31 after (31 on the floor); bruisers 0 before, 27 after. Nobody got stuck: all eight stood at the edge. |
| Crown ice (levels 9 and 10) did not light crystals or wake runes | Phase 18 ("Not checked") | The crown reports its ring as it opens (`impField.ring`); crystals it reaches light, runes inside wake (`arenaExtras.iceRing`). | Quest: a level 9 crown on a crystal lit it and woke the rune beside it |

## Checked on the Quest, no change needed

| Item | Where it was noted | Result |
| --- | --- | --- |
| Review fixes not checked on the Quest | Phase 18 | Frost rune: frozen 2.9 s, slowed 4.9 s (slow outlasts the freeze). Restart: every crystal grown, every rune asleep. Shard into a crystal and into a rune worked (in `Phase_19_Dash/Plan.md`). |
| A real crystal-to-rune chain was not played through | Phase 18 | One shard at a crystal: blast, and the rune beside it woke |
| Fires relight after a claim | Phase 14 ("Not yet seen on the Quest") | open, ready, spent, then sealed with the fires burning 3.5 s after the claim |
| Puzzle 2 on the Quest | Phase 14 | At level 5 four frozen fires left the altar empty; taking the core at the altar set it in and the altar opened with both puzzles counted |
| Tutorial not tried on the Quest | Roadmap, Phase 17 | All cards shown (in `Phase_19_Dash/Plan.md`) |
| Frame time | Phase 18 | Real wave 1: 11.32 ms mean, worst 23.2 ms. A level 9 crown: 11.9 ms mean, worst 26.4 ms. |

Desktop after all changes: 313 unit tests, `tsc`, desktop play test 75/75, `coach-check` and `coach-live` pass.

## Needs a person wearing the headset

I can't judge these from a script.

- **Feel and comfort:** the dash at 14 m/s and its vignette, a real click of the left stick, enemies hitting you on a platform (do they look like they reach?).
- **Looks:** damage number sizes and colours in a fight, sleeping runes and crystals from standing height, the red number with a level head, the hand glow after a claim and with Deep Frost.
- **Sound and buzz:** the fire loops' loudness, hover ticks and press buzzes on the menus, the charge buzz.
- **Left-hand casting** while carrying the ice core, and the jump onto the ice steps of a tall pillar.
- **Deep Frost by hand:** the script set the core in and claimed without the crush gesture, which is what starts Deep Frost, so it did not start in the Quest run. The browser test of the full gesture passed on 2026-12-14.

## Left alone, and why

| Item | Why |
| --- | --- |
| Crystals' and runes' own sounds (they borrow other sounds) | New sounds need ears to judge; the borrowed ones work |
| Glacier tile still on the spell dial | The owner's choice (Phase 13); only ice is playable now |
| The page was killed once after 9 minutes on the Quest (Phase 13, run 4) | Never repeated in runs 1 to 3 or since; no cause to act on without a long soak run |
| Snare plus thunder at 19 ms; old ice level 10 at 28 ms | Only ice is in the game now, and level 10 is the crown (11.9 ms above) |
| Tuning numbers for crystals and runes ("a first guess") | They play fine in the bot runs; changing them needs the owner's feel |
| Browser spell dial | Nothing to pick until a second spell opens |
| Merge to master, pushing | Ask-first rules |

## Not issues: features never asked for

Glowing controller buttons, dash ideas 3 to 10, the settings panel, music, enemy-behind arrows, level 9 "pillars shatter into shards", level-up moments at levels 4 and 5, two players, and the unticked boxes in `Pillowfort/GooglePillowfort.md`. They stay on the roadmap.
