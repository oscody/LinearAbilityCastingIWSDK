// Phase 12 E2: the ice wall on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// 12 imps walk in from 12 m; ice L7 is cast across (as a twisted wrist does)
// 6 m out: counts imps inside the ice (must be 0), how they get round, frame
// time; then the same with a lane at L10; then a long-standing fence for a picture.
// usage: node scripts/perf/wall-quest-test.mjs [pictureSeconds=12]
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
  for (let i = 0; i < 10 && aim.element !== 'ice'; i++) aim.nextSpell();
  const run = async (label, level, across, dist) => {
    aim.setLevel(level);
    while (aim.cooldownLeft > 0) await frame(); // ready first, then they come
    crowd(12);
    for (let i = 0; i < 60; i++) await frame(); // they start walking in (~1.5 m)
    const tx = head.x + fwd.x * dist, tz = head.z + fwd.z * dist;
    aim.debugHold = { x: tx, y: 0, z: tz, across };
    let acrossShown = false;
    for (let i = 0; i < 20; i++) { await frame(); acrossShown = acrossShown || aim.across; }
    aim.debugHold = null;
    // Watch while it stands.
    let inside = 0, maxWalls = 0, seenWall = null; const t0 = performance.now(); const d = [];
    let last = performance.now();
    while (performance.now() - t0 < 5000) {
      await frame(); const now = performance.now(); d.push(now - last); last = now;
      if (!walls) continue;
      maxWalls = Math.max(maxWalls, walls.count);
      for (let k = 0; k < walls.max; k++) {
        if (!walls.on[k]) continue;
        const o = k * 5, ax = walls.seg[o], az = walls.seg[o + 1], bx = walls.seg[o + 2], bz = walls.seg[o + 3], rr = walls.seg[o + 4];
        if (rr <= 0) continue;
        if (!seenWall || Math.hypot(bx - ax, bz - az) > seenWall.len) seenWall = { len: +Math.hypot(bx - ax, bz - az).toFixed(2), r: +rr.toFixed(2) };
        for (let i = 0; i < P.max; i++) {
          if (!P.alive[i] || P.dying[i] > 0) continue;
          const t = closestT(ax, az, bx, bz, P.x[i], P.z[i]);
          if (Math.hypot(P.x[i] - (ax + (bx - ax) * t), P.z[i] - (az + (bz - az) * t)) < rr + 0.2) inside++; // pushed out, an imp's centre sits at rr + 0.35
        }
      }
    }
    d.shift(); d.sort((a, b) => a - b);
    let reached = 0; w.camera.getWorldPosition(head);
    for (let i = 0; i < P.max; i++) if (P.alive[i] && Math.hypot(P.x[i] - head.x, P.z[i] - head.z) < 2.5) reached++;
    log.push({ step: label, acrossShown, wallsSeen: maxWalls, wall: seenWall, impInsideFrames: inside, reachedYouIn5s: reached, wallsAfter: walls?.count, ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) });
  };
  await run('L7 across at 6 m', 7, true, 6);
  await wait(1500);
  await run('L10 lane at 8 m', 10, false, 8);
  await wait(1500);
  await run('L7 not twisted (lane)', 7, false, 6);
  await wait(1500);
  // Picture: a fence that stands longer.
  const lt = settings.global.lifetime; settings.global.lifetime = 6;
  aim.setLevel(9); while (aim.cooldownLeft > 0) await frame();
  crowd(12); for (let i = 0; i < 60; i++) await frame();
  aim.debugHold = { x: head.x + fwd.x * 6, y: 0, z: head.z + fwd.z * 6, across: true };
  for (let i = 0; i < 20; i++) await frame(); aim.debugHold = null;
  globalThis.__t = 'picture';
  await wait(${PICTURE} * 1000);
  settings.global.lifetime = lt;
  for (let i = 0; i < P.max; i++) P.kill(i); imp.state.setValue(ImpState, 'wanted', 0);
  aim.debugIgnorePad = false; game.state.setValue(GameState, 'godMode', false);
  w.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = true; });
  log.push({ step: 'done', walls: !!walls, errs: __errs });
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
