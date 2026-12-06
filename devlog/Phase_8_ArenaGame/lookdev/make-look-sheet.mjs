// Phase 8, step A0: the look sheet for the map makeover (2026-12-06).
// Paints the real textures (src/arena/textures.ts), writes the real arena layout
// (src/arena/layout.ts) plus the proposed new parts, renders preview.html in a
// headless browser from 4 views, and composes overview.png.
// Run from the project root: node devlog/Phase_8_ArenaGame/lookdev/make-look-sheet.mjs
import '../../../tests/ts-loader.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const root = new URL('../../../', import.meta.url).pathname;
const out = new URL('./', import.meta.url).pathname;
const T = await import('../../../src/arena/textures.ts');
const A = await import('../../../src/arena/layout.ts');

// 1. Textures.
const timing = {};
for (const [name, fn, seed] of [['floor', T.paintFloorTexture, A.ARENA_SEED], ['stone', T.paintStoneTexture, A.ARENA_SEED + 1]]) {
  const t0 = performance.now();
  const tex = fn(seed);
  timing[name] = Math.round(performance.now() - t0);
  await sharp(Buffer.from(tex.data), { raw: { width: tex.size, height: tex.size, channels: 4 } }).png().toFile(`${out}${name}.png`);
}

// 2. Layout: today's arena, plus the proposed cover pillars and braziers.
const layout = A.arenaLayout();
const polar = (deg, r) => A.compassToXZ((deg * Math.PI) / 180, r);
const coverPillars = [
  ...[45, 135, 225, 315].map((d) => polar(d, 10)),
  ...[22.5, 112.5, 202.5, 292.5].map((d) => polar(d, 17)),
].map(([x, z], i) => ({ x, z, height: i % 3 === 1 ? 1.6 : 3.6, broken: i % 3 === 1, yaw: i * 0.7 }));
const braziers = [67.5, 157.5, 247.5, 337.5].map((d) => polar(d, 21)).map(([x, z]) => ({ x, z }));
const clear = (p, foot) => A.gateClearance(p.x, p.z, foot);
const check = {
  coverMinGateClearance: Math.min(...coverPillars.map((p) => clear(p, 1.0))).toFixed(2),
  brazierMinGateClearance: Math.min(...braziers.map((p) => clear(p, 0.8))).toFixed(2),
};
const json = {
  seed: A.ARENA_SEED,
  floorRadius: A.FLOOR_RADIUS,
  floorTile: T.FLOOR_TILE_METRES,
  stoneTile: T.STONE_TILE_METRES,
  platform: A.PLATFORM,
  gateHalfWidth: A.GATE_HALF_WIDTH,
  gates: A.GATES.map((g) => ({ name: g.name, dir: A.compassToXZ(g.angle, 1) })),
  wall: { radius: 29.5, thickness: 1.2, height: 2.6 },
  pillars: layout.pillars,
  gateposts: layout.gateposts,
  rubble: layout.rubble,
  cliffs: layout.cliffs,
  coverPillars,
  braziers,
};
await writeFile(`${out}layout.json`, JSON.stringify(json));

// 3. Render the preview from a local server (ES modules don't load from file://).
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try {
    const path = join(root, decodeURIComponent(req.url.split('?')[0]));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(await readFile(path));
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}/devlog/Phase_8_ArenaGame/lookdev/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => m.type() === 'error' && console.log('page:', m.text()));
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(`${base}preview.html`);
await page.waitForFunction('window.ready === true', null, { timeout: 120000 });
const stats = await page.evaluate('window.stats');
const views = ['platformNE', 'platformS', 'high', 'closeup'];
for (const v of views) {
  await page.evaluate(`window.renderView('${v}')`);
  await page.screenshot({ path: `${out}view-${v}.png` });
}

// 4. The sheet.
const sheet = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#0b0e14;color:#dfe6f0;font:15px Helvetica,Arial,sans-serif;width:1600px">
<div style="padding:24px 32px"><div style="font-size:30px;font-weight:bold">Arena makeover: look sheet (Phase 8, step A0)</div>
<div style="color:#8fa3bd;margin-top:6px">Everything below is made by code from seed ${A.ARENA_SEED}: no image or model files. Textures are the real ones the game will use; the 3D views are a concept preview on the real arena layout.</div></div>
<div style="display:flex;gap:24px;padding:0 32px">
 <div><img src="floor.png" width="360"><div>Floor: flagstones, ${T.FLOOR_TILE_METRES} m tile (0.5 m grid), ${timing.floor} ms to paint</div></div>
 <div><img src="stone.png" width="360"><div>Walls + pillars: stone courses, ${T.STONE_TILE_METRES} m tile, ${timing.stone} ms to paint</div></div>
 <div style="flex:1;color:#b8c4d4;line-height:1.5">
  <b>What's new</b><br>
  • Painted flagstone floor (mossy joints, cracks, rust).<br>
  • Courtyard wall at 29.5 m, 2.6 m high, broken battlements, buttresses; gaps at the 4 gates, stone arches on the gateposts (the south one has fallen).<br>
  • Pillars: plinth, base, shaft, collar, capital, a glowing blue rune band; broken ones have jagged tops.<br>
  • 8 cover pillars inside the floor (4 at 10 m, 4 at 17 m), all clear of the gate lanes (closest: ${check.coverMinGateClearance} m).<br>
  • 4 braziers between the gates, animated flame (shader) and a warm glow on the floor; no real lights.<br>
  • Glowing ring round the platform, marks pointing at the gates.<br>
  • Dusk sky; fake contact shadow at the foot of walls and pillars.<br>
  • Paved right up to the wall; the fight still aims to 24 m. Soft light and dark patches stop the floor looking like a grid.<br>
  <b>Preview cost</b>: ${stats.arenaTris.toLocaleString()} triangles (limit 30,000); ${stats.arenaCalls} draw calls here, about 7 in the game once the glowing bits (ring, marks, runes, embers) share one material (limit 8).
 </div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:24px 32px">
 ${views.map((v) => `<div><img src="view-${v}.png" width="760"><div style="color:#8fa3bd">${{ platformNE: 'From the platform, looking north-east', platformS: 'From the platform, looking at the south gate', high: 'From above', closeup: 'A brazier and the wall' }[v]}</div></div>`).join('')}
</div></body></html>`;
await writeFile(`${out}sheet.html`, sheet);
await page.setViewportSize({ width: 1600, height: 900 });
await page.goto(`${base}sheet.html`);
await page.screenshot({ path: `${out}overview.png`, fullPage: true });
await browser.close();
server.close();
console.log(JSON.stringify({ timing, stats, check }));
