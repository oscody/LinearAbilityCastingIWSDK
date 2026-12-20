# Ice shrine and the claim moment (storyboard, proposal, 2026-12-14)

Owner: "sketch the shrine and the claim moment first for your approval."
Ice only for now (the other spells are off). Not final art: side views and a
plan, the real thing is 3D and first person. Built in code, no art files.

- `overview.png`: every frame on one sheet.
- `01-...png` to `07-...png`: one per beat.
- `make-sketches-shrine.mjs`: draws them
  (`node devlog/Phase_14_EarnPower/concept/shrine/make-sketches-shrine.mjs`).

| # | Beat | What you see | What you hear and feel |
| --- | --- | --- | --- |
| 1 | Wave cleared | last imp shatters; a frost rune ring spreads on the floor ahead | falling chime, battle hum fades; one soft pulse |
| 2 | Shrines rise | three ice shrines grind up in an arc 1.5 m away (±42°), each a different ice upgrade | stone grinding |
| 3 | Reach | each crystal loops a tiny preview of its upgrade; the one your hand nears brightens | buzz grows as your hand nears; each crystal has its own note |
| 4 | Claim | hand in the crystal + hold trigger 0.5 s; time slows, snow hangs, world dims, the other two sink | muffled "under water"; steady low buzz |
| 5 | Pour | frost spirals from hand to shoulder over 1.5 s | the charge hum rising; rumble soft → strong |
| 6 | Burst | frost ring bursts across the floor, shrine crumbles, frost stays on your glove; "Next wave in 5" | deep crack + shimmer, music back; one strong thump |
| 7 | Timeline | ~2.5 s touch to burst; let go before 0.5 s and nothing happens | |

Example upgrades on the shrines (placeholders, chosen later): Split Shards,
Deeper Charge (charge one level higher), Frozen Ground.

## Open choices for the owner

- Distance: 1.5 m (one step) vs within arm's reach (no step, works seated).
- Confirm: hold the trigger 0.5 s vs just touching the crystal.
- "Time slows" is mostly look and sound: no enemies are alive between waves.

## Cost on the Quest

Only between waves, when no enemies or spells are out, so it doesn't compete
with combat. Three pillars + crystals (a few draw calls), one arm glow, a
handful of motes. The glove frost stays on during play: keep it to one small
glow sprite and measure it.
