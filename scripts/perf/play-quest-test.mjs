// Phase 11 G7: a bot plays the real game on the Quest for N minutes.
// Reloads https://localhost:8081/?bench=off&vfx=v2. It runs from the imps with
// the same stick input the slide system sends (so imps stay solid), casts the
// current spell at the biggest group in range, switches spell every 20 s, and
// restarts after dying. Reports waves, score, deaths, stuck imps, errors and
// frame time, once a minute and at the end.
// usage: node scripts/perf/play-quest-test.mjs [minutes=5] [level=10]
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const MINUTES = Number(process.argv[2] ?? 5);
const LEVEL = Number(process.argv[3] ?? 10);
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
  const loco = sys('LocomotionSystem').locomotor;
  const log = globalThis.__log;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const errs0 = []; addEventListener('error', e => errs0.push(String(e.message).slice(0, 200)));
  const wait = ms => new Promise(q => setTimeout(q, ms));
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__t = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  const { GameState } = await import('/src/game/GameState.ts');
  const { ImpState } = await import('/src/imps/ImpState.ts');
  const { levelValue } = await import('/src/config/levels.js');
  const G = (k) => game.state.getValue(GameState, k);
  aim.debugIgnorePad = true;
  const SPELLS = ['thunder', 'beam', 'meteor', 'snare', 'glacier', 'ice'];
  for (const el of SPELLS) { for (let i = 0; i < 10 && aim.element !== el; i++) aim.nextSpell(); aim.setLevel(${LEVEL}); }
  const head = new w.camera.position.constructor(), v = new w.camera.position.constructor();
  const T0 = performance.now(); const END = ${MINUTES} * 60000;
  let spellAt = -1e9, castAt = 0, holdUntil = 0, overAt = -1, minuteAt = T0;
  const dts = []; let last = performance.now();
  const lastPos = new Float32Array(P.max * 2), stillFor = new Float32Array(P.max); let stuck = 0, stuckMax = 0;
  const stats = { deaths: 0, bestWave: 0, casts0: aim.casts, kills0: P.kills, combos0: P.combos, hits0: G('hitsTaken'), maxAlive: 0 };
  const minuteLog = (label) => { const d = dts.splice(0).sort((a, b) => a - b); log.push({ step: label, t: Math.round((performance.now() - T0) / 1000), wave: G('wave'), score: G('score'), best: G('best'), health: +G('health').toFixed(0), deaths: stats.deaths, alive: P.count, stuckNow: stuck, ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(0), over20: d.filter(x => x > 20).length, frames: d.length }); };
  while (performance.now() - T0 < END) {
    await frame();
    const now = performance.now(); const dt = (now - last) / 1000; dts.push(now - last); last = now;
    if (now - minuteAt > 60000) { minuteAt = now; minuteLog('minute'); }
    stats.maxAlive = Math.max(stats.maxAlive, P.count); stats.bestWave = Math.max(stats.bestWave, G('wave'));
    if (G('over')) {
      if (overAt < 0) { overAt = now; stats.deaths++; v.set(0, 0, 0); loco.slide(v); }
      if (now - overAt > 3000) { game.state.setValue(GameState, 'restart', true); overAt = -1; }
      continue;
    }
    w.camera.getWorldPosition(head);
    // Stuck imps: alive, not held, not dying, more than 2 m from you, moved < 5 cm in 4 s.
    stuck = 0;
    for (let i = 0; i < P.max; i++) {
      if (!P.alive[i] || P.dying[i] > 0 || P.root[i] > 0) { stillFor[i] = 0; lastPos[i * 2] = P.x[i]; lastPos[i * 2 + 1] = P.z[i]; continue; }
      const moved = Math.hypot(P.x[i] - lastPos[i * 2], P.z[i] - lastPos[i * 2 + 1]);
      const far = Math.hypot(P.x[i] - head.x, P.z[i] - head.z) > 2;
      if (moved > 0.05 || !far) { stillFor[i] = 0; lastPos[i * 2] = P.x[i]; lastPos[i * 2 + 1] = P.z[i]; }
      else stillFor[i] += dt;
      if (stillFor[i] > 4) stuck++;
    }
    stuckMax = Math.max(stuckMax, stuck);
    // Run: away from imps within 6 m (closer counts more), back toward the middle near the wall.
    let fx = 0, fz = 0;
    for (let i = 0; i < P.max; i++) {
      if (!P.alive[i] || P.dying[i] > 0) continue;
      const dx = head.x - P.x[i], dz = head.z - P.z[i], d = Math.hypot(dx, dz);
      if (d < 6 && d > 0.01) { const k = (6 - d) / (d * d); fx += dx * k; fz += dz * k; }
    }
    const rc = Math.hypot(head.x, head.z);
    if (rc > 14) { fx -= head.x / rc * (rc - 14); fz -= head.z / rc * (rc - 14); }
    const fl = Math.hypot(fx, fz);
    if (fl > 0.05) { v.set(fx / fl * 5, 0, fz / fl * 5); } else v.set(0, 0, 0);
    loco.slide(v);
    // Spell: switch every 20 s.
    if (now - spellAt > 20000) { spellAt = now; aim.nextSpell(); }
    // Cast at the biggest group in range, when ready.
    if (now > holdUntil && aim.debugHold) aim.debugHold = null;
    if (!aim.debugHold && aim.cooldownLeft <= 0 && now - castAt > 400) {
      const el = aim.element;
      const minR = (levelValue(el, ${LEVEL}, 'minRange') ?? 0) + 0.3, maxR = (levelValue(el, ${LEVEL}, 'range') ?? 10) - 0.3;
      let best = -1, bestN = 0;
      for (let i = 0; i < P.max; i++) {
        if (!P.alive[i] || P.dying[i] > 0) continue;
        const d = Math.hypot(P.x[i] - head.x, P.z[i] - head.z);
        if (d < minR || d > maxR) continue;
        let n = 0; for (let j = 0; j < P.max; j++) if (P.alive[j] && !P.dying[j] && Math.abs(P.x[j] - P.x[i]) < 2.5 && Math.abs(P.z[j] - P.z[i]) < 2.5) n++;
        if (n > bestN) { bestN = n; best = i; }
      }
      if (best >= 0) { aim.debugHold = { x: P.x[best], y: 0, z: P.z[best] }; holdUntil = now + 250; castAt = now; }
    }
  }
  aim.debugHold = null; v.set(0, 0, 0); loco.slide(v); aim.debugIgnorePad = false;
  minuteLog('last part');
  log.push({ step: 'end', minutes: ${MINUTES}, level: ${LEVEL}, deaths: stats.deaths, bestWave: stats.bestWave, best: G('best'), casts: aim.casts - stats.casts0, kills: P.kills - stats.kills0, combos: P.combos - stats.combos0, hitsTaken: G('hitsTaken') - stats.hits0, maxAlive: stats.maxAlive, stuckMax, blockedFrames: imp.state.getValue(ImpState, 'blocked'), errs: __errs, pageErrors: errs0.slice(0, 5) });
  globalThis.__t = 'done';
})(); 'started'`, true);
for (let i = 0; i < MINUTES * 60 + 120; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__t').catch(() => 'cdp lost');
  if (i % 60 === 59) { const rows = await p.evaluate('globalThis.__log').catch(() => []); if (rows.length) console.log(JSON.stringify(rows.at(-1))); }
  if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__log')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
