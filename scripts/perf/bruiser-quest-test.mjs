// Phase 12 E3: the bruiser on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// 1) a bruiser and 6 imps walk at an ice fence (L7, across, 6 m out): the
//    bruiser must stop at it, wind up, smash it and walk on; imps never inside;
// 2) snare on a bruiser and an imp side by side: how far each walks while held;
// 3) frame time with 4 bruisers and 20 imps walking in;
// 4) a picture: a bruiser 3.5 m away, arms up mid wind-up.
// usage: node scripts/perf/bruiser-quest-test.mjs [pictureSeconds=12]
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
  // 1) the smash
  await pick('ice');
  aim.setLevel(7); while (aim.cooldownLeft > 0) await frame();
  clear(7);
  const [bx, bz] = at(8.5, 0);
  const b = P.spawn(bx, bz, 0, 1e6, 1.6, 2);
  for (let k = 0; k < 6; k++) { const [x, z] = at(9 + (k % 2) * 0.6, (k - 2.5) * 0.9); P.spawn(x, z, 0, 1e6); }
  const smashes0 = walls.smashes;
  await cast(7, ...at(5.5, 0), true);
  let pressed = -1, smashedAt = -1, inside = 0, bruiserInside = 0;
  const t0 = performance.now();
  const d = [];
  let last = performance.now();
  while (performance.now() - t0 < 6000) {
    await frame();
    const now = performance.now(); d.push(now - last); last = now;
    if (pressed < 0 && P.smash[b] > 0) pressed = now - t0;
    if (smashedAt < 0 && walls.smashes > smashes0) smashedAt = now - t0;
    for (let w2 = 0; w2 < walls.max; w2++) {
      if (!walls.on[w2] || walls.broken[w2]) continue;
      const o = w2 * 5, rr = walls.seg[o + 4]; if (rr <= 0) continue;
      for (let i = 0; i < P.max; i++) {
        if (!P.alive[i]) continue;
        const t = closestT(walls.seg[o], walls.seg[o + 1], walls.seg[o + 2], walls.seg[o + 3], P.x[i], P.z[i]);
        const cx = walls.seg[o] + (walls.seg[o + 2] - walls.seg[o]) * t - P.x[i], cz = walls.seg[o + 1] + (walls.seg[o + 3] - walls.seg[o + 1]) * t - P.z[i];
        if (Math.hypot(cx, cz) < rr + P.radius[i] - 0.05) { inside++; if (i === b) bruiserInside++; }
      }
    }
  }
  w.camera.getWorldPosition(head);
  d.shift(); d.sort((a, c) => a - c);
  log.push({ step: 'bruiser vs ice fence', pressedAtMs: Math.round(pressed), smashedAtMs: Math.round(smashedAt), windupMs: Math.round(smashedAt - pressed), smashes: walls.smashes - smashes0, insideFrames: inside, bruiserInside, bruiserNow: +Math.hypot(P.x[b] - head.x, P.z[b] - head.z).toFixed(1), wallsLeft: walls.count, ms: +(d.reduce((a, c) => a + c, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) });
  // 2) snare
  await pick('snare');
  aim.setLevel(5); while (aim.cooldownLeft > 0) await frame();
  clear(2);
  const [sx1, sz1] = at(7, -0.6), [sx2, sz2] = at(7, 0.6);
  const sb = P.spawn(sx1, sz1, 0, 1e6, 1.6, 2), si = P.spawn(sx2, sz2, 0, 1e6, 1.6, 0);
  await cast(5, ...at(6.5, 0), false);
  const p0 = [[P.x[sb], P.z[sb]], [P.x[si], P.z[si]]];
  let rootB = 0, rootI = 0;
  for (let i = 0; i < 72; i++) { await frame(); rootB = Math.max(rootB, P.root[sb]); rootI = Math.max(rootI, P.root[si]); }
  log.push({ step: 'snare 1 s', bruiserMoved: +Math.hypot(P.x[sb] - p0[0][0], P.z[sb] - p0[0][1]).toFixed(2), impMoved: +Math.hypot(P.x[si] - p0[1][0], P.z[si] - p0[1][1]).toFixed(2), rootBruiser: +rootB.toFixed(2), rootImp: +rootI.toFixed(2) });
  // 3) frame time with 4 bruisers and 20 imps
  clear(24);
  for (let k = 0; k < 24; k++) { const [x, z] = at(10 + (k % 4), (k - 11.5) * 0.7); P.spawn(x, z, 0, 1e6, k < 4 ? 1.6 : 2, k < 4 ? 2 : 0); }
  for (let i = 0; i < 60; i++) await frame();
  log.push({ step: '4 bruisers + 20 imps', frame: await measure(360) });
  // 4) picture: arms up
  clear(3);
  const [px, pz] = at(3.6, 0.3);
  const pb = P.spawn(px, pz, 0, 1e6, 1.6, 2);
  const [ix, iz] = at(3.2, -1.2); P.spawn(ix, iz, 0, 1e6);
  P.hp[pb] = P.maxHp[pb] * 0.6; P.trail[pb] = 0.6;
  globalThis.__pin = setInterval(() => { P.x[pb] = px; P.z[pb] = pz; P.heading[pb] = Math.atan2(head.x - px, head.z - pz); P.windup[pb] = 0.12; }, 4);
  w.player.rotation.x = -0.15;
  globalThis.__t = 'picture';
  await wait(${PICTURE} * 1000);
  clearInterval(globalThis.__pin);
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
