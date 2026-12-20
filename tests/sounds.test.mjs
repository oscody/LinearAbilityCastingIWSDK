// Phase 11 G5: sounds made in code (devlog/Phase_11_Game/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { SOUNDS } = await import('../src/game/sounds.js');
const SR = 48000;
/** Played looped: they join end to start, so they need not end in silence. */
const LOOPS = ['fireLoop'];
const rms = (x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
/** Loudness over the loud part: RMS of the 100 ms window with the most energy. */
function loudness(x) {
  const w = Math.floor(SR * 0.1);
  let best = 0;
  for (let i = 0; i + w <= x.length; i += w / 4) best = Math.max(best, rms(x.subarray(i, i + w)));
  return best;
}

test('every sound: finite samples, within ±1, audible, starts and ends quietly, same every time', () => {
  for (const [name, s] of Object.entries(SOUNDS)) {
    const x = s.make(SR);
    assert.ok(x.length > SR * 0.05 && x.length < SR * 3, `${name} length ${x.length}`);
    for (let i = 0; i < x.length; i++) assert.ok(Number.isFinite(x[i]) && Math.abs(x[i]) <= 1, `${name}[${i}] = ${x[i]}`);
    assert.ok(loudness(x) > 0.05, `${name} is too quiet: ${loudness(x)}`);
    // A loop runs on into its own start instead (see the seamless test).
    if (!LOOPS.includes(name)) assert.ok(Math.abs(x[x.length - 1]) < 0.05, `${name} ends with a click`);
    assert.deepEqual(Array.from(s.make(SR).subarray(0, 200)), Array.from(x.subarray(0, 200)), `${name} differs between loads`);
  }
});

test('mix: getting hurt and game over are the loudest; a single imp hit is the quietest', () => {
  const heard = Object.fromEntries(Object.entries(SOUNDS).map(([k, s]) => [k, loudness(s.make(SR)) * s.volume]));
  console.log('loudness × volume:', Object.fromEntries(Object.entries(heard).map(([k, v]) => [k, +v.toFixed(3)])));
  const sorted = Object.keys(heard).sort((a, b) => heard[b] - heard[a]);
  assert.ok(sorted.indexOf('youHurt') <= 1 && sorted.indexOf('gameOver') <= 2, sorted.join(' > '));
  // Phase 13: menu sounds (ui*) play alone, right at your hand, so they sit under everything.
  // Phase 14: so does the charging hum, a loop under the fight.
  // Phase 14 puzzle 1: the brazier fires crackle under everything too.
  const under = (k) => k.startsWith('ui') || k === 'chargeHum' || k === 'fireLoop';
  const game = sorted.filter((k) => !under(k));
  assert.equal(game.at(-1), 'impHit', sorted.join(' > '));
  for (const k of sorted.filter(under)) assert.ok(heard[k] < heard.impHit && heard[k] > 0.02, `${k}: ${heard[k]}`);
});

test('loops join seamlessly: the last sample runs on into the first', () => {
  for (const name of LOOPS) {
    const x = SOUNDS[name].make(SR);
    // Noise jumps between neighbouring samples anyway: the seam must jump no more than that.
    let most = 0;
    for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i] - x[i - 1]));
    const seam = Math.abs(x[0] - x[x.length - 1]);
    assert.ok(seam <= most, `${name} seam jump ${seam} > largest step inside ${most}`);
  }
});
