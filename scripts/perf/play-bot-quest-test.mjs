// Phase 12 E7: a bot plays the real game on the Quest (plain URL: the game,
// V2 effects). It walks (the locomotor's own input), casts every spell in turn
// at the nearest enemy, and dodges: out of the slam ring, out of a charge
// lane, sideways after bolts, away from a stalker's mark and a wound-up swing.
// Logs waves, deaths, hits, kills per kind, stuck enemies, frame time,
// errors and sounds. usage: node scripts/perf/play-bot-quest-test.mjs [minutes=5] [livesBeforeGod=2]
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const MINUTES = Number(process.argv[2] ?? 5), LIVES = Number(process.argv[3] ?? 2);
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
  const heard = {}; const play0 = A.play.bind(A);
  A.play = (n, ...x) => { if (A.running) heard[n] = (heard[n] || 0) + 1; return play0(n, ...x); };
  if (!r.xr.isPresenting) await w.launchXR();
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  for (let i = 0; i < 20; i++) await frame();
  A.wake();
  const GameState = game.state.getComponents().find(c => c.id === 'GameState');
  const G = k => game.state.getValue(GameState, k);
  aim.debugIgnorePad = true; // a controller on the desk must not fire (8.22)
  game.state.setValue(GameState, 'godMode', false);
  sys('TitleSystem')?.play(); // Phase 13: the plain URL starts on the title screen
  game.state.setValue(GameState, 'restart', true);
  for (let i = 0; i < 10; i++) await frame();
  const loco = sys('LocomotionSystem').locomotor;
  const v = new w.camera.position.constructor(), head = new w.camera.position.constructor();
  const KN = ['imp', 'stalker', 'bruiser', 'boss'];
  const B = imp.field.bolts;
  const { BOSS, warnTime } = await import('/src/enemies/bossAttacks.js');
  const spells = ['ice', 'thunder', 'beam', 'meteor', 'snare', 'glacier'];
  // Stats.
  const ft = []; let last = performance.now();
  const deaths = []; let god = false, lives = ${LIVES};
  const kills = [0, 0, 0, 0], seen = [0, 0, 0, 0];
  const spawnedAt = new Float64Array(P.max), wasAlive = new Uint8Array(P.max), kindAt = new Uint8Array(P.max);
  const hp0 = new Float32Array(P.max);
  const mark = { x: new Float32Array(P.max), z: new Float32Array(P.max), t: new Float64Array(P.max) };
  const stuck = []; const casts = {}; const dodges = { slam: 0, charge: 0, bolts: 0, leap: 0, swing: 0 };
  let maxWave = 0, bossWaves = 0, bossKills0 = P.bossKills, lastWave = 0;
  const waveLog = [];
  let waveFrames = [];
  const t0 = performance.now(), END = t0 + ${MINUTES} * 60000;
  let spellK = 0, nextCast = 0, dodgeT = 0, dvx = 0, dvz = 0, orbit = 1, orbitFlip = 0;
  while (performance.now() < END) {
    await frame();
    const now = performance.now(), dt = now - last; last = now; ft.push(dt); waveFrames.push(dt);
    w.camera.getWorldPosition(head);
    const hx = head.x, hz = head.z;
    // Game over: note it, restart (god mode after LIVES deaths, to reach later waves).
    if (G('over')) {
      deaths.push({ atS: Math.round((now - t0) / 1000), wave: G('wave'), hitsTaken: G('hitsTaken') });
      if (deaths.length >= lives) { god = true; }
      await wait(1800); game.state.setValue(GameState, 'restart', true);
      for (let i = 0; i < 5; i++) await frame();
      game.state.setValue(GameState, 'godMode', god);
      last = performance.now(); // the wait above is the bot's, not a game freeze (VR_BEST_PRACTICES 8.32)
      continue;
    }
    const wave = G('wave');
    if (wave !== lastWave) {
      if (lastWave) { const d = waveFrames.slice(1).sort((a, b) => a - b); waveLog.push({ wave: lastWave, ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }); }
      waveFrames = []; lastWave = wave; maxWave = Math.max(maxWave, wave);
    }
    // Enemies: arrivals, kills, stuck.
    let near = -1, nd = 1e9, bossI = -1;
    for (let i = 0; i < P.max; i++) {
      const live = P.alive[i] && !(P.dying[i] > 0);
      if (live && !wasAlive[i]) { wasAlive[i] = 1; kindAt[i] = P.kind[i]; seen[P.kind[i]]++; spawnedAt[i] = now; mark.x[i] = P.x[i]; mark.z[i] = P.z[i]; mark.t[i] = now; }
      else if (!live && wasAlive[i]) { wasAlive[i] = 0; if (P.dying[i] > 0 || !P.alive[i]) kills[kindAt[i]]++; }
      if (!live) continue;
      if (P.kind[i] === 3) bossI = i;
      const d = Math.hypot(P.x[i] - hx, P.z[i] - hz);
      if (d < nd) { nd = d; near = i; }
      if (now - mark.t[i] > 8000) {
        const moved = Math.hypot(P.x[i] - mark.x[i], P.z[i] - mark.z[i]);
        if (moved < 0.3 && d > 4 && !(P.root[i] > 0) && stuck.length < 10) stuck.push({ kind: KN[P.kind[i]], atS: Math.round((now - t0) / 1000), x: +P.x[i].toFixed(1), z: +P.z[i].toFixed(1), fromYou: +d.toFixed(1) });
        mark.x[i] = P.x[i]; mark.z[i] = P.z[i]; mark.t[i] = now;
      }
    }
    if (P.kind && P.bossKills !== bossKills0) { bossKills0 = P.bossKills; }
    // Dodge: the most urgent threat decides where to step.
    let ux = 0, uz = 0, why = '';
    const away = (x, z, sc = 1) => { const dx = hx - x, dz = hz - z, d = Math.hypot(dx, dz) || 1; ux = dx / d * sc; uz = dz / d * sc; };
    for (let i = 0; i < P.max && !why; i++) {
      if (!P.alive[i] || P.dying[i] > 0) continue;
      const d = Math.hypot(P.x[i] - hx, P.z[i] - hz);
      if (P.kind[i] === 3 && P.atk[i] === 1 && d < BOSS.slam.radius + 1) { away(P.x[i], P.z[i]); why = 'slam'; }
      else if (P.kind[i] === 3 && P.atk[i] === 3 && P.atkT[i] < warnTime(P, i, 3) + 0.3) {
        // Out of the lane: sideways from its line.
        const lx = P.atkDX[i], lz = P.atkDZ[i], rx = hx - P.atkX[i], rz = hz - P.atkZ[i];
        const side = rx * -lz + rz * lx;
        if (Math.abs(side) < 2.2) { const sg = side >= 0 ? 1 : -1; ux = -lz * sg; uz = lx * sg; why = 'charge'; }
      }
      else if (P.kind[i] === 1 && P.leap[i] === 1 && Math.hypot(P.leapX[i] - hx, P.leapZ[i] - hz) < 2.2) { away(P.leapX[i], P.leapZ[i]); why = 'leap'; }
      else if (P.windup[i] > 0 && d < 3.5) { away(P.x[i], P.z[i]); why = 'swing'; }
    }
    if (!why && B.count > 0) {
      for (let k = 0; k < B.max; k++) {
        if (!B.alive[k]) continue;
        const rx = hx - B.x[k], rz = hz - B.z[k], along = rx * B.dx[k] + rz * B.dz[k];
        if (along < 0 || along > 8) continue;
        const side = rx * -B.dz[k] + rz * B.dx[k];
        if (Math.abs(side) < 1) { const sg = side >= 0 ? 1 : -1; ux = -B.dz[k] * sg; uz = B.dx[k] * sg; why = 'bolts'; break; }
      }
    }
    if (why) {
      if (now > dodgeT) dodges[why]++;
      dodgeT = now + 400; dvx = ux; dvz = uz;
    }
    // Move: dodging, else keep ~6 m from the nearest enemy while circling; stay inside the courtyard.
    let mx = 0, mz = 0;
    if (now < dodgeT) { mx = dvx * 3; mz = dvz * 3; }
    else if (near >= 0) {
      const dx = hx - P.x[near], dz = hz - P.z[near], d = Math.hypot(dx, dz) || 1;
      const radial = d < 5 ? 1 : d > 9 ? -0.5 : 0;
      if (now > orbitFlip) { orbit = -orbit; orbitFlip = now + 6000 + Math.random() * 4000; }
      mx = (dx / d * radial + -dz / d * orbit * 0.6) * 2; mz = (dz / d * radial + dx / d * orbit * 0.6) * 2;
    }
    const rc = Math.hypot(hx, hz);
    if (rc > 18) { mx -= hx / rc * 2; mz -= hz / rc * 2; }
    v.set(mx, 0, mz); loco.slide(v);
    // Cast: the next spell at the nearest enemy (levels 4-10), when ready.
    if (near >= 0 && nd < 22 && aim.cooldownLeft <= 0 && !aim.debugHold && now > nextCast && !G('over')) {
      const el = spells[spellK++ % spells.length];
      for (let k = 0; k < 8 && aim.element !== el; k++) aim.nextSpell();
      aim.setLevel(4 + Math.floor(Math.random() * 7));
      casts[aim.element] = (casts[aim.element] || 0) + 1;
      // Lead it a little toward you (they walk at you).
      const tx = P.x[near] + (hx - P.x[near]) * 0.1, tz = P.z[near] + (hz - P.z[near]) * 0.1;
      aim.debugHold = { x: tx, y: 0, z: tz, across: aim.element === 'ice' && Math.random() < 0.5 };
      setTimeout(() => { aim.debugHold = null; }, 350);
      nextCast = now + 600;
    }
    // Every 30 s a status line.
    if (ft.length % 2700 === 0) log.push({ step: 'status', atS: Math.round((now - t0) / 1000), wave, health: game.you.health, alive: P.count, god });
  }
  v.set(0, 0, 0); loco.slide(v); aim.debugHold = null;
  const d = ft.slice(5).sort((a, b) => a - b);
  log.push({ step: 'summary', minutes: ${MINUTES}, maxWave, deaths, godFrom: god ? 'after ' + deaths.length + ' deaths' : 'never',
    frame: { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), p99: +d[Math.floor(d.length * 0.99)].toFixed(1), worst: +d.at(-1).toFixed(0), over20ms: d.filter(x => x > 20).length, frames: d.length },
    seen: Object.fromEntries(KN.map((k, i) => [k, seen[i]])), killed: Object.fromEntries(KN.map((k, i) => [k, kills[i]])), bossKills: P.bossKills, hitsTaken: G('hitsTaken'), score: G('score'), best: G('best'),
    casts, dodges, stuck, heard });
  log.push({ step: 'per wave', waves: waveLog });
  aim.debugIgnorePad = false;
  game.state.setValue(GameState, 'godMode', false);
  log.push({ step: 'done', errs: __errs });
  globalThis.__t = 'done';
})(); 'started'`, true);
for (let i = 0; i < MINUTES * 60 + 120; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__t');
  if (st !== 'running') { console.log(st); break; }
  if (i % 60 === 59) { const l = await p.evaluate('globalThis.__log'); const s = l.filter(x => x.step === 'status').at(-1); if (s) console.log(JSON.stringify(s)); }
}
for (const row of await p.evaluate('globalThis.__log')) if (row.step !== 'status') console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
