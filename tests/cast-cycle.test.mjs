import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/abilities/CastSystem.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('CastSystem.ts', source, ts.ScriptTarget.Latest, true);
const cls = file.statements.find(s => ts.isClassDeclaration(s) && s.name.text === 'CastSystem');
const names = new Set(['debugRunState', 'debugRunSeconds', 'debugRunNumber', 'debugPollTimer',
  'debugCast', 'effectsIdle']);
const members = cls.members.filter(m => m.name && names.has(m.name.getText(file)))
  .map(m => m.getText(file)).join('\n');
const js = ts.transpileModule(`class Harness { ${members} }`, {
  compilerOptions: { target: ts.ScriptTarget.ES2020 },
}).outputText;
const frame = { uTime: { value: 0 } };
// `debugCast` puts the origin on the ground under the player (arena/layout.ts).
const groundHeightAt = () => 0;
const Harness = new Function('frame', 'groundHeightAt', `${js}; return Harness;`)(frame, groundHeightAt);

function setup() {
  const harness = new Harness();
  let particles = 0;
  let casts = 0;
  harness.benchControlled = false;
  harness.abilities = { active: [] };
  harness.decals = { active: [] };
  harness.fissures = { active: [] };
  harness.bursts = { active: [] };
  harness.flash = { strength: 0 };
  harness.shake = { trauma: 0 };
  harness.lights = { lights: [{ inUse: false, light: { intensity: 0 } }] };
  harness.particles = { countLive: () => particles };
  harness.player = { getWorldPosition() {} };
  harness.origin = { y: 2 };
  harness.direction = { set() {} };
  harness.cast = () => { casts++; harness.abilities.active.push({}); };
  return { harness, casts: () => casts, particles: value => { particles = value; } };
}

test('manual headset cycle waits five clean seconds before the first isolated cast', () => {
  const { harness, casts } = setup();
  for (let i = 0; i < 49; i++) harness.debugCast(0.1);
  assert.equal(casts(), 0);
  harness.debugCast(0.1);
  assert.equal(casts(), 1);
  assert.equal(harness.debugRunNumber, 1);
  assert.equal(harness.debugRunState, 'running');
});

test('next cast waits for every effect and then five additional stable seconds', () => {
  const { harness, casts, particles } = setup();
  harness.debugRunSeconds = 0;
  harness.debugCast(0.01);
  assert.equal(casts(), 1);

  harness.abilities.active.length = 0;
  harness.decals.active.push({});
  particles(4);
  for (let i = 0; i < 80; i++) harness.debugCast(0.25);
  assert.equal(casts(), 1);
  assert.equal(harness.debugRunState, 'cleanup');

  harness.decals.active.length = 0;
  particles(0);
  harness.debugCast(0.25);
  assert.equal(harness.debugRunState, 'stabilizing');
  assert.equal(harness.debugRunSeconds, 5);
  for (let i = 0; i < 49; i++) harness.debugCast(0.1);
  assert.equal(casts(), 1);
  harness.debugCast(0.1);
  assert.equal(casts(), 2);
  assert.equal(harness.debugRunNumber, 2);
});

test('benchmark control prevents the automatic cycle from advancing', () => {
  const { harness, casts } = setup();
  harness.benchControlled = true;
  harness.debugRunSeconds = 0;
  harness.debugCast(30);
  assert.equal(casts(), 0);
  assert.equal(harness.debugRunNumber, 0);
});
