// Phase 10 play bot. Open https://localhost:8081/?bench=off&vfx=v2&imps=60 first.
// usage: play.mjs <seconds>
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const SECS = Number(process.argv[2] ?? 120);
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const sock = adb('shell', 'cat', '/proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
adb('forward', 'tcp:9223', `localabstract:${sock}`);
const p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.evaluate(`globalThis.__play = 'running'; globalThis.__playlog = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const a = sys('AimSystem'), imp = sys('ImpSystem'), P = imp.pool;
  const wait = ms => new Promise(q => setTimeout(q, ms));
  const log = globalThis.__playlog;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 600)); throw e; } }; }
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__play = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const { ImpState } = await import('/src/imps/ImpState.ts');
  const { levelValue } = await import('/src/config/levels.js');
  imp.state.setValue(ImpState, 'wanted', 60);
  let dts = [], last = performance.now(), frames = 0;
  const tick = () => { const t = performance.now(); dts.push(t - last); last = t; frames++; s.requestAnimationFrame(tick); };
  s.requestAnimationFrame(tick);
  // Stuck watch: an imp that hasn't moved 5 cm in 3 s while far from you and free to walk.
  const px = new Float32Array(P.max), pz = new Float32Array(P.max), still = new Float32Array(P.max);
  // The bot's playlist: head-aimed forms only (the controllers lie untracked on the desk).
  const plan = [['meteor', 10], ['beam', 10], ['thunder', 10], ['snare', 6], ['meteor', 2], ['glacier', 8], ['beam', 2], ['thunder', 7], ['meteor', 6], ['snare', 10], ['glacier', 10], ['ice', 7], ['beam', 6], ['ice', 10]];
  let step = 0, casts = 0, refused = 0, k0 = P.kills, winStart = performance.now(), winCasts = [];
  const head = new w.camera.position.constructor();
  const t0 = performance.now();
  while (performance.now() - t0 < ${SECS} * 1000) {
    await wait(250);
    w.camera.getWorldPosition(head);
    // stuck check
    for (let i = 0; i < P.max; i++) {
      if (!P.alive[i] || P.dying[i] > 0 || P.root[i] > 0) { still[i] = 0; px[i] = P.x[i]; pz[i] = P.z[i]; continue; }
      const far = Math.hypot(P.x[i] - head.x, P.z[i] - head.z) > 2.5;
      if (far && Math.hypot(P.x[i] - px[i], P.z[i] - pz[i]) < 0.05) still[i] += 0.25; else { still[i] = 0; px[i] = P.x[i]; pz[i] = P.z[i]; }
    }
    // cast when ready
    const [el, lv] = plan[step % plan.length];
    for (let i = 0; i < 10 && a.element !== el; i++) a.nextSpell();
    if (a.level !== lv) a.setLevel(lv);
    if (a.cooldownLeft <= 0 && !a.holding) {
      const minR = levelValue(el, lv, 'minRange') ?? 0, maxR = levelValue(el, lv, 'range');
      // densest reachable imp: most neighbours within 2.5 m
      let best = -1, bestN = -1;
      for (let i = 0; i < P.max; i++) {
        if (!P.alive[i] || P.dying[i] > 0) continue;
        const d = Math.hypot(P.x[i] - head.x, P.z[i] - head.z);
        if (d < minR + 0.5 || d > maxR - 0.5) continue;
        let n = 0; for (let j = 0; j < P.max; j++) if (P.alive[j] && !P.dying[j] && Math.hypot(P.x[j] - P.x[i], P.z[j] - P.z[i]) < 2.5) n++;
        if (n > bestN) { bestN = n; best = i; }
      }
      if (best >= 0) {
        const c0 = a.casts;
        a.debugHold = { x: P.x[best], y: 0, z: P.z[best] };
        await wait(250); a.debugHold = null; await wait(100);
        if (a.casts > c0) { casts++; winCasts.push(el + lv); } else refused++;
        step++;
      } else if (Math.random() < 0.1) step++; // nobody in reach for this spell: move on now and then
    }
    if (performance.now() - winStart > 10000) {
      const v = dts.splice(0).slice(1).sort((x, y) => x - y), m = v.reduce((x, y) => x + y, 0) / v.length;
      let stuck = 0; for (let i = 0; i < P.max; i++) if (still[i] >= 3) stuck++;
      let nearest = 99; for (let i = 0; i < P.max; i++) if (P.alive[i] && !P.dying[i]) nearest = Math.min(nearest, Math.hypot(P.x[i] - head.x, P.z[i] - head.z));
      log.push({ t: Math.round((performance.now() - t0) / 1000), fpsMean: +(1000 / m).toFixed(0), ms: +m.toFixed(1), p95: +v[Math.floor(v.length * 0.95)].toFixed(1), worst: +v[v.length - 1].toFixed(1), over25: v.filter(x => x > 25).length,
        alive: P.count, killed: P.kills - k0, casts: winCasts.join(' '), refused, stuck, nearest: +nearest.toFixed(1), errs: __errs.length });
      winStart = performance.now(); winCasts = []; k0 = P.kills; refused = 0;
    }
  }
  globalThis.__play = 'done';
})(); 'started'`, true);
let seen = 0;
for (let i = 0; i < SECS / 2 + 40; i++) {
  await new Promise(q => setTimeout(q, 2000));
  const log = JSON.parse(await p.evaluate('JSON.stringify(globalThis.__playlog)', false));
  for (; seen < log.length; seen++) console.log(JSON.stringify(log[seen]));
  const v = await p.evaluate('globalThis.__play', false);
  if (v !== 'running') { console.log(v, await p.evaluate('JSON.stringify(globalThis.__errs)', false)); break; }
}
p.close();
