// Phase 11 G3: waves on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2 (waves on).
// God mode on. Wave 1 walks in; the script kills them through hurtImp (so
// score counts), checks the break and the heal, then wave 2's numbers. Then
// wave 5 (26 imps) with level-10 spells cast into it: frame time.
// usage: node scripts/perf/wave-quest-test.mjs
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const sock = adb('shell', 'cat', '/proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
adb('forward', 'tcp:9223', `localabstract:${sock}`);
let p = await connectQuestPage();
await p.evaluate(`location.href = 'https://localhost:8081/?bench=off&vfx=v2'`).catch(() => {});
p.close?.();
await new Promise((q) => setTimeout(q, 14000));
p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.evaluate(`globalThis.__wave = 'running'; globalThis.__wavelog = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const imp = sys('ImpSystem'), P = imp.pool, game = sys('GameSystem'), aim = sys('AimSystem');
  const log = globalThis.__wavelog;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const wait = ms => new Promise(q => setTimeout(q, ms));
  const { GameState } = await import('/src/game/GameState.ts');
  const { ImpState } = await import('/src/imps/ImpState.ts');
  const { hurtImp } = await import('/src/imps/impField.js');
  const { levelValue } = await import('/src/config/levels.js');
  const G = k => game.state.getValue(GameState, k);
  game.state.setValue(GameState, 'godMode', true);
  log.push({ step: 'before VR', wave: G('wave'), alive: P.count, waves: G('waves'), best: G('best') });
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__wave = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), over25: d.filter(x => x > 25).length }; };
  const t0 = performance.now(); const sec = () => +((performance.now() - t0) / 1000).toFixed(2);
  // Wave 1 arrives.
  const sp0 = imp.state.getValue(ImpState, 'spawned'); let started = -1, allIn = -1;
  while (sec() < 20) {
    await frame();
    if (started < 0 && G('wave') === 1) started = sec();
    if (started >= 0 && imp.state.getValue(ImpState, 'spawned') - sp0 >= 10) { allIn = sec(); break; }
  }
  const gates = new Set(); for (let i = 0; i < P.max; i++) if (P.alive[i]) gates.add(Math.round(Math.atan2(P.z[i], P.x[i]) / (Math.PI / 2)) & 3);
  log.push({ step: 'wave 1', startedAt: started, allTenInAt: allIn, spawned: imp.state.getValue(ImpState, 'spawned') - sp0, alive: P.count, fromGates: gates.size, hp: +P.hp[P.x.findIndex((_, i) => P.alive[i])].toFixed(0), left: G('left') });
  // Kill them all; health down to 50 first to see the heal.
  game.you.health = 50;
  const score0 = G('score');
  for (let i = 0; i < P.max; i++) if (P.alive[i]) hurtImp(P, i, { damage: 1e6 }, 0, 0);
  let cleared = -1; while (sec() < 40) { await frame(); if (G('onBreak')) { cleared = sec(); break; } }
  log.push({ step: 'cleared', at: cleared, health: G('health'), score: G('score') - score0, best: G('best'), stored: localStorage.getItem('arena.bestScore') });
  let w2 = -1; while (sec() < 50) { await frame(); if (G('wave') === 2) { w2 = sec(); break; } }
  for (let i = 0; i < 60; i++) await frame();
  let sp = 0; for (let i = 0; i < P.max; i++) if (P.alive[i]) { sp = P.speed[i]; break; }
  log.push({ step: 'wave 2', breakSeconds: +(w2 - cleared).toFixed(2), left: G('left'), speed: sp, hp: +P.hp[P.x.findIndex((_, i) => P.alive[i])].toFixed(1) });
  // Wave 5, fresh for each spell: cast 7 s in (burst + ~10 more walking, still far).
  const head = new w.camera.position.constructor();
  const wave5 = async () => {
    for (let i = 0; i < P.max; i++) P.kill(i);
    game.waves.queue.length = 0; game.waves.wave = 4; game.waves.breakLeft = 0.05;
    const t = performance.now();
    while (performance.now() - t < 7000) await frame();
  };
  await wave5();
  log.push({ step: 'wave 5, 7 s in', wave: G('wave'), alive: P.count, walking: await measure(180) });
  for (const [el, lv] of [['meteor', 10], ['thunder', 10], ['beam', 10], ['glacier', 10], ['snare', 10], ['ice', 10]]) {
    for (let i = 0; i < 10 && aim.element !== el; i++) aim.nextSpell();
    aim.setLevel(lv);
    await wave5();
    w.camera.getWorldPosition(head);
    const minR = Math.max(6, (levelValue(el, lv, 'minRange') ?? 0) + 0.5), maxR = levelValue(el, lv, 'range') - 0.5;
    let best = -1, bestN = -1;
    for (let i = 0; i < P.max; i++) {
      if (!P.alive[i] || P.dying[i] > 0) continue;
      const d = Math.hypot(P.x[i] - head.x, P.z[i] - head.z);
      if (d < minR || d > maxR) continue;
      let n = 0; for (let j = 0; j < P.max; j++) if (P.alive[j] && Math.hypot(P.x[j] - P.x[i], P.z[j] - P.z[i]) < 2.5) n++;
      if (n > bestN) { bestN = n; best = i; }
    }
    const k0 = P.kills, c0 = aim.casts, alive0 = P.count;
    const dist = best >= 0 ? +Math.hypot(P.x[best] - head.x, P.z[best] - head.z).toFixed(1) : null;
    if (best >= 0) { aim.debugHold = { x: P.x[best], y: 0, z: P.z[best] }; await wait(250); aim.debugHold = null; }
    const m = await measure(270);
    log.push({ step: el + ' L10', cast: aim.casts > c0, at: dist, nearby: bestN, alive: alive0, killed: P.kills - k0, ...m });
  }
  log.push({ step: 'end', score: G('score'), errs: __errs });
  game.state.setValue(GameState, 'godMode', false);
  game.state.setValue(GameState, 'restart', true);
  globalThis.__wave = 'done';
})(); 'started'`, true);
for (let i = 0; i < 300; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__wave');
  if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__wavelog')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
