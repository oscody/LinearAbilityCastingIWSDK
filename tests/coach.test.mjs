// Phase 17: what the coach shows, and when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyOf, CARDS, Coach, newFacts, PILLAR_LEVEL } from '../src/ui/coachRules.js';
import { FIRE_PUZZLE } from '../src/puzzles/firePuzzle.js';

const DT = 1 / 60;
const BASICS = ['walk', 'aim', 'cast', 'fight'];
const run = (c, f, secs) => { const ev = []; for (let t = 0; t < secs; t += DT) { const e = c.step(DT, f); if (e) ev.push(e); } return ev; };
const idOf = (c) => c.card?.id ?? null;

test('a first game: walk, aim, cast, each waits for you, and the first wave waits for all three', () => {
  const c = new Coach(), f = newFacts();
  run(c, f, 1);
  assert.equal(idOf(c), 'walk');
  run(c, f, 5);
  assert.equal(idOf(c), 'walk', 'still waiting');
  f.walked = 2; run(c, f, 2);
  assert.equal(idOf(c), 'aim');
  f.aiming = true; run(c, f, 2.5);
  assert.equal(idOf(c), 'cast');
  assert.ok(c.holding);
  f.aiming = false; f.casts = 1; run(c, f, 1.6);
  assert.ok(!c.holding);
  assert.equal(idOf(c), null);
  f.wave = 1; f.onBreak = false; f.before = false; run(c, f, 1);
  assert.equal(idOf(c), 'fight');
  f.kills = 1; run(c, f, 2);
  assert.ok(BASICS.every((id) => c.seen.has(id)));
});

test('a shot released during Aim or in the gap before Cast counts for both lessons', () => {
  for (const held of [0.1, 1.2, 1.8]) {
    const c = new Coach(['walk']), f = newFacts();
    run(c, f, 0.1);
    assert.equal(idOf(c), 'aim');
    f.aiming = true;
    run(c, f, held);
    f.aiming = false;
    f.casts++;
    run(c, f, 3);
    assert.ok(c.seen.has('aim') && c.seen.has('cast'), `shot held for ${held}s`);
    assert.equal(c.holding, false);
  }
});

test('a previous shot cannot finish a replayed Cast lesson', () => {
  const c = new Coach(['walk']), f = newFacts();
  f.casts = 2;
  c.begin(f);
  run(c, f, 0.1);
  f.aiming = true;
  run(c, f, 2.5);
  assert.equal(idOf(c), 'cast');
  assert.ok(c.holding);
});

test('someone who does nothing is never stuck: the wave starts within 65 s', () => {
  const c = new Coach();
  run(c, newFacts(), 65);
  assert.ok(!c.holding);
});

test('a warning replaces a calm card at once, and an unread calm card comes back', () => {
  const c = new Coach(BASICS), f = { ...newFacts(), before: false, wave: 1, onBreak: true };
  run(c, f, 1);
  assert.equal(idOf(c), 'fires');
  f.bossAttack = 1;
  assert.equal(c.step(DT, f), 'show');
  assert.equal(idOf(c), 'bossSlam');
  f.bossAttack = 0;
  run(c, f, 5);
  assert.equal(idOf(c), 'fires');
});

test('each card shows once; replay shows them again; off shows nothing and holds nothing', () => {
  const c = new Coach(BASICS), f = { ...newFacts(), before: false, wave: 1, onBreak: false, stalkerMark: true };
  assert.equal(run(c, f, 10).filter((e) => e === 'show').length, 1);
  assert.equal(idOf(c), null);
  c.on = false;
  assert.ok(!new Coach([], false).holding);
  assert.deepEqual(run(new Coach([], false), f, 5), []);
  c.replay(f);
  assert.ok(c.on && c.holding && c.seen.size === 0);
});

test('every card can come up, has a text for every way of playing, and a unique id', () => {
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
  for (const c of CARDS) {
    for (const how of ['vr', 'desk', 'touch']) assert.ok(bodyOf(c, how).length > 10 && bodyOf(c, how).length < 125, `${c.id} ${how}`);
    assert.ok(c.time <= 20);
  }
});

test('pillar level matches the puzzle; with pillar ice the fires tip is not shown', () => {
  assert.equal(PILLAR_LEVEL, FIRE_PUZZLE.pillarLevel);
  const c = new Coach(BASICS.concat('charge', 'pillars', 'deepFrostHow'));
  run(c, { ...newFacts(), before: false, wave: 1, onBreak: true, iceLevel: PILLAR_LEVEL }, 2);
  assert.equal(idOf(c), null);
});

// Found by playing it (scripts/coach-live.mjs), 2026-12-15.
test('the lesson works at any startWave, and before the goals', () => {
  const c = new Coach(), f = { ...newFacts(), wave: 4, iceLevel: 5 };
  run(c, f, 1);
  assert.equal(idOf(c), 'walk');
});

test('no tip cuts into the lesson, and none is about the last game', () => {
  const c = new Coach(), f = newFacts();
  run(c, f, 1);
  f.notReady = 3; f.walked = 5;
  run(c, f, 3);
  assert.equal(idOf(c), 'aim');
  const d = new Coach(BASICS.concat('fires')), g = { ...newFacts(), before: false, wave: 1, notReady: 3, rejects: 5, backfires: 1, freezes: 2 };
  d.begin(g);
  assert.deepEqual(run(d, g, 5), []);
  g.backfires = 2; run(d, g, 1);
  assert.equal(idOf(d), 'backfire');
});

test('a second warning takes over once the first attack is over', () => {
  const c = new Coach(BASICS.concat('fires')), f = { ...newFacts(), before: false, wave: 3, bossAttack: 1 };
  run(c, f, 1.2);
  f.bossAttack = 3; run(c, f, 0.1);
  assert.equal(idOf(c), 'bossCharge');
  assert.ok(c.seen.has('bossSlam'));
});

test('a goal goes away unseen when it stops being true', () => {
  const c = new Coach(BASICS), f = { ...newFacts(), before: false, wave: 2, onBreak: false, core: 'carried' };
  run(c, f, 1);
  assert.equal(idOf(c), 'carry');
  f.core = 'pillar'; run(c, f, 0.1);
  assert.equal(idOf(c), null);
  assert.ok(!c.seen.has('carry'));
});

test('Phase 18: the crystal tip waits for the second wave; the rune tip shows when one wakes', () => {
  const c = new Coach([...BASICS, 'fires']), f = newFacts(); // (the brazier hint has been seen)
  f.wave = 1; f.onBreak = false; f.before = false; f.first = true;
  run(c, f, 3);
  assert.equal(idOf(c), null, 'not in the first wave');
  f.wave = 2; f.first = false; f.onBreak = true;
  run(c, f, 2);
  assert.equal(idOf(c), null, 'not in the break');
  f.onBreak = false;
  run(c, f, 2);
  assert.equal(idOf(c), 'crystal');
  f.crystalBlasts = 1; f.runeArms = 1; f.runesAwake = 1; // one shard: the crystal blew and woke its rune
  run(c, f, 3);
  assert.ok(c.seen.has('crystal'));
  assert.equal(idOf(c), 'rune');
  run(c, f, 12);
  assert.ok(c.seen.has('rune'));
  assert.equal(idOf(c), null);
});

test('Phase 18: no crystal tip for a player who already blew one up', () => {
  const c = new Coach(BASICS), f = newFacts();
  f.crystalBlasts = 1;
  run(c, f, 0.1); // the game began with one already blown: `b` remembers it
  f.wave = 2; f.first = false; f.onBreak = false; f.before = false; f.crystalBlasts = 2;
  run(c, f, 3);
  assert.notEqual(idOf(c), 'crystal');
});

test('review 2026-12-18: no "rune is awake" card for a rune that has already gone off', () => {
  const c = new Coach([...BASICS, 'fires', 'crystal']), f = newFacts();
  f.wave = 2; f.first = false; f.onBreak = false; f.before = false;
  run(c, f, 1);
  f.runeArms = 1; f.runesAwake = 0; // woken under an enemy: it fired in the same step
  run(c, f, 3);
  assert.notEqual(idOf(c), 'rune');
  f.runeArms = 2; f.runesAwake = 1;
  run(c, f, 2);
  assert.equal(idOf(c), 'rune');
  f.runesAwake = 0; // an enemy set it off: the card goes
  run(c, f, 1);
  assert.notEqual(idOf(c), 'rune');
});

// Owner 2026-12-18: the things nothing explained.
const seenAllBut = (...ids) => CARDS.map((c) => c.id).filter((id) => !ids.includes(id));
const midWave = (f, wave = 2) => { f.wave = wave; f.first = false; f.onBreak = false; f.before = false; };

test('new cards: each shows on its own trigger and not before', async () => {
  const { ICE_WALL } = await import('../src/config/iceWall.js');
  const { FENCE_LEVEL } = await import('../src/ui/coachRules.js');
  assert.equal(FENCE_LEVEL, ICE_WALL.acrossFrom);
  const cases = [
    ['dash', (f) => { f.kills = 1; }],
    ['dodge', (f) => { f.dashes = 1; f.hurts = 1; }],
    ['dodged', (f) => { f.dodges = 1; }],
    ['pillars', (f) => { f.iceLevel = PILLAR_LEVEL; }],
    ['fence', (f) => { f.iceLevel = FENCE_LEVEL; }],
    ['deepFrostHow', (f) => { f.iceLevel = PILLAR_LEVEL; f.onBreak = true; }],
    ['boss', (f) => { f.boss = true; }],
    ['newBruiser', (f) => { f.bruiser = true; }],
    ['newStalker', (f) => { f.stalker = true; }],
    ['overcharge', (f) => { f.fullCasts = 1; }],
    ['chain', (f) => { f.chains = 1; }],
    ['runeKinds', (f) => { f.novas = 1; }],
    ['regrow', (f) => { f.regrows = 1; }],
    ['relight', (f) => { f.thaws = 1; }],
    ['numbers', (f) => { f.kills = 1; }],
    ['waveHeal', (f) => { f.onBreak = true; f.health = 0.6; }],
  ];
  for (const [id, trigger] of cases) {
    const c = new Coach(seenAllBut(id)), f = newFacts();
    midWave(f); c.begin(f);
    run(c, f, 2);
    assert.equal(idOf(c), null, `${id}: not before its trigger`);
    trigger(f);
    run(c, f, 2);
    assert.equal(idOf(c), id);
    run(c, f, 14);
    if (CARDS.find((k) => k.id === id).again) {
      assert.ok(!c.seen.has(id) && idOf(c) === null, `${id}: undone, so not remembered, and not shown twice in a game`);
    } else assert.ok(c.seen.has(id), `${id}: seen once it has gone`);
  }
});

test('a card you never acted on comes back next game; one you did is gone for good', () => {
  const c = new Coach(seenAllBut('dash')), f = newFacts();
  midWave(f); c.begin(f); f.kills = 1;
  run(c, f, 2);
  assert.equal(idOf(c), 'dash');
  run(c, f, 14); // ran out, no dash
  assert.equal(idOf(c), null);
  run(c, f, 20);
  assert.equal(idOf(c), null, 'once a game');
  c.begin(f); f.kills = 2;
  run(c, f, 2);
  assert.equal(idOf(c), 'dash', 'back in the next game');
  f.dashes = 1;
  run(c, f, 3);
  assert.ok(c.seen.has('dash'));
  c.begin(f); f.kills = 3; run(c, f, 3);
  assert.equal(idOf(c), null);
});

test('the charge card wants a charged cast, the fire card shows in a fight, the rune card before one is woken', () => {
  let c = new Coach(seenAllBut('charge')), f = newFacts();
  midWave(f); c.begin(f); f.iceLevel = 2; run(c, f, 2);
  assert.equal(idOf(c), 'charge');
  f.casts += 5; run(c, f, 2);
  assert.equal(idOf(c), 'charge', 'plain casts do not finish it');
  f.chargedCasts = 1; run(c, f, 3);
  assert.ok(c.seen.has('charge'));

  c = new Coach(seenAllBut('fires')); f = newFacts();
  f.wave = 1; f.first = true; f.onBreak = false; f.before = false; c.begin(f); run(c, f, 2);
  assert.equal(idOf(c), null, 'not in the first wave');
  f.wave = 2; f.first = false; run(c, f, 2);
  assert.equal(idOf(c), 'fires', 'in the second wave\'s fight');

  c = new Coach(seenAllBut('runeHow')); f = newFacts();
  midWave(f); c.begin(f); run(c, f, 2);
  assert.equal(idOf(c), 'runeHow');
  f.runeArms = 1; run(c, f, 3);
  assert.ok(c.seen.has('runeHow'));
});

test('new cards: no wall card in the browser game, no numbers card with numbers off', () => {
  let c = new Coach(seenAllBut('fence')), f = newFacts();
  midWave(f); f.vr = false; f.iceLevel = 9; run(c, f, 2);
  assert.equal(idOf(c), null);
  c = new Coach(seenAllBut('numbers')); f = newFacts();
  midWave(f); c.begin(f); f.numbers = false; f.kills = 3; run(c, f, 2);
  assert.equal(idOf(c), null);
});
