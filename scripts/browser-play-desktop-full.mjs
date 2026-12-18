// Phase 16: full desktop test of play without a headset. Our own Playwright
// browser (headless, GPU on: lesson 8.38) against the running dev server.
//   command node scripts/browser-play-desktop-full.mjs
// Prints PASS / FAIL per check; pictures to devlog/Phase_16_BrowserPlay/shots/.
import { chromium } from 'playwright';

const OUT = new URL('../devlog/Phase_16_BrowserPlay/shots/', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const wait = (ms) => page.waitForTimeout(ms);
const W = 'globalThis.FRAMEWORK_MCP_RUNTIME.world';
const S = (n) => `${W}.getSystems().find(s => s.constructor.name === '${n}')`;
const ev = (js) => page.evaluate(js);
// The copy the game uses: after an edit, Vite serves the module as
// browserPlay.ts?t=..., and a plain import would get a separate, unused copy.
const moduleAt = (path) => `(await import(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('${path}')).pop() ?? '${path}'))`;
const BP = `${moduleAt('/src/browser/browserPlay.ts')}.browserPlay`;
const GS = `${moduleAt('/src/game/GameState.ts')}.GameState`;
const setGame = (field, value) => ev(`(async () => { ${S('GameSystem')}.state.setValue(${GS}, '${field}', ${JSON.stringify(value)}); })()`);
const getGame = (field) => ev(`(async () => ${S('GameSystem')}.state.getValue(${GS}, '${field}'))()`);
const cam = () => ev(`(() => { const w = ${W}; const p = new w.camera.position.constructor(); w.camera.getWorldPosition(p);
  return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +w.camera.rotation.y.toFixed(3), pitch: +w.camera.rotation.x.toFixed(3) }; })()`);
const mode = () => ev(`${S('TitleSystem')}.mode`);
const locked = () => ev('!!document.pointerLockElement');
const visible = (id) => ev(`getComputedStyle(document.getElementById('${id}')).display !== 'none'`);
/** Screen position of a panel element: `sys` is TitleSystem or GameHudSystem. */
const at = (sys, id) => ev(`(() => { const w = ${W}; const v = new w.camera.position.constructor();
  ${S(sys)}.el['${id}'].getWorldPosition(v); v.project(w.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`);
const press = async (sys, id) => { const p = await at(sys, id); await page.mouse.click(p[0], p[1], { delay: 90 }); await wait(700); };
const lock = async () => { await page.mouse.click(640, 560, { delay: 60 }); await wait(400); };
const hold = async (key, ms) => { await page.keyboard.down(key); await wait(ms); await page.keyboard.up(key); await wait(300); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spawn = (x, z) => ev(`(() => { const w = ${W}; const L = ${S('LocomotionSystem')}; L.setPlayerPosition(new w.camera.position.constructor(${x}, 0.3, ${z})); })()`);

await page.goto('https://localhost:8081/?debug=unlocked&hints=0', { waitUntil: 'load' });
await page.waitForFunction(`${S('TitleSystem')}?.built`, null, { timeout: 120000 });
await wait(1000);

// 1. The start screen: keys don't walk the view behind it.
let a = await cam(); await hold('KeyW', 1000); let b = await cam();
check('start screen: W does not walk', dist(a, b) < 0.05, `moved ${dist(a, b).toFixed(2)} m`);

// 2. Start browser play: title menu, at the spawn.
await page.click('#look-2d'); await wait(1500);
a = await cam();
check('start: title menu shows', (await mode()) === 'title' && await ev(`${S('TitleSystem')}.holder.visible`));
check('start: camera at the spawn, eye height', Math.abs(a.x) < 0.1 && Math.abs(a.z) < 0.1 && Math.abs(a.y - 1.9) < 0.1, JSON.stringify(a));
check('start: loading screen hidden', !(await visible('loading')));

// 3. How to play: the desktop list. Debug panel toggles.
await press('TitleSystem', 'how-button');
check('how to play opens', await ev(`${S('TitleSystem')}.howOpen`));
await page.screenshot({ path: OUT + 'full-01-how-to-play.png' });
await press('TitleSystem', 'how-button');
const dbg0 = await ev(`${S('PerfSystem')}.showPanel`);
await press('TitleSystem', 'debug-button');
check('debug panel button toggles', (await ev(`${S('PerfSystem')}.showPanel`)) !== dbg0);
await press('TitleSystem', 'debug-button');

// 4. Play. The click that presses Play doesn't cast.
const casts0 = await ev(`${S('AimSystem')}.casts ?? 0`);
await press('TitleSystem', 'play-button');
check('play: playing', (await mode()) === 'playing');
check('play: the Play click did not aim', !(await ev(`${S('AimSystem')}.armed`)));
check('play: hint "Click to look around" shows', await visible('browser-hint'));
await page.keyboard.press('Escape'); await wait(500);
check('Escape pauses before the first mouse capture', (await mode()) === 'paused');
if ((await mode()) === 'paused') await press('TitleSystem', 'play-button');

// 5. Lock the mouse; look; pitch stops at the limit.
await lock();
check('click locks the mouse', await locked());
check('locked: hint hidden, centre dot shown', !(await visible('browser-hint')) && await visible('browser-dot'));
check('locked: the locking click did not aim', !(await ev(`${S('AimSystem')}.armed`)));
a = await cam(); await page.mouse.move(740, 560); await page.mouse.move(840, 560); await wait(200); b = await cam();
check('mouse right turns right', b.yaw < a.yaw - 0.1, `yaw ${a.yaw} -> ${b.yaw}`);
await page.mouse.move(840, 4000); await wait(200); b = await cam();
check('looking down stops at the limit', Math.abs(b.pitch + 1.35) < 0.01, `pitch ${b.pitch}`);
await page.mouse.move(840, -6000); await wait(200); b = await cam();
check('looking up stops at the limit', Math.abs(b.pitch - 1.35) < 0.01, `pitch ${b.pitch}`);
// The view stays where it is when the menu opens (Esc below); a menu opened
// looking at the sky must still come into view (the view levels in menus).

// 6. Escape during a charge. The menu freezes both game and puzzle clocks.
const fire = `${moduleAt('/src/puzzles/firePuzzle.js')}.firePuzzle`;
await ev(`(async () => ${fire}.freeze(0))()`);
await page.mouse.down(); await wait(450);
const humming = await ev(`!!${S('GameSystem')}.audio.hum`);
await page.keyboard.press('Escape'); await wait(400);
if (await locked()) { await ev('document.exitPointerLock()'); await wait(400); } // headless may not route Esc to the lock
await page.mouse.up();
check('Esc pauses', (await mode()) === 'paused');
check('pause silences a charge', humming && !(await ev(`!!${S('GameSystem')}.audio.hum`)));
const fireLeft = () => ev(`(async () => ${fire}.left[0])()`);
const pausedFire = await fireLeft();
await wait(800);
b = await cam();
check('paused while looking up: the view levels so the menu shows', Math.abs(b.pitch) < 0.2, `pitch ${b.pitch}`);
a = await cam(); await hold('KeyW', 1000); b = await cam();
check('paused: W does not walk', dist(a, b) < 0.05, `moved ${dist(a, b).toFixed(2)} m`);
await page.keyboard.down('Space'); await wait(300);
check('paused: Space does not jump', Math.abs((await cam()).y - b.y) < 0.05);
await page.keyboard.up('Space');
check('paused: the fire does not thaw', pausedFire > 0 && (await fireLeft()) === pausedFire);
await page.screenshot({ path: OUT + 'full-02-paused.png' });
await press('TitleSystem', 'play-button');
check('Resume: playing again', (await mode()) === 'playing');
check('Resume: the fire timer runs again', (await fireLeft()) < pausedFire);
await page.keyboard.press('Escape'); await wait(500);
check('Escape pauses again before recapturing the mouse', (await mode()) === 'paused');
if ((await mode()) === 'paused') await press('TitleSystem', 'play-button');
await lock();
let relocked = await locked();
if (!relocked) { await wait(1200); await lock(); }
check('after Resume a click locks the mouse', await locked(), relocked ? 'first click' : 'needed a second click after 1 s');

// 7. Walking, jumping, walls.
await spawn(0, 0); await wait(600);
await ev(`(() => { ${S('BrowserPlaySystem')}.yaw = 0; ${S('BrowserPlaySystem')}.pitch = 0; })()`);
a = await cam(); await hold('KeyW', 1000); b = await cam();
check('W walks forward (north, -z)', b.z < a.z - 1, `z ${a.z} -> ${b.z}`);
a = await cam(); await hold('KeyD', 800); b = await cam();
check('D walks right (east, +x)', b.x > a.x + 0.8, `x ${a.x} -> ${b.x}`);
a = await cam(); await hold('ArrowDown', 800); b = await cam();
check('arrow down walks back', b.z > a.z + 0.8, `z ${a.z} -> ${b.z}`);
await wait(500);
a = await cam();
await page.keyboard.down('Space'); let top = a.y;
for (let i = 0; i < 12; i++) { await wait(50); top = Math.max(top, (await cam()).y); }
await page.keyboard.up('Space'); await wait(1200); b = await cam();
check('Space jumps from standing and lands', top > a.y + 0.3 && Math.abs(b.y - a.y) < 0.1, `y ${a.y} -> top ${top.toFixed(2)} -> ${b.y}`);
// A running jump: W held, Space pressed.
await page.keyboard.down('KeyW'); await wait(300); a = await cam();
await page.keyboard.down('Space'); top = a.y;
for (let i = 0; i < 12; i++) { await wait(50); top = Math.max(top, (await cam()).y); }
await page.keyboard.up('Space'); await page.keyboard.up('KeyW'); await wait(1200);
check('Space jumps while walking', top > a.y + 0.3, `y ${a.y} -> top ${top.toFixed(2)}`);
// East of here is wall (the east gate is at z = 0). The wall's inner face
// at z = 10 is about x = 27.1.
await spawn(20, 10); await wait(600);
await hold('KeyD', 3000); b = await cam();
check('the wall stops you', b.x < 27.5 && b.x > 25, `x ${b.x}`);
await spawn(24, 0); await wait(600);
await hold('KeyD', 2000); b = await cam();
check('the east gate is open (as in VR)', b.x > 29, `x ${b.x}`);
await spawn(0, 0); await wait(600);

// 8. Spell level: Q down, E up (unlocked).
const lv0 = await ev(`${S('AimSystem')}.ceiling`);
await page.keyboard.press('KeyQ'); await wait(200);
const lv1 = await ev(`${S('AimSystem')}.ceiling`);
await page.keyboard.press('KeyE'); await wait(200);
const lv2 = await ev(`${S('AimSystem')}.ceiling`);
check('Q lowers, E raises the level', lv1 === lv0 - 1 && lv2 === lv0, `${lv0} -> ${lv1} -> ${lv2}`);
await page.keyboard.press('KeyQ'); await wait(150);
for (let i = 0; i < 12; i++) { await page.keyboard.press('KeyQ'); await wait(60); }
const low = await ev(`${S('AimSystem')}.ceiling`);
check('Q stops at the lowest level (0, the shard)', low === 0, `level ${low}`);

// 9. Cast with the mouse: hold aims, release casts, a cooldown refuses the next.
await setGame('godMode', true);
const notReady0 = await ev(`${S('AimSystem')}.notReady`);
await page.mouse.down(); await wait(900);
check('holding the button aims', await ev(`${S('AimSystem')}.armed`));
await page.screenshot({ path: OUT + 'full-03-aiming.png' });
// Let go, then press again at once (no checks in between: they take time).
await page.mouse.up(); await wait(60); // cooldowns are short now (0.25-0.5 s, 2026-12-18): press well inside one
await page.mouse.down(); await wait(100);
const afterCast = await ev(`(() => { const a = ${S('AimSystem')}; return { armed: a.armed, cooldown: a.cooldownLeft, notReady: a.notReady }; })()`);
await page.mouse.up();
check('letting go casts (a cooldown starts)', afterCast.cooldown > 0, `cooldown ${afterCast.cooldown.toFixed(2)} s`);
check('pressing during the cooldown is refused', !afterCast.armed && afterCast.notReady > notReady0, JSON.stringify(afterCast));
await wait(400);
await page.screenshot({ path: OUT + 'full-04-cast.png' });

// 10. Hurt: health drops and the red flash shows round the camera.
await setGame('godMode', false);
// Read before and after in the same instant: imps may be hitting too.
const [hp0, hp1] = await ev(`(() => { const g = ${S('GameSystem')}; const h = g.you.health; ${S('AimSystem')}.onBackfire(10); return [h, g.you.health]; })()`);
await wait(100);
const flash = await ev(`(() => { const g = ${S('GameSystem')}; const m = g.flash.mesh; return { parentIsCamera: m.parent === ${W}.camera, visible: m.visible }; })()`).catch((e) => String(e));
check('a hit lowers health', hp1 === hp0 - 10, `${hp0} -> ${hp1}`);
check('hurt flash sits on the camera', flash.parentIsCamera === true, JSON.stringify(flash));
await page.screenshot({ path: OUT + 'full-05-hurt.png' });
// The FPS readout (debug panel) hangs off the head.
await ev(`${S('PerfSystem')}.setPanel(true)`); await wait(300);
const readout = await ev(`(() => { const w = ${W}; const o = w.scene.getObjectByName('FPS readout'); if (!o) return null;
  const p = new w.camera.position.constructor(); o.getWorldPosition(p); const c = new w.camera.position.constructor(); w.camera.getWorldPosition(c);
  return +p.distanceTo(c).toFixed(2); })()`);
await page.screenshot({ path: OUT + 'full-06-debug-readout.png' });
check('debug readout is near the camera', readout !== null && readout < 1.5, `distance ${readout} m`);
await ev(`${S('PerfSystem')}.setPanel(false)`);

// 11. Imps reach you and hurt you.
await setGame('godMode', true);
const hits0 = await getGame('hitsTaken');
let hit = false;
for (let i = 0; i < 60 && !hit; i++) { await wait(1000); hit = (await getGame('hitsTaken')) > hits0; }
check('imps walk in and hit you', hit);
await page.screenshot({ path: OUT + 'full-07-imps.png' });

// 12. The altar: freeze all braziers, clear the wave, stand at the crystal, hold F.
// Unlocked (pillar ice), the fires leave the stone empty: the ice core fills it
// (both puzzles, Deep Frost).
await setGame('freezeAll', true); await wait(500);
const emptied = await getGame('altar');
check('pillar ice: the fires leave the altar empty', emptied === 'empty', emptied);
const guideUp = await ev(`(() => {
  const guide = ${S('IceCoreSystem')}.guide, g = guide.geometry;
  const p = g.attributes.position, idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if ((p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) <=
        (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))) return false;
  }
  return guide.visible && idx.length > 0;
})()`);
check('empty altar: the guide faces up on every strip', guideUp);
await setGame('coreTake', true); await wait(300);
await spawn(0.5, 0.5); await wait(800);
check('the ice core fills the empty altar', (await getGame('altar')) === 'open', await getGame('altar'));
await setGame('altarReady', true); await wait(800);
const altar0 = await getGame('altar');
await spawn(0, 0); await wait(600);
check('altar ready', altar0 === 'ready', altar0);
check('near the crystal', await ev(`(async () => ${BP}.nearAltar)()`));
const ceil0 = await ev(`${S('AimSystem')}.ceiling`);
await ev(`${S('TitleSystem')}.pause()`); await wait(450);
await page.keyboard.down('KeyF'); await wait(1300);
check('paused: F cannot claim the ready altar', (await getGame('altar')) === 'ready');
await ev(`${S('TitleSystem')}.resume()`); await wait(300);
check('Resume: the menu did not queue a claim', !(await ev(`(async () => ${BP}.claim || ${BP}.claimTapped)()`)));
await page.keyboard.up('KeyF');
await lock();
await page.keyboard.down('KeyF'); await wait(1500); await page.keyboard.up('KeyF'); await wait(1500);
const altar1 = await getGame('altar');
check('holding F claims the altar', altar1 !== 'ready', `${altar0} -> ${altar1}, level ${ceil0} -> ${await ev(`${S('AimSystem')}.ceiling`)}`);
check('both puzzles: Deep Frost is on', await getGame('deepFrost'));
await spawn(10, 0); await wait(600);
check('away from the crystal: not near', !(await ev(`(async () => ${BP}.nearAltar)()`)));

// 12b. Puzzle 2 (the ice core): a fresh game, stand on the broken pillar,
// tap F to take the core, carry it to the altar, and it opens; dying sends a
// carried core back. (Raising the step and the climb are checked by hand and
// by tests/iceCore.test.mjs: no way to aim a cast reliably from here.)
await setGame('restart', true); await wait(800);
check('puzzle 2: the core starts on the pillar', (await getGame('core')) === 'pillar', await getGame('core'));
await setGame('coreStand', true); await wait(800);
check('puzzle 2: on the pillar top, next to the core', await ev(`(async () => ${BP}.nearCore)()`));
await page.keyboard.press('KeyF'); await wait(400);
check('puzzle 2: a tap of F takes the core', (await getGame('core')) === 'carried', await getGame('core'));
await spawn(0.5, 0.5); await wait(800);
check('puzzle 2: bringing it to the altar opens it', (await getGame('core')) === 'placed' && (await getGame('altar')) === 'open',
  `${await getGame('core')}, altar ${await getGame('altar')}`);
await setGame('restart', true); await wait(800);
// Start high enough to reach either new pillar's height. A stale hand pose
// would let a held F take the core again here as soon as the game restarts.
await ev(`(async () => {
  const stairs = ${moduleAt('/src/puzzles/stairsSpot.ts')}.STAIRS;
  if (!stairs.high) stairs.move(0);
})()`);
await setGame('coreStand', true); await wait(500);
await page.keyboard.down('KeyF'); await wait(300);
const carried = await getGame('core');
await setGame('restart', true); await wait(800);
check('puzzle 2: restarting sends the core back even with F held', carried === 'carried' && (await getGame('core')) === 'pillar', `${carried} -> ${await getGame('core')}`);
await page.keyboard.up('KeyF');

// 12c. A red level 4 shot must not give the level 2 twins its fan angle.
// Shoot skyward so the shards can be inspected before they hit anything.
await ev(`${S('BrowserPlaySystem')}.pitch = 1`);
const overcharge = async (level) => {
  await ev(`${S('AimSystem')}.setLevel(${level})`);
  await page.mouse.down();
  await page.waitForFunction(`${S('AimSystem')}.overcharge === 1`, null, { timeout: 6000 });
  await page.mouse.up();
  await page.waitForFunction(`!${S('AimSystem')}.armed`, null, { timeout: 2000 });
  return ev(`${S('ShardSystem')}.shards.filter(p => p.alive).map(p => ({ x: p.dir.x, z: p.dir.z, damage: p.damage }))`);
};
const beforeFan = await overcharge(2);
const fan = await overcharge(4);
const twins = await overcharge(2);
check('overcharge: level 4 fans out', fan.length === 5 && dist(fan[0], fan[4]) > 0.1);
check('overcharge: level 2 stays parallel after level 4', beforeFan.length === 2 && twins.length === 2 &&
  twins.every((p, i) => dist(p, beforeFan[i]) < 1e-5) && dist(twins[0], twins[1]) < 1e-5);
const twinDamage = await ev(`(async () => ${moduleAt('/src/config/levels.js')}.levelValue('ice', 2, 'shard').damage * ${moduleAt('/src/aim/chargeTiers.js')}.CHARGE.overPower)()`);
check('overcharge: the twins still deal boosted damage', twins.length === 2 && twins.every(p => p.damage === twinDamage));
await ev(`${S('BrowserPlaySystem')}.pitch = 0`);

// 13. Game over: mouse let go, panel, Play again, Title screen.
await spawn(0, 0); await wait(300);
await setGame('godMode', false);
await ev(`${S('GameSystem')}.you.health = 0`); await wait(2000);
check('game over: mouse let go', !(await locked()));
check('game over: panel shows', await ev(`${S('GameHudSystem')}.overHolder.visible`));
check('game over: no hint, no dot', !(await visible('browser-hint')) && !(await visible('browser-dot')));
a = await cam(); await hold('KeyW', 800); b = await cam();
check('game over: W does not walk', dist(a, b) < 0.05, `moved ${dist(a, b).toFixed(2)} m`);
await press('GameHudSystem', 'restart-button'); await wait(600);
check('Play again: playing, full health', (await mode()) === 'playing' && (await ev(`${S('GameSystem')}.you.health`)) === 100 && !(await getGame('over')));
await ev(`${S('GameSystem')}.you.health = 0`); await wait(2000);
await press('GameHudSystem', 'title-button'); await wait(600);
check('Title screen from game over', (await mode()) === 'title' && await ev(`${S('TitleSystem')}.holder.visible`));

// 14. Leave game, start again: back at the spawn, facing north.
await press('TitleSystem', 'exit-button'); await wait(800);
check('Leave game: start screen back', await visible('loading') && !(await ev(`(async () => ${BP}.active)()`)));
check('Leave game: menu hidden', !(await ev(`${S('TitleSystem')}.holder.visible`)));
await page.click('#look-2d'); await wait(1500);
a = await cam();
check('start again: title, spawn, facing north', (await mode()) === 'title' && Math.abs(a.x) < 0.1 && Math.abs(a.z) < 0.1 && Math.abs(a.yaw) < 0.01, JSON.stringify(a));

// 15. Enter VR from browser play (the dev server's emulator), then leave VR.
await press('TitleSystem', 'play-button'); await lock();
const xr = await ev(`(async () => { try { await ${W}.launchXR(); return 'ok'; } catch (e) { return String(e); } })()`);
await wait(2500);
if (xr === 'ok' && (await ev(`${W}.visibilityState.peek()`)) !== 'non-immersive') {
  check('entering VR ends browser play', !(await ev(`(async () => ${BP}.active)()`)));
  check('entering VR lets the mouse go', !(await locked()));
  await ev(`${W}.exitXR()`); await wait(2000);
  check('leaving VR: start screen back', await visible('loading'));
  await page.click('#look-2d'); await wait(1500);
  check('browser play again after VR', (await ev(`(async () => ${BP}.active)()`)) && (await mode()) !== undefined);
} else console.log(`SKIP  entering VR (not available here: ${xr})`);

// 16. A smaller window: the HUD and menu still fit.
await page.setViewportSize({ width: 900, height: 600 }); await wait(800);
await page.screenshot({ path: OUT + 'full-08-small-window.png' });
check('small window: camera aspect follows', Math.abs((await ev(`${W}.camera.aspect`)) - 1.5) < 0.01);

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
