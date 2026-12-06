# Review: Arcane Tempest Arena (PillowFort) as a source for Phase 8 (2026-12-06)

Source: `/Users/bogle/Dev/VR/open_source/PillowFort/arcane-tempest-arena-20b4a651-fadd-4559-a44b-a28619f60238`
Branch for the work: `Phase_8_ArenaGame` (from `Integration_Thunder_Arena`, 5a326a9).

## What it is

A finished **flat-screen** (not VR) top-down wave game in three.js, about 2,500
lines of TypeScript, most of it in one file (`src/game.ts`, 1,848 lines). You walk
a battle-mage with WASD, press a key to pick one of 6 spells, and click to cast.
The spells are the same 6 we have or plan: Ice, Thunder, Meteor, Beam, Snare,
Glacier.

## Features we don't have yet

| Feature | How it works there | Where |
|---|---|---|
| **Imp enemies** | 3 kinds: swarm (52 HP, 4.6 m/s), runner (38 HP, fast, orange), brute (125 HP, slow, big, dark red). HP and speed grow each wave. | `game.ts:970` `spawnImp` |
| **Imp movement** | Walk straight at the player, steer around pillars and glacier walls, push apart so packs spread, bounce back when hit. Hop animation in code (the model has no skeleton). | `game.ts:1593` `updateImps` |
| **Waves** | Wave n = 6 + 4n imps. 4 at once, then one every 1.05 s (faster each wave). 1.8 s pause after the last imp dies. Banner "WAVE n". Brutes from wave 3, runners from wave 2. | `game.ts:469`, `:1370` |
| **Spells hurt things** | Each spell has a hit shape: Ice bolt flies and bursts (48 dmg, slows 2.4 s); Thunder hits a line 2.3 m wide (68 dmg) and chains to 3 more within 5.2 m (42); Meteor area blast; Beam pierces; Snare roots (speed x0.18) and drains; Glacier is a wall imps must walk round. | `game.ts:538-956` |
| **Hit feedback** | Imp flashes orange when hit, blue while slowed, green while rooted; small HP bar over damaged imps; ember sparks; death burst. | `game.ts:1078`, `:1700` |
| **Player HP and game over** | 100 HP. Imps bite for 9 (brute 16), 0.85 s apart; 0.45 s of safety after a hit; red screen flash, shake. 0 HP = game over screen. | `game.ts:1118` |
| **Score** | Kill points 25 / 35 / 60, kills count, best score saved between visits. | `game.ts:1100`, `platform.ts` |
| **Sound** | 16 short effects (cast per spell, hits, deaths, wave start, hurt, game over) + arena music. | `assets/audio/`, `audio.ts` |
| **Models** | Imp (852 tris), mage (1,188), pillar (200), brazier (84). Low poly, no skeletons. | `assets/models/` |

## What would need changing for VR (Quest)

- **Draw calls are the big one.** Each imp is 15 separate meshes, and every imp
  gets its own copy of the materials (so its colour can flash). Wave 5 is 26
  imps = ~390 draw calls; our whole budget is ~100 (VR_BEST_PRACTICES 1.15).
  Fix: merge the imp into 1 mesh (vertex colours), then draw all imps of a kind
  as one `InstancedMesh`, with the flash/slow/root tint as a per-instance colour.
  That makes any number of imps cost about 3 draw calls.
- **Per-frame work**: it walks every imp's meshes every frame to set tints,
  looks up the HP bar by name every frame, and checks every imp against every
  other (fine at 30 imps, not at 100). Our rule: no allocation or searching in
  `update()`.
- **Real-time shadows** are on for imps (VR_BEST_PRACTICES 1.16: no).
- **Aiming**: mouse + key there; ours is the hand + trigger, already built.
- **HUD**: an HTML page overlay. In VR it has to be a panel in the world or on
  the wrist (UIKitML, the `iwsdk-ui` skill).
- **Spawning**: imps come from the square's 4 edges. Our arena already has
  4 gates in `src/arena/layout.ts` (`GATES`), left there for exactly this.
- **Player**: there the mage is a model you steer; in VR you are the mage
  (thumbstick walking is already in the arena).

## Licence (to settle before copying anything)

`LICENSES.txt` only covers the libraries (three.js, Phaser, Rapier, Godot, all
MIT). Nothing states a licence for the game's **own** code, models, sounds or
fonts. The fonts are OFL (free to reuse). If the owner made this game on
PillowFort, it's theirs and we can copy freely; otherwise we take ideas and
numbers only and rebuild (VR_BEST_PRACTICES 10.4).

## Suggested order (if we do the whole game loop)

1. **Imps on the arena**, walking in through the gates toward you, instanced
   (one kind first), measured on the Quest with 30 and 60 imps.
2. **Spells hurt imps**: a hit shape per spell from our level settings (range,
   width, radius), damage, slow, root, hit flash.
3. **Waves**: wave counter, spawn timing, imp kinds.
4. **You can get hurt**: HP, bite, red flash, game over and restart.
5. **Score and a small wrist panel** (HP, wave, score).
6. **Sound**.

Each step ends with tsc + tests and a Quest frame-time check, like Phase 6.
