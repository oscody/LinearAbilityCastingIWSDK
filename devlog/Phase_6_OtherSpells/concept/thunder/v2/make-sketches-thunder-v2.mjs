// Thunder ladder v2: grows through forms like ice (Spark -> Arc -> Storm).
// Proposal only (2026-12-06); v1 (built today) is in the folder above.
// Side view: the player on the left, the spell travelling right. Not final art.
// Run: node devlog/Phase_6_OtherSpells/concept/thunder/v2/make-sketches-thunder-v2.mjs
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const W = 900, H = 440, FLOOR = 340, PX = 34; // px per metre (thunder reaches 24 m)
const X0 = 90; // the player's feet
const out = new URL('./', import.meta.url).pathname;

// Deterministic randomness so the sketches don't change between runs.
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const m = (metres) => X0 + metres * PX;

function defs() {
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05080f"/><stop offset="1" stop-color="#0d1828"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2434"/><stop offset="1" stop-color="#0b111b"/></linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#63b8ff" stop-opacity="0.55"/><stop offset="1" stop-color="#63b8ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="scorch"><stop offset="0" stop-color="#05070b" stop-opacity="0.95"/><stop offset="1" stop-color="#05070b" stop-opacity="0"/></radialGradient>
    <radialGradient id="smoke"><stop offset="0" stop-color="#3d546e" stop-opacity="0.45"/><stop offset="1" stop-color="#3d546e" stop-opacity="0"/></radialGradient>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ffcf5f"/></marker>
    <filter id="blur"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="1.4"/></filter>
  </defs>`;
}

function scene(inner, level, title, caption, rangeM) {
  const stars = Array.from({ length: 40 }, () => `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * 200).toFixed(0)}" r="${(rnd() * 1.2 + 0.3).toFixed(1)}" fill="#ffffff" opacity="${(rnd() * 0.5 + 0.2).toFixed(2)}"/>`).join('');
  const ticks = Array.from({ length: 23 }, (_, i) => `<line x1="${m(i)}" y1="${FLOOR}" x2="${m(i)}" y2="${FLOOR + (i % 5 ? 5 : 10)}" stroke="#3a4a60"/>` + (i % 5 ? '' : `<text x="${m(i)}" y="${FLOOR + 24}" fill="#5f7590" font-size="12" text-anchor="middle">${i} m</text>`)).join('');
  const range = rangeM ? `<line x1="${m(rangeM)}" y1="${FLOOR - 4}" x2="${m(rangeM)}" y2="${FLOOR + 32}" stroke="#ffcf5f" stroke-dasharray="3 3"/><text x="${m(rangeM) + 4}" y="${FLOOR + 44}" fill="#ffcf5f" font-size="12">range ${rangeM} m</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${defs()}
    <rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}
    <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="url(#floor)"/>
    <line x1="0" y1="${FLOOR}" x2="${W}" y2="${FLOOR}" stroke="#2c3a4e"/>${ticks}${range}
    ${inner}
    ${player()}
    <text x="24" y="40" fill="#ffffff" font-size="26" font-weight="bold">Level ${level}</text>
    <text x="24" y="68" fill="#bfe0ff" font-size="18" font-weight="bold">${title}</text>
    <text x="24" y="92" fill="#9fb4cc" font-size="14">${caption}</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept sketch, side view, not final art</text>
  </svg>`;
}

// The player: a simple silhouette, right arm out toward the target.
function player() {
  const x = X0, f = FLOOR;
  return `<g stroke="#cfd8e6" stroke-width="5" stroke-linecap="round" fill="none">
    <circle cx="${x - 6}" cy="${f - 158}" r="13" fill="#cfd8e6" stroke="none"/>
    <line x1="${x - 6}" y1="${f - 143}" x2="${x - 8}" y2="${f - 72}"/>
    <line x1="${x - 8}" y1="${f - 72}" x2="${x - 22}" y2="${f}"/>
    <line x1="${x - 8}" y1="${f - 72}" x2="${x + 8}" y2="${f}"/>
    <line x1="${x - 6}" y1="${f - 128}" x2="${x + 26}" y2="${f - 102}"/>
    <rect x="${x + 22}" y="${f - 110}" width="16" height="10" rx="3" fill="#cfd8e6" stroke="none" transform="rotate(30 ${x + 30} ${f - 105})"/>
  </g>`;
}
const HAND = { x: X0 + 36, y: FLOOR - 100 };
const END_Y = FLOOR - 14; // the bolt lands just above the floor (endHeight 0.35 m)

// One jagged filament from the hand to metre `reach`, fanned `off` px at the far end.
function filament(reach, off, kink) {
  const x1 = m(reach), n = Math.max(8, Math.round(reach * 2.2));
  let d = `M${HAND.x},${HAND.y}`;
  for (let i = 1; i <= n; i++) {
    const t = i / n, sag = Math.sin(t * Math.PI) * -18;
    const x = HAND.x + (x1 - HAND.x) * t;
    const y = HAND.y + (END_Y - HAND.y) * t + sag + off * Math.pow(t, 1.6) + (i < n ? (rnd() - 0.5) * kink * Math.sin(t * Math.PI) : 0);
    d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d;
}
// The bundle: `strands` filaments, `spread` px fan at the end, glow + hot core.
function bolt(reach, strands, spread, width = 1) {
  let glow = '', core = '';
  for (let s = 0; s < strands; s++) {
    const off = strands === 1 ? 0 : (s / (strands - 1) - 0.5) * spread;
    const d = filament(reach, off, 26);
    const main = s === Math.floor(strands / 2);
    glow += `<path d="${d}" stroke="#3aa0ff" stroke-width="${(main ? 9 : 6) * width}" fill="none" opacity="0.45" filter="url(#blur)"/>`;
    core += `<path d="${d}" stroke="${main ? '#ffffff' : '#c9ecff'}" stroke-width="${(main ? 2.4 : 1.4) * width}" fill="none" opacity="${main ? 1 : 0.75}" stroke-linejoin="bevel"/>`;
  }
  return glow + core;
}
// Electric burns on the floor every `step` metres: small branching blue scribbles.
function burns(to, step, size = 1) {
  let s = '';
  for (let a = 1; a <= to; a += step) {
    const x = m(a + (rnd() - 0.5) * 0.4), w = 26 * size * (0.7 + rnd() * 0.6);
    let d = `M${x - w / 2},${FLOOR + 3}`;
    for (let i = 1; i <= 6; i++) d += ` L${(x - w / 2 + (w * i) / 6).toFixed(1)},${(FLOOR + 3 + (rnd() - 0.5) * 6).toFixed(1)}`;
    s += `<ellipse cx="${x}" cy="${FLOOR + 3}" rx="${w * 0.6}" ry="5" fill="#1e5b95" opacity="0.35" filter="url(#soft)"/><path d="${d}" stroke="#9fdcff" stroke-width="1.4" fill="none" opacity="0.85"/>`;
  }
  return s;
}
const scorches = (to, step) => { let s = ''; for (let a = 1.5; a <= to; a += step) s += `<ellipse cx="${m(a + (rnd() - 0.5) * 0.5)}" cy="${FLOOR + 4}" rx="${14 + rnd() * 8}" ry="4" fill="url(#scorch)"/>`; return s; };
const sparks = (from, to, n) => Array.from({ length: n }, () => {
  const t = rnd(), x = m(from + (to - from) * t), y = HAND.y + (END_Y - HAND.y) * t - rnd() * 40 + 10;
  const a = -0.3 - rnd() * 1.2, l = 6 + rnd() * 10;
  return `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + Math.cos(a) * l).toFixed(1)}" y2="${(y + Math.sin(a) * l).toFixed(1)}" stroke="#ffffff" stroke-width="1.3" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`;
}).join('');
const strikeSparks = (at, n) => Array.from({ length: n }, () => {
  const x = m(at), y = END_Y, a = -Math.PI * (0.1 + rnd() * 0.8), l = 10 + rnd() * 28;
  return `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(a) * l).toFixed(1)}" y2="${(y + Math.sin(a) * l).toFixed(1)}" stroke="#c9ecff" stroke-width="1.2" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`;
}).join('');
const motes = (from, to, n) => Array.from({ length: n }, () => `<circle cx="${m(from + rnd() * (to - from)).toFixed(1)}" cy="${(FLOOR - 30 - rnd() * 110).toFixed(1)}" r="${(1 + rnd() * 1.8).toFixed(1)}" fill="#9fdcff" opacity="${(0.4 + rnd() * 0.5).toFixed(2)}"/>`).join('');
const smoke = (from, to, n) => Array.from({ length: n }, () => `<ellipse cx="${m(from + rnd() * (to - from)).toFixed(1)}" cy="${(FLOOR - 8 - rnd() * 40).toFixed(1)}" rx="${18 + rnd() * 20}" ry="${10 + rnd() * 10}" fill="url(#smoke)"/>`).join('');
const debris = (at, n) => Array.from({ length: n }, () => { const x = m(at + (rnd() - 0.5) * 2.4), y = FLOOR - rnd() * 50, s = 2 + rnd() * 3; return `<polygon points="${x},${y - s} ${x + s},${y} ${x},${y + s * 0.7} ${x - s * 0.8},${y}" fill="#2a323e" stroke="#4a5868" stroke-width="0.6"/>`; }).join('');
const ring = (at, r) => `<ellipse cx="${m(at)}" cy="${FLOOR + 2}" rx="${r * PX}" ry="${r * 4}" fill="none" stroke="#c9ecff" stroke-width="3" opacity="0.85"/><ellipse cx="${m(at)}" cy="${FLOOR + 2}" rx="${r * PX * 0.93}" ry="${r * 3.6}" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.7"/>`;
const light = (at, r, o) => `<ellipse cx="${m(at)}" cy="${FLOOR - 40}" rx="${r * PX}" ry="${r * 22}" fill="url(#glow)" opacity="${o}"/>`;
const shake = () => `<g stroke="#63b8ff" stroke-width="2" opacity="0.5">${[0, 1, 2].map(i => `<path d="M${W - 40 - i * 12},150 l-6,10 l6,10 l-6,10" fill="none"/>`).join('')}</g>`;


// ---- v2 helpers ------------------------------------------------------------
// A jagged path between two points (px), kinked `kink` px.
function zig(x0, y0, x1, y1, n, kink) {
  let d = `M${x0},${y0}`;
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    const k = i < n ? (rnd() - 0.5) * kink * Math.sin(t * Math.PI) : 0;
    const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
    d += ` L${(x + (nx / l) * k).toFixed(1)},${(y + (ny / l) * k).toFixed(1)}`;
  }
  return d;
}
const zap = (d, w = 1, o = 1) => `<path d="${d}" stroke="#3aa0ff" stroke-width="${7 * w}" fill="none" opacity="${0.45 * o}" filter="url(#blur)"/><path d="${d}" stroke="#ffffff" stroke-width="${1.8 * w}" fill="none" opacity="${o}" stroke-linejoin="bevel"/>`;
// A spark from the hand to floor metre `at` (aimed where the hand points).
const spark = (at, w = 1) => zap(zig(HAND.x, HAND.y, m(at), FLOOR - 2, Math.round(at * 2.2) + 4, 18), w);
// A hop along the floor from metre `a` to `b` (the chain).
const hop = (a, b) => zap(zig(m(a), FLOOR - 2, m(b), FLOOR - 2, 8, 0) .replace(/L([\d.]+),([\d.]+)/g, (s, x, y) => `L${x},${(FLOOR - 2 - Math.sin(((x - m(a)) / (m(b) - m(a))) * Math.PI) * 38 + (rnd() - 0.5) * 10).toFixed(1)}`), 0.8);
const pop = (at, n = 8, r = 1) => strikeSparks(at, n) + `<circle cx="${m(at)}" cy="${FLOOR - 3}" r="${10 * r}" fill="url(#glow)"/>`;
function burnsAt(at, size = 1) {
  const x = m(at), w = 30 * size; let d = `M${x - w / 2},${FLOOR + 3}`;
  for (let i = 1; i <= 6; i++) d += ` L${(x - w / 2 + (w * i) / 6).toFixed(1)},${(FLOOR + 3 + (rnd() - 0.5) * 6).toFixed(1)}`;
  return `<ellipse cx="${x}" cy="${FLOOR + 3}" rx="${w * 0.6}" ry="5" fill="#1e5b95" opacity="0.4" filter="url(#soft)"/><path d="${d}" stroke="#9fdcff" stroke-width="1.4" fill="none" opacity="0.9"/>`;
}
// The live wire (level 4): an arc held from the hand to the floor, dragging burns behind it.
function liveWire(at, sweepFrom) {
  let ghosts = '';
  for (let a = sweepFrom; a < at; a += 0.7) ghosts += zap(zig(HAND.x, HAND.y, m(a), FLOOR - 2, 10, 14), 0.6, 0.12 + 0.25 * ((a - sweepFrom) / (at - sweepFrom)));
  let trail = '';
  for (let a = sweepFrom; a <= at; a += 0.5) trail += burnsAt(a, 1.1);
  return trail + ghosts + zap(zig(HAND.x, HAND.y, m(at), FLOOR - 2, 14, 22), 1.3) + zap(zig(HAND.x, HAND.y, m(at), FLOOR - 2, 14, 30), 0.7, 0.7) + pop(at, 16, 1.3) +
    `<path d="M${m(sweepFrom)},${FLOOR + 16} L${m(at) - 8},${FLOOR + 16}" stroke="#ffcf5f" stroke-width="1.5" marker-end="url(#arr)"/><text x="${m((sweepFrom + at) / 2)}" y="${FLOOR + 34}" fill="#ffcf5f" font-size="12" text-anchor="middle">sweep your hand</text>`;
}
// A storm cloud glow at the top, over metres a..b.
const cloud = (a, b, o = 1) => `<ellipse cx="${m((a + b) / 2)}" cy="122" rx="${((b - a) / 2 + 2) * PX}" ry="22" fill="#1b2c48" opacity="${0.9 * o}" filter="url(#blur)"/><ellipse cx="${m((a + b) / 2)}" cy="124" rx="${((b - a) / 2) * PX}" ry="16" fill="url(#glow)" opacity="${0.6 * o}"/>`;
// A bolt from the sky onto floor metre `at`.
const skyStrike = (at, w = 1.4) => zap(zig(m(at) + (rnd() - 0.5) * 40, 124, m(at), FLOOR - 2, 14, 34), w) + pop(at, 18, 1.6) + burnsAt(at, 1.4);

// [level, title, caption, range, drawing] -- PROPOSAL (v2), not built
const SPARK = '<tspan fill="#ffcf5f">SPARK</tspan> ', ARC = '<tspan fill="#ffcf5f">ARC (evolution)</tspan> ', STORM = '<tspan fill="#ffcf5f">STORM (evolution)</tspan> ';
const L = [
  [0, SPARK + 'Zap', 'A small spark jumps from your fingertips to where you point.', 6,
    spark(5) + pop(5, 6, 0.8) + burnsAt(5, 0.6)],
  [1, SPARK + 'Crackle', 'It hits harder: a burn mark and a spray of sparks where it lands.', 7,
    spark(6, 1.2) + pop(6, 16, 1.2) + burnsAt(6, 1)],
  [2, SPARK + 'Fork', 'The spark splits in two and hits two spots.', 7,
    spark(5.2, 1.1) + spark(6.6, 1.1) + pop(5.2, 10) + pop(6.6, 10) + burnsAt(5.2, 0.9) + burnsAt(6.6, 0.9)],
  [3, SPARK + 'Chain', 'After it hits, it jumps on to a second spot (and a third).', 9,
    spark(5.2, 1.2) + pop(5.2, 12) + burnsAt(5.2, 1) + hop(5.2, 7.2) + pop(7.2, 10) + burnsAt(7.2, 0.9) + hop(7.2, 8.8) + pop(8.8, 8, 0.8) + burnsAt(8.8, 0.8)],
  [4, ARC + 'Live wire', 'Hold the trigger: an arc stays between your hand and the floor. Sweep it.', 7,
    liveWire(6.5, 2.5)],
  [5, STORM + 'Storm Lance', 'The bolt runs along the ground to the target (today’s bolt, 3 filaments).', 12,
    light(12, 3, 0.45) + burns(12, 1.5, 0.9) + bolt(12, 3, 24) + sparks(1, 12, 16) + strikeSparks(12, 14)],
  [6, STORM + 'Heavier', 'More filaments, scorch marks stay, motes hang in the air.', 14,
    light(14, 3.5, 0.55) + scorches(14, 1.3) + burns(14, 1.25, 1) + motes(2, 14, 26) + bolt(14, 6, 38) + sparks(1, 14, 26) + strikeSparks(14, 24)],
  [7, STORM + 'Sky strike', 'Clouds gather and a bolt from the sky slams the end point.', 16,
    cloud(12, 18, 0.8) + light(16, 4, 0.65) + scorches(16, 1.25) + burns(16, 1.2, 1.05) + motes(2, 16, 30) + bolt(16, 6, 40) + sparks(1, 16, 28) + skyStrike(16)],
  [8, STORM + 'Thunderclap', '+ a shockwave ring where the sky strike lands; the ground shakes.', 18,
    cloud(13, 19, 0.9) + light(18, 4.5, 0.75) + ring(18, 5) + smoke(3, 18, 12) + scorches(18, 1.2) + burns(18, 1.15, 1.1) + motes(2, 18, 34) + bolt(18, 7, 44) + sparks(1, 18, 34) + skyStrike(18, 1.6) + shake()],
  [9, STORM + 'Rolling storm', 'Sky strikes rain down one after another along the whole line.', 20,
    cloud(4, 20, 0.95) + light(20, 5, 0.85) + ring(20, 5.5) + smoke(3, 20, 14) + scorches(20, 1.15) + burns(20, 1.12, 1.15) + bolt(20, 8, 46) + skyStrike(7, 1) + skyStrike(12, 1.1) + skyStrike(16, 1.2) + skyStrike(20, 1.6) + debris(20, 12) + shake()],
  [10, STORM + 'The storm', 'Everything: the full Storm Lance, the rolling sky strikes, the thunderclap.', 22,
    cloud(2, 22, 1) + light(22, 5.5, 1) + ring(22, 6.5) + smoke(3, 22, 18) + scorches(22, 1.1) + burns(22, 1.1, 1.3) + motes(2, 22, 44) + bolt(22, 9, 50, 1.1) + sparks(1, 22, 44) + skyStrike(5, 1) + skyStrike(9, 1.1) + skyStrike(13, 1.2) + skyStrike(17, 1.3) + skyStrike(22, 1.8) + debris(22, 16) + shake()],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const thumbs = [];
for (const [level, title, caption, range, inner] of L) {
  const svg = scene(inner, level, title, caption, range);
  thumbs.push(svg);
  await page.setContent(`<html><body style="margin:0;background:#000">${svg}</body></html>`);
  const file = `${out}level-${String(level).padStart(2, '0')}.png`;
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
  console.log('wrote', file);
}
// Overview sheet: all 11 levels in a 3-column grid.
const cols = 3, tw = W / 2, th = H / 2;
await page.setViewportSize({ width: cols * tw + 40, height: Math.ceil(thumbs.length / cols) * (th + 16) + 70 });
await page.setContent(`<html><body style="margin:0;background:#05080f;font-family:Helvetica,Arial;color:#fff">
  <div style="padding:16px 20px 6px;font-size:22px;font-weight:bold">Thunder v2: Spark &rarr; Arc &rarr; Storm, levels 0-10 (proposal)</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:16px 10px;padding:10px 15px">
  ${thumbs.map(s => s.replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`)).join('')}
  </div></body></html>`);
await page.screenshot({ path: `${out}overview.png`, fullPage: true });
console.log('wrote', `${out}overview.png`);
await browser.close();
await writeFile(`${out}.generated`, new Date().toISOString());
