# Phase 21: what "four elements, two hands" depends on

Written 2026-12-19, **before any test was run**. The idea under test is section 17 of
`devlog/Phase_20_MagicRules/Design.md`. Each line below has a test, a number that passes it and a
result that kills it. Nothing here may be edited after its test has run, except to add the result.

Riskiest first. "Riskiest" means: most likely to be false, and the idea does not survive if it is.

| # | The idea assumes | Test | Passes if | Killed if | Who can run it |
| --- | --- | --- | --- | --- | --- |
| 1 | **Joining hands is worth doing.** A two-hand spell is better than firing both hands apart at least some of the time. | Simulator: the same bot with and without the pair spell allowed, over waves 1 to 9. | In at least 3 of 9 waves, allowing the pair spell clears the wave at least 10% faster or with at least 10% less damage taken. | Allowing the pair spell never helps by 10% in any wave, for any pair. Then nobody has a reason to join hands. | Claude (simulated) |
| 2 | **The gesture does not fire by accident.** In normal play, hands do not come together with both triggers pulled. | Baseline logs from 3 runs of today's game: count moments the hands are within the gesture distance. | Fewer than 1 accidental "hands together" every 5 minutes of fighting, at a distance a person can still do on purpose (12 cm or more between controllers). | More than 1 a minute at every distance from 12 to 25 cm while the right trigger is held. | Owner plays, Claude counts |
| 3 | **New players join their hands without being told.** | 5 first-time players with the fake (hands together + both triggers = the ice wall). No spoken hint. | 4 of 5 cast it on purpose within their first 3 minutes of fighting. | 2 or fewer of 5 do. | Owner runs it |
| 4 | **The left hand can cast while it moves you.** Stick and stick click stay on the left thumb; the trigger is added. | Same 5 players, A/B: they move with the left stick during the fake. From the logs: left stick in use in the half second around a left trigger pull. | In at least 60% of left trigger pulls the stick is also pushed, and nobody says they had to stop to cast. | Under 25% of pulls happen while moving, or 3 of 5 say they stopped moving to cast. | Owner runs it, Claude counts |
| 5 | **No one pair of elements wins everywhere.** | Simulator: every pair of hands that can be played with built spells, waves 1 to 9, two skill levels, 1,000 or more waves each. | No pair is best (within 5%) in more than 70% of the wave and skill cells. | One pair is best in 90% or more of cells. | Claude (simulated) |
| 6 | **Two hands casting stays inside the frame budget.** | Quest: `quest-measure`, the two-overlapping-casts window, with the two spells a pair of hands would fire. | Mean frame time at or under 13.9 ms. | Over 13.9 ms with two level 1 one-hand spells, which are the cheapest case. | Claude with the headset connected |
| 7 | **Bringing the hands together is comfortable.** | Sickness questionnaire (SSQ, 16 symptoms scored 0 to 3) before and after a 10 minute session, for the same 5 players. | Nobody's total rises by more than 15, and nobody stops early. | 2 or more of 5 rise by more than 15, or anyone stops because they feel ill. | Owner runs it |
| 8 | **Players can guess a pair they have not tried.** ("Add the two jobs together.") | After play, on paper: show two elements the player has not joined, ask what they would make. | 3 of 5 describe the right kind of effect. | 1 or fewer of 5 do. | Owner runs it. Only 3 of the 6 pairs exist, so this is a paper test. |

## What these tests cannot show

- Whether air "pushing" and earth "building" are fun. Neither exists in the game. Marked untested.
- Whether blizzard, steam and rockslide are good spells. Not built. Marked untested.
- Anything about the frozen courtyard story (section 15). Out of scope for this question.

## The rule for stopping

If assumption 1 or 2 is killed, stop: the core gesture has no reason to exist or cannot be made
reliable, and tests 3 to 8 are not worth a player's time.
