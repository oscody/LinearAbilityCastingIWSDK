// Phase 12 E1b: health bars on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// 30 imps stand 4-9 m ahead with different health left; frame time with
// the bars and without; then small hits every 0.4 s so trailing chunks show,
// held for a picture.
// usage: node scripts/perf/bars-quest-test.mjs [pictureSeconds=12]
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
  const ImpState = imp.state.getComponents().find(c => c.id === 'ImpState');
  game.state.setValue(GameState, 'waves', false); game.state.setValue(GameState, 'godMode', true);
  w.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = false; });
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }; };
  const head = new w.camera.position.constructor(), fwd = new w.camera.position.constructor();
  w.camera.getWorldPosition(head); w.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = { x: -fwd.z, z: fwd.x };
  for (let i = 0; i < P.max; i++) P.kill(i);
  imp.state.setValue(ImpState, 'wanted', 30);
  const slots = [], pos = [];
  for (let k = 0; k < 30; k++) {
    const row = Math.floor(k / 6), col = k % 6;
    const back = 4 + row * 1.3, off = (col - 2.5) * 1.1 + (row % 2) * 0.4;
    const x = head.x + fwd.x * back + side.x * off, z = head.z + fwd.z * back + side.z * off;
    slots.push(P.spawn(x, z, 0, 100)); pos.push([x, z]);
  }
  // Pin them in place, facing you, with different health left.
  const pin = () => { for (let k = 0; k < 30; k++) { const i = slots[k]; P.x[i] = pos[k][0]; P.z[i] = pos[k][1]; } };
  globalThis.__pin = setInterval(pin, 5);
  for (let k = 0; k < 30; k++) { const i = slots[k]; P.hp[i] = 95 - ((k * 37) % 60); P.trail[i] = P.hp[i] / 100; }
  for (let i = 0; i < 30; i++) await frame();
  const shown = slots.filter(i => P.alive[i] && P.hp[i] < P.maxHp[i]).length;
  const withBars = await measure(270);
  const upd = imp.bars.update; imp.bars.update = function () { this.back.count = this.chunk.count = this.fill.count = 0; };
  const without = await measure(270);
  imp.bars.update = upd;
  log.push({ step: '30 hurt imps', shown, withBars, without, drawCalls: 3 });
  // Small hits every 0.4 s so the chunks show.
  globalThis.__hits = setInterval(() => { for (let k = 0; k < 30; k += 2) { const i = slots[(k + Math.floor(performance.now() / 400)) % 30]; if (P.hp[i] > 15) { P.hp[i] -= 8; P.flash[i] = 0.12; } } }, 400);
  w.player.rotation.x = -0.3; // the headset on a desk looks up; tip the view down for the picture
  globalThis.__t = 'picture';
  await wait(${PICTURE} * 1000);
  w.player.rotation.x = 0;
  clearInterval(globalThis.__hits); clearInterval(globalThis.__pin);
  for (let i = 0; i < P.max; i++) P.kill(i); imp.state.setValue(ImpState, 'wanted', 0);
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
