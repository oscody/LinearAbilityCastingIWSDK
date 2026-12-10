// Phase 12 E6: enemy sounds on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// Which sounds play for a bruiser, a stalker and each boss attack (heard only
// while the AudioContext runs), and the frame time of a boss wave and of a storm
// of the new sounds. usage: node scripts/perf/enemy-sound-quest-test.mjs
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
  const imp = sys('ImpSystem'), P = imp.pool, game = sys('GameSystem'), aim = sys('AimSystem'), A = game.audio;
  const log = globalThis.__log;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const wait = ms => new Promise(q => setTimeout(q, ms));
  let heard = []; const play0 = A.play.bind(A);
  A.play = (n, ...x) => { if (A.running) heard.push(n); return play0(n, ...x); };
  const take = () => { const c = {}; for (const n of heard) c[n] = (c[n] || 0) + 1; heard = []; return c; };
  if (!r.xr.isPresenting) await w.launchXR();
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  for (let i = 0; i < 30; i++) await frame();
  A.wake(); for (let i = 0; i < 30; i++) await frame();
  log.push({ step: 'audio in VR', state: A.ctx.state });
  const GameState = game.state.getComponents().find(c => c.id === 'GameState');
  const ImpState = imp.state.getComponents().find(c => c.id === 'ImpState');
  const walls = imp.field.walls, B = imp.field.bolts;
  game.state.setValue(GameState, 'waves', false); game.state.setValue(GameState, 'godMode', true);
  aim.debugIgnorePad = true;
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(0) }; };
  const head = new w.camera.position.constructor(), fwd = new w.camera.position.constructor();
  w.camera.getWorldPosition(head); w.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = { x: -fwd.z, z: fwd.x };
  const at = (back, off) => [head.x + fwd.x * back + side.x * off, head.z + fwd.z * back + side.z * off];
  const clear = (n) => { for (let i = 0; i < P.max; i++) P.kill(i); imp.state.setValue(ImpState, 'wanted', n); };
  const settle = async (ms) => { const t = performance.now(); while (performance.now() - t < ms) await frame(); };
  clear(0); await settle(800); take();
  // 1) a bruiser walks in from 12 m and swings at you.
  clear(1); P.spawn(...at(12, 0), Math.PI, 1e6, 1.6, 2);
  await settle(9000);
  log.push({ step: 'bruiser walks in and swings, 9 s', heard: take() });
  // 2) a bruiser meets an ice wall 3 m ahead.
  clear(1); walls.clear();
  P.spawn(...at(8, 0), Math.PI, 1e6, 1.6, 2);
  const wi = walls.claim(); const [ax, az] = at(3, -2.5), [bx, bz] = at(3, 2.5); walls.set(wi, ax, az, bx, bz, 0.3);
  const sm = walls.smashes; await settle(5000);
  log.push({ step: 'bruiser vs ice wall', smashed: walls.smashes - sm, heard: take() });
  walls.clear();
  // 3) a stalker 6 m out, leaping now.
  clear(1); const si = P.spawn(...at(6, 0), Math.PI, 1e6, 3.6, 1); P.leapCd[si] = 0.3;
  await settle(1800);
  log.push({ step: 'stalker leap', leaps: P.leaps, heard: take() });
  // 4) the boss: walks in, each attack, angry, dies.
  clear(1); B.clear();
  const bi = P.spawn(...at(2.2, 0), Math.PI, 1e6, 1.5, 3);
  P.atkCd[bi] = 0.2; P.atkTurn[bi] = 0;
  while (!P.atk[bi]) await frame(); while (P.atk[bi]) await frame(); await settle(300);
  log.push({ step: 'boss walks in + slam', heard: take() });
  P.x[bi] = at(8, 0)[0]; P.z[bi] = at(8, 0)[1]; P.atkCd[bi] = 0.1; P.atkTurn[bi] = 1;
  while (!P.atk[bi]) await frame(); while (P.atk[bi] || B.count) await frame(); await settle(300);
  log.push({ step: 'boss bolts', heard: take() });
  P.x[bi] = at(10, 0)[0]; P.z[bi] = at(10, 0)[1]; P.atkCd[bi] = 0.1; P.atkTurn[bi] = 0;
  while (!P.atk[bi]) await frame(); while (P.atk[bi]) await frame(); await settle(300);
  log.push({ step: 'boss charge', heard: take() });
  P.atkCd[bi] = 99; P.hp[bi] = P.maxHp[bi] * 0.4; await settle(300);
  const { hurtImp } = await import('/src/imps/impHits.js');
  P.hp[bi] = 1; hurtImp(P, bi, { damage: 10 }, 0, 0); await settle(500);
  log.push({ step: 'boss angry, then dies', heard: take() });
  // 5) frame time: a boss wave attacking as often as it can (E5: 11.1 ms).
  clear(16); B.clear();
  const b2 = P.spawn(...at(7, 0), Math.PI, 1e6, 1.5, 3);
  for (let k = 0; k < 15; k++) { const [x, z] = at(6 + (k % 3) * 1.5, (k - 7) * 0.9); P.spawn(x, z, 0, 1e6, k < 2 ? 1.6 : 2.2, k < 2 ? 2 : 0); }
  const keep = setInterval(() => { if (!P.atk[b2] && P.atkCd[b2] > 0.5) P.atkCd[b2] = 0.5; }, 50);
  for (let i = 0; i < 30; i++) await frame(); take();
  const wave = await measure(480);
  clearInterval(keep);
  log.push({ step: 'boss + 2 bruisers + 13 imps', frame: wave, heard: take() });
  // 6) a storm of every new sound, every frame, vs quiet (nothing on the field).
  clear(0); B.clear(); await settle(1500);
  const quiet = await measure(270);
  const names = ['heavyStep','growl','whoosh','iceSmash','stalkerHiss','bossRoar','bossWarn','bossSlam','bossBolts','bossCharge','bossDeath'];
  let storm = true; (async () => { let k = 0; while (storm) { await frame(); A.play(names[k++ % names.length]); A.play(names[(k * 7) % names.length]); } })();
  const loud = await measure(270); storm = false;
  log.push({ step: 'cost', quiet, storm: loud, played: Object.values(take()).reduce((a, b) => a + b, 0) });
  game.state.setValue(GameState, 'godMode', false);
  aim.debugIgnorePad = false;
  log.push({ step: 'done', errs: __errs });
  globalThis.__t = 'done';
})(); 'started'`, true);
for (let i = 0; i < 200; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__t');
  if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__log')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
