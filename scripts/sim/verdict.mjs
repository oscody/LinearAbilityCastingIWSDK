/**
 * Phase 21: check a combat-sim result (`--json`) against the two simulator lines
 * of devlog/Phase_21_Validation/Assumptions.md, which were written first.
 *
 *   node scripts/sim/verdict.mjs devlog/Phase_21_Validation/sim/main.json
 */
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { cells } = data;
const waves = [...new Set(cells.map((c) => c.wave))].sort((a, b) => a - b);
const bots = [...new Set(cells.map((c) => c.bot))];
const loadouts = [...new Set(cells.map((c) => c.loadout))];
const policiesOf = (l) => [...new Set(cells.filter((c) => c.loadout === l).map((c) => c.policy))];
const cell = (l, pol, bot, wave) => cells.find((c) => c.loadout === l && c.policy === pol && c.bot === bot && c.wave === wave);
/** A strategy on a wave, both players together. */
const both = (l, pol, wave, key) => bots.reduce((a, b) => a + cell(l, pol, b, wave)[key], 0) / bots.length;
const f = (v, d = 1) => v.toFixed(d);

console.log(`From ${process.argv[2]}: ${cells.reduce((a, c) => a + c.n, 0)} waves, two-hand spells at level ${data.pairLevel}, ${data.join} s to join hands\n`);

// --- Assumption 1: joining hands is worth doing.
console.log('ASSUMPTION 1: is a two-hand spell ever better than firing both hands apart?');
console.log('Passes if, in at least 3 of 9 waves, joining clears 10% faster or loses 10% less health. Killed if it never does, for any pair.');
let anyPair = 0, passing = 0;
for (const l of loadouts) {
  const joins = policiesOf(l).filter((p) => p !== 'apart');
  if (joins.length === 0) continue;
  anyPair++;
  let helped = 0, strict = 0;
  const lines = [];
  for (const w of waves) {
    const t0 = both(l, 'apart', w, 'time'), h0 = both(l, 'apart', w, 'hurt');
    let best = null;
    for (const pol of joins) {
      const t = both(l, pol, w, 'time'), h = both(l, pol, w, 'hurt');
      const faster = t <= t0 * 0.9, safer = h0 > 0 && h <= h0 * 0.9;
      // "strict": better on one and not 10% worse on the other.
      const clean = (faster && h <= h0 * 1.1 + 0.5) || (safer && t <= t0 * 1.1);
      const score = (faster || safer ? 1 : 0) + (clean ? 1 : 0);
      if (!best || score > best.score || (score === best.score && t < best.t)) best = { pol, t, h, faster, safer, clean, score };
    }
    if (best.faster || best.safer) helped++;
    if (best.clean) strict++;
    lines.push(`    wave ${w}: apart ${f(t0)} s, ${f(h0)} health lost | best joined (${best.pol}) ${f(best.t)} s, ${f(best.h)} lost ${best.clean ? '  HELPS' : best.faster || best.safer ? '  helps one, hurts the other' : ''}`);
  }
  if (helped >= 3) passing++;
  console.log(`  ${l}: joining helps in ${helped} of ${waves.length} waves (${strict} without making the other number 10% worse)`);
  for (const line of lines) console.log(line);
}
console.log(`  RESULT: ${passing === anyPair ? 'PASSES for every pair' : passing > 0 ? `PASSES for ${passing} of ${anyPair} pairs` : 'KILLED: joining never helps in 3 waves for any pair'}\n`);

// --- Assumption 5: no one pair wins everywhere.
console.log('ASSUMPTION 5: does one pair of elements win everywhere?');
console.log('Each pair plays its best single way. A pair is "best" in a cell if within 5% of the fastest. Passes if none is best in over 70% of cells; killed at 90%.');
const pairs = loadouts.filter((l) => l.includes('+'));
const way = {};
for (const l of pairs) {
  let pick = null;
  for (const pol of policiesOf(l)) {
    const t = waves.reduce((a, w) => a + both(l, pol, w, 'time'), 0) / waves.length;
    if (!pick || t < pick.t) pick = { pol, t };
  }
  way[l] = pick.pol;
}
const wins = Object.fromEntries(pairs.map((l) => [l, 0]));
let n = 0;
for (const bot of bots) {
  for (const w of waves) {
    const times = pairs.map((l) => cell(l, way[l], bot, w).time);
    const best = Math.min(...times);
    if (best >= 240) continue; // nobody cleared it: no winner
    n++;
    pairs.forEach((l, i) => { if (times[i] <= best * 1.05) wins[l]++; });
  }
}
let top = 0;
for (const l of pairs) {
  const share = wins[l] / n;
  top = Math.max(top, share);
  const t = waves.reduce((a, w) => a + both(l, way[l], w, 'time'), 0) / waves.length, h = waves.reduce((a, w) => a + both(l, way[l], w, 'hurt'), 0) / waves.length;
  console.log(`  ${l.padEnd(13)} played "${way[l]}": best in ${wins[l]} of ${n} cells (${f(share * 100, 0)}%); mean ${f(t)} s and ${f(h)} health lost a wave`);
}
const today = loadouts.find((l) => !l.includes('+'));
if (today) console.log(`  (${today}: mean ${f(waves.reduce((a, w) => a + both(today, 'apart', w, 'time'), 0) / waves.length)} s and ${f(waves.reduce((a, w) => a + both(today, 'apart', w, 'hurt'), 0) / waves.length)} health lost a wave)`);
console.log(`  RESULT: ${top >= 0.9 ? 'KILLED: one pair is best in 90% or more of cells' : top > 0.7 ? 'FAILS the pass line (one pair best in over 70%), not killed' : 'PASSES'}`);
