# Spell level concepts (Phase 6)

**Owner rule (2026-12-06): every spell gets a concept folder like ice's**
(`devlog/Phase_5_SpellLevels/concept`): a side-view sketch per level 0-10, an
overview sheet, the script that draws them, and a README with the ladder table.

## The routine for each spell

1. **Port** it at full power (source code, `three` → `@iwsdk/core`), see it work.
2. **Speed loop** on the Quest until one cast at full power is ≤ 13.9 ms mean
   with ≤ 2 frames over 25 ms per cast (hide one part at a time, fix the biggest).
3. **Concept sketches** of the proposed ladder in `concept/<spell>/`: the owner
   approves or changes it **before** levels are built.
4. **Build the levels** (`src/config/levels.js` + tests), check levels 0, 5 and 10
   on the Quest (look and frame time).

Thunder did 1, 2 and 4 first and got its sketches afterwards; from Beam on, the
sketches come before the levels.

| Spell | Aim | Concept | Status |
| --- | --- | --- | --- |
| Ice | line | `../../Phase_5_SpellLevels/concept/v2` | built |
| Thunder | line | `thunder/` (v1) · `thunder/v2/` (Spark → Arc → Storm) | **v2 built** and checked on the Quest (Plan step 4) |
| Beam | line | `beam/` (Ray → Lance → Nova) | ported + fast (Phase 9); **sketches drawn, waiting for the owner** |
| Meteor | line | `meteor/` (Ember → Boulder → Meteor) | ported + fast (Phase 9); **sketches drawn, waiting for the owner** |
| Snare | circle | `snare/` (Mark → Tether → Cage) | ported + fast (Phase 9); **sketches drawn, waiting for the owner** |
| Glacier | circle | `glacier/` (Rime → Wall → Crown) | ported + fast (Phase 9), separate from ice; **sketches drawn, waiting for the owner** |

## Proposed ladders (first drafts, owner to change)

**Superseded (Phase 9, 2026-12-06):** the ladders drawn in each spell's folder
replace these drafts. The drafts are kept below for the record. All four
sketch scripts share `sketch-lib.mjs`.

Each level adds one thing you can see, and like ice (and thunder v2) the ladder
should **grow through forms** with an evolution around 4-5, not only get bigger.
The drafts below mark form ideas; they get reworked into forms when sketched.
Level 10 is always the spell exactly as
the source has it (`settings.<spell>`). Ranges and cooldowns get filled in when
the sketches are drawn.

### Beam (Nova Beam): a column of light held on the line, burning into the floor

| Lv | What's new |
| --- | --- |
| 0 | a thin, short beam with a brief burn |
| 1 | the charge-up orb appears in your hand before it fires |
| 2 | wider column |
| 3 | coils wrap around the beam |
| 4 | **(form idea)** the beam holds longer and you can sweep it a little |
| 5 | a burn line scorched along the floor |
| 6 | shock discs race down the beam |
| 7 | steam and sparks off the burn |
| 8 | wider at the target, the floor glows |
| 9 | brighter, more discs, stronger light |
| 10 | full Nova Beam |

### Meteor (Cinder Fall): a burning rock lobbed on an arc that explodes on landing

| Lv | What's new |
| --- | --- |
| 0 | a small hot ember lobbed on a low arc, a small pop |
| 1 | a fire trail behind it |
| 2 | a bigger rock; lava seams glow as it flies |
| 3 | a scorched crater where it lands |
| 4 | the rock breaks into chunks that skid across the floor |
| 5 | **(form idea)** molten cracks tear through the floor from the crater |
| 6 | embers and smoke rise from the crater |
| 7 | a higher, heavier arc |
| 8 | shockwave ring on impact |
| 9 | **(form idea)** a second, smaller meteor follows (needs new code) |
| 10 | full Cinder Fall |

Speed note: the meteor's fire is a ray-marched volume shader, the most expensive
thing in the source. Lower levels may use a cheap trail instead.

### Snare (Voltaic Snare): a trap of electricity planted inside a circle on the floor

| Lv | What's new |
| --- | --- |
| 0 | a burnt circle on the floor and a few sparks, no cage |
| 1 | the leash of current that races out to plant it |
| 2 | arcs running around the rim |
| 3 | a thin column rises in the middle |
| 4 | tendrils crawl from the column to the rim |
| 5 | **(form idea)** the full cage: many filaments, re-striking |
| 6 | the air over the disc is pulled up into the pillar (updraft) |
| 7 | bigger circle |
| 8 | the snap: the ring slams open past its edge and pulls back |
| 9 | longer hold, brighter |
| 10 | full Voltaic Snare |

Needs the **circle aim** (`ZoneIndicator`, not ported yet) before anything else.

### Glacier (Glacial Crown): a ring of ice blades erupting around a circle

**Owner decision first:** ice levels 5-10 are already called Glacier and are an
eruption of pillars. Options: (a) keep Glacial Crown as its own spell with this
ladder; (b) fold it into ice as a circle-aimed level 10 variant; (c) rename one of
them.

| Lv | What's new (if kept separate) |
| --- | --- |
| 0 | a ring of frost on the floor |
| 1 | a few small blades on the ring |
| 2 | half the crown |
| 3 | the full ring, small blades |
| 4 | taller blades leaning outward |
| 5 | the crown closes as a wave, nearest blade first |
| 6 | a skirt of broken ice banked against the blades |
| 7 | cold air spilling off the rim, snow inside |
| 8 | the shatter: blades break plate by plate and sink |
| 9 | bigger circle |
| 10 | full Glacial Crown |
