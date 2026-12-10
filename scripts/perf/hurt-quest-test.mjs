// Phase 11 G2: imps hit you, on the Quest. Opens/reloads https://localhost:8081/?bench=off&vfx=v2.
// 8 imps walk up from 3 m; measures time to death, checks game over (imps
// frozen, spells off), the frame time with the red view, then restarts.
// usage: node scripts/perf/hurt-quest-test.mjs [pauseSecondsAtGameOver]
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
await p.evaluate(`globalThis.__hurt = 'running'; globalThis.__hurtlog = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const imp = sys('ImpSystem'), P = imp.pool, game = sys('GameSystem'), aim = sys('AimSystem');
  const log = globalThis.__hurtlog;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const wait = ms => new Promise(q => setTimeout(q, ms));
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__hurt = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  const { ImpState } = await import('/src/imps/ImpState.ts');
  const { GameState } = await import('/src/game/GameState.ts');
  sys('GameSystem').state.setValue(GameState, 'waves', false); // G3: this test places its own imps
  const G = (k) => game.state.getValue(GameState, k);
  const head = new w.camera.position.constructor();
  // Frame times over n frames.
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }; };
  imp.state.setValue(ImpState, 'wanted', 0);
  for (let i = 0; i < 30; i++) await frame();
  log.push({ step: 'start', health: G('health'), over: G('over'), baseline: await measure(180) });
  // 8 imps 3 m round you; they walk in and keep hitting.
  w.camera.getWorldPosition(head);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; P.spawn(head.x + Math.cos(a) * 3, head.z + Math.sin(a) * 3, 0, 100); }
  imp.state.setValue(ImpState, 'wanted', 8);
  const t0 = performance.now(); let firstHit = -1; const healthAt = [];
  while (!G('over') && performance.now() - t0 < 30000) {
    await frame();
    if (firstHit < 0 && G('hitsTaken') > 0) firstHit = (performance.now() - t0) / 1000;
    const sec = Math.floor((performance.now() - t0) / 1000);
    if (healthAt.length <= sec) healthAt.push(+G('health').toFixed(0));
  }
  const diedAfter = (performance.now() - t0) / 1000;
  log.push({ step: 'died', over: G('over'), firstHitAt: +firstHit.toFixed(2), deadAt: +diedAfter.toFixed(2), afterFirstHit: +(diedAfter - firstHit).toFixed(2), hits: G('hitsTaken'), healthEachSecond: healthAt.join(' ') });
  // Frozen? Spells off?
  const xs = Array.from(P.x).slice(0, 16).join(), alive0 = P.count;
  const c0 = aim.casts;
  w.camera.getWorldPosition(head);
  aim.debugHold = { x: head.x, y: 0, z: head.z - 8 };
  const over = await measure(180); // ~2 s with the red view up
  aim.debugHold = null;
  log.push({ step: 'game over', impsStill: xs === Array.from(P.x).slice(0, 16).join(), alive: alive0 + '->' + P.count, castsWhileOver: aim.casts - c0, flashVisible: game.flash.mesh.visible, redView: over });
  globalThis.__hurt = 'paused';
  for (let i = 0; i < ${PAUSE} * 10; i++) await wait(100);
  globalThis.__hurt = 'running';
  game.state.setValue(GameState, 'restart', true);
  for (let i = 0; i < 10; i++) await frame();
  log.push({ step: 'restart', over: G('over'), health: G('health'), alive: P.count, flashVisible: game.flash.mesh.visible, errs: __errs });
  globalThis.__hurt = 'done';
})(); 'started'`, true);
let shot = false;
for (let i = 0; i < 120; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__hurt');
  if (st === 'paused' && !shot) { shot = true; console.log('PAUSED'); }
  if (st !== 'running' && st !== 'paused') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__hurtlog')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
