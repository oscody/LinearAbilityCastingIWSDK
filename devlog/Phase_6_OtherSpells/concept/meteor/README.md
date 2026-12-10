# Meteor ladder: Ember → Boulder → Meteor (proposal, Phase 9 pass K, 2026-12-06)

Grows through three **forms** with an **evolution** at 4 and 5, like ice and
Thunder v2. Level 10 is the ported Cinder Fall exactly as the source has it
(20 m, 12.2-12.5 ms a cast on the Quest after the Phase 9 speed pass). Each
sketch shows the throw's path (dotted), the rock in flight and where it lands.
Side view, not final art.

- `overview.png`, `level-00.png` ... `level-10.png`.
- `make-sketches-meteor.mjs`: draws them (shared code in `../sketch-lib.mjs`).

| Level | Form | What's new | Range |
| --- | --- | --- | --- |
| 0 | Ember | a hot ember lobbed on a low arc, a small pop | 8 m |
| 1 | Ember | a short fire tail behind it | 9 m |
| 2 | Ember | bigger; a scorch mark and a puff of smoke | 10 m |
| 3 | Ember | embers spray and hang in the air | 11 m |
| 4 | **Boulder** (evolution) | a real rock with glowing seams on a high arc; it breaks and the chunks skid on | 12 m |
| 5 | **Meteor** (evolution) | wrapped in fire (the fire trail); a crater with molten cracks | 13 m |
| 6 | Meteor | smoke and embers rise from the crater | 14 m |
| 7 | Meteor | a shockwave ring of dust and heat | 16 m |
| 8 | Meteor | bigger rock, higher arc, deeper crater, longer cracks | 17 m |
| 9 | Meteor | the ground shakes; four cracks; the trail at full length | 18 m |
| 10 | Meteor | the full Cinder Fall | 20 m |

Not in the ladder, an idea for later: a second, smaller meteor following the
first (the old draft's level 9). It needs new code and doubles the cost, and
level 10 stays the source's spell.

## What it would take to build

| Part | Levels | Work |
| --- | --- | --- |
| Rock, fire trail, crater, cracks, shockwave, smoke, shake | 5-10 | **exists** (the ported meteor; levels switch parts off and scale them) |
| Ember (no rock mesh, a cheap glowing trail instead of the fire volume) | 0-3 | small: a glowing point and a ribbon trail; **the fire volume stays off below 5**, which also keeps low levels cheap |
| Chunks skidding on | 4 | small-medium: a few rock pieces sliding along the floor (new) |

Speed: the fire volume is the expensive part (it was ~60-100 ms a frame
before the fix); it only appears from level 5, where it is already measured.
