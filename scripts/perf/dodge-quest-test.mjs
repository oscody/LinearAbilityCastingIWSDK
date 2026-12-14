// Phase 12: dodging on the Quest, with the player moved by the same stick
// input the slide system sends (the headset itself sits on the desk).
// Reloads https://localhost:8081/?bench=off&vfx=v2. God mode; hits counted.
// 1) stalker: stand still vs step 1.5 m sideways when its ring appears;
// 2) bruiser: stand still vs step 1.2 m back when it starts its wind-up.
// usage: node scripts/perf/dodge-quest-test.mjs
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
  const loco = sys('LocomotionSystem').locomotor;
  const v = new w.camera.position.constructor();
  const slideFor = async (vx, vz, ms) => { const t = performance.now(); while (performance.now() - t < ms) { v.set(vx, 0, vz); loco.slide(v); await frame(); } v.set(0, 0, 0); loco.slide(v); };
  const where = () => { w.camera.getWorldPosition(head); return [head.x, head.z]; };
  const settle = async (ms) => { const t = performance.now(); while (performance.now() - t < ms) await frame(); };
  // Stalker: one leap, standing or stepping sideways at the mark.
  const stalker = async (dodge) => {
    clear(1);
    where();
    const i = P.spawn(...at(5, 0), 0, 1e6, 3.6, 1);
    P.leapCd[i] = 0;
    const h = hits0(), l = P.landHits;
    while (P.leap[i] !== 1) await frame();
    const [x0, z0] = where();
    if (dodge) await slideFor(side.x * 3, side.z * 3, 500);
    while (P.leap[i] !== 0) await frame();
    await settle(150);
    const [x1, z1] = where();
    const moved = Math.hypot(x1 - x0, z1 - z0);
    const fromMark = Math.hypot(x1 - P.leapX[i], z1 - P.leapZ[i]);
    if (dodge) await slideFor(-side.x * 3, -side.z * 3, 500); // back to where we were
    P.kill(i);
    return { dodge, movedM: +moved.toFixed(2), fromMarkAtLanding: +fromMark.toFixed(2), landHits: P.landHits - l, hurt: hits0() - h };
  };
  // Bruiser: one swing, standing or stepping back as it winds up.
  const bruiser = async (dodge) => {
    clear(1);
    where();
    const i = P.spawn(...at(1.35, 0), 0, 1e6, 1.6, 2);
    P.attackCd[i] = 0;
    const h = hits0();
    while (P.windup[i] <= 0) await frame();
    const [x0, z0] = where();
    if (dodge) await slideFor(-fwd.x * 3, -fwd.z * 3, 400);
    while (P.windup[i] > 0) await frame();
    await settle(100);
    const [x1, z1] = where();
    const res = { dodge, movedM: +Math.hypot(x1 - x0, z1 - z0).toFixed(2), fromBruiser: +Math.hypot(x1 - P.x[i], z1 - P.z[i]).toFixed(2), hurt: hits0() - h };
    P.kill(i);
    if (dodge) await slideFor(fwd.x * 3, fwd.z * 3, 400);
    await settle(1200); // the safe window after a hit runs out
    return res;
  };
  await settle(1200);
  log.push({ step: 'stalker, stand', ...(await stalker(false)) });
  await settle(1200);
  log.push({ step: 'stalker, step aside', ...(await stalker(true)) });
  await settle(1200);
  log.push({ step: 'bruiser, stand', ...(await bruiser(false)) });
  log.push({ step: 'bruiser, step back', ...(await bruiser(true)) });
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
