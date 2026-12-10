// Phase 11 G1: solid imps on the Quest. Open https://localhost:8081/?bench=off&vfx=v2 first.
// Holds the "stick" (the same locomotor.slide the slide system calls, through
// our wrapper) into rooted imps placed round the head, in XR, worker locomotor.
// usage: node scripts/perf/solid-quest-test.mjs
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const sock = adb('shell', 'cat', '/proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
adb('forward', 'tcp:9223', `localabstract:${sock}`);
const p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.evaluate(`globalThis.__solid = 'running'; globalThis.__solidlog = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const imp = sys('ImpSystem'), P = imp.pool, loco = sys('LocomotionSystem').locomotor;
  const log = globalThis.__solidlog;
  const wait = ms => new Promise(q => setTimeout(q, ms));
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__solid = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const { ImpState } = await import('/src/imps/ImpState.ts');
  const { GameState } = await import('/src/game/GameState.ts');
  sys('GameSystem').state.setValue(GameState, 'waves', false); // G3: this test places its own imps
  const V = w.camera.position.constructor;
  const head = new V(), v = new V();
  const headXZ = () => { w.camera.getWorldPosition(head); return [head.x, head.z]; };
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  imp.state.setValue(ImpState, 'wanted', 0);
  for (let i = 0; i < 30; i++) await frame();
  const place = (pts) => {
    for (let i = 0; i < P.max; i++) if (P.alive[i]) P.kill(i);
    for (const [x, z] of pts) { const k = P.spawn(x, z, 0, 1e6); P.root[k] = 1e6; }
    imp.state.setValue(ImpState, 'wanted', pts.length);
  };
  // Hold the stick toward angle a for t seconds; report where the head got to.
  const hold = async (a, t, cx, cz) => {
    const dts = [], path = [];
    let last = performance.now(), closest = 99, jitter = 0, prev = null, tailStart = null, reversals = 0, prevStep = null;
    const t0 = performance.now();
    while (performance.now() - t0 < t * 1000) {
      v.set(Math.cos(a) * 5, 0, Math.sin(a) * 5);
      loco.slide(v);
      await frame();
      const now = performance.now(); dts.push(now - last); last = now;
      const [x, z] = headXZ();
      for (let i = 0; i < P.max; i++) if (P.alive[i]) closest = Math.min(closest, Math.hypot(x - P.x[i], z - P.z[i]));
      // jitter: movement back and forth in the last half second, when pressed against something
      if (prev && performance.now() - t0 > (t - 0.5) * 1000) {
        if (!tailStart) tailStart = prev;
        const sx = x - prev[0], sz = z - prev[1];
        jitter += Math.hypot(sx, sz);
        // a reversal: this frame's step points back against the last one
        if (prevStep && sx * prevStep[0] + sz * prevStep[1] < -1e-8) reversals++;
        prevStep = [sx, sz];
      }
      prev = [x, z];
    }
    v.set(0, 0, 0); loco.slide(v);
    for (let i = 0; i < 20; i++) await frame();
    const [x, z] = headXZ();
    const m = dts.slice(1).reduce((p, q) => p + q, 0) / (dts.length - 1);
    const net = tailStart && prev ? Math.hypot(prev[0] - tailStart[0], prev[1] - tailStart[1]) : 0;
    return { out: +Math.hypot(x - cx, z - cz).toFixed(2), closest: +closest.toFixed(3), pathLast05s: +jitter.toFixed(3), netLast05s: +net.toFixed(3), reversals, ms: +m.toFixed(1) };
  };
  const blocked0 = imp.state.getValue(ImpState, 'blocked');
  // 1. ring of 8 at 0.9 m round the head: push 8 ways.
  let [cx, cz] = headXZ();
  const ringPts = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ringPts.push([cx + Math.cos(a) * 0.9, cz + Math.sin(a) * 0.9]); }
  place(ringPts);
  for (let i = 0; i < 20; i++) await frame();
  for (let k = 0; k < 8; k++) {
    [cx, cz] = headXZ();
    const res = await hold(k / 8 * Math.PI * 2 + 0.2, 1.5, cx, cz);
    log.push({ test: 'ring8', dir: k, ...res });
  }
  // 2. one imp 3 m ahead (stick straight at it), then a 1.6 m gap, then a 1.0 m gap.
  const cases = [['single', [[0, 0]]], ['gap1.6', [[-0.8, 0], [0.8, 0]]], ['gap1.0', [[-0.5, 0], [0.5, 0]]]];
  for (const [name, offs] of cases) {
    [cx, cz] = headXZ();
    // ahead along -z, the offsets are across x
    place(offs.map(([ox]) => [cx + ox, cz - 3]));
    for (let i = 0; i < 20; i++) await frame();
    const res = await hold(-Math.PI / 2, 1.6, cx, cz);
    const [x, z] = headXZ();
    log.push({ test: name, travelled: res.out, passed: z < cz - 3.5, closest: res.closest,  ms: res.ms });
  }
  log.push({ blockedFrames: imp.state.getValue(ImpState, 'blocked') - blocked0 });
  place([]);
  globalThis.__solid = 'done';
})(); 'started'`, true);
for (let i = 0; i < 120; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__solid');
  if (st !== 'running') { console.log(st); break; }
}
console.log(JSON.stringify(await p.evaluate('globalThis.__solidlog'), null, 1));
p.close?.();
process.exit(0);
