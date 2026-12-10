// Phase 11 G6: snare combo on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// A cluster of imps 8 m ahead; snare L10 holds them, then a thunder L10 into
// the trap: counts combos and damage, frame time, and holds the burst for a picture.
// usage: node scripts/perf/combo-quest-test.mjs [pauseSecondsOnTheBurst]
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const PAUSE = Number(process.argv[2] ?? 0);
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const sock = adb('shell', 'cat', '/proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
adb('forward', 'tcp:9223', `localabstract:${sock}`);
let p = await connectQuestPage();
await p.evaluate('location.reload()').catch(() => {});
p.close?.();
await new Promise((q) => setTimeout(q, 12000));
p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.evaluate(`globalThis.__t = 'running'; globalThis.__log = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const imp = sys('ImpSystem'), P = imp.pool, game = sys('GameSystem'), aim = sys('AimSystem');
  const log = globalThis.__log;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const wait = ms => new Promise(q => setTimeout(q, ms));
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__t = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  const { ImpState } = await import('/src/imps/ImpState.ts');
  const { GameState } = await import('/src/game/GameState.ts');
  const { impField } = await import('/src/imps/impField.js');
  game.state.setValue(GameState, 'waves', false);
  game.state.setValue(GameState, 'godMode', true);
  imp.state.setValue(ImpState, 'wanted', 7); // the test hook would trim our own imps to 'wanted'
  aim.debugIgnorePad = true; // a resting controller can hold its trigger down (8.22)
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(0), over20: d.filter(x => x > 20).length }; };
  for (let i = 0; i < 30; i++) await frame();
  for (let i = 0; i < P.max; i++) P.kill(i);
  const head = new w.camera.position.constructor(); w.camera.getWorldPosition(head);
  const cx = head.x, cz = head.z - 8; const slots = [];
  for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI * 2; const rr = i === 6 ? 0 : 0.9; slots[i] = P.spawn(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, Math.PI, 300); }
  const pick = async (el) => { for (let i = 0; i < 10 && aim.element !== el; i++) aim.nextSpell(); aim.setLevel(10); for (let i = 0; i < 3; i++) await frame(); };
  const cast = async () => { const c0 = aim.casts; aim.debugHold = { x: cx, y: 0, z: cz }; await wait(250); aim.debugHold = null; return aim.casts > c0; };
  const hp = () => slots.reduce((a, i) => a + (P.alive[i] ? P.hp[i] : 0), 0);
  const combo = async (label) => {
    await pick('snare'); while (aim.cooldownLeft > 0) await frame(); await cast();
    await wait(700);
    const rooted = slots.filter(i => P.alive[i] && P.root[i] > 0).length;
    const hp0 = hp(), combos0 = P.combos;
    await pick('thunder'); while (aim.cooldownLeft > 0) await frame(); await cast();
    const t0 = performance.now(); while (P.combos === combos0 && performance.now() - t0 < 2500) await frame();
    const m = await measure(180);
    log.push({ step: label, rooted, combos: P.combos - combos0, hpLost: +(hp0 - hp()).toFixed(0), alive: P.count, frame: m });
  };
  const respawn = async () => { for (let i = 0; i < P.max; i++) P.kill(i); for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI * 2; const rr = i === 6 ? 0 : 0.9; slots[i] = P.spawn(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, Math.PI, 300); } for (let i = 0; i < 10; i++) await frame(); };
  log.push({ step: 'idle, 7 imps', frame: await measure(180) });
  await combo('combo 1st');
  await wait(3000); await respawn();
  await combo('combo 2nd');
  await wait(3000);
  // The same two spells, no imps: what the overlap costs on its own.
  for (let i = 0; i < P.max; i++) P.kill(i); imp.state.setValue(ImpState, 'wanted', 0);
  await pick('snare'); while (aim.cooldownLeft > 0) await frame(); await cast(); await wait(700);
  await pick('thunder'); while (aim.cooldownLeft > 0) await frame(); await cast(); await wait(300);
  log.push({ step: 'snare + thunder, no imps', frame: await measure(180) });
  await wait(3000);
  for (const el of ['snare', 'thunder']) {
    await pick(el); while (aim.cooldownLeft > 0) await frame(); await cast(); await wait(el === 'snare' ? 700 : 300);
    log.push({ step: el + ' alone, no imps', frame: await measure(180) });
    await wait(3000);
  }
  imp.state.setValue(ImpState, 'wanted', 7); await respawn();
  // Same imps, thunder alone (no snare) for the plain damage.
  for (let i = 0; i < 30; i++) await frame();
  while (aim.cooldownLeft > 0) await frame();
  const hp1 = hp(), c1 = P.combos; const k = performance.now(); const h1 = P.hits;
  await cast();
  while (P.hits === h1 && performance.now() - k < 2500) await frame();
  for (let i = 0; i < 10; i++) await frame();
  log.push({ step: 'plain', combos: P.combos - c1, hpLost: +(hp1 - hp()).toFixed(0) });
  // Hold the burst look for the picture.
  for (const i of slots) P.root[i] = 5;
  impField.frozen = true;
  for (const i of slots) P.combo[i] = 0.175;
  log.push({ step: 'burst held, no spells', frame: await measure(180) });
  globalThis.__t = 'paused';
  const tp = performance.now(); while (performance.now() - tp < ${PAUSE} * 1000) { for (const i of slots) P.combo[i] = 0.175; await frame(); }
  impField.frozen = false;
  globalThis.__t = 'running';
  for (let i = 0; i < P.max; i++) P.kill(i);
  imp.state.setValue(ImpState, 'wanted', 0); aim.debugIgnorePad = false;
  game.state.setValue(GameState, 'godMode', false);
  log.push({ step: 'done', errs: __errs });
  globalThis.__t = 'done';
})(); 'started'`, true);
for (let i = 0; i < 120; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__t');
  if (st === 'paused') { console.log('PAUSED'); while (await p.evaluate('globalThis.__t') === 'paused') await new Promise((q) => setTimeout(q, 500)); }
  else if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__log')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
