// Phase 12 E6: when the enemies' sounds play (devlog/Phase_12_Enemies/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { stepImps } = await import('../src/imps/impWalk.js');
const { hurtImp } = await import('../src/imps/impHits.js');
const { impAttacks } = await import('../src/game/gameRules.js');
const { IMPS } = await import('../src/imps/impSettings.js');
const { Walls } = await import('../src/imps/iceWalls.js');
const { GAME } = await import('../src/game/gameSettings.js');
const { KIND } = await import('../src/enemies/enemyKinds.js');
const { stepLeaps, cancelLeap, LEAP_MARK } = await import('../src/enemies/stalkerLeap.js');
const { Bolts, stepBoss } = await import('../src/enemies/bossAttacks.js');
const { EnemyEars, EAR } = await import('../src/enemies/enemySounds.js');
const { SOUNDS } = await import('../src/game/sounds.js');

const DT = 1 / 60;
const NO_OBS = new Float32Array(0);

/** Run the game's enemy steps for `secs`, collecting every sound heard. */
function run(p, ears, secs, { hx = 0, hz = 0, walls = null, bolts = new Bolts(), every } = {}) {
  const heard = [];
  for (let t = 0; t < secs; t += DT) {
    const at = typeof every === 'function' ? every(t) : null;
    stepLeaps(p, DT, hx, hz, walls);
    stepBoss(p, bolts, DT, hx, hz, walls);
    stepImps(p, DT, hx, hz, NO_OBS, IMPS, walls);
    impAttacks(p, DT, hx, hz, GAME.impReach, GAME.impAttackEvery, GAME.dodge);
    const n = ears.listen(p, hx, hz, walls, bolts);
    for (let k = 0; k < n; k++) heard.push({ ...ears.out[k], t });
    if (at) at();
  }
  return heard;
}
const names = (h) => h.map((s) => s.name);
/** Let the ears meet what was just spawned (in the game that is the frame it walks in). */
const prime = (p, ears) => { ears.reset(p); ears.listen(p, 0, 0, null, null); };

test('every name it can queue is a real sound', () => {
  const src = EnemyEars.toString();
  for (const m of src.matchAll(/push\('(\w+)'/g)) assert.ok(SOUNDS[m[1]], m[1]);
});

test('a bruiser walking in: footsteps by distance walked, louder as it nears; quiet when it stops', () => {
  const p = new ImpPool(4), ears = new EnemyEars(4);
  p.spawn(0, 14, Math.PI, 1000, 0, KIND.bruiser);
  ears.reset(p);
  const heard = run(p, ears, 8).filter((s) => s.name === 'heavyStep');
  // ~1.6 m/s for 8 s minus the stop distance, one step per 1.15 m.
  assert.ok(heard.length >= 7 && heard.length <= 11, `${heard.length} steps`);
  assert.ok(heard.at(-1).loud > heard[0].loud, 'louder as it nears');
  // Standing at you, swinging: no more steps.
  const later = run(p, ears, 3).filter((s) => s.name === 'heavyStep');
  assert.ok(later.length <= 1, `${later.length} steps while standing`);
});

test('its swing: a growl as the arms go up, a whoosh as they come down', () => {
  const p = new ImpPool(4), ears = new EnemyEars(4);
  p.spawn(0, 1.2, Math.PI, 1000, 0, KIND.bruiser);
  prime(p, ears);
  const h = names(run(p, ears, 1.5));
  const g = h.indexOf('growl'), w = h.indexOf('whoosh');
  assert.ok(g >= 0 && w > g, h.join(','));
});

test('stalker: hiss as it marks, whoosh as it jumps, thud landing; no thud if the snare stops it', () => {
  const p = new ImpPool(4), ears = new EnemyEars(4);
  p.spawn(0, 6, Math.PI, 1000, 0, KIND.stalker);
  p.leapCd[0] = 0;
  prime(p, ears);
  const h = run(p, ears, 1.2);
  assert.deepEqual(names(h).slice(0, 3), ['stalkerHiss', 'whoosh', 'heavyStep'], names(h).join(','));

  const q = new ImpPool(4), e2 = new EnemyEars(4);
  q.spawn(0, 6, Math.PI, 1000, 0, KIND.stalker);
  q.leapCd[0] = 0;
  prime(q, e2);
  const h2 = run(q, e2, 1.2, { every: (t) => () => { if (q.leap[0] === LEAP_MARK && t > 0.2) cancelLeap(q, 0); } });
  assert.ok(names(h2).includes('stalkerHiss'));
  assert.ok(!h2.some((s) => s.name === 'heavyStep' && s.pitch > 1.2), names(h2).join(','));
});

test('boss: roars walking in; each attack warns, then lands with its own sound', () => {
  const cases = [
    { z: 2, turn: 0, blow: 'bossSlam', pitch: EAR.warnPitch[1] },
    { z: 8, turn: 1, blow: 'bossBolts', pitch: EAR.warnPitch[2] },
    { z: 8, turn: 0, blow: 'bossCharge', pitch: EAR.warnPitch[3] },
  ];
  for (const c of cases) {
    const p = new ImpPool(4), ears = new EnemyEars(4);
    p.spawn(0, c.z, Math.PI, 1000, 0, KIND.boss);
    const first = names(run(p, ears, DT));
    assert.deepEqual(first, ['bossRoar']);
    p.atkCd[0] = 0; p.atkTurn[0] = c.turn;
    const h = run(p, ears, 2.5);
    const warn = h.find((s) => s.name === 'bossWarn'), blow = h.find((s) => s.name === c.blow);
    assert.ok(warn && blow && blow.t > warn.t + 0.5, `${c.blow}: ${names(h).join(',')}`);
    assert.equal(warn.pitch, c.pitch);
  }
});

test('boss: roars again turning angry; dies with its death sound; a restart is silent', () => {
  const p = new ImpPool(4), ears = new EnemyEars(4);
  p.spawn(0, 20, Math.PI, 100, 0, KIND.boss);
  run(p, ears, DT);
  p.hp[0] = 40;
  const h = run(p, ears, DT);
  assert.ok(h.some((s) => s.name === 'bossRoar' && s.pitch > 1), names(h).join(','));
  hurtImp(p, 0, 1000);
  assert.ok(names(run(p, ears, DT)).includes('bossDeath'));
  p.clear();
  ears.reset(p);
  assert.deepEqual(names(run(p, ears, 0.5)), []);
});

test('ice: a smash, and a bolt stopped by a wall', () => {
  const p = new ImpPool(4), ears = new EnemyEars(4), walls = new Walls(), bolts = new Bolts();
  ears.reset(p, walls, bolts);
  const w = walls.claim();
  walls.set(w, -2, 3, 2, 3, 0.3);
  walls.smash(w);
  bolts.blocked++;
  const h = names(run(p, ears, DT, { walls, bolts }));
  assert.deepEqual(h.sort(), ['iceSmash', 'iceSmash']);
});

test('a crowd of imps makes no enemy sounds of its own', () => {
  const p = new ImpPool(30), ears = new EnemyEars(30);
  for (let k = 0; k < 20; k++) p.spawn(Math.sin(k) * 10, Math.cos(k) * 10, 0, 1000, 1.2, KIND.imp);
  ears.reset(p);
  assert.deepEqual(names(run(p, ears, 3)), []);
});
