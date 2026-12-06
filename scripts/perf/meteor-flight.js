const w=FRAMEWORK_MCP_RUNTIME.world; const sys=n=>w.getSystems().find(s=>s.constructor.name===n); const c=sys('CastSystem'), a=sys('AimSystem'); if (!w.renderer.xr.isPresenting) await w.launchXR(); for (let i=0;i<30&&w.renderer.xr.getSession()?.visibilityState!=='visible';i++) await new Promise(q=>setTimeout(q,300)); await new Promise(q=>setTimeout(q,2000)); const s=w.renderer.xr.getSession();
const pool=c.abilities.pools.get('meteor'); const all=()=>[...pool.free, ...c.abilities.active.filter(x=>x.element==='meteor')];
const M = all()[0].config; const keepSteps = M.trailSteps; const keepOct0 = M.trailOctaves;
const out={};
for (const v of VARIANTS) {
  const keepOct = keepOct0; M.trailSteps = v.steps ?? keepSteps; M.trailOctaves = v.oct ?? keepOct; M.trailClear = v.clear ?? 0; for (const x of all()) { x.trailMaterial.visible = !v.noFire; x.material.visible = !v.noRock; }
  const runs=[];
  for (let k=0;k<2;k++){
    let last=performance.now(); const fl=[]; const after=[]; let on=true;
    const tick=()=>{ const t=performance.now(); const m=c.abilities.active.find(x=>x.element==='meteor'); if (m) (m.phase==='travel'?fl:after).push(t-last); last=t; if(on) s.requestAnimationFrame(tick); }; s.requestAnimationFrame(tick);
    while(a.element!=='meteor') a.nextSpell(); a.readyAt.clear();
    const p=w.camera.getWorldPosition(w.camera.position.clone()); const d=w.camera.getWorldDirection(w.camera.position.clone()); d.y=0; d.normalize();
    a.debugHold={x:p.x+d.x*10,y:0,z:p.z+d.z*10, fwd: v.fwd ?? 0}; await new Promise(q=>setTimeout(q,300)); a.debugHold=null; await new Promise(q=>setTimeout(q,4500)); on=false;
    const mean=arr=>+(arr.reduce((x,y)=>x+y,0)/Math.max(1,arr.length)).toFixed(1);
    runs.push('fly '+mean(fl)+'x'+fl.length+' after '+mean(after)+' over25 '+[...fl,...after].filter(x=>x>25).length);
  }
  out[JSON.stringify(v)] = runs;
}
M.trailSteps = keepSteps; M.trailOctaves = keepOct0; for (const x of all()) { x.trailMaterial.visible = true; x.material.visible = true; }
return JSON.stringify(out);
