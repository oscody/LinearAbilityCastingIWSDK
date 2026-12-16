// Phase 17: the coach in a first game, in a test browser of our own (Playwright)
// against the running dev server (npm run dev).
//   command node scripts/coach-check.mjs          desktop
//   command node scripts/coach-check.mjs phone    phone layout
//   command node scripts/coach-check.mjs vr       the emulated headset (card place and follow)
// Pictures go to devlog/Phase_17_Guides/shots/.
import { chromium } from 'playwright';
const OUT = new URL('../devlog/Phase_17_Guides/shots/', import.meta.url).pathname;
const mobile = process.argv[2] === 'phone', vr = process.argv[2] === 'vr', pre = mobile ? 'phone' : vr ? 'vr' : 'desk';
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(mobile
  ? { ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
  : { ignoreHTTPSErrors: true, viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, extra); };
const W = 'globalThis.FRAMEWORK_MCP_RUNTIME?.world';
const sys = (n) => `${W}.getSystems().find(s => s.constructor.name === '${n}')`;
const coach = () => page.evaluate(`(() => { const c = ${sys('CoachSystem')}, g = ${sys('GameSystem')}; return { id: c.coach.card?.id ?? null, hold: g.holdWaves, wave: g.waves.wave, shown: c.card.visible, seen: [...c.coach.seen] }; })()`);
const until = async (f, ms = 8000) => { const t = Date.now(); let c; do { c = await coach(); if (f(c)) return c; await page.waitForTimeout(80); } while (Date.now() - t < ms); return c; };
const shot = (n) => page.screenshot({ path: OUT + `${pre}-${n}.png` });
const press = async (id) => {
  const at = await page.evaluate(`(() => { const w = ${W}, el = ${sys('TitleSystem')}.el['${id}'], v = new w.camera.position.constructor(); el.getWorldPosition(v); v.project(w.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; })()`);
  if (mobile) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(900);
};
await page.goto('https://localhost:8081/', { waitUntil: 'load' });
await page.waitForSelector('#loading.ready', { timeout: 120000 });
await page.waitForTimeout(1500);
if (vr) {
  await page.click('#enter-vr');
  await page.waitForTimeout(3000);
  await page.evaluate(`${sys('TitleSystem')}.toggleHow()`); await page.waitForTimeout(800); await shot('0-how-to-play');
  await page.evaluate(`${sys('TitleSystem')}.toggleHow(); ${sys('TitleSystem')}.play()`);
  const c = await until((x) => x.id === 'walk' && x.shown);
  await page.waitForTimeout(800); await shot('1-walk');
  const at = await page.evaluate(`(() => { const s = ${sys('CoachSystem')}, w = ${W}, V = w.camera.position.constructor, h = new V(), d = new V(), p = s.card.position.clone();
    w.camera.getWorldPosition(h); w.camera.getWorldDirection(d); const n = new V(0, 0, 1).applyQuaternion(s.card.quaternion); p.sub(h);
    return { xr: w.renderer.xr.isPresenting, ahead: +p.clone().normalize().dot(d).toFixed(3), dist: +p.length().toFixed(2), up: +p.y.toFixed(2), facesYou: +n.dot(p.clone().normalize().negate()).toFixed(3) }; })()`);
  check('walk card in VR, ahead of you and facing you', c.id === 'walk' && at.xr && at.ahead > 0.9 && at.facesYou > 0.99, JSON.stringify(at));
  await page.evaluate(`(() => { const s = ${sys('CoachSystem')}; s.draw(); })()`);
  check('no page errors', logs.length === 0, logs.slice(0, 5).join(' | '));
  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'ALL OK');
  process.exit(failed ? 1 : 0);
}
if (mobile) await page.tap('#look-2d'); else await page.click('#look-2d');
await page.waitForTimeout(1500);
await press('how-button');
await shot('0-how-to-play');
await press('how-button');
await press('hints-button');
check('Hints button turns the coach off', !(await page.evaluate(`${sys('CoachSystem')}.on`)));
await press('hints-button');
check('and on again', await page.evaluate(`${sys('CoachSystem')}.on`));
await shot('1-title');
await press('play-button');
let c = await until((x) => x.id === 'walk' && x.shown);
await page.waitForTimeout(500);
check('walk card', c.id === 'walk', JSON.stringify(c));
await shot('2-walk');
await page.waitForTimeout(4000);
c = await coach();
check('the first wave waits', c.hold && c.wave === 0);
if (!mobile) {
  await page.mouse.click(640, 500); // lock the mouse
  await page.keyboard.down('KeyW'); await page.waitForTimeout(900); await page.keyboard.up('KeyW');
  c = await until((x) => x.id === 'aim'); check('aim card after walking', c.id === 'aim', JSON.stringify(c));
  await page.waitForTimeout(900); await shot('3-aim');
  await page.mouse.down();
  c = await until((x) => x.id === 'cast'); check('cast card while aiming', c.id === 'cast', JSON.stringify(c));
  await page.waitForTimeout(700); await shot('4-cast');
  await page.mouse.up();
  c = await until((x) => x.wave >= 1, 12000); check('casting starts the first wave', c.wave >= 1 && !c.hold, JSON.stringify(c));
  c = await until((x) => x.id === 'fight'); check('fight card', c.id === 'fight');
  await page.waitForTimeout(500); await shot('5-fight');
}
// Pictures of single cards: set as if the game had asked for them.
for (const id of ['bossSlam', 'fires', 'claim', 'core']) {
  await page.evaluate(`(async () => { const s = ${sys('CoachSystem')}; ${sys('GameSystem')}.state; const url = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/src/ui/coachRules.js')).pop();
    const { CARDS } = await import(url); s.coach.show(CARDS.find((k) => k.id === '${id}'), s.facts); s.draw(); })()`);
  await page.waitForTimeout(500);
  await shot(`card-${id}`);
}
check('no page errors', logs.length === 0, logs.slice(0, 5).join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
