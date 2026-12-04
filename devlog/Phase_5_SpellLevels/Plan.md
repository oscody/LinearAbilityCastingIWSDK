# Phase 5: spell levels (ice)

Owner's idea (2026-12-03): the ice spell starts as basic crystals at level 0
and evolves, level by level, into today's full ice blast. Owner's direction:
level 0 has a **short range and a short cooldown**.

## How it works (design)

- Today's `settings.ice` stays the **top level**, unchanged.
- Each lower level is a short list of overrides on top of it
  (`settings.iceLevels`), so levels are data, not code.
- A cast keeps the level it was cast at, so changing level never alters
  a spell already on screen. The ice reads its numbers from its own merged
  copy (refreshed every frame without allocating), not from `settings.ice`
  directly; live tuning of `settings.ice` still shows on a standing field.
- Range, minimum range, cooldown and the arrow all come from the level.
- A cheaper level is also cheaper to draw: fewer crystals, no mist, less
  frost. Only the top level costs what Phase 3 measured.

## Suggested ladder (first draft, to tune in the headset)

| | Level 0: shards | Level 1: crystal field | Level 2: ice blast (today) |
| --- | --- | --- | --- |
| Range | 6 m | 10 m | 15 m |
| Cooldown after the ice has gone | 1 s | 3 s | 5 s |
| Crystals | 40, short (max 1.2 m), narrow band | 110, up to 2.2 m | 190, up to 3.1 m with the peak |
| Frost on the floor | small, fades fast | medium | full |
| Mist (invisible for now, parked in Phase 3) | off | half | full |
| Glitter / chips | few | some | full |
| Impact burst, shake, flash | none | small | full |
| Glow and light | dim | medium | full |

## Decisions (2026-12-03)

Owner: "let's do levels" (before the other five spells). Defaults taken,
to change if they feel wrong:
1. 3 levels (0, 1, 2), level 2 = today's spell.
2. Range and cooldown grow with level (owner: level 0 short range, short
   cooldown).
3. Test control: left **Y = level up, X = level down**, not while aiming,
   with a left-hand buzz; the panel shows `ICE L<n>` under the ring. (The left
   stick was the first idea, but it already walks.)

## Steps

1. Per-cast config: the ice reads a merged level config; level 2 identical
   to today (checked: same frame time, same look).
2. Level table + range/cooldown/arrow per level.
3. Test control to switch level, shown on the panel next to the ring.
4. Tune each level's look in the headset with the owner.
5. Measure each level on the Quest (expect lower levels cheaper).

## Build log

### Steps 1-3 (2026-12-03)

- `src/config/levels.js`: the level table, `maxLevel`, `levelOverrides`,
  `levelValue`. Tests: `tests/levels.test.mjs` (34 tests pass).
- `Ability.config` is now the cast's own merged config (`refreshConfig()` at
  spawn and every update, no allocation); top level = `settings.ice` itself.
  `IceAbility` reads `this.config` everywhere instead of `settings.ice`.
- `AbilityManager.cast` / `CastSystem.cast` take a level; `AimSystem` keeps a
  level per spell, aims with that level's range and minimum range, and cools
  down with that level's cooldown. `AimState.level` mirrors it.
- **Emulator, frame-stepped:** start at level 2 (15 m); X -> level 1 (aim
  10 m), X -> level 0 (6 m), X at 0 stays 0; a level-0 cast reported a
  cooldown of 5.82 s (ice gone after ~4.8 s + 1 s).
- **Emulator quirk, not ours:** a cast ends the emulator's VR session within
  a few frames, on master too (checked by stashing the Phase 5 changes). The
  Quest keeps its session through casts, so looks are checked there.
- Quest look check blocked: the headset lost tracking ("Finding position in
  room", room too dark), and the app waits in `World.create` until it is back.

## v2 ladder chosen (owner, 2026-12-03)

The owner reviewed two rounds of sketches (`concept/`, `concept/v2/`) and
chose **v2**: Shard 0-3, Frost 4, Glacier 5-10, evolutions at 4 and 5. This
replaces the 3-level draft above.

Build order:
1. **Glacier 5-10** from today's eruption, as level overrides (done below).
2. **Shard form 0-3**: a new flying-shard effect.
3. **Frost form 4**: the spray.
4. **Extras:** level 9's pillars shattering into shards (reuses step 2),
   evolution moments (sound, ring flash, form name), duel effects
   (push/slow, pillars as walls) once there is a second player.

### Step 1: Glacier 5-10 (2026-12-03)

- `levels.js` is now 11 rows; 0-4 are `null` (not built) and can't be
  selected (`minLevel`); X/Y move between 5 and 10. Tests updated (35 pass).
- Level 5 = `spikeCount: 1` with `frontBias: 0.02`, so the one pillar stands
  at the far end of the frost trail. Level 7's wave is the existing fracture
  front slowed from 26 to 9 m/s. The shockwave ring is hidden
  (`shockRadius: 0.01`) until level 8.
- **Quest, scripted casts** (`images/quest-level-*.jpg`, aimed left of the
  panels; 90 FPS except where noted):

  | Level | Seen |
  | --- | --- |
  | 5 | one pillar at the end of a frozen trail |
  | 6 | four pillars along the trail |
  | 7 | caught mid-wave: the glowing front out ahead, first small pillars behind |
  | 8 | a wide field of tall crystals on a frost sheet |
  | 9 | denser; 84 FPS while level 8's field was still standing |
  | 10 | today's spell; 78 FPS with level 9's field still standing (test skipped the cooldown, so two fields overlapped) |

- **Honest gap:** 8, 9 and 10 look alike. Level 9's own trick (shards) and
  10's "everything" need the Shard form; until then they differ only in size.

### Step 2: Shard form 0-3 (2026-12-03, built, not yet seen)

Owner: "go" on firing the shard **where the hand points**.
- `src/shards/ShardSystem.ts` (registered before `AimSystem`): pooled
  shards (a small crystal from `createCrystalGeometry`, a cheap fresnel ice
  shader, no lights) with a fading streak behind them, flying in a straight
  line until they cross the floor or reach the range. On the floor: a frost
  patch and a small frost puff (the ice spell's decal and burst systems via
  `CastSystem.ctx`); level 1+ also raises 6 small spikes that stand ~1 s and
  sink. Level 3 lays frost under the path every 0.7 m (not when the shard is
  over 2.5 m up). Everything made and compiled at start-up.
- `levels.js` rows 0-3 carry `form: 'shard'` and a `shard` block (count,
  speed, shatter, frostTrail, size); `isBuilt()` lets X/Y skip level 4 (not
  built). Ranges 8 / 8.5 / 9 / 9.5 m; cooldowns 0.3-0.5 s after the shard and
  its frost have gone (about 2 s in all).
- `AimSystem`: in Shard form the floor arrow is replaced by a thin line from
  the right hand, as long as the range; a shot is always legal; release fires
  `ShardSystem.fire()` from the hand along the shown direction.
- Checked: typecheck, 36 tests (new: the shard ladder adds one thing per
  level). **Not seen yet**: the headset lost tracking again (dark room). A
  test script that fires and freezes the shard mid-flight is ready
  (scratchpad `questshard.mjs`).
- **Seen on the Quest** (fired by script, `ShardSystem`/`CastSystem` updates
  frozen a moment later for the screenshot): level 0, the shard in flight, a
  bright cyan crystal with its streak (`images/quest-level-00-shard-flying.jpg`);
  level 3 fired into the floor, 12 spikes from the two shards on a frost
  patch, with the frost trail leading back (`images/quest-level-03-shatter-frost-trail.jpg`).
  90 FPS in both. `AimSystem.debugHold` takes an optional `y` (aim height)
  so scripts can fire into the floor. The owner had already fired 14 casts on
  this build in the headset.
- Not yet seen: the hand aim line (8 mm wide; may need to be bolder).

### Step 3: Frost form, level 4 (2026-12-03)

- `ShardSystem.spray()`: for 0.55 s, 240 frost puffs a second stream from the
  hand in a cone (0.28 rad), slow down, sink a little and swell as they fade
  (0.55 s each). One `Points` draw of 160 pooled particles in flat arrays (no
  allocation per frame), additive, sized in metres in the shader. The floor
  ices over along the hand's heading as the front moves out: a frost patch
  every 0.45 m, widening with distance, out to the 6 m range, lasting 3.5 s.
- `levels.js` row 4: `form: 'frost'` + a `spray` block; every level 0-10 is
  now built. Like the shards, it uses the hand aim line. Range is short on
  purpose, so the test now checks range only grows *within* a form.
- Checked: typecheck, 36 tests; on the Quest the spray mid-stream with the
  frost patches under it (`images/quest-level-04-frost-spray.jpg`), 90 FPS.
  First look: the puffs read as soft round blobs; owner to judge in the headset.

### Step 4: shards are small pillars (2026-12-03)

Owner: "for levels where i fire shard they should look like small replicas of
the ice pillars".
- The shards and their spikes now use the glacier pillars' own recipe: the
  same crystal shape settings (`settings.ice` facets 7, taper, roughness,
  bend; as `IceAbility._buildGeometry`) and the same material
  (`createIceMaterial` plus `upgradeIceMaterialV2` under `?vfx=v2`), drawn as
  two `InstancedMesh`es with the pillars' `aSeed` / `aBirth` inputs. The
  cheap fresnel shader is gone. Proportions are the pillars' (radius/height
  0.41/3.1) made 1.5x stouter so they read at a distance. A flying shard holds
  the pillars' "just erupted" glow at 0.55; spikes flash and fade like
  erupting pillars.
- Seen on the Quest: the level-2 spikes are a little glacier field (faceted,
  see-through, bent, same blue-green fractured ice as a level-5 pillar)
  (`images/quest-level-02-mini-pillars.jpg`); a level-0 shard in flight
  (`images/quest-level-00-mini-pillar-flying.jpg`; seen from behind it shows
  its flat base).
- Cost: the panel first read worst 77.7 / 56.6 ms on pillar casts after the
  change (old code 12.9). Checked in the page over 4 casts (5, 5, 0, 5): no
  new shader programs (52 before and after) and no frame over 25 ms; a repeat
  of the panel test read 14.6 ms. So no hitch from the change (lesson 8.16).

## Idea parked: walkable frost and climbable pillars (2026-12-04, review only)

Owner: "can we make the frost path something we can walk on and even the ice
pillars to jump on them". Reviewed, no code changed; parked for later.

**Frost path.** It is already walked over: the frost is a decal just above the
floor. To matter it needs an effect:
- A. **Slippery ice** (recommended): keep some sliding after the stick is
  released while on frost. IWSDK locomotion has no friction setting, so we add
  the slide ourselves; frost patch positions are already known. Cheap, low
  risk, and a duel effect later (slow / slide the other player).
- B. **Raised ice road**: a low ice ramp you walk up onto. Needs an invisible
  collider, as for the pillars.

**Pillars.**
- Jumping already exists and is on: right **A** button, `jumpHeight` 1.5 m by
  default (`LocomotionSystem` config, `@iwsdk/core/dist/locomotion/locomotion.d.ts`).
  Moving platforms are supported (`LocomotionEnvironment` type `kinematic`).
- The visible pillars can't be made walkable directly:
  - they are `InstancedMesh`es, and the locomotor ignores instance matrices
    (`@iwsdk/locomotor/dist/core/locomotor.js` `processEnvironment` merges
    child geometry with `matrixWorld` only; VR_BEST_PRACTICES 5.4);
  - their tops are pointed and bent, nowhere flat to stand;
  - registering a walkable shape clones, merges and builds a BVH, so doing it
    per cast would hitch.
- The way (VR_BEST_PRACTICES 5.5, walk on a simple invisible collider): about
  10 invisible flat-topped blocks made once at start-up as kinematic
  environments, moved into the tallest pillars of a cast (level 10 has up to
  288 crystals, so only the big ones). A rising pillar then lifts the player;
  the same blocks serve as walls in duels.

**Owner decisions needed:**
- Height: pillars 2-3.1 m, jump reaches 1.5 m. Small front pillars as steps,
  or a higher jump?
- Lifetime: ~3 s today, too short to climb; climbable pillars might last
  8-10 s, with a longer cooldown.
- Comfort: being lifted, or dropped when a pillar sinks, risks sickness. Sink
  only after the player steps off, or lower slowly.
- Which levels: maybe 5-10 only; the shard spikes (0-3) stay decoration.

**Suggested order:** 1. slippery frost; 2. pillars as solid walls; 3. standing
and jumping on them, after trying 2 in the headset and settling height and
lifetime.

## To do later: level 9, pillars shatter into flying shards (2026-12-04)

Owner: "save that as todo for later". Why: levels 8, 9 and 10 look almost the
same (just more pillars); level 9 needs its own trick.
- Cast as now; just before the pillars sink, the **tallest** ones crack apart.
- Small shards (the Shard form's mini pillars, `ShardSystem`) fly out of them
  in all directions, land around the field and leave small frost patches.
- Ties the ladder together: the level-0 shards return inside the big spell.
- Reuses the pooled shards, so cost should be near zero; check on the Quest.
- Level 10 stays the full spell.

## To do later: level-up moments at 4 and 5 (2026-12-04)

Owner: "save that as a todo as well". Why: at level 4 the spell turns from
shards into the frost spray, and at level 5 into pillars, but nothing marks
it; only the panel number changes.
- On stepping up into a new form: an icy "whoosh" sound, a flash on the
  cooldown ring (`CooldownRing`), the form's name on the panel for ~2 s
  ("SHARD", "FROST", "GLACIER"), and a stronger buzz than a normal level step.
- Matters most once levels are earned in play (open owner question).
- Cost: a sound, a flash and some text; near zero.
