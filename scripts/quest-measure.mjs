/**
 * One-command Quest 3 frame-time measurement for the ice VFX.
 *
 *   node scripts/quest-measure.mjs --label "mist: <what changed>" [--baseline] [--worn]
 *   node scripts/quest-measure.mjs --restore     # proximity sensor back on, forwards removed
 *
 * Preflight: picks the Quest (USB first), wakes it, keeps it awake when no one is
 * wearing it, forwards :8081 (app) and :9223 (DevTools), finds/opens the project
 * tab, clicks through the self-signed certificate warning, enters VR and proves
 * the headset is drawing XR frames. Then runs quest-v2-validation.mjs (close view, turning,
 * two overlapping casts), prints a summary, and compares it with the best
 * previous run of the same kind from devlog/measurements/log.jsonl.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { connectQuestPage, listQuestTargets } from './quest-page-cdp.mjs';

const TARGET_MS = 1000 / 72; // 13.89 ms: the 72 FPS budget.
const MAX_PITCH_DEG = 8;
const NOISE_MS = 2.5; // identical code measured 19.3 / 21.2 / 21.4 ms on 2026-12-03
const APP_URL = 'https://localhost:8081/?bench=off&vfx=v2';
const DIR = new URL('../devlog/measurements/', import.meta.url);
const LOG = new URL('log.jsonl', DIR);

// Two runs on 2026-12-03 ended with no output at all; never let that be silent.
let finished = false;
process.on('exit', (code) => {
  if (!finished && code !== 2) console.error(`\nQUEST MEASURE ENDED WITHOUT A RESULT (exit code ${code}). Rerun it.`);
});
process.on('unhandledRejection', (error) => { console.error('QUEST MEASURE CRASHED:', error); process.exit(1); });

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = (msg, fix) => { console.error(`\nPREFLIGHT FAILED: ${msg}\nFIX: ${fix}`); process.exit(2); };

const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 20000 }).trim();

function pickDevice() {
  const lines = adb('devices').split('\n').slice(1).map(l => l.trim().split(/\s+/)).filter(p => p[1] === 'device');
  if (!lines.length) fail('no Quest is connected over adb.', 'plug in the USB cable (or `adb connect <ip>:5555`) and allow USB debugging in the headset.');
  // USB serials have no colon; prefer them over flaky Wi-Fi adb.
  const usb = lines.find(p => !p[0].includes(':')) ?? lines[0];
  process.env.ANDROID_SERIAL = usb[0];
  return usb[0];
}

function topActivity() {
  try { return adb('shell', 'dumpsys activity activities | grep -m1 topResumedActivity'); } catch { return ''; }
}

if (flag('--restore')) {
  pickDevice();
  adb('shell', 'am broadcast -a com.oculus.vrpowermanager.automation_disable');
  spawnSync('adb', ['forward', '--remove', 'tcp:9223']);
  spawnSync('adb', ['reverse', '--remove', 'tcp:8081']);
  console.log('Proximity sensor restored; 8081/9223 forwards removed.');
  finished = true;
  process.exit(0);
}

const label = option('--label');
if (!label) fail('missing --label.', 'pass --label "<what changed since the last run>" so the log stays readable.');
const worn = flag('--worn');
const baseline = flag('--baseline');
// Diagnostics are logged as their own kind, so they never count as a "best".
// --hide frost,lights,... (parts: frost shockwaves crystals lights shards glitter bursts emit-mist emit-shards emit-glitter)
const hide = option('--hide') ?? (flag('--hide-frost') ? 'frost' : null);
// Every run so far used cached frost; pin it so the tab's URL can't change it.
const PARAMS = ['work=cache'];

// ---- Preflight -------------------------------------------------------------
const serial = pickDevice();
console.log(`Quest: ${serial}`);
adb('shell', 'input keyevent KEYCODE_WAKEUP');
if (!worn) adb('shell', 'am broadcast -a com.oculus.vrpowermanager.prox_close'); // stays awake unworn
adb('reverse', 'tcp:8081', 'tcp:8081');
const socket = adb('shell', 'cat /proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
if (!socket) {
  adb('shell', `am start -a android.intent.action.VIEW -d '${APP_URL}'`);
  await sleep(5000);
}
const devtools = socket ?? adb('shell', 'cat /proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
if (!devtools) fail('Quest Browser is not running (no DevTools socket).', `open ${APP_URL} in Quest Browser.`);
adb('forward', 'tcp:9223', `localabstract:${devtools}`);

if (!(await listQuestTargets()).length) {
  adb('shell', `am start -a android.intent.action.VIEW -d '${APP_URL}'`);
  await sleep(5000);
}
let page = await connectQuestPage();
const title = await page.evaluate('document.title').catch(() => '');
if (/privacy error/i.test(title)) {
  // Self-signed dev certificate on our own server: same as tapping Advanced -> Proceed.
  await page.evaluate(`(() => { document.getElementById('details-button')?.click(); document.getElementById('proceed-link')?.click(); })()`, true);
  await sleep(3000);
  page.close();
  page = await connectQuestPage();
}
await fetch(`http://localhost:9223/json/activate/${page.id}`).catch(() => {}); // bring to front so it renders
try {
  await page.waitFor('!!globalThis.FRAMEWORK_MCP_RUNTIME?.world?.getSystems().some(s => s.constructor.name === "CastSystem")');
} catch {
  page.close();
  const top = topActivity();
  if (/guardian/i.test(top)) fail('the Guardian boundary prompt is blocking the headset.', 'put the headset on and confirm the boundary.');
  fail('the app never finished starting (CastSystem missing).', 'make sure the dev server is up (`npx iwsdk dev status`) and the tab is in front in the headset.');
}
// The runs happen in immersive VR, where window rAF is paused, so the proof that
// the headset is really rendering is XR frames: enter VR (if needed) and count.
const xr = JSON.parse(await page.evaluate(`(async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world; let error = null;
  if (!w.renderer.xr.isPresenting) { try { await w.launchXR(); } catch (e) { error = String(e); } }
  for (let i = 0; i < 20 && w.renderer.xr.getSession()?.visibilityState !== 'visible'; i++) await new Promise(r => setTimeout(r, 300));
  const s = w.renderer.xr.getSession(); let frames = 0;
  if (s) await new Promise(r => { const t0 = performance.now();
    const f = () => { frames++; if (performance.now() - t0 < 1000) s.requestAnimationFrame(f); else r(); };
    s.requestAnimationFrame(f); setTimeout(r, 2500); });
  // Where the headset looks, read in VR: out of VR the camera is the page's
  // default desktop camera, not the headset (2026-12-03: it read -4 deg / 1.5 m
  // while the headset was really 13 deg up / 0.9 m).
  const q = w.camera.getWorldQuaternion(w.camera.quaternion.clone());
  const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (q.w * q.x - q.y * q.z)))) * 180 / Math.PI;
  return JSON.stringify({ error, visible: s?.visibilityState === 'visible', frames, pitch });
})()`, true));
page.close();
if (!xr.visible || xr.frames < 30) {
  const top = topActivity();
  if (/guardian/i.test(top)) fail('the Guardian boundary prompt is blocking the headset.', 'put the headset on and confirm the boundary.');
  if (/already an active, immersive/i.test(xr.error ?? '')) fail('another tab or app already holds the VR session.', 'exit VR in the headset (or close the other immersive tab) and rerun.');
  fail(`VR is not rendering (visible: ${xr.visible}, ${xr.frames} XR frames/s${xr.error ? ', ' + xr.error : ''}; top activity: ${top.split(' ').at(-2) ?? 'unknown'}).`,
    'put the headset on or bring Quest Browser to the front, then rerun.');
}
// Stop before the 5-minute run if an unworn headset is tilted: the run would be excluded anyway.
if (!worn && Math.abs(xr.pitch) > MAX_PITCH_DEG) {
  fail(`the headset is resting tilted ${xr.pitch.toFixed(0)} deg ${xr.pitch > 0 ? 'up' : 'down'} (limit ${MAX_PITCH_DEG}); the run would not be comparable.`,
    xr.pitch > 0 ? 'tip the front of the headset down (raise the back strap end) so it looks straight ahead, then rerun.'
      : 'tip the front of the headset up so it looks straight ahead, then rerun.');
}
console.log(`Preflight OK: VR visible, ${xr.frames} XR frames/s, head pitch ${xr.pitch.toFixed(0)} deg`);

// ---- Measure ---------------------------------------------------------------
await mkdir(DIR, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = new URL(`quest-${baseline ? 'original' : 'v2'}-${stamp}.json`, DIR).pathname;
const run = spawnSync(process.execPath, [new URL('quest-v2-validation.mjs', import.meta.url).pathname, output,
  worn ? '--worn' : '--stationary', ...(baseline ? ['--baseline'] : []), ...(hide ? ['--hide', hide] : []),
  ...PARAMS.flatMap(p => ['--param', p])], { stdio: 'inherit' });
if (run.status !== 0) fail('the validation run failed (see output above).', 'fix the reported error and rerun; no numbers were recorded.');

// ---- Report ----------------------------------------------------------------
const report = JSON.parse(await readFile(output, 'utf8'));
const pick = name => report.frames.windows.find(w => w.name === name);
const close = pick('CLOSE_VIEW'), turn = pick('TURNING'), overlap = pick('TWO_OVERLAPPING_CASTS');
const commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
const dirty = spawnSync('git', ['status', '--porcelain', '--', 'src'], { encoding: 'utf8' }).stdout.trim() !== '';
const kind = `${baseline ? 'original' : 'v2'}/${worn ? 'worn' : 'stationary'}${hide ? `/diag-no-${hide.split(',').sort().join('+')}` : ''}`;
// Where the (unworn) headset was looking. A headset left tilted up sees less of
// the ice on the floor and measures faster (tilted down: more, slower), so tilted runs aren't comparable
// (2026-12-03: a run tilted 22 deg up read 11.1 ms instead of ~12).
const [qx, qy, qz, qw] = report.samples?.[0]?.rotation ?? [0, 0, 0, 1];
const headPitch = Math.asin(Math.max(-1, Math.min(1, 2 * (qw * qx - qy * qz)))) * 180 / Math.PI;
const headHeight = report.samples?.[0]?.head?.[1] ?? null;
const tilted = !worn && Math.abs(headPitch) > MAX_PITCH_DEG;
const entry = {
  at: report.capturedAt, label, kind, commit: commit + (dirty ? '+dirty' : ''), file: output.split('/devlog/')[1],
  close: close.interval, turning: turn.interval, overlap: overlap.interval,
  cpuCloseMean: close.cpuFrame.mean, overlapObserved: report.overlapObserved,
  headPitch: +headPitch.toFixed(1), headHeight,
  ...(tilted ? { excluded: `headset resting tilted ${headPitch.toFixed(0)} deg; not comparable` } : {}),
};

const history = (await readFile(LOG, 'utf8').catch(() => '')).split('\n').filter(Boolean).map(l => JSON.parse(l))
  .filter(e => e.kind === kind && !e.excluded); // excluded: undone for looks, etc.
const best = key => history.reduce((b, e) => (!b || e[key].mean < b[key].mean ? e : b), null);
const bestClose = best('close'), bestOverlap = best('overlap');
await appendFile(LOG, JSON.stringify(entry) + '\n');

const f = v => (v == null ? '-' : v.toFixed(1));
const verdict = m => (m <= TARGET_MS ? 'PASS' : `FAIL (+${(m - TARGET_MS).toFixed(1)} ms)`);
const delta = (now, prev, key) => {
  if (!prev) return 'first run of this kind';
  const d = now - prev[key].mean;
  const tag = Math.abs(d) < NOISE_MS ? '  (within noise)' : d < 0 ? '  NEW BEST' : '  WORSE';
  return `${d > 0 ? '+' : ''}${d.toFixed(1)} ms vs best ${f(prev[key].mean)} ("${prev.label}")${tag}`;
};

console.log(`
QUEST MEASURE RESULT: "${label}"  [${kind}, ${entry.commit}]
| Scenario                | Mean ms | p95 ms | Worst ms | Target ${TARGET_MS.toFixed(1)} ms |
|-------------------------|--------:|-------:|---------:|---------------|
| Close view, one spell   | ${f(close.interval.mean).padStart(7)} | ${f(close.interval.p95).padStart(6)} | ${f(close.interval.worst).padStart(8)} | ${verdict(close.interval.mean)} |
| Turning (diagnostic)    | ${f(turn.interval.mean).padStart(7)} | ${f(turn.interval.p95).padStart(6)} | ${f(turn.interval.worst).padStart(8)} | ${verdict(turn.interval.mean)} |
| Two overlapping spells  | ${f(overlap.interval.mean).padStart(7)} | ${f(overlap.interval.p95).padStart(6)} | ${f(overlap.interval.worst).padStart(8)} | ${verdict(overlap.interval.mean)} |
Close view vs previous best: ${delta(close.interval.mean, bestClose, 'close')}
Overlap vs previous best:    ${delta(overlap.interval.mean, bestOverlap, 'overlap')}
CPU frame mean (close): ${f(close.cpuFrame.mean)} ms  |  overlap actually observed: ${report.overlapObserved}
Wearer present: ${worn}  |  head pitch ${headPitch.toFixed(0)} deg (up +), height ${headHeight?.toFixed(2)} m  |  report: devlog/${entry.file}`);
if (!report.overlapObserved) console.log('WARNING: two active casts were never observed; the overlap row is not valid.');
if (tilted) console.log(`WARNING: the headset is resting tilted ${headPitch.toFixed(0)} deg (limit ${MAX_PITCH_DEG}). Tilted ${headPitch > 0 ? 'up it sees less' : 'down it sees more'} of the ice on the floor, so this run is NOT comparable and is excluded from best scores. Rest it level, facing forward, and rerun.`);
finished = true;
