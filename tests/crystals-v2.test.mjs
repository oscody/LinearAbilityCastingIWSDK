import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ShaderChunk } from 'three';

// Load only the pure parts of IceCrystalsV2.js (no @iwsdk/core in Node).
const src = readFileSync(new URL('../src/v2/IceCrystalsV2.js', import.meta.url), 'utf8');
const pure = src.slice(src.indexOf('export const NOISE_PERIOD'), src.indexOf('let sharedTexture'))
  + src.slice(src.indexOf('export const NOISE_CALLS'), src.indexOf('export function useTextureNoise'));
const { makePeriodicNoise, NOISE_PERIOD, NOISE_CALLS } = new Function(
  pure.replace(/export /g, '') + '\nreturn { makePeriodicNoise, NOISE_PERIOD, NOISE_CALLS };')();

test('texture noise tiles seamlessly and stays in range', () => {
  const noise = makePeriodicNoise();
  let min = Infinity, max = -Infinity, sum = 0, n = 0;
  for (let i = 0; i < 4000; i++) {
    const x = (i * 0.731) % 40, y = (i * 1.377) % 40, z = (i * 0.419) % 40;
    const v = noise(x, y, z);
    assert.ok(Math.abs(v - noise(x + NOISE_PERIOD, y, z)) < 1e-9);
    assert.ok(Math.abs(v - noise(x, y - NOISE_PERIOD, z + NOISE_PERIOD)) < 1e-9);
    min = Math.min(min, v); max = Math.max(max, v); sum += v; n++;
  }
  assert.ok(min > -1.3 && max < 1.3, `range ${min}..${max}`);
  assert.ok(max - min > 1.0, 'has real contrast');
  assert.ok(Math.abs(sum / n) < 0.1, 'roughly zero mean');
  assert.equal(noise(3, 4, 5), makePeriodicNoise()(3, 4, 5), 'deterministic');
});

test('each replaced noise call appears exactly once in the original ice shader', () => {
  const ice = readFileSync(new URL('../src/materials/IceMaterial.js', import.meta.url), 'utf8');
  for (const [from] of NOISE_CALLS) {
    assert.equal(ice.split(from).length - 1, 1, from);
  }
});

test('light skip wraps only the point-light loop, once', () => {
  const fn = src.slice(src.indexOf('export function pointLightsSkipOff'), src.indexOf('let lightsV2'));
  const pointLightsSkipOff = new Function(fn.replace('export ', '') + '\nreturn pointLightsSkipOff;')();
  const original = ShaderChunk.lights_fragment_begin;
  const out = pointLightsSkipOff(original);
  assert.equal(out.match(/pointLight\.color\.r \+ pointLight\.color\.g/g).length, 1);
  const start = original.indexOf('#if ( NUM_POINT_LIGHTS > 0 )');
  const endTag = '#pragma unroll_loop_end';
  assert.equal(out.slice(0, start), original.slice(0, start));
  assert.equal(out.slice(out.indexOf(endTag, start)), original.slice(original.indexOf(endTag, start)));
  const section = out.slice(start, out.indexOf(endTag, start));
  assert.equal((section.match(/{/g) || []).length, (section.match(/}/g) || []).length);
  assert.throws(() => pointLightsSkipOff('no lights here'), /changed/);
});
