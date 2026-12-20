// Phase 17: the coach against the real game (real enemies, menus and the
// emulated headset), in our own Playwright browser and the running dev server.
//   command node scripts/coach-live.mjs [scenario ...]     default: all
import { chromium } from 'playwright';
const only = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
let failed = 0, page, errors;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, extra); };
const W = 'globalThis.FRAMEWORK_MCP_RUNTIME.world';
const S = (n) => `${W}.getSystems().find(s => s.constructor.name === '${n}')`;
// The module copy the page really loaded (lesson 8.40).
const M = (f) => `(await import(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('${f}')).pop()))`;
const ev = (js) => page.evaluate(js);
const run = (body) => ev(`(async () => { ${body} })()`);
const wait = (ms) => page.waitForTimeout(ms);
const st = () => ev(`(() => { const c = ${S('CoachSystem')}, g = ${S('GameSystem')}; return { id: c.coach.card?.id ?? null, hold: g.holdWaves, wave: g.waves.wave, brk: g.waves.onBreak, mode: ${S('TitleSystem')}.mode, seen: [...c.coach.seen] }; })()`);
const until = async (f, ms = 8000) => { const t = Date.now(); let c; do { c = await st(); if (f(c)) return c; await wait(50); } while (Date.now() - t < ms); return c; };
/** Every card shown during `ms`. */
const watch = async (ms) => { const t = Date.now(), ids = []; while (Date.now() - t < ms) { const { id } = await st(); if (id && ids.at(-1) !== id) ids.push(id); await wait(50); } return ids; };
const BASICS = 'walk,aim,cast,fight';
async function open({ seen = '', startWave = 0, startLevel = 0, vr = false, phone = false } = {}) {
  const ctx = await browser.newContext(phone ? { ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { ignoreHTTPSErrors: true, viewport: { width: 1280, height: 720 } });
  page = await ctx.newPage(); errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  if (startWave) await page.route('**/src/game/gameSettings.js*', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, body: (await res.text()).replace(/startWave: \d+/, `startWave: ${startWave}`).replace(/startLevel: \d+/, `startLevel: ${startLevel || 1}`) });
  });
  if (seen) await page.addInitScript((s) => { if (!localStorage.getItem('arena.hintsSeen')) localStorage.setItem('arena.hintsSeen', s); }, seen);
  await page.goto('https://localhost:8081/', { waitUntil: 'load' });
  await page.waitForSelector('#loading.ready', { timeout: 120000 });
  await wait(1000);
  if (phone) await page.tap('#look-2d'); else await page.click(vr ? '#enter-vr' : '#look-2d');
  await wait(vr ? 3000 : 1300);
  await run(`${S('TitleSystem')}.play()`);
  await wait(300);
}
const close = async (name) => { check(`${name}: no page errors`, errors.length === 0, errors.slice(0, 3).join(' | ')); await page.context().close(); };
const god = () => run(`const { GameState } = ${M('/src/game/GameState.ts')}; ${S('GameSystem')}.state.setValue(GameState, 'godMode', true);`);
/** Put one enemy `d` m in front of you. */
const enemy = (kind, d) => run(`const { impField } = ${M('/src/imps/impField.js')}, { KIND } = ${M('/src/enemies/enemyKinds.js')};
  const p = impField.pool, c = ${W}.camera, h = c.position.clone(), v = c.position.clone(); c.getWorldPosition(h); c.getWorldDirection(v); const l = Math.hypot(v.x, v.z);
  p.clear(); const i = p.spawn(h.x + v.x / l * ${d}, h.z + v.z / l * ${d}, 0, 99999, 0, KIND['${kind}']); p.atkCd[i] = 0.5; p.leapCd[i] = 0.5;`);

const scenarios = {
  async startWave5() {
    await open({ startWave: 5, startLevel: 5 });
    const c = await until((x) => x.id, 4000);
    check('startWave 5: the first card is Move', c.id === 'walk', JSON.stringify(c));
    await run(`const c = ${S('CoachSystem')}.coach; for (const i of ['walk','aim','cast']) c.seen.add(i); c.clear();`);
    const d = await until((x) => x.wave === 5 && !x.brk, 9000);
    check('startWave 5: wave 5 starts after the lesson', d.wave === 5 && !d.brk, JSON.stringify(d));
    await close('startWave 5');
  },
  async stuck() {
    await open();
    const t = Date.now(), c = await until((x) => x.wave === 1, 80000);
    check('doing nothing: the wave still starts', c.wave === 1, `${((Date.now() - t) / 1000).toFixed(0)} s`);
    await close('doing nothing');
  },
  async lessonOrder() {
    await open();
    await until((x) => x.id === 'walk');
    // A press while cooling down, during the lesson: its tip must not cut in.
    await run(`${S('AimSystem')}.notReady++; ${S('AimSystem')}.rejects += 2;`);
    await run(`${S('CoachSystem')}.facts.walked += 5`);
    const ids = await watch(3500);
    check('no tip cuts into the lesson', !ids.includes('cooldown') && !ids.includes('range'), ids.join(' > '));
    const txt = await run(`return [${S('GameHudSystem')}?.el?.['left-text']?.properties?.value?.text ?? null, ${S('GameSystem')}.waves.breakLeft]`);
    check('no frozen countdown on the wrist while the wave waits', txt[0] === '', JSON.stringify(txt));
    await close('lesson order');
  },
  async fight() {
    await open({ seen: BASICS + ',fires' });
    await god();
    await until((x) => x.wave === 1);
    const got = {};
    for (const [kind, d, ids] of [['bruiser', 1.6, ['bruiser']], ['stalker', 5, ['stalker']], ['boss', 2, ['bossSlam']], ['boss', 9, ['bossCharge']], ['boss', 4.2, ['bossBolts']]]) {
      await enemy(kind, d);
      const t = Date.now();
      while (Date.now() - t < 25000 && !ids.every((i) => got[i])) { const c = await st(); if (c.id) got[c.id] = 1; await wait(40); }
      if (!ids.every((i) => got[i])) console.log('     ', JSON.stringify(await run(`const p = ${M('/src/imps/impField.js')}.impField.pool; const o = []; for (let i = 0; i < p.max; i++) if (p.alive[i]) o.push([p.kind[i], +p.x[i].toFixed(1), +p.z[i].toFixed(1), p.atk[i], +p.atkCd[i].toFixed(1), p.atkTurn[i], +p.freeze[i].toFixed(1), +p.dying[i].toFixed(1)]); return { o, card: ${S('CoachSystem')}.coach.card?.id, seen: [...${S('CoachSystem')}.coach.seen], attacks: p.bossAttacks };`)));
      for (const i of ids) check(`${kind} attacks: hint "${i}" shows`, !!got[i]);
    }
    await run(`const { GameState } = ${M('/src/game/GameState.ts')}; ${S('GameSystem')}.state.setValue(GameState, 'godMode', false); ${S('GameSystem')}.you.health = 12; const { impField } = ${M('/src/imps/impField.js')}; impField.pool.clear();`);
    const l = await until((x) => x.id === 'lowHealth', 9000);
    check('low health hint shows', l.id === 'lowHealth' || l.seen.includes('lowHealth'), JSON.stringify(l));
    await close('fight');
  },
  async puzzle() {
    await open({ seen: BASICS });
    await god();
    const fp = M('/src/puzzles/firePuzzle.js');
    await until((x) => x.wave === 1 && !x.brk);
    const step = async (name, body, id) => { await run(body); const c = await until((x) => x.id === id, 12000); check(`${name}: "${id}" shows`, c.id === id, JSON.stringify(c)); };
    await step('one fire frozen', `${fp}.firePuzzle.freeze(0)`, 'firstFire');
    await step('all four frozen', `const f = ${fp}.firePuzzle; for (let i = 0; i < 4; i++) f.freeze(i)`, 'altarOpen');
    await step('wave cleared', `const { impField } = ${M('/src/imps/impField.js')}; ${S('GameSystem')}.waves.queue.length = 0; impField.pool.clear();`, 'claim');
    await step('claimed', `${fp}.firePuzzle.claim(); ${S('AimSystem')}.earn('ice');`, 'charge');
    // Level 5: the fires leave the altar empty; the core; carrying it; lost again.
    await run(`const a = ${S('AimSystem')}; while (a.earnedOf('ice') < 5) a.earn('ice'); for (const i of ['charge','cooldown','fires','pillars']) ${S('CoachSystem')}.coach.seen.add(i); ${S('CoachSystem')}.coach.clear();`);
    await until((x) => x.wave === 2 && !x.brk, 12000);
    await wait(300);
    await step('level 5, all four frozen', `const f = ${fp}.firePuzzle; for (let i = 0; i < 4; i++) f.freeze(i)`, 'core');
    const ic = M('/src/puzzles/iceCore.js');
    await run(`const L = ${S('LocomotionSystem')}; L.setPlayerPosition(new (${W}.camera.position.constructor)(12, 0.3, 12));`); await wait(500);
    await step('core taken', `${ic}.iceCore.take()`, 'carry');
    await run(`${ic}.iceCore.backToPillar()`);
    const c = await until((x) => x.id !== 'carry', 1500);
    check('core lost: "You have the ice core" goes away', c.id !== 'carry', JSON.stringify(c.id));
    await close('puzzle');
  },
  async menus() {
    await open({ seen: BASICS + ',fires,altarOpen' });
    await god();
    await until((x) => x.wave === 1 && !x.brk);
    await run(`const f = ${M('/src/puzzles/firePuzzle.js')}.firePuzzle; for (let i = 0; i < 4; i++) f.freeze(i); ${S('GameSystem')}.waves.queue.length = 0; ${M('/src/imps/impField.js')}.impField.pool.clear();`);
    await until((x) => x.id === 'claim');
    await run(`${S('TitleSystem')}.pause()`); await wait(400);
    check('paused: the card hides', !(await ev(`${S('CoachSystem')}.card.visible`)));
    const t0 = await ev(`${S('CoachSystem')}.coach.t`); await wait(600);
    check('paused: its time stops', (await ev(`${S('CoachSystem')}.coach.t`)) === t0);
    await run(`${S('TitleSystem')}.resume()`); await wait(400);
    check('resumed: the same card', (await st()).id === 'claim');
    await run(`${S('TitleSystem')}.pause()`); await wait(300); await run(`${S('TitleSystem')}.play()`); await wait(500);
    check('Restart: the old game\'s card is gone', (await st()).id !== 'claim', (await st()).id ?? '');
    // Off and on again: old events must not bring tips.
    await run(`const a = ${S('AimSystem')}; a.notReady += 3; a.rejects += 3; a.backfires += 1; ${M('/src/imps/impField.js')}.impField.pool.freezes += 2;`);
    await wait(300);
    await run(`const c = ${S('CoachSystem')}; c.setOn(false); c.setOn(true); for (const i of ['walk','aim','cast','fight','fires']) c.coach.seen.add(i);`);
    const ids = await watch(2500);
    check('Hints on again: no tips about old events', !ids.some((i) => ['cooldown', 'range', 'backfire', 'shatter'].includes(i)), ids.join(' > '));
    // Die with hints up, then play again.
    await run(`const { GameState } = ${M('/src/game/GameState.ts')}; const g = ${S('GameSystem')}; g.state.setValue(GameState, 'godMode', false); g.you.health = 0;`);
    await wait(500);
    check('game over: no card', !(await ev(`${S('CoachSystem')}.card.visible`)));
    await run(`${S('TitleSystem')}.play()`);
    const c = await until((x) => x.wave === 1, 9000);
    check('play again: waves run', c.wave === 1, JSON.stringify(c));
    await close('menus');
  },
  async input() {
    // Real mouse: freezing with pillar ice, and a backfire.
    await open({ seen: BASICS + ',fires,charge' });
    await god();
    await page.mouse.click(640, 560, { delay: 60 }); await wait(400);
    await run(`const a = ${S('AimSystem')}; while (a.earnedOf('ice') < 5) a.earn('ice'); a.setLevel(5);`);
    await until((x) => x.wave === 1 && !x.brk);
    await run(`${S('BrowserPlaySystem')}.pitch = -0.25`);
    await enemy('bruiser', 5);
    await page.mouse.down();
    for (let t = 0; t < 8000; t += 40) { if (await ev(`(() => { const a = ${S('AimSystem')}; return a.chargeOpen > 0 && a.chargeTier === a.chargeOpen - 1; })()`)) break; await wait(40); }
    await page.mouse.up();
    const ids = await watch(12000);
    check('real cast: freezing tip', ids.includes('shatter'), ids.join(' > '));
    await page.mouse.down();
    const b = await until((x) => x.id === 'backfire', 15000); await page.mouse.up();
    check('holding too long: tip', b.id === 'backfire', JSON.stringify(b));
    await close('input');
  },
  async vr() {
    await open({ vr: true });
    await until((x) => x.id === 'walk', 4000);
    // Stand still with the small head movement everyone has (1 cm, 1 Hz and up).
await run(`const d = globalThis.IWER_DEVICE; let n = 0; globalThis.__sway = setInterval(() => { n++; d.remote.dispatch('set_transform', { device: 'headset', position: { x: 0.01 * Math.sin(n * 0.7), y: 1.6, z: 0.01 * Math.cos(n * 0.9) } }); }, 11);`);
    await wait(9000);
    const c = await st();
    check('VR: swaying on the spot does not finish Move', c.id === 'walk' && !c.seen.includes('walk'), JSON.stringify(c) + ' walked ' + await ev(`${S('CoachSystem')}.facts.walked.toFixed(2)`));
    await run('clearInterval(globalThis.__sway)');
    // The real stick.
    await run(`const p = globalThis.IWER_DEVICE.controllers.left; p.updateAxes('thumbstick', 0, -1);`); await wait(900);
    await run(`const p = globalThis.IWER_DEVICE.controllers.left; p.updateAxes('thumbstick', 0, 0);`);
    const a = await until((x) => x.id === 'aim', 5000);
    check('VR: the stick finishes Move', a.id === 'aim', JSON.stringify(a));
    await run(`globalThis.IWER_DEVICE.controllers.right.updateButtonValue('trigger', 1);`);
    const b = await until((x) => x.id === 'cast', 5000); check('VR: the trigger finishes Aim', b.id === 'cast');
    await wait(900);
    await run(`await globalThis.IWER_DEVICE.remote.dispatch('set_transform', { device: 'controller-right', orientation: { x: -0.25, y: 0, z: 0, w: 0.968 } });`); await wait(400);
    await run(`globalThis.IWER_DEVICE.controllers.right.updateButtonValue('trigger', 0);`);
    const d = await until((x) => x.wave === 1, 12000); check('VR: letting go casts and the wave starts', d.wave === 1, JSON.stringify(d));
    // Turn round: the card follows. And what it costs.
    const yaw0 = await ev(`(() => { const v = ${W}.camera.position.clone(); ${W}.camera.getWorldDirection(v); return v.z; })()`);
    await run(`await globalThis.IWER_DEVICE.remote.dispatch('set_transform', { device: 'headset', orientation: { x: 0, y: 1, z: 0, w: 0 } });`); await wait(300);
    check('VR: the test really turned the head', Math.sign(await ev(`(() => { const v = ${W}.camera.position.clone(); ${W}.camera.getWorldDirection(v); return v.z; })()`)) !== Math.sign(yaw0)); await until((x) => x.id, 6000); await wait(1500);
    const at = await ev(`(() => { const s = ${S('CoachSystem')}, w = ${W}, V = w.camera.position.constructor, h = new V(), g = new V(), p = s.card.position.clone(); w.camera.getWorldPosition(h); w.camera.getWorldDirection(g); p.sub(h).normalize(); return +p.dot(g).toFixed(2); })()`);
    check('VR: after turning round the card is in front again', at > 0.85, String(at));
    const us = await ev(`(() => { const s = ${S('CoachSystem')}, t = performance.now(); for (let i = 0; i < 3000; i++) s.update(0); return ((performance.now() - t) / 3).toFixed(1); })()`);
    console.log('     CoachSystem.update:', us, 'us a frame (this Mac)');
    await close('VR');
  },
  async phone() {
    // The whole lesson with real touches.
    await open({ phone: true });
    await until((x) => x.id === 'walk');
    const cdp = await page.context().newCDPSession(page);
    const t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    await t('touchStart', [{ x: 150, y: 280 }]); for (let i = 1; i <= 10; i++) { await t('touchMove', [{ x: 150, y: 280 - i * 6 }]); await wait(30); }
    await wait(900); await t('touchEnd', []);
    const a = await until((x) => x.id === 'aim', 5000); check('phone: the thumb stick finishes Move', a.id === 'aim', JSON.stringify(a));
    await t('touchStart', [{ x: 768, y: 310 }]);
    const b = await until((x) => x.id === 'cast', 5000); check('phone: holding Cast finishes Aim', b.id === 'cast', JSON.stringify(b));
    await wait(900); await t('touchEnd', []);
    const c = await until((x) => x.wave === 1, 12000); check('phone: letting go starts the wave', c.wave === 1, JSON.stringify(c));
    await close('phone');
  },
  async bot() {
    // Plays real waves with the real mouse until wave 4 (so through the boss), four minutes at most.
    await open();
    await god();
    await page.mouse.click(640, 560, { delay: 60 }); await wait(400);
    const log = []; let last = null, longest = 0, up = 0, same = Date.now();
    const t0 = Date.now();
    await page.keyboard.down('KeyW');
    let c = await st();
    while (Date.now() - t0 < 240000 && c.wave < 4) {
      await run(`const p = ${M('/src/imps/impField.js')}.impField.pool, b = ${S('BrowserPlaySystem')}, h = ${W}.camera.position.clone(); ${W}.camera.getWorldPosition(h);
        let best = -1, bd = 1e9; for (let i = 0; i < p.max; i++) { if (!p.alive[i] || p.dying[i] > 0) continue; const d = Math.hypot(p.x[i] - h.x, p.z[i] - h.z); if (d < bd) { bd = d; best = i; } }
        if (best >= 0) { b.yaw = Math.atan2(h.x - p.x[best], h.z - p.z[best]); b.pitch = -Math.atan2(h.y - 0.6, Math.max(bd, 1)); }`);
      await page.mouse.down(); await wait(220); await page.mouse.up(); await wait(120);
      c = await st();
      if (c.id !== last) { last = c.id; same = Date.now(); if (c.id) log.push(`${c.id}@w${c.wave}`); }
      if (c.id) longest = Math.max(longest, Date.now() - same);
    }
    await page.keyboard.up('KeyW');
    check('bot: got through the boss wave', c.wave >= 4, `wave ${c.wave} after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    check('bot: no card overstays', longest < 21500, `${(longest / 1000).toFixed(1)} s`);
    const twice = c.seen.filter((x, i) => c.seen.indexOf(x) !== i);
    check('bot: pressing while cooling down brings its tip', c.seen.includes('cooldown'));
    check('bot: seen list is clean', !twice.length);
    console.log('     cards:', log.join(' > '));
    await page.reload(); await page.waitForSelector('#loading.ready', { timeout: 120000 });
    check('reload: seen cards are remembered', (await st()).seen.length === c.seen.length, `${(await st()).seen.length} of ${c.seen.length}`);
    await close('bot');
  },
};
for (const [n, f] of Object.entries(scenarios)) {
  if (only.length && !only.includes(n)) continue;
  console.log(`== ${n}`);
  try { await f(); } catch (e) { check(`${n} ran`, false, e.message.slice(0, 300)); }
}
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
