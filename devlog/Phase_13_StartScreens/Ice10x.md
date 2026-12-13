# Ice, 10× better (owner, 2026-12-13)

Owner: "do 1 to 5, run in a loop, document it and test it out; update the
document when 1 to 5 are completed and test for any bugs."

Builds on the same day's work in `Plan.md`: the one ice ladder (shards 0-4,
pillars 5-8, crown 9-10), shorter cooldowns, frost on the floor slows, and
pillars and crowns freeze, each kind by its `iceWeak`.

Every item: build → `tsc` + tests → Quest test → log here. Nothing committed
until the owner says.

## The five items

| # | Item | Done when (checked on the Quest) | Status |
|---|---|---|---|
| 1 | **Freeze, then shatter.** A shard (levels 0-4) that hits a frozen enemy shatters it: double damage, the ice breaks, and a burst hurts and slows enemies round it. | A shard on a frozen imp does 2× damage and ends its freeze; imps within the burst take damage; a shard on an unfrozen imp does not shatter. | done |
| 2 | **See, hear and feel the freeze.** An ice shell round a frozen enemy that cracks and fades as it thaws; a crackle when it freezes, a glassy break when it shatters; a buzz in the hand when your ice freezes something. | Shell drawn on frozen enemies only (one draw call for all), sounds queued on freeze and shatter, buzz on freeze; frame time unchanged. | done |
| 3 | **Make levels 7 and 8 cheaper.** They run ~19-20 ms when used often; level 8's shatter is 43 ms for 2 s. | One L8 cast: mean under 13.9 ms while up and no second over 20 ms through the shatter, and it still looks like the full ice blast. | done: L8 13.0-13.8 ms (3 lights) |
| 4 | **An ice personality per kind.** Bruisers break out early when something other than ice hits them; a stalker frozen in a leap drops; the boss gets a lasting chill but can't be frozen again at once. | Unit tests for each rule, and the boss can't be held frozen by repeated casts. | done |
| 5 | **Read the battlefield.** A ring under each frozen enemy that shrinks as it thaws, so you can time the shatter. | Ring shown only while frozen, size follows the time left; one draw call. | done |

After 1-5: a bug review of the whole change, then a long Quest play test (bot to wave 4+) with errors and frame time logged.

## Log


### Items 1, 2, 4 and 5 built (2026-12-13)

- **1 Shatter** (`impHits.js` `SHATTER`, `ShardSystem.shatterBursts`): a hit flagged `shatter` (every shard, its splash too) on a frozen enemy does 2× damage and ends the freeze; the pool queues the spot (`shatterX/Z`, 16 a frame), and the shard system bursts it: 30 damage and 2 s slow within 1.6 m (no chains: the burst isn't a shatter), a frost burst, a ring of spikes and frost on the floor (which then slows, via the frost field).
- **4 Personality** (`enemyKinds.js`): `breakout` (bruiser: any hit that isn't `ice` frees it, counted in `p.breakouts`); a stalker frozen mid-leap drops (`cancelLeap`); the boss: `refreezeGap` 4 s (ice then only slows it) and `chill` 4 s of slow after each freeze. Unit test: crowns every 2 s for 2 min hold the boss frozen under a quarter of the time.
- **2 See, hear, feel** (`FrozenMarks.ts`, `sounds.js`, `GameSystem`): a pale ice shell over the body sized by kind, flickering and shrinking in the last 0.6 s; `iceFreeze` (crackle) and `iceShatter` (glass break) made in code, one each a frame at most; a light buzz on freeze, a stronger one on shatter. Shaders warmed for 3 frames at VR start, so the first freeze doesn't stall.
- **5 Thaw ring** (same file): a ring on the floor from 2.5× the body down to the body as the freeze runs out. Shell and ring are 2 draw calls, hidden while nobody is frozen.
- **Quest** (`ice-frozen-shell-quest.png`): 3 frozen (imp, imp, bruiser): 3 shells, 3 rings. A non-ice hit freed the bruiser (breakouts 1). A level 2 shard on imp A: 1 shatter, 60 → 120 damage, freeze 0; imp B 1.3 m away took the 30 burst and **stayed frozen** (no chain). Frames after: mean 11.1-11.4 ms, worst 13.6-19.7. The frozen bruiser read too white: body tint 0.75 → 0.5, shell 0.55 → 0.42.
- tsc clean, 186 tests (7 new in `tests/ice10x.test.mjs`).

### Item 3: levels 7 and 8 cheaper (2026-12-13)

- **Found:** hiding one part at a time on a level 8 cast (fresh page each run, cooldowns off). Hiding the floor frost: 20.6 → 12.3 ms. Hiding the crystals or all particles changed nothing. And the plain game URL drew **live** frost: the cached frost (`work=cache`, Phase 3) was only on when the URL asked for it, which every measurement since did. Live, a level 8 ran 17-19 ms, 33-41 ms while it shattered, and 30-39 ms on every cast after the first one on a page.
- **Fix:** cached frost is the default (`VfxVersion.ts`); `?work=live` brings the old path back. The look doesn't change: the cache bakes the same shader once per patch.
- **Quest, one cast, per-second means while up:** L8 14.1-15.1 ms (avg over 9 s 13.1, worst frame 21-22, no spike at the shatter), L7 11.9-13.7, L6 11.5-12.1.
- **Quest, stacking (mean ms):**

| Level | 1 on screen before → now | 2 on screen before → now |
|---|---|---|
| 10 | 12.5 → 12.3 | 16.9 → 13.9 |
| 9 | 12.1 → 12.4 | 15.5 → 12.5 |
| 8 | 16.6 → 13.7 | 21.1 → 17.1 |
| 7 | 13.6 → 11.4 | 20.1 → 13.7 |
| 6 | 12.1 → 11.1 | 15.6 → 11.8 |

- **Against the "done when":** no second over 20 ms through the shatter ✓. The level 8 mean while up is 14-15 ms, about 0.5-1 ms over 13.9: close, not under. Two level 8s at once (17 ms) are still over.
- Lesson 8.34 added to VR_BEST_PRACTICES.md.

### Bug review and play test (2026-12-13)

**Review** (an independent reviewer read the whole diff). Fixed:
- **The boss kept attacking while frozen**: a charge carried it across the arena and slams and bolts still landed. `stepBoss` now ends its attack and starts none while frozen.
- A frozen bruiser could still smash an ice wall (`impWalk`: no smash while frozen).
- Other spells' knockback pushed frozen enemies (`hurtImp`: only the freezing hit, or the shatter that thaws it, pushes).
- A shatter queued as the game ended could burst once after a restart (`ImpPool.clear` empties the queue).
- Left as they are: an enemy frozen inside a pillar pops out when it thaws (looks only), and freeze + snare + shatter multiply (2× and the snare combo; a balance question). The shard's **splash** shatters other frozen enemies too; only the burst doesn't chain.

**Play test** (bot, plain game URL with `?debug=panel`, ice-heavy: pillars and crowns, then shards at whatever is frozen):
- **Found a real bug:** ice had **one** cooldown for every level, so after a wall or crown (5.7-8 s) the freeze (1-2.5 s) was always over before shards were ready, and nothing could ever be shattered (0 shatters from 36 freezes). **Fix:** ice shards (levels 0-4) cool down on their own (`AimSystem.cooldownKey`, `ice:shard`). Freeze with a wall, flick down to shards, shatter.
- Run 1, 7 min, with the pause/restart checks: 52 freezes, frozen enemies moved 0 times, every check passed, no errors, mean 11.7 ms. (Its one 1.1 s frame was the bot's own 90-frame pause check.)
- Run 3, 4 min, after the fixes: 36 freezes, **5 shatters** (from 10 shard tries at a frozen enemy), `iceFreeze` 30 and `iceShatter` 5 heard, at most 2 shells shown, frozen enemies moved 0 times. Mean 11.7 ms, p95 15.6, worst 96, no long frames, no errors, nobody stuck. Hits taken 31 (89 in the run before the cooldown fix; same bot).
- tsc clean, 187 tests pass (8 in `tests/ice10x.test.mjs`).

## Where it stands

| # | Item | Result |
|---|---|---|
| 1 | Freeze, then shatter | ✓ works in play (needed shards to have their own cooldown) |
| 2 | See, hear, feel | ✓ shell, sounds, buzz (owner to judge the look and sound in the headset) |
| 3 | L7 and L8 cheaper | ✓ L7 ~12 ms, L8 13.0-13.8 ms while up (was 17-41), no shatter spike; two L8s at once 16.4 ms |
| 4 | Ice personality | ✓ unit-tested; the boss can't be held, can't attack while frozen |
| 5 | Thaw ring | ✓ |

Not committed.

### Item 3 finished: level 8 under budget (2026-12-13, owner: "do 1")

- **What's left in a level 8 cast** (one part hidden per fresh page; the pooled-hide trap from 8.34 avoided): crystals ~3.5 ms, the glow lights ~3 ms, all particles ~0.5. The crystal speed-ups (point lights skipped when dark, depth prepass) were already on.
- **Tried:** glow light off for level 8: 13.6-14.1 ms, but it loses the glow. 150 crystals instead of 190: within noise. **3 lights in the pool instead of 6:** 13.0-13.8 ms with the full look. Every lit surface checks every pooled light on every pixel, even dark ones.
- **Kept:** `LightPool` 6 → 3 (`src/effects/LightPool.js`). Play never lights more than 3: 2 spells and the beam's muzzle. A spell that finds none just has no light.
- **Quest, level 8, per-second means while up:** 13.6 13.0 13.1 13.2 13.1 / 13.0 14.0 13.7 13.8 13.7 ms (worst frame 20-21). Stacking: L8 13.3 / 16.4 (2 on screen), L7 12.1 / 13.0, L10 11.2 / 12.5.
- **Done when:** ✓ for one cast. Two level 8s at once are still over (16.4 ms), which is rare with the cooldown.
- Updated lesson 1.23 in VR_BEST_PRACTICES.md.

### Loose ends (2026-12-13, owner decisions)

- **Frost spray code deleted** (owner: delete). The old level 4 cone of frost: ~150 lines out of `ShardSystem.ts` (particles, shaders, cone hits, frost laying), plus its branch in `AimSystem` and the `'frost'` form. It's in git history if wanted. `hitCone` stays in `impHits.js`, which has its own tests.
- **Glacier tile removed** (owner: remove). The dial has 5 tiles in an even pentagon (`spell-dial.uikitml`, `TILE_AT`, flick sectors now 72°). The B button cycles `PICKABLE_ELEMENTS` (no glacier). The glacier spell itself stays: ice 9-10 cast it. Picture: `pictures/spell-dial-five.png` (editor render).
- **Spells start at their lowest level** (owner: keep): ice starts at L0 shards. The dial's placeholder text now says L0.
- **Quest:** B cycles ice → thunder → meteor → beam → snare → ice; a stick flick in each of the 5 directions picks the right tile; no glacier tile; ice starts at level 0.
- tsc clean, 187 tests pass. Not committed.
