// Phase 16: check play without a headset, in a test browser of our own
// (Playwright) against the running dev server (npm run dev).
//   command node scripts/browser-play-check.mjs          desktop: mouse and keys
//   command node scripts/browser-play-check.mjs phone    phone: touch controls
// Pictures go to devlog/Phase_16_BrowserPlay/shots/. Headless with the GPU on
// (lesson 8.38: without it the page drew 2.5 fps and held clicks were lost).
import { chromium } from 'playwright';
const OUT = new URL('../devlog/Phase_16_BrowserPlay/shots/', import.meta.url).pathname;
const mobile = process.argv[2] === 'phone';
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(mobile
  ? { ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
  : { ignoreHTTPSErrors: true, viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`.slice(0, 200)); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
await page.goto('https://localhost:8081/?debug=unlocked&hints=0', { waitUntil: 'load' });
await page.waitForSelector('#loading.ready', { timeout: 120000 });
await page.waitForTimeout(1500);
const W = 'globalThis.FRAMEWORK_MCP_RUNTIME?.world';
const sys = (n) => `${W}.getSystems().find(s => s.constructor.name === '${n}')`;
const state = () => page.evaluate(`(async () => { const w = ${W}; const t = ${sys('TitleSystem')}; const g = ${sys('GameSystem')};
  const p = new w.camera.position.constructor(); w.camera.getWorldPosition(p);
  return { mode: t?.mode, cam: [p.x, p.y, p.z].map(v => +v.toFixed(2)),
    rotY: +w.camera.rotation.y.toFixed(2), bp: { ...(await import('/src/browser/browserPlay.ts')).browserPlay, leave: undefined } }; })()`).catch((e) => String(e));
await page.screenshot({ path: OUT + `${mobile ? 'phone' : 'desk'}-0-start.png` });
if (mobile) await page.tap('#look-2d'); else await page.click('#look-2d');
await page.waitForTimeout(1500);
await page.screenshot({ path: OUT + `${mobile ? 'phone' : 'desk'}-1-title.png` });
console.log('after start', JSON.stringify(await state()));
// Press Play on the 3D panel: find its screen position.
const playAt = await page.evaluate(`(() => { const w = ${W}; const t = ${sys('TitleSystem')};
  const el = t.el['play-button']; const v = new w.camera.position.constructor();
  el.getWorldPosition ? el.getWorldPosition(v) : null; v.project(w.camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; })()`).catch((e) => String(e));
console.log('play at', JSON.stringify(playAt));
if (typeof playAt === 'object') { if (mobile) await page.touchscreen.tap(playAt.x, playAt.y); else await page.mouse.click(playAt.x, playAt.y); }
await page.waitForTimeout(1500);
console.log('after play', JSON.stringify(await state()));
await page.screenshot({ path: OUT + `${mobile ? 'phone' : 'desk'}-2-playing.png` });
// The copy the game uses: after an edit, Vite serves the module as
// browserPlay.ts?t=..., and a plain import would get a separate, unused copy.
const BP = `(await import(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/src/browser/browserPlay.ts')).pop() ?? '/src/browser/browserPlay.ts')).browserPlay`;
if (!mobile) {
  await page.mouse.click(640, 500);
  await page.waitForTimeout(400);
  console.log('locked', await page.evaluate('document.pointerLockElement === document.querySelector("canvas")'));
  await page.mouse.move(700, 500); await page.mouse.move(760, 520);
  await page.waitForTimeout(300);
  console.log('after mouse look', JSON.stringify(await state()));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
  await page.waitForTimeout(300);
  console.log('after W', JSON.stringify(await state()));
  // Hold the left button to aim, let go to cast.
  await page.mouse.down(); await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + 'desk-3-aiming.png' });
  console.log('aim armed', await page.evaluate(`${W}.getSystems().find(s => s.constructor.name === 'AimSystem').armed`));
  await page.mouse.up(); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + 'desk-4-cast.png' });
  await page.keyboard.press('KeyE'); await page.waitForTimeout(200);
  console.log('level after E', await page.evaluate(`${W}.getSystems().find(s => s.constructor.name === 'AimSystem').ceiling`));
} else {
  const tp = async (sel) => { const b = await page.locator(sel).boundingBox(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
  console.log('cast btn', JSON.stringify(await tp('#touch-ui .cast')), 'ui on', await page.evaluate('document.getElementById("touch-ui").className'));
  // Joystick: touch the left side and drag up (CDP touch events).
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [{ x: 150, y: 300, id: 1 }]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: 150, y: 300 - i * 10, id: 1 }]); await page.waitForTimeout(30); }
  await page.waitForTimeout(1000);
  await page.screenshot({ path: OUT + 'phone-3-walking.png' });
  await touch('touchEnd', []);
  console.log('after stick', JSON.stringify(await state()));
  // Look: swipe on the right.
  await touch('touchStart', [{ x: 600, y: 200, id: 2 }]);
  for (let i = 1; i <= 5; i++) { await touch('touchMove', [{ x: 600 - i * 20, y: 200, id: 2 }]); await page.waitForTimeout(20); }
  await touch('touchEnd', []);
  console.log('after swipe', JSON.stringify(await state()));
  const c = await tp('#touch-ui .cast');
  await touch('touchStart', [{ x: c[0], y: c[1], id: 3 }]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + 'phone-4-aiming.png' });
  await touch('touchEnd', []);
  await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + 'phone-5-cast.png' });
}
console.log(logs.slice(0, 15).join('\n'));
await browser.close();
