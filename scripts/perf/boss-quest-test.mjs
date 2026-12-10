// Phase 12 E5: the boss on the Quest. The player is moved by the same stick
// input the slide system sends (the headset sits on the desk). God mode.
// 1) slam / bolts / charge: stand still vs dodge (step out, sidestep, aside);
// 2) frame time: the boss attacking + 13 imps + 2 bruisers (a boss wave);
// 3) a picture: a slam ring, a charge lane and bolts in the air;
// 4) the wrist value and +25 health when it dies.
// usage: node scripts/perf/boss-quest-test.mjs [pictureSeconds=12]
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
  const B = imp.field.bolts;
  const back = async (dx, dz, ms) => { if (dx || dz) await slideFor(-dx, -dz, ms); };
  // One attack of the boss, standing or dodging. turn: 0 = charge (far), 1 = bolts.
  const attack = async (name, dist, turn, dodgeFn) => {
    clear(1); B.clear();
    where();
    const i = P.spawn(...at(dist, 0), Math.PI, 1e6, 1.5, 3);
    P.atkCd[i] = 0; P.atkTurn[i] = turn;
    const h = hits0(), l = P.landHits, f = B.fired;
    while (!P.atk[i]) await frame();
    const kind = ['none', 'slam', 'bolts', 'charge'][P.atk[i]];
    const [x0, z0] = where();
    let mv = [0, 0, 0];
    if (dodgeFn) mv = await dodgeFn(i);
    while (P.atk[i] || B.count > 0) await frame();
    await settle(100);
    const [x1, z1] = where();
    const res = { step: name, attack: kind, movedM: +Math.hypot(x1 - x0, z1 - z0).toFixed(2), fromBoss: +Math.hypot(x1 - P.x[i], z1 - P.z[i]).toFixed(2), bolts: B.fired - f, bossHits: P.landHits - l, hurt: hits0() - h };
    P.kill(i);
    await back(...mv);
    await settle(1200);
    return res;
  };
  await settle(1200);
  // Slam: step straight back 2 m at the warning.
  log.push(await attack('slam, stand', 2.2, 0, null));
  log.push(await attack('slam, step back', 2.2, 0, async () => { await slideFor(-fwd.x * 3, -fwd.z * 3, 750); return [-fwd.x * 3, -fwd.z * 3, 750]; }));
  // Bolts: step sideways once they're thrown.
  log.push(await attack('bolts, stand', 8, 1, null));
  log.push(await attack('bolts, sidestep', 8, 1, async (i) => { while (P.atk[i]) await frame(); await slideFor(side.x * 3, side.z * 3, 400); return [side.x * 3, side.z * 3, 400]; }));
  // Charge: step aside during the lane's warning.
  log.push(await attack('charge, stand', 10, 0, null));
  log.push(await attack('charge, step aside', 10, 0, async () => { await slideFor(side.x * 3, side.z * 3, 700); return [side.x * 3, side.z * 3, 700]; }));
  // 2) frame time: a boss wave, the boss attacking as often as it can.
  clear(16); B.clear();
  const bi = P.spawn(...at(7, 0), Math.PI, 1e6, 1.5, 3);
  for (let k = 0; k < 15; k++) { const [x, z] = at(6 + (k % 3) * 1.5, (k - 7) * 0.9); P.spawn(x, z, 0, 1e6, k < 2 ? 1.6 : 2.2, k < 2 ? 2 : 0); }
  const a0 = P.bossAttacks;
  const keep = setInterval(() => { if (!P.atk[bi] && P.atkCd[bi] > 0.5) P.atkCd[bi] = 0.5; }, 50);
  for (let i = 0; i < 30; i++) await frame();
  log.push({ step: 'boss + 2 bruisers + 13 imps', frame: await measure(480), attacks: P.bossAttacks - a0, boltsFired: B.fired });
  clearInterval(keep);
  // 4) the wrist value, then kill it.
  P.hp[bi] = P.maxHp[bi] * 0.4;
  await settle(200);
  const wrist = { boss: +(game.state.getValue(GameState, 'boss')).toFixed(2), angry: game.state.getValue(GameState, 'bossAngry') };
  game.state.setValue(GameState, 'godMode', false);
  game.you.health = 50;
  const kills = P.bossKills;
  const { hurtImp } = await import('/src/imps/impHits.js');
  P.attackCd.fill(99); P.atkCd[bi] = 99; P.atk[bi] = 0; B.clear();
  for (let i = 0; i < P.max; i++) P.attackCd[i] = 99;
  imp.field.pool.hp[bi] = 1;
  hurtImp(P, bi, { damage: 10 }, 0, 0);
  await settle(300);
  log.push({ step: 'wrist + kill', ...wrist, bossKilled: P.bossKills - kills, healthAfter: game.you.health, wristAfter: game.state.getValue(GameState, 'boss') });
  game.state.setValue(GameState, 'godMode', true);
  // 3) picture: a slam ring (left), a charge lane (right), bolts in the air.
  clear(2); B.clear();
  const s1 = P.spawn(...at(7, -3.5), 0, 1e6, 1.5, 3), s2 = P.spawn(...at(12, 3), 0, 1e6, 1.5, 3);
  P.hp[s1] = P.maxHp[s1] * 0.8; P.trail[s1] = 0.8;
  where();
  const pin = () => {
    const [ax, az] = at(7, -3.5), [cx, cz] = at(12, 3);
    P.x[s1] = ax; P.z[s1] = az; P.atk[s1] = 1; P.atkT[s1] = 0.7;
    P.x[s2] = cx; P.z[s2] = cz; P.atk[s2] = 3; P.atkT[s2] = 0.6;
    const dx = head.x + side.x * 0.8 - cx, dz = head.z + side.z * 0.8 - cz, d = Math.hypot(dx, dz);
    P.atkX[s2] = cx; P.atkZ[s2] = cz; P.atkDX[s2] = dx / d; P.atkDZ[s2] = dz / d; P.atkLen[s2] = d + 3; P.atkRun[s2] = 0;
    P.heading[s2] = Math.atan2(dx, dz);
  };
  pin();
  for (let k = 0; k < 5; k++) { const a = (k / 4 - 0.5) * 1.05; const [bx, bz] = at(4.5, -1 + Math.sin(a) * 2.5); B.fire(bx, bz, -fwd.x, -fwd.z, 0.0001, 1e6); }
  globalThis.__pin = setInterval(pin, 4);
  w.player.rotation.x = -0.25;
  globalThis.__t = 'picture';
  await wait(${PICTURE} * 1000);
  clearInterval(globalThis.__pin);
  P.atk[s1] = 0; P.atk[s2] = 0; B.clear();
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
