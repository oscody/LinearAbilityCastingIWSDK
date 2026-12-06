// usage: spellperf.mjs <element> [hide,list] [casts=4] [level] [dist=10]   env WIN=ms window per cast (2200), GAP=ms after (1500)
// hide: m0..m9 (the spell's meshes[i]) | .field (an Object3D field of the spell, e.g. .rock) | any particle system name suffix (sparks, motes, ...) | decals fissures bursts flash lights shake
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const element = process.argv[2] ?? 'beam';
const hide = (process.argv[3] ?? '').split(',').filter(Boolean);
const casts = Number(process.argv[4] ?? 4);
const level = process.argv[5] ?? '';
const DIST = Number(process.argv[6] ?? 10);
const FWD = Number(process.env.FWD ?? 0); // hand this far in front of the eyes (0.35 = like play)
const WIN = Number(process.env.WIN ?? 2200), GAP = Number(process.env.GAP ?? 1500);
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
await p.waitFor('!!globalThis.FRAMEWORK_MCP_RUNTIME?.world?.getSystems().some(s => s.constructor.name === "AimSystem")');
await p.evaluate(`globalThis.__tp = 'running'; (async () => {
  const EL = ${JSON.stringify(element)};
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  const a = sys('AimSystem'), cast = sys('CastSystem');
  if (cast.__update) { cast.update = cast.__update; delete cast.__update; }
  a.debugHold = null;
  a.debugIgnorePad = true; // a resting controller can hold its trigger down
  const hide = ${JSON.stringify(hide)};
  try { if (!r.xr.isPresenting) await w.launchXR(); } catch (e) { globalThis.__tp = 'XR error ' + e; return; }
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await new Promise(q => setTimeout(q, 300));
  const s = r.xr.getSession();
  if (s.visibilityState !== 'visible') { globalThis.__tp = 'XR not visible: ' + s.visibilityState; return; }
  for (let i = 0; i < 10 && a.element !== EL; i++) a.nextSpell();
  if (a.element !== EL) { globalThis.__tp = 'no spell ' + EL; return; }
  ${level !== '' ? `a.setLevel(${Number(level)});` : ''}
  const pool = cast.abilities.pools.get(EL);
  const each = fn => { for (const x of [...(pool?.free ?? []), ...cast.abilities.active]) if (x.element === EL) fn(x); };
  const ctx0 = { fissures: cast.ctx.fissures, decals: cast.ctx.decals, bursts: cast.ctx.bursts, flash: cast.ctx.flash, lights: cast.ctx.lights, shake: cast.ctx.shake };
  const pms = [...cast.particles.systems.entries()].filter(([k]) => k.startsWith(EL + '.'));
  const props = hide.filter(h => h.startsWith('.')).map(h => h.slice(1));
  const restore = () => { each(x => { (x.meshes ?? []).forEach(m => m.visible = true); for (const k of props) if (x[k]) { x[k].visible = true; if (x[k].material) x[k].material.visible = true; } }); for (const [, ps] of pms) ps.mesh.visible = true; Object.assign(cast.ctx, ctx0); };
  restore();
  for (const h of hide) {
    // The spell may set the object's visibility every frame; its material's it leaves alone.
    if (h.startsWith('.')) each(x => { const o = x[h.slice(1)]; if (o) { o.visible = false; if (o.material) o.material.visible = false; } });
    if (/^m\\d$/.test(h)) each(x => { const m = x.meshes?.[+h.slice(1)]; if (m) m.visible = false; });
    for (const [k, ps] of pms) if (k === EL + '.' + h) ps.mesh.visible = false;
  }
  if (hide.includes('decals')) cast.ctx.decals = { spawn: () => null };
  if (hide.includes('fissures')) cast.ctx.fissures = { spawn: () => null };
  if (hide.includes('bursts')) cast.ctx.bursts = { spawn: () => null };
  if (hide.includes('flash')) cast.ctx.flash = { trigger: () => {} };
  if (hide.includes('lights')) cast.ctx.lights = { acquire: () => null, set: () => {}, release: () => {} };
  if (hide.includes('shake')) cast.ctx.shake = { add: () => {}, rumble: () => {} };
  let dts = [], last = performance.now();
  const tick = () => { const t = performance.now(); dts.push(t - last); last = t; s.requestAnimationFrame(tick); };
  s.requestAnimationFrame(tick);
  const stats = (name) => { const v = dts.splice(0).slice(1).sort((x, y) => x - y); const m = v.reduce((x, y) => x + y, 0) / v.length;
    return { name, mean: +m.toFixed(1), p95: +v[Math.floor(v.length * 0.95)].toFixed(1), worst: +v[v.length - 1].toFixed(1), over25: v.filter(x => x > 25).length }; };
  const out = [];
  await new Promise(q => setTimeout(q, 2000)); dts = [];
  await new Promise(q => setTimeout(q, 3000)); out.push(stats('idle'));
  const progs0 = r.info.programs.length; const pn0 = r.info.programs.map(x => x.name + '#' + x.id);
  const casts0 = a.casts, now0 = a.now;
  for (let k = 0; k < ${casts}; k++) {
    a.readyAt.clear();
    const c = w.camera.getWorldPosition(w.camera.position.clone());
    const d = w.camera.getWorldDirection(w.camera.position.clone()); d.y = 0; d.normalize();
    a.debugHold = { x: c.x + d.x * ${DIST}, y: 0, z: c.z + d.z * ${DIST}, fwd: ${FWD} };
    await new Promise(q => setTimeout(q, 300)); a.debugHold = null; dts = [];
    await new Promise(q => setTimeout(q, ${WIN})); out.push(Object.assign(stats('cast' + (k + 1)), { fired: a.casts - casts0, active: cast.abilities.active.length }));
    await new Promise(q => setTimeout(q, ${GAP})); dts = [];
  }
  restore();
  a.debugIgnorePad = false;
  // A stub or a bug that throws kills the game loop: frames still draw but
  // nothing updates, which looks like a free cast. Refuse to report that.
  if (a.casts - casts0 !== ${casts} || a.now === now0) { globalThis.__tp = 'FAILED: ' + (a.casts - casts0) + ' of ${casts} casts fired, aim clock ' + (a.now > now0 ? 'running' : 'STOPPED (game loop dead, reload)'); return; }
  const b = out.slice(1);
  out.push({ el: a.element, castMean: +(b.reduce((x, y) => x + y.mean, 0) / b.length).toFixed(1), over25: b.reduce((x, y) => x + y.over25, 0), progs: progs0 + '->' + r.info.programs.length, newProgs: r.info.programs.filter(x => !pn0.includes(x.name + '#' + x.id)).map(x => (x.cacheKey || '').slice(0, 120)), level: a.level, casts: a.casts, calls: r.info.render.calls });
  globalThis.__tp = JSON.stringify(out);
})(); 'started'`, true);
for (let i = 0; i < 60; i++) {
  await new Promise(q => setTimeout(q, 2000));
  const v = await p.evaluate('globalThis.__tp', false);
  if (v !== 'running') { console.log(`${element} hide=[${hide}]`, v); break; }
}
p.close();
