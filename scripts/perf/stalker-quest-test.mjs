// Phase 12 E4: the stalker on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// 1) a stalker 6 m ahead: it marks, leaps and lands on you (god mode): times,
//    the arc, the hit;
// 2) snare cast on a stalker the moment it marks: the leap is cancelled;
// 3) frame time with 4 stalkers leaping about and 20 imps;
// 4) a picture: a stalker crouched mid-mark, the ring closing on the floor.
// usage: node scripts/perf/stalker-quest-test.mjs [pictureSeconds=12]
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
  const imp = sys('ImpSystem'), P = imp.pool, game = sys('GameSystem'), aim = sys('AimSystem');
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
  const walls = imp.field.walls;
  const { closestT } = await import('/src/imps/iceWalls.js');
  const { settings } = await import('/src/config/settings.js');
  game.state.setValue(GameState, 'waves', false); game.state.setValue(GameState, 'godMode', true);
  aim.debugIgnorePad = true;
  w.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = false; });
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(0) }; };
  const head = new w.camera.position.constructor(), fwd = new w.camera.position.constructor();
  w.camera.getWorldPosition(head); w.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = { x: -fwd.z, z: fwd.x };
  const crowd = (n) => { for (let i = 0; i < P.max; i++) P.kill(i); imp.state.setValue(ImpState, 'wanted', n); for (let k = 0; k < n; k++) { const off = (k - (n - 1) / 2) * 0.8; const back = 12 + (k % 3) * 0.7; P.spawn(head.x + fwd.x * back + side.x * off, head.z + fwd.z * back + side.z * off, 0, 1e6); } };
  const at = (back, off) => [head.x + fwd.x * back + side.x * off, head.z + fwd.z * back + side.z * off];
  const clear = (n) => { for (let i = 0; i < P.max; i++) P.kill(i); imp.state.setValue(ImpState, 'wanted', n); };
  const pick = async (el) => { for (let i = 0; i < 10 && aim.element !== el; i++) aim.nextSpell(); };
  const cast = async (level, x, z, across) => {
    aim.setLevel(level);
    while (aim.cooldownLeft > 0) await frame();
    aim.debugHold = { x, y: 0, z, across };
    for (let i = 0; i < 20; i++) await frame();
    aim.debugHold = null;
  };
  const hits0 = () => game.state.getValue(GameState, 'hitsTaken') ?? 0;
  // 1) a leap onto you
  clear(1);
  const [ax, az] = at(6, 0);
  const st = P.spawn(ax, az, 0, 1e6, 3.6, 1);
  const h0 = hits0(), leaps0 = P.leaps, land0 = P.landHits;
  let markAt = -1, airAt = -1, landAt = -1, peak = 0;
  const T0 = performance.now();
  while (performance.now() - T0 < 8000 && landAt < 0) {
    await frame();
    const now = performance.now() - T0;
    if (markAt < 0 && P.leap[st] === 1) markAt = now;
    if (airAt < 0 && P.leap[st] === 2) airAt = now;
    peak = Math.max(peak, P.lift[st]);
    if (P.landHits > land0) landAt = now;
  }
  for (let i = 0; i < 10; i++) await frame();
  w.camera.getWorldPosition(head);
  log.push({ step: 'stalker leap', markAtMs: Math.round(markAt), markMs: Math.round(airAt - markAt), airMs: Math.round(landAt - airAt), peak: +peak.toFixed(2), landedFromYou: +Math.hypot(P.x[st] - head.x, P.z[st] - head.z).toFixed(2), landHits: P.landHits - land0, hurtCounted: hits0() - h0 });
  // 2) snare while in the air
  await pick('snare');
  aim.setLevel(5); while (aim.cooldownLeft > 0) await frame();
  clear(1);
  const st2 = P.spawn(...at(6.5, 0), 0, 1e6, 3.6, 1);
  P.leapCd[st2] = 0;
  const c0 = P.leapsCancelled, l0 = P.landHits;
  while (P.leap[st2] !== 1) await frame();
  // Snare it the moment it starts marking (as a player reacting to the glow).
  aim.debugHold = { x: P.x[st2], y: 0, z: P.z[st2], across: false };
  for (let i = 0; i < 40; i++) await frame();
  aim.debugHold = null;
  for (let i = 0; i < 30; i++) await frame();
  log.push({ step: 'snare vs leap', cancelled: P.leapsCancelled - c0, landHits: P.landHits - l0, note: 'snare cast when the mark appeared' });
  // 3) frame time
  clear(24);
  for (let k = 0; k < 24; k++) { const [x, z] = at(5 + (k % 4) * 1.5, (k - 11.5) * 0.7); const i = P.spawn(x, z, 0, 1e6, k < 4 ? 3.6 : 2, k < 4 ? 1 : 0); if (k < 4) P.leapCd[i] = k * 0.4; }
  for (let i = 0; i < 30; i++) await frame();
  log.push({ step: '4 stalkers + 20 imps', frame: await measure(360), leaps: P.leaps });
  // 4) picture: mid-mark
  clear(1);
  const [qx, qz] = at(4.2, 0.6);
  const sp = P.spawn(qx, qz, 0, 1e6, 3.6, 1);
  P.hp[sp] = P.maxHp[sp] * 0.7; P.trail[sp] = 0.7;
  P.leapCd[sp] = 0;
  while (P.leap[sp] !== 1) await frame();
  globalThis.__pin = setInterval(() => { P.leap[sp] = 1; P.leapT[sp] = 0.36; P.x[sp] = qx; P.z[sp] = qz; }, 4);
  w.player.rotation.x = -0.3;
  globalThis.__t = 'picture';
  await wait(${PICTURE} * 1000);
  clearInterval(globalThis.__pin);
  P.leap[sp] = 0;
  w.player.rotation.x = 0;
  clear(0);
  game.state.setValue(GameState, 'godMode', false);
  aim.debugIgnorePad = false;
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
