// Phase 11 G5: game sounds on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// Checks the AudioContext runs in VR, which sounds play during a wave fight,
// a hurt and game over, and the frame time with and without a storm of sounds.
// usage: node scripts/perf/sound-quest-test.mjs
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const PAUSE = Number(process.argv[2] ?? 0);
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
  const played = {}; const play0 = A.play.bind(A);
  A.play = (n, ...x) => { if (A.running) played[n] = (played[n] || 0) + 1; return play0(n, ...x); };
  log.push({ step: 'before VR', state: A.ctx.state });
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__t = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  for (let i = 0; i < 30; i++) await frame();
  log.push({ step: 'in VR', state: A.ctx.state, sampleRate: A.ctx.sampleRate, baseLatency: A.ctx.baseLatency });
  const { GameState } = await import('/src/game/GameState.ts');
  const G = (k) => game.state.getValue(GameState, k);
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(1) }; };
  const quiet = await measure(270);
  // A storm: every sound, as often as the limits allow, for 3 s.
  let storm = true; const names = ['impHit', 'impPop', 'youHurt', 'waveStart', 'waveCleared', 'gameOver'];
  (async () => { let k = 0; while (storm) { await frame(); A.play(names[k++ % 6]); A.play('impHit'); A.play('impPop'); } })();
  const loud = await measure(270); storm = false;
  log.push({ step: 'cost', quiet, storm: loud, played: { ...played } });
  for (const k in played) delete played[k];
  // A real wave fight: wave 1 comes, a lance at the gates, then let them hit you.
  game.state.setValue(GameState, 'godMode', true);
  const t0 = performance.now(); const head = new w.camera.position.constructor();
  while (performance.now() - t0 < 14000) {
    await frame();
    if (P.count > 0 && !aim.debugHold) { w.camera.getWorldPosition(head); let bi = -1, bd = 1e9; for (let i = 0; i < P.max; i++) if (P.alive[i] && !P.dying[i]) { const d = (P.x[i]-head.x)**2 + (P.z[i]-head.z)**2; if (d < bd) { bd = d; bi = i; } } if (bi >= 0) { aim.debugHold = { x: P.x[bi], y: 0, z: P.z[bi] }; setTimeout(() => aim.debugHold = null, 400); } }
  }
  game.state.setValue(GameState, 'godMode', false);
  log.push({ step: 'fight', wave: G('wave'), score: G('score'), hits: P.hits, kills: P.kills, hitsTaken: G('hitsTaken'), played: { ...played } });
  game.you.health = 0;
  for (let i = 0; i < 20; i++) await frame();
  log.push({ step: 'over', over: G('over'), played: { ...played }, state: A.ctx.state });
  game.state.setValue(GameState, 'restart', true);
  for (let i = 0; i < 10; i++) await frame();
  log.push({ step: 'done', errs: __errs });
  globalThis.__t = 'done';
})(); 'started'`, true);
for (let i = 0; i < 120; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__t');
  if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__log')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
