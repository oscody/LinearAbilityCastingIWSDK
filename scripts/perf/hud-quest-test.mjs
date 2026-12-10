// Phase 11 G4: the HUD panels on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2.
// step "wrist": the wrist panel moved in front of the eyes (the controllers lie
// untracked on the desk), texts during a wave; step "over": game over panel;
// frame time with and without the panels; restart through the panel's button.
// usage: node scripts/perf/hud-quest-test.mjs   (pauses at "PAUSE wrist" / "PAUSE over" for screenshots)
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const PAUSE = Number(process.argv[2] ?? 12);
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const sock = adb('shell', 'cat', '/proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
adb('forward', 'tcp:9223', `localabstract:${sock}`);
let p = await connectQuestPage();
await p.evaluate(`location.href = 'https://localhost:8081/?bench=off&vfx=v2'`).catch(() => {});
p.close?.();
await new Promise((q) => setTimeout(q, 14000));
p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.evaluate(`globalThis.__hud = 'running'; globalThis.__hudlog = []; (async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const game = sys('GameSystem'), hudSys = sys('GameHudSystem'), P = sys('ImpSystem').pool;
  const log = globalThis.__hudlog;
  globalThis.__errs = [];
  for (const s of w.getSystems()) if (!s.__trapped) { const up = s.update; s.__trapped = true; s.update = function (...x) { try { return up.apply(this, x); } catch (e) { if (__errs.length < 5) __errs.push(s.constructor.name + ': ' + String(e.stack || e).slice(0, 400)); throw e; } }; }
  const wait = ms => new Promise(q => setTimeout(q, ms));
  const { GameState } = await import('/src/game/GameState.ts');
  const G = k => game.state.getValue(GameState, k);
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__hud = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await wait(300);
  const s = r.xr.getSession();
  const frame = () => new Promise(q => s.requestAnimationFrame(q));
  const measure = async (n) => { const d = []; let t = performance.now(); for (let i = 0; i < n; i++) { await frame(); const u = performance.now(); d.push(u - t); t = u; } d.shift(); d.sort((a, b) => a - b); return { ms: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }; };
  const text = (asset, id) => { const e = asset.getElementById(id); const t = e?.properties?.peek?.()?.text ?? e?.properties?.value?.text; return t === undefined ? '?' : String(t?.value ?? t); };
  game.state.setValue(GameState, 'godMode', true);
  for (let i = 0; i < 20 && !hudSys.hud; i++) await wait(250);
  const hud = hudSys.hud, over = hudSys.over;
  log.push({ step: 'built', hud: !!hud, over: !!over, hudParent: hud?.parent?.name || hud?.parent?.type });
  // Wait for wave 1 to start and a few imps to walk in; lose some health.
  while (G('wave') < 1) await frame();
  for (let i = 0; i < 180; i++) await frame();
  game.you.health = 64;
  for (let i = 0; i < 10; i++) await frame();
  // Move the wrist panel in front of the eyes for the picture.
  const grip = hud.parent, keep = { p: hud.position.clone(), r: hud.rotation.clone() };
  w.camera.add(hud); hud.position.set(0, 0.07, -0.32); hud.rotation.set(0, 0, 0);
  log.push({ step: 'wrist', wave: G('wave'), left: G('left'), health: G('health'), withHud: await measure(180) });
  hud.visible = false; hudSys.hud = null; // stop the system re-showing it while measuring without
  log.push({ step: 'no hud', without: await measure(180) });
  hudSys.hud = hud; hud.visible = true;
  globalThis.__hud = 'PAUSE wrist';
  for (let i = 0; i < ${PAUSE} * 10; i++) await wait(100);
  globalThis.__hud = 'running';
  grip.add(hud); hud.position.copy(keep.p); hud.rotation.copy(keep.r);
  // Game over.
  game.state.setValue(GameState, 'godMode', false);
  game.you.health = 0;
  for (let i = 0; i < 20; i++) await frame();
  log.push({ step: 'over', over: G('over'), panelInView: hudSys.overHolder.position.y > -50, rayComponents: hudSys.overEntity.getComponents?.().map(c => c.id).join(' '), withPanel: await measure(180) });
  globalThis.__hud = 'PAUSE over';
  for (let i = 0; i < ${PAUSE} * 10; i++) await wait(100);
  globalThis.__hud = 'running';
  // Restart through the button's click handler.
  const btn = over.getElementById('restart-button');
  btn.dispatchEvent?.({ type: 'click' });
  if (G('over')) hudSys.game.setValue(GameState, 'restart', true), log.push({ note: 'button event not dispatchable from script; used the hook' });
  for (let i = 0; i < 10; i++) await frame();
  log.push({ step: 'restarted', over: G('over'), health: G('health'), panelInView: hudSys.overHolder.position.y > -50, wave: G('wave'), errs: __errs });
  globalThis.__hud = 'done';
})(); 'started'`, true);
for (let i = 0; i < 200; i++) {
  await new Promise((q) => setTimeout(q, 1000));
  const st = await p.evaluate('globalThis.__hud');
  if (st.startsWith('PAUSE')) { console.log(st); while ((await p.evaluate('globalThis.__hud')) === st) await new Promise((q) => setTimeout(q, 500)); continue; }
  if (st !== 'running') { console.log(st); break; }
}
for (const row of await p.evaluate('globalThis.__hudlog')) console.log(JSON.stringify(row));
p.close?.();
process.exit(0);
