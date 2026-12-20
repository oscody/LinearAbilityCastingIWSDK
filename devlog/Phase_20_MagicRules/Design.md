# Phase 20 design: one set of magic rules for the whole arena

Written 2026-12-19. **Design only. Nothing in this note is built.**

The goal: the arena teaches the magic. You find a spell in the world, you learn what it does by watching the world react, and then you use that rule somewhere new without being told.

How to read the labels in this note:

| Label | Meaning |
| --- | --- |
| **[Code]** | True today. I read it in the source (file named). |
| **[Quest]** | Measured on the Quest 3, from the devlog. |
| **[Calc]** | Worked out from the game's numbers. Nobody has played it to check. |
| **[Idea]** | A proposal. Not built, not tested. |
| **[Unknown]** | Needs a person in the headset before anyone can say. |

There are no video recordings in the repo, so the evidence is the code, the unit tests and the headset measurements written in `devlog/`.

---

## 1. What the game is today

### 1.1 The facts

**Spells**

- Six spells are built: ice, glacier, thunder, beam, meteor, snare. **Only ice can be picked.** `ENABLED_SPELLS = ['ice']` (`src/abilities/AbilityManager.js:33`, owner's choice on 2026-12-14). [Code]
- Ice has 10 levels in three shapes: shards (1 to 4), pillars and walls (5 to 8), the crown (9 and 10). [Code: `src/config/levels.js`]
- You start at level 1. Each altar claim adds one ice level. At most one claim a wave. [Code: `AltarSystem.ts:694`, `firePuzzle.js`]
- A tap casts level 1. Holding climbs one level every 0.3 s up to what you have unlocked. Hold 0.6 s past full and a 0.5 s window gives 1.5x damage; hold past that and it backfires for 8 damage. [Code: `chargeTiers.js`]
- At most two spell effects are alive at once (`MAX_CONCURRENT = 2`). [Code]

**What ice does to enemies**

- Shards (levels 1 to 4) **slow** only. Pillars, crowns, frost runes and the claim blast **freeze**. [Code: `levels.js`, `impHits.js`]
- A shard on a frozen enemy shatters it: double damage and a 1.6 m burst. [Code: `impHits.js:27`]
- A hit that is not ice frees a frozen bruiser at once. [Code: `breakout`]
- Any other spell on an enemy held by the snare does 1.75x. [Code: `comboDamage`]

**Enemies**

| Kind | From wave | Health (x an imp) | What it does | Ice on it |
| --- | --- | --- | --- | --- |
| Imp | 1 | 1 | walks at you, hits every 0.85 s | freezes normally |
| Bruiser | 2 | 5 | smashes ice walls, wound-up swing you can step out of | freezes half as long, breaks out when hit by anything but ice |
| Stalker | 3 | 1.8 | marks the floor and leaps | freezes 1.5x as long, a freeze drops it out of the air |
| Boss | every 3rd | 15 | slam, bolts, charge | freezes a fifth as long, then can't refreeze for 4 s |

[Code: `enemyKinds.js`, `waveRules.js`]

**Moving**

- You slide at 5 m/s. Imps top out at 3.5 m/s, stalkers 3.6. [Code]
- Dash: 4.3 m, two charges, one back every 2.5 s. For 0.25 s attacks miss. A dodge gives the dash back and makes **your next ice cast** 1.5x, at most once every 3 s. [Code: `dashRules.js`; Quest: 4.31 m]

**The arena** (map: `arena-layout.svg`, drawn from the real numbers)

![The arena](arena-layout.svg)

| Thing | Where | What it does today | What sets it off |
| --- | --- | --- | --- |
| Altar | centre | gives +1 ice level; the claim blast freezes everything within 7 m for 3 s | squeeze the crystal after the wave is cleared |
| 4 braziers | 21 m out | freeze all four at once to open the altar; a frozen one slows enemies within 5 m | ice shards only |
| 4 climb pillars | 10 m out | hold the ice core; raise an ice step with a pillar cast, climb, carry the core to the altar | ice level 5+ |
| 4 crystals | 17 m out | 0.5 s fuse, then 100 damage in 5 m; grows back in 30 s | ice only |
| 2 frost runes | N and S lanes | woken by ice; the next enemy on it freezes everything in 3.6 m for 3.5 s | ice only |
| 2 storm runes | E and W lanes | woken by ice; the next enemy on it takes 110 and is thrown back | ice only |
| 2 ruin platforms | 15 m out, NE and SW | high ground; enemies now reach you up there | none |
| Deep Frost | (a power-up) | both puzzles in one wave: ice does 1.5x and freezes 2x as long for one wave | needs ice level 5 |

[Code: `layout.ts`, `arenaExtras.js`, `firePuzzle.js`, `iceCore.js`, `deepFrost.js`]

A crystal's blast wakes the rune beside it and lights other crystals in reach. [Quest 2026-12-17: one shard from the start spot lit each of the four crystals; a real crystal-to-storm-rune chain hit three enemies for 110.]

**Speed on the headset**

- Empty arena: 11.1 ms a frame. Real play in waves 1 to 2: 12.5 ms mean, up to 306 draw calls. [Quest]
- One top-level cast of each spell into wave 5: 11.1 to 11.3 ms. [Quest, 2026-12, Phase 11]
- **Snare and thunder overlapping: 19 ms. Over budget.** [Quest, Roadmap]

### 1.2 Weaknesses

1. **The other four spells start life as copies of the ice shard.** [Code]

   | Spell at level 1 | Damage | Wait | Reach |
   | --- | --- | --- | --- |
   | Ice shard | 40, slows | 0.25 s | 8.5 m |
   | Thunder spark | 40 | 0.30 s | 7 m |
   | Meteor ember | 35, small push | 0.25 s | 9 m |
   | Beam | 30 + burn | 0.25 s | 9 m |
   | Snare | 15 a second, holds | 0.25 s | 10 m |

   Turning them back on as they are gives four more ways to do about 35 damage. There would be no reason to switch.

2. **Today thunder and ice work against each other.** Thunder has no shatter, so on a frozen imp it does plain damage and can't even push it. On a frozen bruiser it sets the bruiser free. [Code: `impHits.js`, `ThunderAbility.js:943`]

3. **Only ice touches the arena.** Crystals, runes and braziers listen to shards, ice walls and the crown, and to nothing else. [Code: only `ShardSystem`, `Walls` and the crown ring call `arenaExtras`.] A second spell would walk through a dead world.

4. **Tapping beats charging for damage.** A level 1 tap is 40 damage every 0.25 s: 160 a second on one enemy. Holding 1.8 s for a level 7 pillar does 85: about 47 a second. Charging is worth it only for the freeze, the wall and the area. That is a fine rule, but the game never says so. [Calc]

5. **The ladder is too long for more spells.** One claim a wave, one level a claim. Ice alone needs 9 claims to reach the top. Five spells at this rate would need 45 waves. [Calc]

6. **Freezing arrives late.** Shards only slow. Your own freeze starts at level 5, which is wave 5 at the earliest. Before that, freezes come only from frost runes and the claim blast. Any ice combo built on "frozen" would be locked away for the first five waves. [Code + Calc]

7. **Two puzzles, one reward.** Both puzzles end in "+1 ice level". Puzzle 2 and Deep Frost need level 5, so for four waves the only thing to do is the braziers again. [Code]

8. **The dodge reward is ice-only.** [Code: `AimSystem.ts:956`]

9. **The snare combo is a number, not a rule.** "1.75x on a held enemy" works the same for every spell. It doesn't teach anything about the world. [Code]

### 1.3 Things nobody knows yet

- Whether dash, hits on a platform, damage numbers and sounds feel right to a person. [Unknown, listed in `Open-issues-2026-12-19.md`]
- How long it takes a person to change spell with the dial in a fight. **This one decides whether any combo design works.** [Unknown]
- Thunder, meteor, beam and snare have not been played in the real game since 2026-12-14. Bruisers that break out, stalkers, the boss, crystals, runes and the dash all came after. [Unknown]
- Frame time with an ice wall standing and thunder cast on top of it. [Unknown]

---

## 2. The design

### 2.1 The whole idea in five lines

1. **Each spell does one thing to the world.** Ice holds. Thunder travels. Meteor breaks. Beam passes through. Snare gathers.
2. **A spell leaves a mark. Another spell spends it.** Ice leaves cold. Thunder runs along cold. That is the combo, and it is the same rule on an enemy, a wall, a crystal or a rune.
3. **Every mark has two ways to spend it.** So there is always a choice.
4. **You see a spell in the arena before you own it.** The storm runes already throw lightning.
5. **Places refill.** Crystals grow back, runes recharge, fires relight. Old ground is always worth going back to.

### 2.2 Marks, not overlaps

A combo here never needs two big effects on screen together. The first spell writes a small fact (this enemy is cold, this wall is live, this crystal is charged). The second spell reads it. A fact is a number in an array and a colour change on something already drawn.

Why this matters: two heavy effects at once measured 19 ms [Quest], and the game allows only two effects alive at a time [Code]. A design built on marks fits inside both limits.

### 2.3 How you get a spell

The same four steps for every spell:

1. **Witness.** The arena shows the element doing its one thing, before you own it.
2. **Take.** Something you can pick up appears where it happened. You carry it in one hand. (The ice core already works this way.) [Code: `iceCore.js`]
3. **Bring it to the altar.** The altar is the one place power is claimed. [Code]
4. **First fights.** The hint card names the one rule. The world has already shown it.

No menu of upgrade cards. The earlier plan (three cards after each wave, Phase 14 section 3) would hand out power from a panel. I recommend dropping it: it works against the goal of finding magic in the world.

### 2.4 Why you switch

Because the best spender for a mark is a different spell from the one that made it.

- One cold enemy: an ice shard shatters it (2x on a frozen one). Thunder would add nothing.
- Five cold enemies: one thunder cast hits all five. Shards would take five casts.
- A crystal: ice sets it off now. Thunder charges it to guard a lane.

Switching has to be fast or none of this works. Proposal, in order of cost:

1. **Quick swap.** A short tap of B flips between your last two spells. Holding B still opens the dial. [Idea, small]
2. **Two hands.** Right trigger casts one spell, left trigger the other. The hand glows in its spell's colour. [Idea, large: `AimSystem.ts` is built round one casting hand]

Start with 1. Build 2 only if playtests show the combos are fun and the swap is the thing in the way.

### 2.5 How the arena answers each spell

Each object gets **at most one** new answer per spell. Empty cells are on purpose: fewer rules, learned properly.

| | Ice (holds) | Thunder (travels) | Meteor (breaks) | Beam (passes through) | Snare (gathers) |
| --- | --- | --- | --- | --- | --- |
| **Cold enemy** (slowed or frozen) | shard shatters a frozen one [Code] | jumps to every cold enemy near it [Idea] | shatters with a bigger burst [Idea] | | holds it in place [Code] |
| **Ice wall** | | the wall goes live: it shocks what touches it [Idea] | breaks it into flying ice [Idea] | splits into a fan [Idea] | |
| **Crystal** | sets it off now [Code] | charges it: it zaps passers-by, and a later ice hit gives a bigger blast [Idea] | sets it off with no fuse [Idea] | | |
| **Frost rune** | wakes it [Code] | wakes it [Idea] | | | drags enemies onto it [Idea] |
| **Storm rune** | wakes it [Code] | wakes it stronger [Idea] | | | drags enemies onto it [Idea] |
| **Brazier** | freezes the fire [Code] | | relights a frozen one, with a fire burst [Idea] | | |
| **Climb pillar** | ice step to climb [Code] | | | high ground gives a long clear line [Idea] | |
| **Altar** | claim blast freezes [Code] | | | | |

What each spell does to another spell's mark:

| First \ then | Ice | Thunder | Meteor | Beam | Snare |
| --- | --- | --- | --- | --- | --- |
| **Ice** | shatter [Code] | conduct, the cold stays [Idea] | big shatter, the cold is used up [Idea] | split at a wall [Idea] | hold them on the ice |
| **Thunder** (charged crystal, live wall) | overload blast [Idea] | | | | |
| **Snare** (held) | 1.75x [Code] | 1.75x [Code] | 1.75x [Code] | 1.75x [Code] | |

Only the ice row and the ice column are filled in for now. Section 6 says why that is a weakness and what to do about it.

### 2.6 Power-ups

One pattern, already in the game three times:

| Power-up | You earn it by | It lasts | State |
| --- | --- | --- | --- |
| Dodge edge | dashing through an attack | your next cast, within 5 s | [Code], ice only |
| Claim glow | claiming at the altar | the rest of the round | [Code] |
| Deep Frost | both ice puzzles in one wave | one wave | [Code] |

Proposed changes:

- **The dodge edge works for whichever spell you cast next.** [Idea] It becomes a choice: spend it on a shatter or on a conduction.
- **Each spell gets one wave-long power-up, earned the same way as Deep Frost** (two things done in one wave). For thunder, "Live Wire": lightning jumps twice as far between cold enemies. [Idea]
- Nothing is ever picked from a list.

### 2.7 Puzzles teach what fights need

| Puzzle | What it makes you do | Where that pays off in a fight |
| --- | --- | --- |
| Braziers [Code] | hit four far targets inside a time limit while enemies come | aim under pressure, moving round the whole arena, using charge for longer freezes |
| Ice core [Code] | build with ice, climb, carry with one hand busy | ice as ground and cover, fighting one-handed |
| Storm link [Idea] | wake both storm runes with thunder at the same time, across 32 m, before an enemy steps on either | reading the lanes, holding enemies off a spot with ice, using thunder's short reach near the gates |

### 2.8 Places stay useful

- Crystals grow back in 30 s, runes recharge in 18 s, fires relight 3 s after a claim. [Code]
- With thunder, each lane has a reason of its own: frost lanes (N, S) set up cold for conduction; storm lanes (E, W) are where thunder is strongest. [Idea]
- One claim a wave, and the altar opens for the element whose puzzle you did. Each wave you choose: fires for ice, or the storm link for thunder. [Idea]
- The ruin platforms and tall pillars become beam spots later. [Idea]

### 2.9 Getting good

Mastery comes from stacking the same small rule in new places, not from new buttons. Examples a player could find alone, all from "cold carries lightning":

- Spray five shards, then one thunder cast: five hits.
- Lay an ice wall across a lane, make it live, and stand behind it.
- Let a frost rune freeze a group, then send one bolt through all of them.
- Charge a crystal by a gate and leave it guarding your back while you do the braziers.

---

## 3. The analysis

### 3.1 Mechanics, dynamics, feel (MDA)

| Mechanic | What players will do with it | The feeling we want | Risk |
| --- | --- | --- | --- |
| Cold carries lightning | tag a group with ice, then one thunder cast | "I set that up" | tagging is slower than just shooting (see 3.4) |
| Two spenders for one mark | pause half a second to choose | cleverness | choice freezes new players |
| Spells found in the arena | walk toward a strange light in a dangerous lane | discovery | a player who never looks never gets the spell |
| One claim a wave, your choice of element | plan the wave round a puzzle | ownership of a build | one choice is always right |
| Places refill | loop back through old ground | the arena as a tool belt | running laps instead of fighting |

### 3.2 Does each thing look like what it does?

| Thing | What it suggests today | Gap | Fix [Idea] |
| --- | --- | --- | --- |
| Crystal | "shoot me": it glows, and a hint card says so [Code] | nothing shows that ice and thunder would do different things | a charged crystal crackles yellow and throws small arcs upward |
| Rune tile | flat on the floor | flat cues are hard to see from standing height (lesson 2.4, rule 13) | an awake rune gets an upright column of light in its colour |
| Storm mote | (new) | must read as "take me" from 15 m | hangs at chest height, crackles, and uses the same grip cue as the ice core |
| Cold enemy | blue tint, frozen block [Code] | "cold" must be readable in a crowd for conduction to be a choice | a thin frost rim on slowed enemies as well as frozen ones |
| Live wall | (new) | "safe to stand behind, deadly to touch" | arcs crawl along the top edge, with a low hum by distance |
| The second spell | chip on the right hand [Code] | you can't tell what a quick swap will give you | the chip shows the other spell as a small dot in its colour |

### 3.3 Walking through as a new player

For each step: will they try the right thing, can they see how, will they know it worked?

| Step | Try it? | See how? | Know it worked? | If not |
| --- | --- | --- | --- | --- |
| Wake a storm rune with ice | Yes: the "Floor runes" card repeats until done [Code] | Yes | Yes: blast, yellow 110s [Quest] | fine today |
| Notice the mote over the spent rune | Maybe: it is 16 m out, in a lane | needs sound and an upright shape | n/a | after the first boss dies, the boss drops one at your feet |
| Grab it | Likely if they have carried the ice core; before level 5 they have not | same grip, same glow | hand buzz, enemies hurry | card: "Grip to take it" |
| Carry it to the altar | Yes: a guide line already exists for the core [Code] | Yes | altar changes colour | fine |
| Claim | Yes: same squeeze as ice [Code] | Yes | "Thunder" on the dial, yellow hand | fine |
| Change to thunder | **Weak point**: B opens a dial today | the chip must show two spells | first cast flares [Code] | quick swap; card names the button once |
| Cast thunder on a cold group | Only if they saw the rune's lightning jump across slowed enemies | frost rim on cold enemies | word "CONDUCT x4" in the damage numbers | card after 3 thunder casts with no jump |
| Cast thunder at a crystal | Curiosity; nothing prompts it | no cue | crystal turns yellow and hums | left to discovery on purpose |

The two risky steps are noticing the mote and changing spell. Both have a fallback above.

### 3.4 Risk and reward, in numbers

All [Calc] from today's numbers plus the proposed rule: **thunder jumps to every cold enemy within 4 m (up to 8), and cold enemies take 1.5x from it.** Both spells at level 1 (40 damage each), a swap of 0.3 s, wave 1 imps with 100 health.

| Situation | Plan | Time | Damage dealt | Verdict |
| --- | --- | --- | --- | --- |
| 1 imp | 3 shards | 0.75 s | 120 | best |
| 1 imp | shard, swap, thunder | about 0.85 s | 40 + 60 | no better: don't combo on one enemy |
| 4 imps | shards only | 3.0 s | 480 | baseline |
| 4 imps | tag each with a shard, swap, one thunder | about 1.6 s | 160 + 240 | all four dead in about half the time |
| 5 imps, ice level 4 | one spray, swap, one thunder | about 0.9 s | 200 + 300 | all five dead: the combo grows with your ice |

Without the 1.5x the combo is no faster than shards at level 1 (the four imps are left on 20 health each and need a shard apiece). I tried that version first and dropped it. A level 1 slow lasts 1.6 s, so about four enemies is the most you can keep cold by single shards; more needs the spray or a longer slow.
| Crystal, enemies arriving now | ice: blast | 0.5 s | 100 each in 5 m | best now |
| Crystal, lane empty | thunder: charge it | 0.3 s | guards the lane for about 12 s | best when you are leaving |
| Storm rune | wake with thunder | you must stand within 7 to 9 m of the tile, in the lane | bigger blast | more reward for standing where it is dangerous |

Reading it: the combo pays only on groups and only if the swap is quick. That is the intended shape. If the swap takes much over half a second, the first tags thaw before the bolt lands and shards win everywhere.

### 3.5 Things that could break it

| Problem | Why it could happen | Guard |
| --- | --- | --- |
| **Shard spam still wins** | 160 damage a second with no thought [Calc] | conduction must beat it clearly on groups of 4+; check with the bot before any person plays |
| **Thunder is just a better shard** | if a jump needs no setup | jumps need cold; without cold thunder matches a shard's damage but has less reach and no slow (40 damage, 7 m) [Code] |
| **Crystal chain clears wave 1** | one shard lights a crystal, the blast lights the next and wakes a rune [Quest] | already limited: 30 s regrow, and imp health passes 100 from wave 2 [Code]; charging a crystal must not make this stronger than 1.5x |
| **Charged crystals as free turrets** | charge all four and hide in the middle | a charged crystal lasts about 12 s, hits lightly, and ice or its own blast ends it |
| **Kiting forever** | you move at 5 m/s, enemies at 3.5 [Code] | not changed by this design; watch for it in telemetry (distance walked per kill) |
| **Storm link done in the break** | no enemies, no risk | runes can only be woken by thunder while a wave is running |
| **Live wall plus bruiser** | bruisers smash walls [Code] | smashing a live wall staggers the bruiser (resets its swing) and ends the wall: a trade, not a lock |
| **Thunder frees frozen bruisers** [Code] | reads as the rule being broken | keep it, but show it: the ice on a bruiser cracks and glows before it breaks. Bruisers become the enemy you shatter, not the one you conduct through |
| **Too many rules** | 5 spells x 8 objects | at most 3 rules a spell; one new rule a wave; hint cards only after the player has seen the thing happen |
| **Never finding thunder** | the mote is far away | the first boss (wave 3) always drops one |

### 3.6 In the headset

**Hands**

| Doing | Right hand | Left hand | Note |
| --- | --- | --- | --- |
| Normal fight | aim and cast | move (stick), dash (stick click) | [Code] |
| Carrying a core or mote | cast, if you carry with the left | carry (grip held) and still steer with the thumb | carrying with the right hand means no casting: a real choice [Unknown: left-hand casting with the core is on the open list] |
| Claim | squeeze | | [Code] |
| Quick swap | tap B | | [Idea]; B is under the right thumb, which is free while aiming |

**Seeing**

- You start in the middle and enemies come from four sides. Anything important must be heard as well as seen. The mote needs a sound that gets louder as you get closer, as the braziers have. [Code: `FIRE_SOUND`]
- A lightning jump is thin and fast. Draw each jump for 0.2 s and keep the cold rim lit for a moment so the eye can follow it. [Idea]
- Lightning flashes: keep the screen flash as low as it is now (0.03 to 0.08 [Code]) and never flash the whole view on a chain.

**Comfort**

- Nothing in this design moves the player. No pulls, no knockback on you. [Rule 10]
- The storm link asks you to cross 32 m fast. That is two dashes and a slide, with the dash vignette already at 0.85. [Quest]

**Buzz**

- One short tick in the casting hand for each jump. Five cold enemies is five quick ticks: you feel the size of the chain without looking. [Idea]
- The mote buzzes softly in the hand that carries it. [Idea]

**Speed budget** (target 11.1 ms at 90 Hz, hard limit 13.9 ms)

| New thing | How to keep it cheap | Must be measured |
| --- | --- | --- |
| Jumps between cold enemies | up to 8 thin strips in one draw call, 0.2 s | yes: 8 jumps in a crowd of 12 |
| Live wall | a colour value on the wall's own material; no new mesh | yes: wall standing plus a thunder cast is two effects at once |
| Charged crystal | a tint and one pooled light | small |
| Mote | one small mesh, one pooled light | small |
| Upright rune light | one quad per awake rune | small |

The 19 ms snare-plus-thunder result [Quest] is the warning. Ice wall plus thunder is the first thing to measure, before any of this is built.

---

## 4. The full example: ice and thunder

Everything here is [Idea] unless marked.

**The one rule: cold carries lightning.** Anything ice has touched lets thunder run along it. On enemies: a bolt jumps to every cold enemy within 4 m, and cold enemies take 1.5x from it.

### Stage 0. Wave 1: ice only

- **You do:** learn to move, aim, cast, charge. Shoot a crystal. Maybe wake a rune. [Code]
- **You see:** if you wake the east or west rune, an enemy steps on it and lightning throws it back. [Quest]
- **New:** the rune's lightning also jumps to any slowed enemy up to 4 m outside the blast. You are shooting ice, so some usually are. You have just watched the rule, and you don't own thunder yet.
- **Mistake:** never touching a rune. **Recovery:** the "Floor runes" card comes back each game until you do. [Code]

### Stage 1. Wave 2 or 3: the mote

- **You see:** after a storm rune fires, a ball of lightning hangs over the tile for 20 s. It crackles, and it is louder close up.
- **You decide:** go and get it now, 16 m out in a gate lane with a bruiser on the way, or finish the wave first and risk it fading.
- **You do:** reach in and grip. It sits in your hand. Enemies hurry toward you, as with the ice core (1.35x speed [Code]).
- **Feedback:** hand buzz, the altar lights yellow, a guide line points home. [Code for the core's line]
- **Mistakes:** carrying with your casting hand and finding you can't shoot; getting hit and dying, which puts it back. **Recovery:** the rune recharges in 18 s [Code] and makes another. If you reach the boss on wave 3 without thunder, the boss drops a mote where it dies.
- **Clever:** wake the rune, freeze the lane with a wall first, then walk in.

### Stage 2. The claim

- **You do:** touch the mote to the altar, clear the wave, squeeze the crystal. Same as ice. [Code]
- **You get:** thunder at level 1. Two spells on the chip. A yellow hand glow.
- **Card, once:** "Cold carries lightning. Hit them with ice first."

### Stage 3. First fights with both

- **You do:** shard, shard, shard, swap, thunder.
- **You see:** the bolt hits one, then runs to every blue-rimmed enemy near it. The damage numbers show "CONDUCT x4". Your hand ticks four times.
- **You decide:** per group. One enemy: just shards. A pack: tag and conduct. A frozen one: shatter it for double, or keep it frozen and conduct through it?
- **Mistakes and what they teach:**
  - Thunder on a group with no cold: one plain hit on one enemy. Teaches that thunder needs setup.
  - Thunder on a frozen bruiser: the ice cracks and it is free. [Code] Teaches that bruisers are for shattering.
  - Waiting too long: a level 1 slow lasts 1.6 s. [Code] Teaches rhythm, and that higher ice levels give a longer window (2.4 s at level 3).
- **Recovery:** every mistake still does some damage and costs under a second.

### Stage 4. The arena answers thunder

You find these by trying. One hint card each, shown only after you have done it once.

- **Storm rune:** woken by thunder, its blast is wider and jumps along cold. You have to stand 7 to 9 m from the tile, in the lane, to do it. [Thunder's reach: Code]
- **Crystal:** thunder charges it. For about 12 s it zaps the nearest enemy passing within 3 m, lightly. Hit a charged crystal with ice and you get a bigger blast.
- **Ice wall (ice level 5+):** thunder makes it live for as long as it stands. Enemies that touch it are shocked. A bruiser that smashes it is staggered.
- **Frost rune:** a frozen group is the best conductor in the game. One bolt runs through all of them.

### Stage 5. The storm link (thunder's puzzle)

- **Goal:** both storm runes awake by thunder at the same time. A bolt arcs over the altar between them and the altar opens for thunder.
- **The catch:** an awake rune fires when an enemy steps on it, and then it is spent for 18 s. [Code] The runes are in the lanes enemies walk down, 32 m apart.
- **You decide:** which rune first; whether to wall a lane with ice, clear it, or just be fast.
- **Mistake:** waking one and getting stuck in a fight. It fires on an enemy. **That is not a loss:** it was a good trap. Try again in 18 s.
- **Clever:** use a frost rune's freeze to stop the lane, or dash-dodge through the pack to carry a 1.5x edge to the far side.
- **It teaches:** timing the lanes and guarding a spot with ice. Both are what the later waves need.

### Stage 6. Choosing

- One claim a wave. Fires give +1 ice. The storm link gives +1 thunder.
- **You decide:** more ice gives longer cold and, at level 5, walls and freezes, which make thunder better too. More thunder gives fork (level 2), chain (level 3) and the ground bolt (level 5+). [Code: `levels.js`]
- There should be no single right answer. Section 5 has the test for that.

### Stage 7. Mastery

- **Live Wire:** do the fires and the storm link in one wave, and for the next wave lightning jumps twice as far.
- **Signs of mastery:** tagging with a spray instead of single shards; conducting through a frost rune's freeze; charging a crystal on the way past; never using thunder on a lone enemy.
- **The real test:** a situation the game never showed. Examples in section 5, experiment 6.

### The same pattern for the other three

Sketches only. Each one needs its own pass like the one above, and its level sketches approved first.

| | Meteor | Beam | Snare |
| --- | --- | --- | --- |
| One thing | breaks and pushes | passes through | gathers and holds |
| Home in the arena | braziers | crystals and high ground | rune tiles |
| You witness it when | a blast throws an enemy into a burning brazier and it catches fire | a crystal's blast is seen through an ice wall and splits | a bruiser stuck on a rune takes the whole blast |
| You take | an ember from that brazier | a shard of light from a crystal that blew while charged | a root from a spent rune |
| Its mark | burning ground | (none: it reads other marks) | held |
| With ice | breaks walls into flying ice; bigger shatter; uses the cold up | splits into a fan through an ice wall | holds enemies on the ice |
| Its puzzle teaches | pushing enemies where you want them | lines of sight across the arena | making enemies stand where the trap is |

---

## 5. How to find out if it works

### 5.1 What success looks like

| # | Measure | Pass | Redesign if |
| --- | --- | --- | --- |
| 1 | New players who have thunder by the end of wave 3 without the boss drop | 3 of 5 | 1 or fewer: the mote can't be seen or isn't inviting |
| 2 | Thunder casts that jump at least once, after a player's first 10 | over half | under a quarter: the rule isn't understood |
| 3 | Thunder casts on a lone enemy with no cold, late in a run compared with early | falls by half | flat: no learning |
| 4 | Time from the last ice tag to the thunder hit | median under 1.2 s | over 1.6 s: the cold has run out before they can use it; fix the swap or lengthen the slow |
| 5 | Share of all casts that are thunder, wave 4 on | between 20% and 60% | under 10% (ignored) or over 80% (it replaced ice) |
| 6 | Players who try thunder on a crystal, rune or wall without a hint | 3 of 5 | 1 or fewer: the objects don't invite it |
| 7 | Split of claims between ice and thunder across runs | neither above 75% | one always chosen: the choice is fake |
| 8 | Frame time in a real wave with both spells | mean 13.9 ms or less, 2 or fewer frames over 25 ms a cast | over: cut jumps, then the live wall |
| 9 | Can the player say the rule in their own words afterwards | 4 of 5 say something like "ice first, then lightning spreads" | they describe buttons, not a rule |

### 5.2 Experiments, cheapest first

1. **Swap time (before building anything).** Five people, in the headset, change spell with today's dial ten times in a mock fight. Then with a tap of B. If the tap isn't under half a second, go straight to two hands.
2. **Frame time (before building anything).** Turn thunder on behind a debug flag. Measure on the Quest: shards and sparks alternating; an ice wall standing with a spark and with a ground bolt on top. Two runs each, as in `quest-measure`.
3. **Bot balance.** The bot that never misses plays waves 1 to 6 three ways: shards only, thunder only, tag and conduct. Conducting should clear groups of four or more at least 25% faster than shards, and lose on single targets. If shards still win, raise the 1.5x, not the number of jumps.
4. **Paper rule test.** Show five people a 20 s clip of a storm rune's lightning jumping across slowed enemies. Ask "what just happened?" If they can't say, the look needs work before the code does.
5. **First play, thinking aloud.** Five new players, three runs each, no coaching. Record measures 1 to 7 and what they say.
6. **Transfer test.** After those runs, three set-ups the game has never shown, with no hints:
   - Enemies behind a pillar where a straight shot can't reach. (An ice wall round the pillar carries a bolt to them.)
   - A boss that won't stay frozen. (Its 4 s chill still counts as cold.)
   - Ten imps and a charged crystal behind them. (Ice on the crystal.)
   Pass: 3 of 5 solve at least two.
7. **Choice test.** After 10 runs each, look at measure 7. Then ask why they chose.
8. **Feel.** Dash, carry, squeeze and the jump ticks, by a person wearing the headset.

### 5.3 What to record

Kept on the device only (the same place the hints are saved). Shown on the game-over screen or copied out by hand. Nothing is sent anywhere.

| Event | Fields |
| --- | --- |
| cast | spell, level, charged or tapped, overcharged, hits, kills |
| swap | from, to, how (tap, dial), seconds since last cast |
| mark made | cold tag, live wall, charged crystal; where |
| mark spent | by which spell, how many enemies, seconds since it was made |
| jump | count for the cast, damage |
| object | which crystal, rune or brazier; which spell; what it did |
| carry | what, which hand, seconds, dropped or placed |
| claim | wave, element, which puzzle |
| hurt and death | by what, where, health before |
| position | which zone (A to D on the map), once a second |
| hint | card, shown, done or timed out (the coach already tracks this) [Code] |
| frame | mean and worst over each wave |

### 5.4 What would mean "start again"

- The swap can't be made quick, and two hands feels bad. Then combos between spells are the wrong base for VR and each spell should stand alone.
- People enjoy shard spam more than setting things up, even when setups win.
- Two effects at once can't be held under 13.9 ms. Then keep the marks but allow only one spell effect alive at a time.

---

## 6. Where this design is weakest, and what I changed

| Weak point | What I did about it |
| --- | --- |
| **"Frozen conducts" would be locked until wave 5.** Shards don't freeze. [Code] | Changed the rule to **cold** (slowed or frozen). It works from the first shard. |
| **The claim blast as the "first lesson".** Claims mostly happen in the break, with no enemies near. [Code] | Dropped it. The lesson is the storm rune's own lightning jumping across slowed enemies, which you watch before you own thunder. |
| **A thunder puzzle that copies the braziers** (charge four crystals at once). | Replaced it with the storm link: two targets that enemies can spend. It teaches lane control. It is still "do N things in time"; if testers call it the same puzzle, the alternative is a conduction puzzle with an ice wall from a charged crystal to its rune (6.5 m apart), which needs ice level 5. |
| **Everything goes through ice.** The matrix is one row and one column. Ice becomes compulsory and the other pairs have nothing. | Accepted for two spells: ice is the first spell everyone has. Not acceptable at five. Rule for later: each new spell must also answer one mark that isn't ice (a charged crystal, a held enemy, burning ground). |
| **Switching speed is assumed.** | Made it experiment 1, before any building. |
| **Thunder frees frozen bruisers**, which looks like the rule failing. | Kept as a deliberate exception with its own look, and it gives bruisers a clear answer (shatter). If testers read it as a bug, change bruisers to conduct once and then break out. |
| **The ladder is too long.** | Not solved here. Suggest each claim gives two levels once a second spell is in, and test it with measure 7. |
| **Charging is worse than tapping for damage.** [Calc] | Left alone on purpose: with thunder, charging has a new job (longer cold, walls to make live). Check in experiment 3 that charged ice plus thunder beats tapping. |
| **The mote can be missed.** | Boss drop on wave 3 as a sure path. |
| **This note has numbers nobody has played** (4 m jumps, 1.5x on cold, 12 s charge, 20 s mote). | All marked [Idea]. They are starting points for the bot and the playtests, not decisions. |

---

## 7. What I recommend, in order

Nothing below is started. Each step ends with a test, and a later step isn't worth doing if an earlier test fails.

| Order | Step | Size | Test |
| --- | --- | --- | --- |
| 1 | Measure swap time and two-effect frame time with thunder behind a debug flag | small | experiments 1 and 2 |
| 2 | Cold carries lightning: thunder jumps between slowed or frozen enemies; frost rim; "CONDUCT" number; hand ticks; quick swap on B | medium | experiment 3, then measure 8 |
| 3 | Storm runes show the rule (their lightning jumps along cold) and leave a mote; the altar grants thunder; boss drop | medium | experiments 4 and 5, measure 1 |
| 4 | The arena answers thunder: storm rune, crystal, ice wall | medium | measure 6, experiment 6 |
| 5 | Storm link puzzle; one claim a wave by element; dodge edge for any spell | medium | measure 7 |
| 6 | Live Wire; the record of events on the device | small | |
| 7 | Meteor, then beam, then snare, each with its own design pass and approved level sketches | large | only after steps 2 to 5 pass |

Step 2 is the heart of it. If tagging with ice and conducting with thunder isn't fun in a plain wave, none of the rest will save it, and it is cheap to find out.

---

## 8. Added 2026-12-19: how big, and things in the air

Owner asked: how large must the arena be to fit the other spells, and can there be things in the air that the other powers use? Design only, nothing built.

### 8.1 Size

**Reach is not the problem.** The floor is 24 m in radius because thunder's longest cast is 24 m. Each spell's longest cast is 15 to 26 m, so from the centre they already cover the floor. [Code: `layout.ts:24`, `levels.js`, `settings.js`]

**Room for each spell's "home" is the problem.** The band from 15 to 21 m already holds four crystals (5 m blasts), four runes, four braziers and two ruins, and their circles overlap (see the map). Three more spells each need a home object and a puzzle spot.

**Recommendation: 30 m radius (60 m across), wall at about 36 m.** [Idea]

| Size | Floor area | What it gives | Cost |
| --- | --- | --- | --- |
| 24 m (today) | 1,810 m2 | nothing new | none |
| **30 m** | 2,830 m2 (+56%) | one new ring, 23 to 29 m out, for the new homes | imps walk 6 m more: about 2.7 s longer at wave 1 |
| 40 m | 5,030 m2 | two new rings | the far side is out of every spell's reach; a crossing takes 16 s at 5 m/s; enemies need 7 s more |

Past about 30 m the edges go dead: you can't hit them from the middle and enemies never fight there. To keep the pace, enemies would start a little faster or the first wave's wait would shorten. That needs a bot run. [Unknown]

### 8.2 Things in the air (first idea; the owner meant platforms to jump on, see section 9)

One rule keeps it simple and comfortable: **what hangs above reacts to what you cast beneath it or shoot at it.** Shards and sparks fly where the hand points, so they can hit things in the air. Pillars, the crown, the ground bolt, the snare and the meteor are aimed on the floor, so they act on whatever is above the spot. [Code: `ShardSystem.ts`, `AimSystem.ts`]

Keep everything 3 to 6 m up and at least 8 m from where you stand, so you never look up more than about 30 degrees. [Idea, comfort]

| Thing in the air | Where | Ice | Thunder | Meteor | Beam | Snare |
| --- | --- | --- | --- | --- | --- | --- |
| **Hanging fire bowl** on a chain | over each gate lane | freezes it: it drops as an ice block on what is below | | knocks it swinging: it spills fire along the lane | | |
| **Sky crystal**, floating | over the new outer ring | | strikes it: the bolt forks down to cold enemies beneath | | passes through and splits toward the floor | pulls it down to become a floor crystal |
| **Chain** between two pillar tops | across the mid ring | frost makes it sag as a low barrier | a bolt runs its whole length and drops on what stands under it | breaks it: it falls as a line of damage | | |
| **Floating stone** | near the ruins | an ice step reaches it | | | a high, clear line of fire | |

Each spell gets one or two answers, no more. Flying enemies would be the natural next step but they are an enemy, not a map feature, and they need their own design.

Costs to check first: each hanging thing is more to draw (empty arena is 11.1 ms [Quest]); and a person must judge whether looking up in a fight is comfortable. [Unknown]

---

## 9. Added 2026-12-19: the sky course

Owner: "more of an obstacle course or different platforms you have to jump on or to". Design only, nothing built.

### 9.1 What the game already has

- **A jump** on the A button, about 1.3 m high. [Code: `enableJumping`; emulator reading in `Phase_14_EarnPower/Plan.md:194`]
- **The first piece of a course.** Cast pillar ice on a frost mark and an ice step rises (1.2 m, or 2.4 m at a tall pillar). You ride it up, jump to the pillar top (1.94 m or 2.94 m) and take the ice core. [Code: `iceStep.js`, `stairsSpot.ts`]
- **Two ruin platforms** 0.9 m high. [Code]
- **A dash** of 4.3 m along the ground. [Quest] Whether it works in the air has not been tried. [Unknown]

So the course is an extension of puzzle 2, not a new kind of thing.

### 9.2 The idea: each spell is a way to cross

The course is a chain of stone platforms rising from the floor to a shrine in the air. Plain jumps get you part of the way. Each gap after that needs one spell, and each spell crosses in its own way. This is the same "one thing each" rule as section 2.

| Spell | Its one thing | How it gets you across | Already built? |
| --- | --- | --- | --- |
| Ice | holds | raises an ice step or a short ice bridge on a frost mark; it lasts while the ice lasts | the step is built [Code]; the bridge is new |
| Thunder | travels | strike a rod and a lift platform rises, or a floating stone glides along its rail, for a few seconds | new |
| Meteor | breaks | smash the chain of a hanging slab and it drops to become a step; break a blocked doorway | new |
| Beam | passes through | hold the beam between two crystals and a bridge of light stands while you hold it | new (the held beam exists at level 4 [Code]) |
| Snare | gathers | pull a drifting platform to you and hold it still | new |

**Spells are found on the course.** The next spell's pickup waits at the top of the section the spell before it opens. Ice gets you to thunder's perch. Thunder's lift gets you to meteor's. This replaces "the storm rune leaves a mote" from section 4 as the main way to find a spell; the boss drop stays as the sure path.

### 9.3 Where it goes

- **In the new outer ring** (23 to 29 m out, section 8.1), as four short sections, one per quarter, each starting from the floor near a gate and ending on a ledge of the outer wall.
- **Linked to what is there:** the two ruins and the four climb pillars become the first steps, so the middle of the arena joins the course.
- **Heights:** first steps at 1 to 2 m, the top at about 5 m. Gaps of 2 to 3 m, well inside a running jump at 5 m/s. [Calc; must be tried]

### 9.4 Why it has to be done during a fight

If you could do the course in peace it would be a separate mini-game. Three rules tie it to the combat:

1. **Platforms don't make you safe.** Enemies below already reach you on low ground [Code: `highGroundReach`]. Higher stones crumble a few seconds after you land, so you can't camp. Stalkers can leap onto them; the boss's bolts reach them. [Idea]
2. **Carrying something down** makes enemies hurry, as with the ice core (1.35x). [Code]
3. **Your crossing spell is your fighting spell.** An ice wall used as a bridge is not blocking a lane. That is the decision.

### 9.5 Risks, honestly

| Risk | Why | What to do |
| --- | --- | --- |
| **Feeling sick** | jumping, falling and moving platforms are the motions most likely to upset people in VR; rule 10 says never move the camera without the player | keep jumps short and player-started; lifts move slowly and straight; a vignette on lifts and falls like the dash's; **a person must try one jump and one lift before the course is built** |
| **Falling off is annoying** | a miss drops you into the fight | no fall damage; every section can be restarted from the floor in seconds |
| **A safe perch returns** | this was a real bug on the ruins until 2026-12-19 | crumbling stones, and a bot test that stands on each platform for 20 s |
| **Moving platforms may not carry you** | the ice step lifts you straight up [Code]; sideways carrying has never been tried in IWSDK here | test one gliding stone first [Unknown] |
| **Frame time** | more stone to draw and collide with | merge the platforms into few meshes; measure on the Quest before adding more than one section |
| **Missing by a hair** | judging a landing in VR is hard | landing spots a little wider than they look; a ring on the stone shows where you will land |

### 9.6 Build order, if this goes ahead

1. One plain section with no spells: ruin, three stones, wall ledge. A person jumps it in the headset. This answers the comfort question for almost no work.
2. The ice bridge on a second frost mark.
3. Widen the floor to 30 m and place the four sections.
4. Thunder's lift, then the others as each spell is turned on.

---

## 10. Added 2026-12-19: kinds of platform and things to climb

Owner: "more things like different platforms you can jump on, things you can climb". A list to choose from. Design only, nothing built.

"Engine" says how much new groundwork each needs:

- **Ready:** works with what the game does today (solid ground you stand on, or ground that rises under you like the ice step). [Code]
- **New:** needs something never tried here. The engine (IWSDK 0.5.3) has a jump and nothing for climbing with your hands, and nothing here has carried the player sideways. [Code: no climbing in `@iwsdk/locomotor`; Unknown]

### 10.1 Platforms to jump on

| Platform | What it does | Spell that changes it | Engine |
| --- | --- | --- | --- |
| **Stepping stones** | fixed stones at rising heights, 2 to 3 m apart | none: plain jumping | Ready |
| **Crumbling slab** | cracks when you land, falls after 2 s, comes back after 10 s | ice freezes it solid for a while | Ready |
| **Riser** | a column that goes up and down on its own timer | thunder speeds it up; ice stops it at the top | Ready (it is the ice step with a timer) |
| **Sinking stone** | sinks slowly under your weight | ice holds it up | Ready |
| **Spinning ring** | a wide ring of stone turning slowly round a pillar, with gaps | snare stops it | New (turns you with it) |
| **Glider** | a stone that slides along a rail between two posts | thunder starts it; snare stops it where you want | New (sideways) |
| **Bounce pad** | a rune that throws you up 3 m when you step on it | thunder charges it to throw higher; ice wakes it, like the runes now | New (launch); comfort risk |
| **Hanging slab** | a slab on a chain, too high to reach | meteor breaks the chain and it drops into place | Ready once dropped |
| **Light bridge** | a bridge that exists only while a beam passes through both its crystals | beam | Ready (solid on, solid off) |
| **Frost path** | a line of frost marks: each pillar cast raises a row of steps | ice (level 5+) | Ready (built for one step) |
| **Wall ledges** | narrow ledges along the outer wall, linking the sections into one loop round the arena | none | Ready |
| **Seesaw** | one end goes up when something heavy lands on the other | knock a bruiser onto it with meteor or a storm rune | New |

### 10.2 Things to climb

| Climbable | How you climb it | Spell that changes it | Engine |
| --- | --- | --- | --- |
| **Stairs and ramps** | walk up | none | Ready |
| **Broken pillar stack** | drums of a fallen pillar as big steps: jump, jump, jump | meteor topples a standing pillar to make one | Ready |
| **Ice ladder** | a wall of ice with ledges: jump from ledge to ledge | ice makes it on a frost mark on a wall | Ready |
| **Chain or vine** | grab with the grip and pull yourself up, hand over hand | thunder makes a chain live, so enemies can't follow | New (hand climbing) |
| **Handholds on a wall** | grab glowing holds and pull | ice adds holds; they melt | New (hand climbing) |
| **Lift** | stand on it, it carries you up | thunder powers it for a few seconds | Ready (straight up) |
| **Zip line** | grab a ring and slide down a cable to the far side | snare can catch you part way | New; comfort risk |
| **Pole** | grab and slide down fast: a quick way back to the fight | none | New |

### 10.3 What I would pick first

A good first set uses only "Ready" pieces, so it can be tried in the headset quickly:

1. Stepping stones, a crumbling slab and wall ledges: the plain course.
2. A riser and a lift: the first moving parts, both straight up.
3. A broken pillar stack and stairs: two easy ways up, so nobody is locked out by a hard jump.
4. A frost path and an ice ladder: ice becomes the course-building spell.

Then one test each for the two "New" abilities, because many items depend on them:

- **Hand climbing** (chain, handholds, zip line, pole). Climbing by hand is usually comfortable in VR because your own arm causes the movement, and it gives the left hand a job while the right hand casts. But the player may only be moved through the game's locomotion system (rule 8), and whether that allows smooth hand-pulled movement is not known. [Unknown]
- **Being carried sideways** (glider, spinning ring, seesaw). [Unknown]

One more thing to check: the engine has a "max drop distance" setting of 2 m. I have not confirmed what it limits. If it stops you stepping off a ledge higher than 2 m, it has to be raised for a 5 m course. [Unknown]

---

## 11. Added 2026-12-19: the 10x version, "Climb the Tempest"

Owner: "make this idea 10x better". Design only, nothing built. This replaces sections 9 and 10 as the main idea; their lists become the parts bin.

### 11.1 What was wrong with the idea so far

Sections 9 and 10 were a jumping course placed round the edge of a wave shooter. Three problems:

1. **Two games side by side.** You fight, or you jump. Nothing forces them together.
2. **A list of parts with no reason.** Twenty kinds of platform, and no answer to "why is this here?"
3. **No shape to a run.** The game is endless waves. A course on the side doesn't change that.

### 11.2 The idea in one line

**The storm is tearing the arena into the sky, and your spells are how you climb it.**

![Side view](climb-side-view.svg)

Three rules carry it.

### 11.3 Rule one: the arena is the course

Nothing is added to the map. The storm rips up what is already there.

- The game is called Arcane Tempest Arena. Today the tempest is only a name.
- After each boss dies, a layer of the ruins tears loose and hangs in the air: pillar drums, wall pieces, a gate top, slabs of the floor. [Idea]
- The pieces are ones the arena already builds in code (pillars, wall segments, gateposts, rubble). [Code: `src/arena/`]
- So the course grows as the run goes on, and you watch it happen. Wave 1 is a flat courtyard. By wave 9 it is a spiral of wreckage with a light at the top.

### 11.4 Rule two: the fight makes the footholds

This is the part that makes it one game instead of two.

**Anything you freeze is ground you can stand on.**

- A frozen imp is a 1.0 m step. A frozen bruiser is a 2.2 m step. A frozen boss is a 3.6 m tower. [Heights: Code, `enemyKinds.js`]
- Your jump is about 1.3 m, so the chain works out: floor, imp, bruiser, ledge at 3.4 m. You need the enemies to get up there. [Calc]
- An ice wall is a walkway. A frozen brazier is a step. [Idea]
- The ice step that already rises under you is the same rule, built once. [Code: `iceStep.js`]

It ties straight back to the choice in section 2:

| You have a frozen bruiser. You can... | You get | You lose |
| --- | --- | --- |
| Shatter it with a shard | double damage and a burst [Code] | your step |
| Run lightning through it | every cold enemy near it is hit, and it stays frozen [Idea] | nothing, but less damage on the bruiser |
| Jump on it | a way up | the kill, for now |

Each spell also moves **you**, with the same one-thing as before:

| Spell | In a fight | For climbing |
| --- | --- | --- |
| Ice (holds) | freezes, walls | what it freezes is ground |
| Thunder (travels) | jumps along cold | powers lifts; hold a live chain and ride it up |
| Meteor (breaks) | knocks back, shatters | drops hanging pieces into place; topples a pillar into steps |
| Beam (passes through) | pierces a line | a bridge of light while you hold it |
| Snare (gathers) | holds enemies | a grapple: pull a floating piece to you, or yourself to it |

### 11.5 Rule three: the climb is the run

- **The altar rises.** It is on the floor in waves 1 to 3, at about 4 m in waves 4 to 6, and near 9.5 m in waves 7 to 9. Claiming your power means climbing to it. [Idea]
- **Three acts, three bosses.** Each boss kill lifts the next layer and the altar with it. [Bosses every third wave: Code]
- **An ending.** After the third boss, the Eye of the tempest opens at 12 m. Reach it and the run is won. The game has no way to win today. [Code: waves never end]
- **A second score.** Best height, next to best wave. [Idea]
- **You always come back down.** Enemies still come in through the gates, so the ground stays the battlefield, and the frozen enemies you need are down there.

| Act | Waves | Top height | What you climb with | Reward for the boss |
| --- | --- | --- | --- | --- |
| 1, the ground | 1 to 3 | 2 to 3.4 m | jumps, ruins, pillar tops, frozen imps (frost runes freeze them from wave 1 [Code]) | the first layer lifts; thunder is up there |
| 2, the low sky | 4 to 6 | 5 m | ice steps and walls (level 5), frozen bruisers, thunder lifts | the second layer lifts |
| 3, the high sky | 7 to 9 | 9.5 m | everything, combined | the Eye opens |

### 11.6 Why this is ten times better, not just bigger

| Before (sections 9 and 10) | Now |
| --- | --- |
| A course next to the fight | The fight builds the course |
| Platforms placed by a designer | Platforms are the arena, torn loose where you can see it happen |
| 20 kinds of platform to learn | One rule: frozen is ground |
| Endless waves | Three acts and a way to win |
| The other spells get "a use" on the course | Each spell moves you the same way it moves the world |
| Old ground loses value as you go up | You must come back down for enemies to freeze |

### 11.7 Where it is weakest

| Weak point | Why | What to do |
| --- | --- | --- |
| **Freezes are too short to stand on.** | Pillar ice freezes an imp for 1 to 2 s and a bruiser for half that. A frost rune gives 3.5 s (bruiser 1.75 s). [Code: `levels.js`, `settings.js`, `iceWeak`] | An enemy stays frozen while you stand on it, up to about 3 s, and cracks loudly before it gives way. This is the number most likely to need changing. |
| **Standing on enemies may not be possible.** | The game has one piece of moving ground (the ice step). A step on top of each frozen enemy is new. [Unknown] | Test one frozen imp first. If it can't be done, the fallback is "a frozen enemy leaves an ice block for 3 s when it thaws". |
| **Height and falling in VR.** | 12 m up will frighten some people and falling can make people feel sick. | No fall damage. A soft slow fall with the dash's vignette. Try 2 m, then 5 m, with a person, before designing higher. |
| **A safe perch.** | Enemies can't follow you up. This was a bug on the ruins. | Torn-loose pieces crumble a few seconds after you land. Stalkers leap to them. The boss's bolts reach them. Bot test: stand on each piece for 20 s. |
| **Riding and grappling move the player.** | The player may only be moved through the locomotion system (rule 8), and the engine has no climbing. [Code] | Thunder's lift is straight up, like the ice step, so it is safe to plan. The chain ride and the grapple are separate experiments. |
| **It is a lot of work.** | Rising layers, a rising altar, an ending. | The order below proves the fun with almost nothing, then adds one act at a time. |
| **It changes what the game is.** | From endless survival to a climb with an ending. | The owner's call. Endless mode can stay as a second mode after a win. |
| **Frame time.** | Floating wreckage is more to draw. Real play already peaks near 300 draw calls. [Quest] | Each layer is a few merged meshes, with simple unseen boxes to stand on. Measure after act 1. |

### 11.8 The smallest test that proves it

One afternoon's worth, and it answers the biggest question:

1. A frozen imp can be stood on.
2. One ledge floats at 2.2 m beside the north frost rune.
3. Wake the rune, let it freeze a group, hop imp to ledge.

If that hop feels great in the headset, the whole idea is alive. If it feels bad or can't be built, nothing else here should be started.

Then, in order: act 1 (first layer, thunder on top) → the rising altar → act 2 with the lift → the Eye.

---

## 12. Added 2026-12-19: what else besides floating stones

Owner: "more floating stone, what else can we add". Ideas only, nothing built. Grouped by what they give the player. "Ready" and "New" mean the same as in section 10.

| Group | Thing | What it does | Engine |
| --- | --- | --- | --- |
| **More ways up** | Frozen fire | a frozen brazier is a step (1.5 m bowl) for as long as it stays frozen | Ready |
| | Ice wall walkway | walk along the top of your own ice wall | Ready |
| | Ice ramp | pillar ice cast up a slope mark makes a ramp instead of a step | Ready |
| | Thunder lift | a stone that rises while charged | Ready |
| | Chains | grab and pull yourself up | New |
| **Things up there** | Sky crystal | shoot it from the floor: it falls and blasts where it lands | Ready |
| | Storm rod | a rod on a high stone; thunder into it strikes every cold enemy below | Ready |
| | Hanging bell | hit it and every enemy in the arena turns to look at it for 3 s | Ready |
| | Healing spring | a small pool on a high stone gives health back, once a wave | Ready |
| | Lookout | from the top stone, enemies and awake runes glow through walls | Ready |
| **Things to bring down** | Hanging slab | break its chain and it drops on enemies, then stays as a step | Ready |
| | Loose pillar | knock it over to crush a lane and make a ramp | Ready |
| | Rubble pile | a floating heap; shatter it and it rains down | Ready |
| **Moving ground** | Drifting stone | slides slowly between two points | New |
| | Wind lane | a column of storm air that carries you up when you step in | New; comfort risk |
| | Zip line | slide from a high stone back to the floor | New; comfort risk |
| **Danger up high** | Lightning strike marks | the storm marks a stone 2 s before it is hit: move or dodge | Ready |
| | Stones that crumble | so nobody camps | Ready |
| | Stalker perches | stalkers leap up to high stones after you | Ready (they leap already) |
| | A flying enemy | circles high stones and dives | New enemy |
| **Secrets** | Hidden stone | only shows while frost is near it | Ready |
| | Mirror stone | sends a shard or a beam on at an angle, to hit things round corners | Ready |

Suggested first five, all "Ready": frozen fire as a step, ice wall walkway, sky crystal, hanging slab, lightning strike marks. Together they give a way up, a reason to go up, something to bring down and a reason not to stay.

---

## 13. Added 2026-12-19: things to explore (the owner's direction)

The owner did not like the fighting tricks in sections 8 to 12 ("I want more objects to be able to explore"). Asked what kind, the answer was: **big things to climb on, hidden things to find, things to touch and use, and all of it during the fight.** Ideas only, nothing built. A clickable map of them is `explore-map.html`.

| Kind | Ideas |
| --- | --- |
| Big things to climb on | a fallen giant statue (arm as a ramp, shoulder 3 m, head 5 m); a broken bridge 4 m high with a gap to jump; a three-floor watchtower (8 m); a walk along the top of the wall all the way round |
| Hidden things to find | relics that boost you for the rest of the run (in the giant's hand, under the bridge, behind a cracked wall, on the tower top, behind a locked door whose key a bruiser carries); eight story stones |
| Things to touch and use | gate levers that shut an entrance for 20 s; two ballistas on the wall; a great bell that makes every enemy turn; a beacon to light; torches to carry and throw; urns to throw or shoot |

Facts that bear on building it:

- **Grabbing is already switched on** in the engine (`"grabbing": true` in `iwsdk.config.json`), so levers, torches, urns and chest lids have something to build on. [Code]
- **Everything must be built in code** (no model files). A statue made of simple stone blocks is possible; a detailed one is not.
- **Enemies only know how to walk round pillars** (`impWalk.js`). Big objects on the floor need them to find a way round, and stairs need them to climb or to wait below. This is the largest piece of new work. [Code]
- **High places must not be safe.** The ruins had this bug until 2026-12-19. Stalkers leaping up and enemies using the stairs are the likely answers. [Code]
- **Frame time** has to be measured as each big object goes in. [Quest: 11.1 ms empty today]

---

## 14. Added 2026-12-19: the story, and how the places teach the spells

Owner's challenge to section 13: "how does any of this reveal the other spells or help you learn about the game, or what story does it tell?" Fair: section 13 was a pile of objects. The game has no story text today beyond its title. [Code: `title.uikitml`, `index.html`] Ideas only, nothing built.

### The story, in five lines

1. Five mages guarded this courtyard. Each had mastered one kind of magic.
2. Together they kept a great storm sealed under the altar.
3. The seal broke. The storm got out, the mages fell, and the creatures at the gates are what came through with it.
4. Each mage's power is still at the place where they made their last stand.
5. You are the ice mage's apprentice, the last one left. Find the other four powers, bring them to the altar, and seal the storm again.

That gives the run a reason (the waves are the storm getting stronger), a goal (seal it), and an ending.

### One place for each spell

Each big thing on the map becomes one mage's last stand. The damage that mage's magic did is still there, so the place **shows** what the spell does before you own it.

| Place | Whose | What you see there | What that teaches | How you get the spell |
| --- | --- | --- | --- | --- |
| Altar and fires (built) | Ice, your teacher | fires that can be frozen, frost on the stone | ice holds things still | you start with it |
| Watchtower | Thunder | burn lines that jump from the tower's iron rod to chains, to a bell, to spears stuck in the ground | lightning jumps from one thing to the next | climb to the top and wake the rod |
| Fallen giant | Meteor | a crater under the statue, every loose stone thrown outward from it, the wall cracked behind | a meteor breaks things and throws them back | climb into the chest, where the ember still glows |
| Broken bridge | Beam | one perfectly straight cut through the bridge, a pillar behind it and the wall behind that | a beam goes through everything in a line | walk the bridge to the cut and take the lens lying there |
| Great bell | Snare | roots wound round the bell and round a stone creature, still held mid-step | a snare holds things in place | free the bell and take the root |

### Three steps at each place: see, do, read

- **See.** The marks tell you what happened, with no words.
- **Do.** The place holds the first thing to try the new spell on. At the tower, a row of old spears: hit one and the bolt runs down the row.
- **Read.** A story stone at the place says it in one line. "She called the storm down the tower and it leapt from spear to spear."

### What the hidden things become

- **Eight story stones:** the five lines above, plus three more that explain the twist below.
- **Relics:** each mage's own belongings (a ring, a book, a mask). Each gives a small boost and says something about who they were.
- **The locked door:** the sixth guardian's room. The boss that returns every third wave was the sixth guardian, the one who broke the seal. The key it carries opens its own room.

### What still has no purpose

Levers, ballistas, urns and torches are fun to use but teach nothing about spells and tell no story. Either they get a reason (the guardians' old defences, mentioned on a stone) or they are left out. The wall walk is only a road between the places.

### The order of a run

| When | Where the story sends you | What you gain |
| --- | --- | --- |
| Waves 1 to 3 | altar and fires, then the watchtower | stronger ice, then thunder |
| First boss | the sixth guardian appears | the first key |
| Waves 4 to 6 | the giant and the bridge | meteor and beam |
| Waves 7 to 9 | the bell, the locked room | snare, and the truth about the seal |
| After the third boss | back to the altar with all five | seal the storm: the run is won |

---

## 15. Added 2026-12-19: the 10x version of the story, "The Held Moment"

Owner: "make it 10x better" (of section 14). Ideas only, nothing built. The clickable map `explore-map.html` now shows this version.

### What was weak in section 14

- The story had already happened. You arrived afterwards and read about it on stones.
- Scorch marks and craters are scenery. You look at them once.
- The places taught a spell by hinting at it, not by showing it.
- Levers, ballistas and urns had no reason to exist.
- Nothing explained why the waves get harder.

### The idea

**When the storm broke loose, your teacher froze the whole courtyard in that same second. You are walking round inside that second.**

- Every spell is caught halfway through being cast: a lightning bolt stopped mid-strike, a meteor hanging over a stone giant, a beam of light halfway through cutting a bridge, roots mid-lash round a bell.
- The four mages stand frozen at their posts, mid-cast. Your teacher is frozen at the altar, holding it all.
- The creatures are frozen in the gates, mid-charge.

One rule for the whole game: **touch a frozen thing and squeeze, and its moment finishes.** (The squeeze is the gesture the altar crystal already uses. [Code: `AltarSystem.ts`, `CRUSH`])

### What that one idea does

| Question | Answer |
| --- | --- |
| How do you find a spell? | Climb its frozen moment to the mage and set it free. |
| How do you learn what it does? | You watch it finish, full size, right in front of you. The lightning jumps spear to spear. The meteor lands and throws the ground outward. The beam goes through three things. The roots close and hold. |
| What do you climb? | The spells themselves. The frozen bolt is a crooked staircase. The frozen beam is the walkway across the gap. The stones hanging round the meteor are stepping stones. The roots are a ladder. |
| What is there to find? | Small held moments: a book mid-fall, a bird over the wall, a thrown spear. Touch one and it finishes. Each is a second of someone's life, with nothing to read. |
| What is there to use? | Moments someone else started: a gate caught halfway down, a crossbow bolt hanging in a lane, a wall caught mid-fall. Each can be set free once. |
| Why do the waves get harder? | Every moment you free cracks the ice a little more, and more of the frozen crowd wakes. Your own progress causes it. |
| How do you know what is coming? | The next wave is standing in the gates where you can see and count it. The boss is frozen in the north gate from the first second, with more of it free each wave. |
| What is ice for, in the story? | It is the same magic that is holding everything. Hit something that has started moving and it stops again for a few seconds. |
| Does the map change? | Yes, for good. The meteor leaves a wreck you can fight on. The cut bridge becomes a ramp. The fallen wall becomes a way up. |
| How does it end? | Bring all four powers to your teacher and finish the seal she started. |
| Is there a twist? | The boss was the sixth guardian. Its key opens a room with one more frozen moment: the second the seal was broken, and why. |
| Why play again? | You choose which moment to free first, and that changes the map and the waves. |

### Why it can be built from what exists

- Each spell already builds its own shapes in code: the lightning strands, the meteor and its chunks, the beam, the snare's column. A frozen version is the same shape standing still, with no particles, which is the cheap part. [Code: `src/abilities/*Ability.js`]
- A single top-level cast of each spell measured 11.1 to 11.3 ms on the Quest, so one "moment finishing" at a time fits. [Quest, Phase 11]
- The squeeze gesture, the frozen look for enemies, and the freeze rules exist. [Code]

### Where it is weakest

| Weak point | What to do |
| --- | --- |
| Climbing on thin, odd shapes (a lightning bolt) | Make them thicker than the real spell and give them simple unseen steps to stand on. Try one in the headset first. |
| The map changing mid-run means enemies need new routes | This is the biggest piece of work. Start with the tower, which changes nothing on the floor. |
| No voices (sounds are made in code) | Tell the story by what you see finishing. One short line of text at most per moment. |
| Each "moment finishing" is a big effect | One at a time only, and measure each on the Quest. |
| It is a new game shape: a run with an ending | The owner's call. Endless waves can stay as a second mode. |

### The smallest test

One frozen lightning bolt beside a short tower, with a frozen figure at the top. Climb it, squeeze, watch the bolt finish down a row of spears, and thunder is yours. If that one minute feels good in the headset, build the rest. If not, stop.

---

## 16. Added 2026-12-19: the owner's element plan

Owner: "meteor also burns, that's fire; beam is air, which pushes back; not sure I want snare. I am also thinking make lightning an advanced form of fire, and adding earth and turning snare into an earth spell."

This replaces the five-spell list used in sections 2 to 15 (ice, thunder, meteor, beam, snare). Nothing is built.

### The plan as stated

| Element | Spell today | Its one thing | Advanced form |
| --- | --- | --- | --- |
| Ice | ice shards, pillars | freezes and slows | the Glacial Crown (built) |
| Fire | meteor | burns | lightning (the thunder spell) |
| Air | beam | pushes back | not decided |
| Earth | snare, reworked | holds, and to be decided | not decided |

### How far the code is from it

| Change | Today | Work |
| --- | --- | --- |
| Meteor is fire and burns | already burns the ground it hits from level 3, and pushes enemies back [Code: `burnDps`, `knock` in `levels.js`] | small: it is fire already |
| Lightning is fire's advanced form | ice already switches to a different spell (the crown) at its top levels [Code: `borrowedSpell`, `levels.js:604`] | small: the same switch, from meteor to thunder |
| Beam is air and pushes | the beam only damages along a line; it pushes nothing, and it looks like a ray of light with steam [Code: `BeamAbility.js:1112`] | medium to large: add the push, and a new look (wind), which needs approved sketches |
| Snare becomes earth | the snare looks like a cage of glowing threads and holds enemies in a circle [Code: `SnareAbility.js`] | medium: the holding rule stays; the look becomes rock. The crown's ring of spikes could be reused with a stone look |

### What gets better with real elements

People already know how these react, so there is less to teach:

| First | Then | What happens |
| --- | --- | --- |
| Ice | Fire | the ice melts: frozen enemies are freed, in a burst of steam that hides you |
| Fire | Ice | the fire goes out (this is the brazier puzzle, already built [Code]) |
| Fire | Air | the wind spreads the flames along its path |
| Air | anything loose | pushes enemies into fire, off ledges, onto rune tiles |
| Earth | Air | a wall of rock stops the wind: shelter |
| Earth | Ice | frozen rock lasts longer, or turns slippery |
| Ice | Lightning | cold, wet enemies carry the bolt (section 4's rule still works) |

### Three things to settle

1. **Who builds walls and steps: ice or earth?** Ice does today. Earth is the natural builder, and solid rock that stays would suit the climbing the owner wants. Suggestion: ice walls stay short-lived (about 3 s today); earth raises ground that lasts until something breaks it.
2. **Do air and earth get advanced forms too?** For balance each element could have one: ice to crown, fire to lightning, air to a whirlwind, earth to a quake or crystal.
3. **How does it fit The Held Moment (section 15)?** The frozen scenes become: a meteor hanging over the giant (fire), a gust caught mid-blast with banners, dust and an enemy hanging in the air (air), a wall of rock caught mid-eruption (earth), and the lightning on the tower as the later, harder climb for fire's advanced form.

One opinion: lightning is more often tied to air or storm than to fire. It works as "fire that jumps", and the switch is easy to build, but if air ever feels thin, lightning could be air's advanced form instead and fire's could be a lava flow or a firestorm.

---

## 17. Added 2026-12-19: the 10x version of the element plan, "Four elements, two hands"

Owner: "make this idea 10x better" (of section 16). Ideas only, nothing built. Clickable diagram: `element-wheel.html`.

### What was weak in section 16

- Four elements with a reaction table is what many games have. Nothing in it belonged to this game or to VR.
- "Advanced form" was just a higher level. Nothing explained why fire turns into lightning.
- Changing spell in a fight still went through a menu (the unknown that section 2.4 said could sink any combo design).
- Three spells that are already built (glacier, meteor, thunder) had no clear place.

### The idea

**You hold one element in each hand. Each hand casts its own spell. Bring your hands together and the two elements make a bigger one.**

Four elements, each with one job:

| Element | Its job | One-hand spell | Built? |
| --- | --- | --- | --- |
| Ice | stops things | shards that slow, then freeze | yes |
| Fire | burns and keeps burning | a thrown ember that leaves fire | partly: the meteor spell's small levels [Code: `levels.js`] |
| Air | pushes | a blast of wind in a line | partly: the beam gives the line; the push and the look are new |
| Earth | builds and holds | stone that grips feet, or a block to stand on | partly: the snare gives the hold; the look is new |

Six pairs, and each is its two parents' jobs added together, so a player can guess it:

| Hands | Spell | Why | Built? |
| --- | --- | --- | --- |
| Ice + Earth | Glacier | stops + builds = a wall that freezes | yes: pillar ice and the crown. The code already calls it `glacier`. |
| Fire + Earth | Meteor | burns + builds = burning rock from the sky | yes: the meteor spell's big levels |
| Fire + Air | Lightning | burns + pushes = fire that jumps | yes: the thunder spell |
| Ice + Air | Blizzard | stops + pushes = cold that spreads | new |
| Ice + Fire | Steam | opposites: a scalding cloud that hides you | new |
| Air + Earth | Rockslide | opposites: ground that moves, and can lift you | new |

Ten spells in all. Seven of them use effects the project already has.

### How this keeps the owner's wishes

- **"Meteor is fire and burns."** Fire's own spell is the burning ember. The falling rock is fire with earth, which is what a meteor is.
- **"Lightning is an advanced form of fire."** It is: fire, carried by air. It also settles the worry in section 16 that lightning belongs to air. It belongs to both.
- **"Beam is air, which pushes back."** Air's one-hand spell.
- **"Turn snare into an earth spell."** Earth's one-hand spell.

### Why it is ten times better

| Before | Now |
| --- | --- |
| Pick a spell from a menu | No menu in a fight. Left trigger, right trigger, or both together. |
| Advanced form = a higher level | Advanced form = two elements meeting. There is a reason for each. |
| A reaction table to learn | Add the two jobs together and you can guess the result. |
| Any fantasy game | Only works with two tracked hands. It is a VR idea. |
| Glacier, meteor and thunder had no home | They are three of the six pairs, already built. |
| Ten levels a spell, 45 waves to finish | Four elements and six pairs to find. Holding the trigger still makes a cast bigger. [Charging: Code] |
| A story about five mages | Four guardians, frozen in pairs with their hands joined. The frozen spells in the courtyard (section 15) are their pair spells, so the place shows you the rule: two together make something greater. |

### The story, made to fit

- The four guardians each held one element, and cast in pairs.
- One of them tried to hold all four alone. That is the storm: **the Tempest is all four elements at once, out of control.** It is the game's title.
- Your teacher froze the moment. You learn one element, then two, then how to join them.
- The ending is the same act done right: all four, joined, to seal it.

### Choices it gives the player

- **Which two elements to hold.** Six pairs of hands. Each gives three spells: left, right, both. You change what a hand holds at the altar or at a source, not in the middle of a swing.
- **A full hand.** Carrying anything (a key, a core) empties that hand, so you lose its element and the pair spell too. [Carrying: Code]
- **Sources in the arena.** Reach a hand into a burning bowl for fire, into frost for ice, into the wind on a high place for air, onto the floor for earth. The arena is made of the same four things. [Idea]

### Where it is weakest

| Weak point | Why | What to do |
| --- | --- | --- |
| **Two-hand casting is a big change** | aiming and casting are built round one hand [Code: `AimSystem.ts`, about 1,000 lines] | test the gesture first with what exists (below) |
| **The left hand also moves you** | stick to move, stick click to dash [Code] | the trigger is a different finger; needs a person to try it while moving |
| **Bringing hands together in a fight** | you stop aiming for a moment | a pair cast aims where your joined hands point; if it feels slow, allow "both triggers, hands apart" |
| **Three one-hand spells need new looks** | fire ember is nearly there; air and earth are not | each needs approved sketches first (standing rule) |
| **Three new pair spells** | blizzard, steam, rockslide | build after the first seven work; steam and rockslide are the "opposites" and can be late rewards |
| **Two effects on screen** | two overlapping heavy effects measured 19 ms on the Quest [Quest] | one-hand spells are small; a pair cast is one effect, not two |
| **The owner may want lightning as plain fire, not a pair** | this note changed that | easy to switch back: it is one line in the level table |

### The smallest test

Uses only what is built. Ice in the right hand as now. Give the left hand a trigger that does nothing on its own. Bring the hands together and pull both: the pillar ice (glacier) casts, instead of being reached by holding the trigger.

If joining hands to cast the wall feels good in the headset, the whole plan is worth building. If it feels awkward, keep the four elements and the six pairs but pick them another way.
