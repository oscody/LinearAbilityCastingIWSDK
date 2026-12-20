/**
 * Phase 21: read the play logs in devlog/playlogs/ (made by `?debug=log`) and
 * print each run in numbers, then how often the hands came together.
 *
 *   node scripts/playlog-report.mjs            every run
 *   node scripts/playlog-report.mjs --json     the same as JSON
 *   node scripts/playlog-report.mjs <run> ...  only those runs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { handMeetings, leftPulls, summary } from '../src/debug/playLogStats.js';

const DIR = 'devlog/playlogs';
/** Hand gaps to try for the gesture, metres between the two controllers. */
const LIMITS = [0.08, 0.1, 0.12, 0.15, 0.2, 0.25];

const args = process.argv.slice(2);
const json = args.includes('--json');
const wanted = args.filter((a) => !a.startsWith('--'));
const names = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.f32')).map((f) => f.slice(0, -4)).sort() : [];
const runs = [];
for (const name of names) {
  if (wanted.length && !wanted.includes(name)) continue;
  const bytes = readFileSync(`${DIR}/${name}.f32`);
  const cols = readFileSync(`${DIR}/${name}.cols`, 'utf8').split(',');
  const whole = Math.floor(bytes.length / 4 / cols.length) * cols.length;
  const rows = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + whole * 4));
  const log = { rows, cols };
  const s = summary(log);
  if (!s) continue;
  runs.push({ name, ...s, left: leftPulls(log), meetings: Object.fromEntries(LIMITS.map((d) => [d, handMeetings(log, d)])) });
}

if (json) { console.log(JSON.stringify(runs, null, 1)); process.exit(0); }
if (runs.length === 0) { console.log(`No play logs in ${DIR}/. Open the game with ?debug=log and play.`); process.exit(0); }

const f = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
console.log('RUNS');
console.log('run              mins  fight  in VR  wave  casts  casts/min  hits  kills  hurt  died  dashes  walked m');
for (const r of runs) {
  const mins = r.fightSeconds / 60 || NaN;
  console.log([r.name.padEnd(15), f(r.seconds / 60).padStart(5), f(r.fightSeconds / 60).padStart(6), `${f(r.vrShare * 100, 0)}%`.padStart(6),
    String(r.wave).padStart(5), String(r.casts).padStart(6), f(r.casts / mins).padStart(10), String(r.spellHits).padStart(5),
    String(r.kills).padStart(6), String(r.hurts).padStart(5), String(r.deaths).padStart(5), String(r.dashes).padStart(7), f(r.moved, 0).padStart(9)].join(' '));
}
console.log('\nFRAME TIME while fighting (ms; 13.9 is the 72 a second budget)');
console.log('run              mean   p95   worst  over 13.9');
for (const r of runs) console.log([r.name.padEnd(15), f(r.frameMean).padStart(5), f(r.frameP95).padStart(5), f(r.frameWorst).padStart(7), `${f(r.over139 * 100)}%`.padStart(10)].join(' '));
console.log('\nHANDS while fighting (gap between the two controllers, m)');
console.log('run              closest  5% of the time under  half the time under');
for (const r of runs) console.log([r.name.padEnd(15), f(r.gapMin, 2).padStart(7), f(r.gapP05, 2).padStart(21), f(r.gapP50, 2).padStart(20)].join(' '));

const fight = runs.reduce((a, r) => a + r.fightSeconds, 0);
console.log(`\nHANDS TOGETHER BY ACCIDENT, all runs (${f(fight / 60)} min of fighting). "a 5 min" = how many in 5 minutes.`);
console.log('gap under   times  a 5 min   with right trigger  a 5 min   with both triggers  a 5 min');
for (const d of LIMITS) {
  const sum = (k) => runs.reduce((a, r) => a + r.meetings[d][k], 0);
  const rate = (v) => f(fight > 0 ? (v / fight) * 300 : NaN, 2);
  console.log([`${(d * 100).toFixed(0)} cm`.padEnd(9), String(sum('meetings')).padStart(7), rate(sum('meetings')).padStart(8), String(sum('whileRight')).padStart(20),
    rate(sum('whileRight')).padStart(8), String(sum('whileBoth')).padStart(20), rate(sum('whileBoth')).padStart(8)].join(' '));
}
const pulls = runs.reduce((a, r) => a + r.left.pulls, 0), moving = runs.reduce((a, r) => a + r.left.moving, 0);
console.log(`\nLEFT TRIGGER while fighting: ${pulls} pulls, ${moving} with the left stick pushed${pulls ? ` (${f((moving / pulls) * 100, 0)}%)` : ''}.`);
