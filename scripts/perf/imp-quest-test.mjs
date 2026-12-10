// Phase 10 Quest check. Open https://localhost:8081/?bench=off&vfx=v2&imps=60 first.
// usage: imp-quest-test.mjs [elements=ice,thunder,beam,meteor,snare,glacier] [levels=0,4,10]; NOIMPS=1 for the same casts with no imps
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const ELS = (process.argv[2] ?? 'ice,thunder,beam,meteor,snare,glacier').split(',');
const LVS = (process.argv[3] ?? '0,4,10').split(',').map(Number);
const NOIMPS = process.env.NOIMPS === '1';
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
const p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.waitFor('!!globalThis.FRAMEWORK_MCP_RUNTIME?.world?.getSystems().some(s => s.constructor.name === "ImpSystem")');
await p.evaluate(`globalThis.__it = 'running'; globalThis.__itlog = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const a = sys('AimSystem'), imp = sys('ImpSystem'), P = imp.pool;
  const wait = ms => new Promise(q => setTimeout(q, ms));
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__it = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  if (s?.visibilityState !== 'visible') { globalThis.__it = 'XR not visible: ' + s?.visibilityState; return; }
  let dts = [], last = performance.now(), cpu = [];
  const tick = () => { const t = performance.now(); dts.push(t - last); last = t; s.requestAnimationFrame(tick); };
  s.requestAnimationFrame(tick);
  // ImpSystem's own CPU time per frame.
  const up = imp.update.bind(imp); imp.update = (d, t) => { const t0 = performance.now(); up(d, t); cpu.push(performance.now() - t0); };
  const stats = (name, extra) => { const v = dts.splice(0).slice(1).sort((x, y) => x - y); const m = v.reduce((x, y) => x + y, 0) / v.length;
    const c = cpu.splice(0); const cm = c.reduce((x, y) => x + y, 0) / Math.max(1, c.length);
    return { name, mean: +m.toFixed(1), p95: +v[Math.floor(v.length * 0.95)].toFixed(1), worst: +v[v.length - 1].toFixed(1), over25: v.filter(x => x > 25).length, impCpu: +cm.toFixed(2), alive: P.count, ...extra }; };
  const out = globalThis.__itlog;
  const { ImpState } = await import('/src/imps/ImpState.ts');
  imp.state.setValue(ImpState, 'wanted', ${NOIMPS ? 0 : 60});
  if (${NOIMPS}) { P.clear(); await wait(3000); dts = []; cpu = []; await wait(5000); out.push(stats('no imps, no spell')); }
  // 1. 60 imps arriving and standing round you.
  if (!${NOIMPS}) { for (let i = 0; i < 60 && P.count < 60; i++) await wait(300);
  await wait(9000); dts = []; cpu = [];
  await wait(5000); out.push(stats('60 imps, no spell')); }
  // 2. Each spell and level into a pack in front of you.
  for (const EL of ${JSON.stringify(ELS)}) {
    for (let i = 0; i < 10 && a.element !== EL; i++) a.nextSpell();
    if (a.element !== EL) { out.push({ name: 'no spell ' + EL }); continue; }
    for (const L of ${JSON.stringify(LVS)}) {
      a.setLevel(L); a.readyAt.clear();
      const c = w.camera.getWorldPosition(w.camera.position.clone());
      const d = w.camera.getWorldDirection(w.camera.position.clone()); d.y = 0; d.normalize();
      const H = EL === 'glacier' ? 13 : 9;
      a.debugHold = { x: c.x + d.x * H, y: 0, z: c.z + d.z * H };
      await wait(300);
      let D = Math.max(2, a.shownDistance);
      // Hand-fired forms (shard, spray, spark, held arc/lance) leave along the
      // hand ray, not the head's: put the pack there instead.
      const handForm = ['shard', 'frost', 'spark', 'arc', 'lance'].includes(a.form);
      if (handForm) { c.copy(a.shownHandOrigin); c.y = 0; d.copy(a.shownHandDir); d.y = 0; d.normalize(); D = Math.min(D, 5); }
      // A pack of 30 at the far end (where the aim lands); the rest refill from the gates.
      P.clear();
      const sx = -d.z, sz = d.x;
      for (let k = 0; k < (${NOIMPS} ? 0 : 30); k++) {
        const u = (k % 6 - 2.5) * 0.9, v = (Math.floor(k / 6) - 2) * 0.9;
        P.spawn(c.x + d.x * (D + v) + sx * u, c.z + d.z * (D + v) + sz * u, Math.atan2(-d.x, -d.z), 100);
      }
      const k0 = P.kills; dts = []; cpu = [];
      a.debugHold = null;
      await wait(EL === 'glacier' || EL === 'snare' ? 4000 : 3000);
      let hurt = 0; for (let i = 0; i < P.max; i++) if (P.alive[i] && P.hp[i] < 100) hurt++;
      out.push(stats(EL + ' L' + L, { form: a.form, hand: handForm, dist: +D.toFixed(1), killed: P.kills - k0, hurtAlive: hurt, casts: a.casts }));
      await wait(1500);
    }
  }
  imp.update = up;
  globalThis.__it = 'done';
})(); 'started'`, true);
let seen = 0;
for (let i = 0; i < 150; i++) {
  await new Promise(q => setTimeout(q, 2000));
  const log = JSON.parse(await p.evaluate('JSON.stringify(globalThis.__itlog)', false));
  for (; seen < log.length; seen++) console.log(JSON.stringify(log[seen]));
  const v = await p.evaluate('globalThis.__it', false);
  if (v !== 'running') { console.log(v); break; }
}
p.close();
