// Phase 12 E1: the new kinds in a real wave 1 on the Quest. Reloads
// https://localhost:8081/?bench=off&vfx=v2, starts the game (god mode), and
// watches wave 1: which kinds walk in, how close each gets, frame time; at
// the picture moment the stalker, bruiser and boss are turned to stand in
// front of you, hurt (health bars), for a picture; then every enemy is killed
// by a spell-sized hit and the score checked against each kind's points.
// usage: node scripts/perf/kinds-quest-test.mjs [pictureSeconds=12]
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const PICTURE = Number(process.argv[2] ?? 12);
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
  const imp = sys('ImpSystem'), P = imp.pool, game = sys('GameSystem');
  const log = globalThis.__log;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const wait = ms => new Promise(q => setTimeout(q, ms));
  if (!r.xr.isPresenting) await w.launchXR();
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  const GameState = game.state.getComponents().find(c => c.id === 'GameState');
  game.state.setValue(GameState, 'godMode', true);
  game.state.setValue(GameState, 'waves', true);
  game.state.setValue(GameState, 'restart', true);
  w.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = false; });
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }; };
  const head = new w.camera.position.constructor();
  const kindsAlive = () => { const c = [0, 0, 0, 0]; for (let i = 0; i < P.max; i++) if (P.alive[i] && !P.dying[i]) c[P.kind[i]]++; return c.join('/'); };
  // Watch wave 1 for 14 s: nearest distance per kind.
  const near = [99, 99, 99, 99];
  const t0 = performance.now();
  while (performance.now() - t0 < 14000) {
    await frame();
    w.camera.getWorldPosition(head);
    for (let i = 0; i < P.max; i++) if (P.alive[i]) near[P.kind[i]] = Math.min(near[P.kind[i]], Math.hypot(P.x[i] - head.x, P.z[i] - head.z));
  }
  const timing = await measure(270);
  log.push({ step: 'wave 1, 14 s in', wave: game.state.getValue(GameState, 'wave'), alive: 'imp/stalker/bruiser/boss ' + kindsAlive(), nearest: near.map(v => +v.toFixed(1)), frame: timing, health: game.state.getValue(GameState, 'health') });
  // Picture: the three new kinds stand 3.5-6 m in front of you, hurt.
  w.camera.getWorldPosition(head);
  const fwd = new w.camera.position.constructor(); w.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = { x: -fwd.z, z: fwd.x };
  const want = [[1, 3.5, -1.6, 0.55], [2, 4.2, 0.2, 0.7], [3, 6.5, 2.6, 0.4]];
  const slots = want.map(([k]) => { for (let i = 0; i < P.max; i++) if (P.alive[i] && !P.dying[i] && P.kind[i] === k) return i; return -1; });
  const pin = () => want.forEach(([k, back, off, hp], j) => { const i = slots[j]; if (i < 0) return; P.x[i] = head.x + fwd.x * back + side.x * off; P.z[i] = head.z + fwd.z * back + side.z * off; P.heading[i] = Math.atan2(head.x - P.x[i], head.z - P.z[i]); });
  want.forEach(([k, back, off, hp], j) => { const i = slots[j]; if (i >= 0) { P.hp[i] = P.maxHp[i] * hp; P.trail[i] = hp; } });
  // Imps out of the way for the picture (far behind you).
  for (let i = 0; i < P.max; i++) if (P.alive[i] && P.kind[i] === 0) { P.x[i] = head.x - fwd.x * 14; P.z[i] = head.z - fwd.z * 14; }
  globalThis.__pin = setInterval(pin, 5);
  w.player.rotation.x = -0.25;
  globalThis.__t = 'picture';
  await wait(${PICTURE} * 1000);
  w.player.rotation.x = 0;
  clearInterval(globalThis.__pin);
  // Kill everyone with hits; the score must rise by each kind's points.
  const score0 = game.state.getValue(GameState, 'score');
  const pts = [10, 30, 50, 200];
  let expect = 0;
  for (let i = 0; i < P.max; i++) if (P.alive[i] && !P.dying[i]) { expect += pts[P.kind[i]]; P.hp[i] = 1; P.flash[i] = 0; }
  // A real hit path: the shared hit function on every live slot.
  const { hitCircle } = await import('/src/imps/impHits.js').catch(() => ({}));
  let killed = 0;
  if (hitCircle) killed = hitCircle(P, head.x, head.z, 60, { damage: 999 });
  for (let i = 0; i < 20; i++) await frame();
  log.push({ step: 'all killed', killed, scoreGain: game.state.getValue(GameState, 'score') - score0, expected: expect, viaSecondCopy: true });
  game.state.setValue(GameState, 'godMode', false);
  w.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = true; });
  log.push({ step: 'done', errs: __errs });
  globalThis.__t = 'done';
})(); 'started'`, true);
for (let i = 0; i < 200; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__t');
  if (st === 'picture') { console.log('PICTURE'); while (await p.evaluate('globalThis.__t') === 'picture') await new Promise((q) => setTimeout(q, 500)); }
  else if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__log')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
