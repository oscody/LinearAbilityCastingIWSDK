# Arcane Tempest Arena (Google Pillowfort)

## Design questions

The questions Pillowfort asked before building, with the options it offered.
Ticked = built in **our project** (LinearAbilityCastingIWSDK), checked 2026-12-07.
Not ticked = not built here yet, even if Pillowfort's own game has it.

### 1. What kind of environment or arena are you fighting in?

- [x] **Ruined courtyard:** Ancient stone pillars provide tactical cover from rushing enemies.
  _The courtyard is built (Phase 8, in integration). Since Phase 10 the imps walk round the pillars, cover and braziers, so the pillars shape their paths; spells still pass through them, so they aren't cover from anything yet._
- [ ] **Floating island:** Edges drop off into the void so you can knock enemies down.
- [ ] **Crystal cavern:** Glowing mineral clusters light the dark chambers and refract spells.

### 2. What kind of enemies are rushing you in this courtyard?

- [x] **Swarming imps:** Fast, fragile fiends that attack in large restless packs.
  _Built in Phase 10 (branch `Phase_10_Imps`, not merged yet): up to 60 placeholder imps walk in from the 4 gates in packs and surround you, and all six spells hurt, slow, hold or knock them back. They don't attack yet: there's no player health. Once they reach you they stand within 3 m, where most spells can't aim (owner: left for later)._
- [ ] **Shielded brutes:** Heavy armored guardians that shrug off direct line attacks.
- [ ] **Shadow stalkers:** Stealthy dashers that teleport straight through your cover.

### 3. How do you catch a breather when the imp packs completely surround you?

- [ ] **Glacier wall:** Drop solid ice barriers to block enemy paths and buy breathing room.
  _Our Glacier is built as a ring of ice blades (the Glacial Crown). Since Phase 10 the blades hurt imps and throw them outward as they come up, but nothing collides with the ring afterwards, so it doesn't block paths._
- [ ] **Thunder pulse:** Release a shockwave that knocks back everyone surrounding you.
  _Not built. Thunder's thunderclap (levels 8+) knocks imps back, but where the bolt lands, not around you._
- [ ] **Blink dash:** Teleport instantly through enemy lines to a clear spot.

### 4. What kind of visual feedback plays when your spells strike an enemy or surface?

- [x] **Impact sparks:** Bright frosty bursts and glowing ember flecks appear on hits.
  _Every spell has bursts, sparks and embers where it lands._
- [x] **Screen punch:** A subtle camera jolt and slight zoom punch on heavy hits.
  _Camera shake and a screen flash on impact (`CameraShake.js`, `ScreenFlash.js`); no zoom punch._
- [x] **Surface scorch:** Scorched earth and frost patches linger where spells land.
  _Ground marks: scorch, frost, burns, cracks and molten fissures (`GroundDecals.js`, `GroundFissures.js`)._

---

## Arcane Tempest Arena: design document

### 1. Game Overview

**Genre:** Top-down elemental combat, wave-based survival arena.

**Environment:** A ruined courtyard featuring ancient stone pillars that provide tactical cover against enemies.

**Player:** A battle-mage equipped with six elemental spells, capable of combining abilities, controlling enemy movement, and surviving increasingly difficult enemy waves.

**Objective:** Survive enemy waves, defeat elite bosses, and use elemental spell combinations to maximize damage.

### 2. Implemented Features

#### 2.1. Player Controls

| Action              | Input                                |
| ------------------- | ------------------------------------ |
| Movement            | WASD / Arrow keys                    |
| Cast selected spell | Left-click                           |
| Ice                 | Q                                    |
| Thunder             | E                                    |
| Meteor              | R                                    |
| Beam                | F                                    |
| Snare               | V                                    |
| Glacier             | X                                    |
| Quick-start         | Enter, Space, WASD, or spell hotkeys |

#### 2.2. Elemental Spell System

| Spell   | Key | Function                                             |
| ------- | --- | ---------------------------------------------------- |
| Ice     | Q   | Default elemental attack                             |
| Thunder | E   | Lightning attack with elemental combo potential      |
| Meteor  | R   | Area-of-effect elemental attack                      |
| Beam    | F   | Direct-line elemental attack                         |
| Snare   | V   | Immobilizes enemies and enables spell combos         |
| Glacier | X   | Creates solid ice barriers that block enemy movement |

**Spell mechanics:**

- Ground arrow indicators for directional spells.
- Thick-edged ground circle indicators for area-of-effect spells.
- Individual spell cooldowns.
- Ice automatically re-arms after casting a cooldown spell.
- Glacier walls can funnel enemies and create defensive positions.

#### 2.3. Elemental Combo System

Combining Snare with other elemental spells produces additional damage and special visual effects.

| Combo           | Effect name | Damage multiplier |
| --------------- | ----------- | ----------------- |
| Snare + Thunder | OVERLOAD    | 1.75×             |
| Snare + Meteor  | CATACLYSM   | 1.75×             |

Both combinations produce elemental burst effects.

### 3. Enemy System

![Imp: The Mischievous Mythical Creature - Mythical Encyclopedia](https://images.openai.com/static-rsc-4/YPsmgGUAmhxaaWeXGR2gRMzxJNdXCsjObspi4TX034ta-D-D3jAGmclIYCHBkFMkmIGdNcpAcrjMoQXRsetlIaII0PcnKtI-lPSiKY6Cu89ScF50lSri4kKQP62HfySKUtzMcex1K1Z4PRJGVVEa8wtko1XcCvPw9qLV1MmfRos?purpose=inline)

#### 3.1. Swarming Imps

Fast, fragile enemies that attack in large, relentless packs.

- Overwhelm players through numbers.
- Can surround the player.
- Can be blocked and funneled using glacier walls.

![Varkuun the Earthshaker by TrevorSumners on DeviantArt](https://images.openai.com/static-rsc-4/bq4KApApymk68TP9SpMUCK0B7R2CS7H8aCLyLmdSSYpjrcg_nbV-iSjtHx2c0X12fN887jXiTtCcit7KSUcZL-qFz6zZFQmE3giXgGO-Fq89riZxkgoj8Nm0vYVAQ_PuVoehCMJ2b85oSBSlliALS_nMJD8iLWdozmhB4mdZ_Ok?purpose=inline)

#### 3.2. Stonebound Bruiser

Heavy enemy introduced in Wave 2.

- Marches steadily toward the player.
- Shatters glacier walls blocking its path.
- Counters defensive playstyles.
- Encourages kiting and offensive spell combinations.

!["shadow wraith with a dark dagger" | Gallery | Stablecog](https://images.openai.com/static-rsc-4/lwuUEsfdzLTl-sJK76FPFunOYQhXCwO9o5lJtmCjOz4HbMAdfYXMwQ6IoWJVJauwVfXeZgjYax3k6g8v-7HpiEMJMI7k5B37NeRI-12FRLuXQSnLHKxCGfSi4Az_6vizPKBoYnpaA5LWwL2lL7LVaaItJeEvMjEc5WM1wt2gf6U?purpose=inline)

#### 3.3. Shadow Stalker

Stealth-oriented enemy introduced in Wave 2.

- Briefly shimmers before teleporting.
- Teleport-dashes through stone pillars.
- Bypasses glacier walls.
- Can be interrupted and immobilized using Snare.

![Rock and Psychic Type Monster - Explore Its Features | AI Art Generator | Easy-Peasy.AI](https://images.openai.com/static-rsc-4/If8bd2FGq-qGm2Cg9x5W_mNy87ftoHwLItSx2PcIsR0gWfAHUjn3fEqcmtV6fZErTFvr_p475fmiZ10ypfyHq0lvO-6NyzujDoui8yauJZSrzDLQrqxAPo33JxniL6UHYT70y8A0Qf7_Wfx5jIc3Kp8q6-mu7twXCGRf_ZYdBTI?purpose=inline)

#### 3.4. Obsidian Warden — Elite Boss

Powerful elite boss appearing every third wave.

- Dedicated boss health bar.
- Telegraphed ground-slam shockwaves.
- Arcane barrage attacks.
- Enrage phase at 50% HP.
- Summons additional imps during Enrage.
- Unlocks Arcane Charge during Enrage.
- Temporarily stunned when charging into a stone pillar.

### 4. Wave Progression

| Wave             | Enemy introduction                      |
| ---------------- | --------------------------------------- |
| Wave 1           | Swarming Imps                           |
| Wave 2           | Stonebound Bruisers and Shadow Stalkers |
| Wave 3           | Obsidian Warden                         |
| Wave 4–5         | Continued enemy waves                   |
| Wave 6           | Obsidian Warden                         |
| Every third wave | Recurring boss encounter                |

### 5. Proposed Improvements and Features

The following features have been discussed or proposed but are not confirmed as implemented.

#### 5.1. Combat and Movement

| Feature                 | Description                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------- |
| Arcane Blink / Dash     | Quick movement ability with brief invulnerability frames.                          |
| Arcane Overdrive        | Chargeable ultimate ability that resets cooldowns or unleashes an elemental storm. |
| Tempest Streak Meter    | Rewards consecutive combos and multi-kills without taking damage.                  |
| Enhanced Combo Impact   | Improve the visual and mechanical impact of elemental combinations.                |
| Audio and Impact Polish | Elemental sound effects, screen shake, and hit-stop on heavy attacks.              |

#### 5.2. Player Progression

| Feature               | Description                                                      |
| --------------------- | ---------------------------------------------------------------- |
| Between-Wave Upgrades | Choose one of three randomized arcane blessings after each wave. |
| Cooldown Upgrades     | Reduce individual spell cooldowns.                               |
| Spell Radius Upgrades | Increase the area of effect of spells such as Meteor.            |
| Chain Lightning       | Allow Thunder to chain between multiple enemies.                 |
| Mana Orbs             | Enemy drops that empower spells or reduce active cooldowns.      |

#### 5.3. Arena and Environmental Mechanics

| Feature                   | Description                                                           |
| ------------------------- | --------------------------------------------------------------------- |
| Destructible Pillars      | Heavy enemies and bosses can damage and destroy stone pillars.        |
| Exploding Mana Crystals   | Environmental objects that can be detonated using spells.             |
| Cracked Rune Tiles        | Interactive environmental hazards.                                    |
| Elemental Chain Reactions | Spell-triggered environmental explosions.                             |
| Rotating Arena Layouts    | Different arena configurations requiring different combat strategies. |
| Sunken Sanctum            | Arena featuring narrow bridges and restricted movement.               |
| Coliseum                  | Tighter arena emphasizing close-range combat.                         |

#### 5.4. Dynamic Wave Modifiers

| Modifier     | Description                                                   |
| ------------ | ------------------------------------------------------------- |
| Frost Gale   | Strengthens Ice spells and reduces movement speed.            |
| Thunderstorm | Random lightning strikes that can damage players and enemies. |

#### 5.5. Additional Enemies and Boss Improvements

| Feature               | Description                                               |
| --------------------- | --------------------------------------------------------- |
| Runecaster            | Fragile support enemy that shields nearby enemies.        |
| Boss Encounter Tuning | Refine boss attacks, difficulty, and encounter mechanics. |

#### 5.6. Game Modes and Replayability

| Feature            | Description                                                             |
| ------------------ | ----------------------------------------------------------------------- |
| Endless Survival   | Continuous wave-based combat.                                           |
| Leaderboard        | Track highest wave reached.                                             |
| Combo Records      | Track best elemental combo streaks.                                     |
| Boss Clear Records | Track fastest boss defeat.                                              |
| Local Co-op        | Two battle-mages fighting together using shared elemental combinations. |

---

## 6. Development Checklist

**Development progress:** 51% (21 of 41 tracked features completed)

_(Copy checklist)_

#### Core gameplay (8/8)

- [x] Ruined courtyard arena
- [x] Battle-mage player
- [x] Player movement
- [x] Six elemental spells
- [x] Spell aiming indicators
- [x] Spell cooldowns
- [x] Automatic Ice re-arming
- [x] Quick-start functionality

#### Enemies and combat (9/11)

- [x] Swarming Imps
- [x] Stonebound Bruiser
- [x] Shadow Stalker
- [x] Obsidian Warden
- [x] Boss health bar
- [x] Boss Enrage phase
- [x] Boss environmental stun
- [x] OVERLOAD combo
- [x] CATACLYSM combo
- [ ] Runecaster support enemy
- [ ] Boss encounter tuning

#### Advanced gameplay (0/7)

- [ ] Between-wave upgrades
- [ ] Arcane Blink / Dash
- [ ] Arcane Overdrive ultimate
- [ ] Tempest Streak Meter
- [ ] Mana orb drops
- [ ] Enhanced combo impact
- [ ] Audio and impact polish

#### Environment (2/8)

- [x] Stone pillar cover
- [x] Glacier wall barriers
- [ ] Destructible pillars
- [ ] Exploding mana crystals
- [ ] Interactive rune tiles
- [ ] Environmental chain reactions
- [ ] Rotating arena layouts
- [ ] Wave weather modifiers

#### Game modes and replayability (2/7)

- [x] Wave progression
- [x] Recurring boss encounters
- [ ] Endless survival mode
- [ ] Leaderboards
- [ ] Combo records
- [ ] Boss clear records
- [ ] Local co-op

> *Note: I consolidated the conversation into a structured game design document, removed duplicate requests, timestamps, and progress messages, and separated implemented features from proposed improvements. Implementation status is based on Pillowfort's responses, not independent testing of the game. Enemy illustrations are conceptual references, not screenshots of your game.*
