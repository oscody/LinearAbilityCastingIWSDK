// The dash: stamina for two, a refill after a pause.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dash, DASH } from '../src/player/dashRules.js';

const DT = 1 / 72;
const run = (d, secs) => { let ended = 0; for (let t = 0; t < secs; t += DT) if (d.step(DT)) ended++; return ended; };

test('a dash goes the way asked, at length 1, for DASH.time, and ends once', () => {
  const d = new Dash();
  assert.ok(d.start(3, -4));
  assert.ok(Math.abs(d.dx - 0.6) < 1e-9 && Math.abs(d.dz + 0.8) < 1e-9);
  assert.ok(d.active);
  assert.equal(run(d, DASH.time + 0.05), 1);
  assert.ok(!d.active);
});

test('stamina holds two dashes; a third is refused and counted', () => {
  const d = new Dash();
  assert.ok(d.start(1, 0)); run(d, DASH.time + 0.02);
  assert.ok(d.ready);
  assert.ok(d.start(1, 0)); run(d, DASH.time + 0.02);
  assert.ok(!d.ready);
  assert.equal(d.start(1, 0), false);
  assert.equal(d.refusals, 1);
  assert.equal(d.dashes, 2);
  assert.ok(d.stamina < 0.05);
});

test('no second dash while one is going, and that is not a refusal', () => {
  const d = new Dash();
  d.start(1, 0);
  assert.equal(d.start(0, 1), false);
  assert.equal(d.refusals, 0);
  assert.equal(d.dx, 1);
});

test('stamina waits, then refills: one dash back in cost / refill seconds, never over 1', () => {
  const d = new Dash();
  d.start(1, 0); run(d, DASH.time + 0.02); d.start(1, 0); run(d, DASH.time + 0.001);
  const empty = d.stamina;
  run(d, DASH.refillDelay * 0.8);
  assert.equal(d.stamina, empty, 'still waiting');
  run(d, DASH.refillDelay * 0.2 + DASH.cost / DASH.refill + 0.1);
  assert.ok(d.ready);
  run(d, 20);
  assert.equal(d.stamina, 1);
});

test('a zero direction does nothing; reset fills up and stops a dash', () => {
  const d = new Dash();
  assert.equal(d.start(0, 0), false);
  assert.equal(d.stamina, 1);
  d.start(0, 1); d.reset();
  assert.ok(!d.active);
  assert.equal(d.stamina, 1);
});

// Owner 2026-12-18: the dodge window and its reward.
test('attacks miss for DASH.dodge seconds from the start of a dash, and no longer', () => {
  const d = new Dash();
  assert.ok(!d.dodging);
  d.start(1, 0);
  assert.ok(d.dodging);
  run(d, DASH.dodge - 0.03);
  assert.ok(d.dodging);
  run(d, 0.06);
  assert.ok(!d.dodging);
  assert.equal(d.dodged(), false, 'too late: no reward');
  assert.equal(d.dodges, 0);
});

test('a dodge gives the dash back and a stronger next cast, once a dash', () => {
  const d = new Dash();
  d.start(1, 0);
  assert.equal(d.stamina, 0.5);
  assert.ok(d.dodged());
  assert.equal(d.stamina, 1);
  assert.equal(d.dodged(), false, 'a second attack in the same dash: missed too, but no second reward');
  assert.equal(d.dodges, 1);
  assert.equal(d.takeEdge(), DASH.edgePower);
  assert.equal(d.takeEdge(), 1, 'used up');
  assert.equal(d.edges, 1);
});

test('the stronger cast runs out if it is not used; a new game clears it', () => {
  const d = new Dash();
  d.start(1, 0); d.dodged();
  run(d, DASH.edgeTime + 0.1);
  assert.equal(d.takeEdge(), 1);
  d.start(1, 0); d.dodged(); d.reset();
  assert.equal(d.takeEdge(), 1);
  assert.ok(!d.dodging);
});

test('attackComing: an imp in reach about to swing, a wound-up swing, a stalker landing on you', async () => {
  const { attackComing } = await import('../src/game/gameRules.js');
  const { ImpPool } = await import('../src/imps/ImpPool.js');
  const { KIND } = await import('../src/enemies/enemyKinds.js');
  const { LEAP, LEAP_MARK, LEAP_AIR } = await import('../src/enemies/stalkerLeap.js');
  const coming = (p) => attackComing(p, 0, 0, 1.0, DASH.dodge, 0.3, LEAP);
  let p = new ImpPool(4);
  assert.equal(coming(p), false, 'nobody');
  let i = p.spawn(0.8, 0, 0, 100);
  p.attackCd[i] = 0.6; assert.equal(coming(p), false, 'its swing is not due yet');
  p.attackCd[i] = 0.1; assert.equal(coming(p), true, 'due inside the window');
  p.x[i] = 3; assert.equal(coming(p), false, 'out of reach');
  p.x[i] = 0.8; p.freeze[i] = 2; assert.equal(coming(p), false, 'frozen');
  p = new ImpPool(4); i = p.spawn(1.0, 0, 0, 100, 0, KIND.bruiser);
  p.attackCd[i] = 0; assert.equal(coming(p), false, 'a bruiser in reach only raises its arms');
  p.windup[i] = 0.6; assert.equal(coming(p), false, 'arms up, but not yet');
  p.windup[i] = 0.15; assert.equal(coming(p), true, 'the swing is about to fall');
  p = new ImpPool(4); i = p.spawn(5, 0, 0, 100, 0, KIND.stalker);
  p.leap[i] = LEAP_MARK; p.leapT[i] = 0; p.leapX[i] = 0.5; p.leapZ[i] = 0;
  assert.equal(coming(p), false, 'just marked: too early');
  p.leap[i] = LEAP_AIR; p.leapT[i] = LEAP.airTime - 0.1;
  assert.equal(coming(p), true, 'about to land on you');
  p.leapX[i] = 6; assert.equal(coming(p), false, 'landing somewhere else');
});

test('after a rewarded dodge the next reward waits DASH.dodgeRest; the window still opens', () => {
  const d = new Dash();
  d.start(1, 0);
  assert.ok(d.dodged());
  run(d, DASH.time + 0.05);
  d.start(1, 0);
  assert.ok(d.dodging, 'attacks still miss');
  assert.equal(d.dodged(), false, 'no second reward yet');
  assert.equal(d.dodges, 1);
  run(d, DASH.dodgeRest);
  d.stamina = 1;
  d.start(1, 0);
  assert.ok(d.dodged());
  d.reset();
  assert.equal(d.rest, 0);
});

// Review 2026-12-19.
const { dashSlide } = await import('../src/player/dashRules.js');
const vec = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });

test('a jump during a dash does not leave the dash speed in the shared "still" vector', () => {
  const d = new Dash();
  const sent = [];
  const slide = dashSlide((v) => sent.push([v.x, v.y, v.z]), d, vec());
  const still = vec(); // what the standing-jump fix hands in before every jump
  d.start(1, 0);
  slide(still); // a jump mid-dash: the locomotor gets the dash, not "still"
  assert.deepEqual(sent[0], [DASH.speed, 0, 0]);
  assert.deepEqual([still.x, still.y, still.z], [0, 0, 0], 'the caller\'s vector was written to');
  run(d, DASH.time + 0.05);
  slide(still); // a later standing jump
  assert.deepEqual(sent[1], [0, 0, 0]);
});

test('outside a dash the wrapper passes the stick through untouched', () => {
  const d = new Dash();
  const sent = [];
  const slide = dashSlide((v) => sent.push(v), d, vec());
  const stick = vec(1, 0, -2);
  slide(stick);
  assert.equal(sent[0], stick);
});

test('stop (the game paused) ends the dash and its dodge window, and does not give stamina back', () => {
  const d = new Dash();
  d.start(0, 1);
  const stamina = d.stamina;
  d.stop();
  assert.ok(!d.active && !d.dodging);
  assert.equal(d.stamina, stamina);
  assert.equal(d.step(DT), false, 'a stopped dash does not "end" again');
  const sent = [];
  dashSlide((v) => sent.push([v.x, v.y, v.z]), d, vec())(vec());
  assert.deepEqual(sent[0], [0, 0, 0], 'a "stand still" after stop reaches the locomotor as zero');
});
