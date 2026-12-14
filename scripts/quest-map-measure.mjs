#!/usr/bin/env node
/**
 * Phase 15 map benchmark on the Quest, without reloading the page.
 *
 * quest-measure.mjs reloads the tab and then can't re-enter VR on the current
 * game (2026-12-14, timed out at quest-v2-validation.mjs:47), so this one works
 * on the tab as it is: enters VR if needed, starts a game with godMode on, and
 * reads XR frame intervals in two windows:
 *   ARENA  15 s: the game running, no casting, no enemies (map + HUD)
 *   FIGHT  25 s: an ice cast every 4 s, 6 m ahead (map + spells, no enemies)
 * Prints a table and appends a line to devlog/measurements/log.jsonl
 * (kind "map/no-enemies"). The headset should rest level (|pitch| <= 8 deg).
 *
 * Run: command node scripts/quest-map-measure.mjs --label "what changed"
 */
import { appendFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { listQuestTargets } from './quest-page-cdp.mjs';

const label = process.argv[process.argv.indexOf('--label') + 1];
if (!process.argv.includes('--label') || !label) { console.error('--label "..." is required'); process.exit(1); }
// --enemies: normal waves on, for a final check only (random, so noisy). Logged as its own kind.
const ENEMIES = process.argv.includes('--enemies');
const KIND = ENEMIES ? 'map/enemies' : 'map/no-enemies';
const LOG = new URL('../devlog/measurements/log.jsonl', import.meta.url);
const MAX_PITCH = 8;

function cdp(target) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    let id = 0; const pending = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); const p = pending.get(m.id); if (p) { pending.delete(m.id); p(m); } };
    ws.onerror = () => reject(new Error('CDP connection failed'));
    ws.onopen = () => resolve({
      async eval(expression, gesture = false) {
        const m = await new Promise((r) => { const i = ++id; pending.set(i, r);
          ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: gesture } })); });
        if (m.error || m.result?.exceptionDetails) throw new Error(JSON.stringify(m.error ?? m.result.exceptionDetails.exception?.description ?? m.result.exceptionDetails));
        return m.result.result.value;
      },
      close: () => ws.close(),
    });
  });
}

const W = 'globalThis.FRAMEWORK_MCP_RUNTIME.world';
let page = null;
for (const t of await listQuestTargets()) {
  if (!t.url.includes(':8081/')) continue;
  const p = await cdp(t).catch(() => null);
  if (!p) continue;
  const ok = await p.eval(`document.visibilityState === 'visible' && !!${W}?.getSystems().some(s => s.constructor.name === 'CastSystem')`).catch(() => false);
  if (ok) { page = p; break; }
  p.close();
}
if (!page) { console.error('No visible game tab on :8081 with CastSystem. Bring the game to the front in Quest Browser.'); process.exit(2); }
execFileSync('adb', ['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP']);

const pre = await page.eval(`(async () => {
  const w = ${W}; let error = null;
  if (!w.renderer.xr.isPresenting) { try { await w.launchXR(); } catch (e) { error = String(e); } }
  for (let i = 0; i < 20 && w.renderer.xr.getSession()?.visibilityState !== 'visible'; i++) await new Promise(r => setTimeout(r, 300));
  await new Promise(r => setTimeout(r, 1000));
  const q = w.camera.getWorldQuaternion(w.camera.quaternion.clone());
  const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (q.w * q.x - q.y * q.z)))) * 180 / Math.PI;
  return { error, visible: w.renderer.xr.getSession()?.visibilityState === 'visible', pitch };
})()`, true);
if (!pre.visible) { console.error('VR is not visible:', pre.error ?? 'put the headset on or bring the browser to the front'); process.exit(2); }
if (Math.abs(pre.pitch) > MAX_PITCH) { console.error(`Headset tilted ${pre.pitch.toFixed(0)} deg; rest it level (<= ${MAX_PITCH}).`); process.exit(2); }

// Start a game, god mode, then sample.
await page.eval(`(() => {
  const w = ${W}; const sys = (n) => w.getSystems().find(s => s.constructor.name === n);
  sys('TitleSystem').play();
  globalThis.__map = { sys, deltas: [], calls: [], tris: [], on: false };
  const t = globalThis.__map, s = w.renderer.xr.getSession();
  let last = 0;
  const f = (now) => {
    if (t.on && last) { t.deltas.push(now - last); const i = w.renderer.info.render; t.calls.push(i.calls); t.tris.push(i.triangles); }
    last = now; s.requestAnimationFrame(f);
  };
  s.requestAnimationFrame(f);
  return true;
})()`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function window(name, seconds, cast) {
  await page.eval(`(() => { const t = globalThis.__map; t.deltas = []; t.calls = []; t.tris = []; t.on = true; return true; })()`);
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    if (cast) await page.eval(`(() => {
      const w = ${W}, c = globalThis.__map.sys('CastSystem');
      const o = new w.camera.position.constructor(), d = new w.camera.position.constructor();
      w.camera.getWorldPosition(o); o.y = 0; w.camera.getWorldDirection(d); d.y = 0; d.normalize();
      c.cast(o, d, 6); return true; })()`).catch((e) => console.log('cast failed', e.message));
    await sleep(cast ? 4000 : 1000);
  }
  const r = await page.eval(`(() => { const t = globalThis.__map; t.on = false;
    const d = [...t.deltas].sort((a, b) => a - b), n = d.length, mean = d.reduce((a, b) => a + b, 0) / n;
    const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    return { count: n, mean: +mean.toFixed(3), p95: +d[Math.floor(n * 0.95)].toFixed(1), worst: +d[n - 1].toFixed(1),
      calls: Math.round(avg(t.calls)), tris: Math.round(avg(t.tris)) }; })()`);
  return { name, ...r };
}

// Health stays up: godMode on the Game entity (GameSystem.state).
// No enemies: they are random and made the FIGHT window swing by 1.6 ms
// between identical runs (2026-12-14). The map is what we're testing.
await page.eval(`(async () => { const w = ${W};
  const { GameState } = await import('/src/game/GameState.ts');
  const g = w.getSystems().find(s => s.constructor.name === 'GameSystem');
  g.state.setValue(GameState, 'godMode', true);
  g.state.setValue(GameState, 'waves', ${ENEMIES});
  g.restart();
  // Always from the spawn, so every run sees the same view (a run left on a
  // platform read 1.4 ms faster, 2026-12-14).
  const L = w.getSystems().find(s => s.constructor.name === 'LocomotionSystem');
  L.setPlayerPosition(new w.camera.position.constructor(0, 0.3, 0));
  return true; })()`);

await sleep(3000); // warm up after Play
// One cast first, untimed: a fresh page pays a one-time shader build on its
// first cast (114 ms once on 2026-12-14), which would swamp the comparison.
await page.eval(`(() => { const w = ${W}, c = globalThis.__map.sys('CastSystem');
  const o = new w.camera.position.constructor(), d = new w.camera.position.constructor();
  w.camera.getWorldPosition(o); o.y = 0; w.camera.getWorldDirection(d); d.y = 0; d.normalize();
  c.cast(o, d, 6); return true; })()`);
await sleep(6000);
const arena = await window('ARENA', 15, false);
const fight = await window('FIGHT', 25, true);
await page.eval(`(() => { globalThis.__map.sys('TitleSystem').showTitle(); return true; })()`).catch(() => {});
page.close();

const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim()
  + (execFileSync('git', ['status', '--porcelain', 'src', 'public']).toString().trim() ? '+dirty' : '');
const line = { at: new Date().toISOString(), label, kind: KIND, commit, pitch: +pre.pitch.toFixed(1), arena, fight };
const prev = (await readFile(LOG, 'utf8')).trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l.kind === KIND && !l.label.includes('(diag)'));
await appendFile(LOG, JSON.stringify(line) + '\n');

const best = (k) => prev.length ? Math.min(...prev.map((p) => p[k].mean)) : null;
console.log(`\n${label}  (${commit}, head pitch ${pre.pitch.toFixed(0)} deg)`);
console.log('window  frames  mean ms  p95  worst  draw calls  triangles  vs best');
for (const [k, r] of [['arena', arena], ['fight', fight]]) {
  const b = best(k); const diff = b == null ? 'first run' : `${(r.mean - b >= 0 ? '+' : '')}${(r.mean - b).toFixed(2)} ms vs ${b.toFixed(2)}`;
  console.log(`${r.name.padEnd(7)} ${String(r.count).padStart(6)}  ${r.mean.toFixed(2).padStart(7)}  ${String(r.p95).padStart(4)}  ${String(r.worst).padStart(5)}  ${String(r.calls).padStart(10)}  ${String(r.tris).padStart(9)}  ${diff}`);
}
console.log('Budget: 11.1 ms at 90 Hz, 13.9 ms floor (72 fps). Noise is about 1-2.5 ms between runs.');
