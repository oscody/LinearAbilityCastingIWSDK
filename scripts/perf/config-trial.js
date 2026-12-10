// Live settings trials on the Quest. Run with scripts/perf/qrun.mjs, prefix:
//   const EL='glacier', LEVEL=10, DIST=10, WIN=4500, GAP=2500, CASTS=2, VARIANTS=[{}, {mistRate: 60}];
// Each variant's keys are written into the spell's settings block (what its top
// level reads; set LEVEL to the top level), casts fired by script, frame times recorded.
const w = FRAMEWORK_MCP_RUNTIME.world; const sys = n => w.getSystems().find(s => s.constructor.name === n);
const c = sys('CastSystem'), a = sys('AimSystem');
if (!w.renderer.xr.isPresenting) await w.launchXR();
for (let i = 0; i < 30 && w.renderer.xr.getSession()?.visibilityState !== 'visible'; i++) await new Promise(q => setTimeout(q, 300));
await new Promise(q => setTimeout(q, 1500));
const s = w.renderer.xr.getSession();
a.debugIgnorePad = true;
for (let i = 0; i < 10 && a.element !== EL; i++) a.nextSpell();
const pool = c.abilities.pools.get(EL);
// The live settings block (what the top level reads). Not `inst.config`: after
// a cast at a lower level that is a stale per-level copy, and edits to it do
// nothing (Phase 9 L-G: a whole round of trials changed nothing because of it).
const inst = [...pool.free, ...c.abilities.active.filter(x => x.element === EL)][0];
const keepLevel = inst.level; inst.level = null; inst.refreshConfig();
const M = inst.config; inst.level = keepLevel; inst.refreshConfig();
if (typeof LEVEL === 'number') a.setLevel(LEVEL);
const out = {};
for (const v of VARIANTS) {
  const keep = {}; for (const k in v) { keep[k] = M[k]; M[k] = v[k]; }
  const runs = [];
  for (let k = 0; k < CASTS; k++) {
    let last = performance.now(); const dts = []; let on = true;
    const tick = () => { const t = performance.now(); dts.push(t - last); last = t; if (on) s.requestAnimationFrame(tick); }; s.requestAnimationFrame(tick);
    a.readyAt.clear();
    const p = w.camera.getWorldPosition(w.camera.position.clone()); const d = w.camera.getWorldDirection(w.camera.position.clone()); d.y = 0; d.normalize();
    a.debugHold = { x: p.x + d.x * DIST, y: 0, z: p.z + d.z * DIST };
    await new Promise(q => setTimeout(q, 300)); a.debugHold = null; dts.length = 0;
    await new Promise(q => setTimeout(q, WIN)); on = false;
    const m = dts.reduce((x, y) => x + y, 0) / Math.max(1, dts.length);
    runs.push(+m.toFixed(1) + '/' + dts.filter(x => x > 25).length);
    await new Promise(q => setTimeout(q, GAP));
  }
  for (const k in keep) M[k] = keep[k];
  out[JSON.stringify(v)] = runs;
}
a.debugIgnorePad = false;
out.level = a.level;
return JSON.stringify(out);
