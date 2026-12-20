# Phase 21: what to record, and the script for five new players

Two sessions. Session 1 is you, now. Session 2 is five people who have never played, and only
happens if Session 1 and the simulator do not kill the idea (see `Assumptions.md`).

## Session 1: the baseline (you, about 30 minutes)

The game as it is today. Nothing is changed except that it writes a log.

1. On the Mac, the dev server must be running (`npm run dev`).
2. In the headset's browser open **`https://localhost:8081/?debug=log`**.
3. Start the headset's own video recording (Meta button, Camera, Record video) with the
   microphone on.
4. Play **3 runs**. A run is from "Play" until you die or reach wave 6, whichever comes first.
   Play the way you normally would. Do not try to keep your hands apart or together.
5. **Talk the whole time.** Say what you are trying to do, what you expect, and anything that
   surprises or annoys you. "I'm backing off because the big one is winding up" is perfect.
6. After each run, say out loud: the wave you reached, and the one thing you would change.
7. Stop the recording. Leave the videos on the headset; tell me when the three runs are done.

What I then read, without you writing anything:

- `devlog/playlogs/<run>.f32`: one row a frame (where your head and hands were, both triggers,
  both sticks, casts, hits, kills, health, wave, frame time). `node scripts/playlog-report.mjs`
  prints it.
- The videos, for what you said and when.

The logs stay on this Mac (the folder is git-ignored). Nothing is sent anywhere else.

## Session 2: five first-time players (about 25 minutes each)

Needs the fake first: hands together + both triggers casts the ice wall. It is built only after
Session 1's logs show how far apart the hands must be to count (assumption 2).

**Who:** five people who have not seen the game. VR experience can vary; write it down.

**Two builds**

- **A, today:** the ice wall is cast by holding the right trigger until it charges up.
- **B, the fake:** the ice wall is cast by bringing both hands together and pulling both triggers.

Both start with ice level 5 already earned, so the wall is there from the first second.

**Order** (so that "second is easier" cancels out)

| Player | First | Second |
| --- | --- | --- |
| 1 | A | B |
| 2 | B | A |
| 3 | A | B |
| 4 | B | A |
| 5 | A | B |

**Running order for each player**

1. Sickness sheet, "before" (below). 2 minutes.
2. Say only this: *"You're a mage. Enemies come through the gates. Your right trigger throws ice.
   Left stick moves you. See what else you can find. Please say what you're thinking as you play."*
   **Do not mention hands, walls or the left trigger.**
3. First build, 8 minutes of play, logging and recording on (`?debug=log`, plus the build's flag).
4. Second build, 8 minutes.
5. Sickness sheet, "after". 2 minutes.
6. Three questions, written down in their words:
   - "How do you make the ice wall?" (asked for each build)
   - "Which way of making it did you prefer, and why?"
   - "If you had fire in one hand and wind in the other, what do you think they would make together?"
     Then the same for ice and wind. (Assumption 8.)

**If they have not found the wall after 3 minutes of fighting in a build,** show one picture, no
words: two hands touching, with the wall. Note that you showed it. Anyone who needed the picture
counts as "did not find it" for assumption 3.

**What to watch for and note with the time**

- The first time the hands come together on purpose. What were they looking at just before?
- Pulling both triggers with hands apart (they have the idea but not the gesture).
- Stopping still to cast. Looking down at their hands.
- A cast they did not mean (say "was that on purpose?" afterwards, not during).
- Any sign of discomfort: stopping, lifting the headset, going quiet.
- Their words for the gesture. If they name it, use their word from then on.

**Stop the session at once** if they say they feel ill, and record the "after" sheet then.

## The sickness sheet (Simulator Sickness Questionnaire, Kennedy et al. 1993)

Each symptom: 0 none, 1 slight, 2 moderate, 3 severe. Filled in before and after.

| Symptom | Before | After |
| --- | --- | --- |
| General discomfort | | |
| Fatigue | | |
| Headache | | |
| Eye strain | | |
| Difficulty focusing | | |
| Increased salivation | | |
| Sweating | | |
| Nausea | | |
| Difficulty concentrating | | |
| Fullness of head | | |
| Blurred vision | | |
| Dizzy (eyes open) | | |
| Dizzy (eyes closed) | | |
| Vertigo | | |
| Stomach awareness | | |
| Burping | | |

Give me the filled sheets as they are; I work out the standard total score. Assumption 7 passes if
nobody's total rises by more than 15 and nobody stops early.

## What comes back to me

For each player: the two logs, the recording, the two sheets, their answers, your timed notes, and
which build came first.
