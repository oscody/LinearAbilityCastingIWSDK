// Concept sketches v2: the improved ice ladder (3 forms, a new trick per level).
// Side view: the player on the left, the spell travelling right. Not final art.
// Run: node devlog/Phase_5_SpellLevels/concept/v2/make-sketches-v2.mjs
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const W = 900, H = 440, FLOOR = 340, PX = 46; // px per metre
const X0 = 90; // the player's feet
const out = new URL('./', import.meta.url).pathname;

// Deterministic randomness so the sketches don't change between runs.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const m = (metres) => X0 + metres * PX;

function defs() {
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05080f"/><stop offset="1" stop-color="#0d1828"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2434"/><stop offset="1" stop-color="#0b111b"/></linearGradient>
    <linearGradient id="iceL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9fbff"/><stop offset="1" stop-color="#8adaff"/></linearGradient>
    <linearGradient id="iceR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5aa9c9"/><stop offset="1" stop-color="#2d5f74"/></linearGradient>
    <linearGradient id="shard" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8adaff" stop-opacity="0"/><stop offset="0.6" stop-color="#bfeaff" stop-opacity="0.55"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    <radialGradient id="frost"><stop offset="0" stop-color="#f0f9ff" stop-opacity="0.95"/><stop offset="0.7" stop-color="#bfe3ff" stop-opacity="0.6"/><stop offset="1" stop-color="#79b6dd" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#7fd4ff" stop-opacity="0.55"/><stop offset="1" stop-color="#7fd4ff" stop-opacity="0"/></radialGradient>
    <linearGradient id="spray" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9fbff" stop-opacity="0.75"/><stop offset="1" stop-color="#8adaff" stop-opacity="0.05"/></linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="1.6"/></filter>
  </defs>`;
}

const FORMS = { Shard: '#8adaff', Frost: '#e9fbff', Glacier: '#5fd0ff' };
function scene(inner, level, title, caption, rangeM, form, evolve, cooldown) {
  const stars = Array.from({ length: 40 }, () => `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * 200).toFixed(0)}" r="${(rnd() * 1.2 + 0.3).toFixed(1)}" fill="#ffffff" opacity="${(rnd() * 0.5 + 0.2).toFixed(2)}"/>`).join('');
  const ticks = Array.from({ length: 16 }, (_, i) => `<line x1="${m(i)}" y1="${FLOOR}" x2="${m(i)}" y2="${FLOOR + (i % 5 ? 5 : 10)}" stroke="#3a4a60"/>` + (i % 5 ? '' : `<text x="${m(i)}" y="${FLOOR + 24}" fill="#5f7590" font-size="12" text-anchor="middle">${i} m</text>`)).join('');
  const range = rangeM ? `<line x1="${m(rangeM)}" y1="${FLOOR - 4}" x2="${m(rangeM)}" y2="${FLOOR + 32}" stroke="#ffcf5f" stroke-dasharray="3 3"/><text x="${m(rangeM) + 4}" y="${FLOOR + 44}" fill="#ffcf5f" font-size="12">range ~${rangeM} m</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${defs()}
    <rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}
    <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="url(#floor)"/>
    <line x1="0" y1="${FLOOR}" x2="${W}" y2="${FLOOR}" stroke="#2c3a4e"/>${ticks}${range}
    ${inner}
    ${player()}
    <text x="24" y="40" fill="#ffffff" font-size="26" font-weight="bold">Level ${level}</text>
    <rect x="${W - 190}" y="18" width="170" height="30" rx="15" fill="${FORMS[form]}" opacity="0.16" stroke="${FORMS[form]}"/>
    <text x="${W - 105}" y="39" fill="${FORMS[form]}" font-size="16" font-weight="bold" text-anchor="middle">${form.toUpperCase()} FORM</text>
    ${evolve ? `<text x="${W - 105}" y="70" fill="#ffcf5f" font-size="15" font-weight="bold" text-anchor="middle">&#10024; EVOLUTION &#10024;</text>` : ''}
    <text x="${W - 105}" y="${evolve ? 92 : 70}" fill="#9fb4cc" font-size="13" text-anchor="middle">cooldown: ${cooldown}</text>
    <text x="24" y="68" fill="#bfe8ff" font-size="18" font-weight="bold">${title}</text>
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

// A flying shard at metre `at`, height `y` above the floor (px), with a motion streak.
function shard(at, y = 92, size = 1) {
  const x = m(at), cy = FLOOR - y, L = 34 * size, T = 7 * size;
  return `<g>
    <rect x="${x - 150 * size}" y="${cy - 2.5 * size}" width="${150 * size}" height="${5 * size}" fill="url(#shard)" filter="url(#soft)"/>
    <polygon points="${x + L},${cy} ${x},${cy - T} ${x - L * 0.55},${cy} ${x},${cy + T}" fill="url(#iceL)" stroke="#ffffff" stroke-width="1"/>
    <polygon points="${x + L},${cy} ${x},${cy} ${x},${cy + T}" fill="#5aa9c9" opacity="0.7"/>
    <circle cx="${x + L * 0.3}" cy="${cy}" r="${22 * size}" fill="url(#glow)"/>
  </g>`;
}

// A frost patch on the floor around metre `at`, `w` metres wide.
const frost = (at, w = 1.2, o = 1) => `<ellipse cx="${m(at)}" cy="${FLOOR + 3}" rx="${(w * PX) / 2}" ry="${6 + w * 2}" fill="url(#frost)" opacity="${o}"/>`;
const frostTrail = (from, to, step = 0.7, w = 1.1) => {
  let s = '';
  for (let a = from; a <= to; a += step) s += frost(a + (rnd() - 0.5) * 0.3, w * (0.7 + rnd() * 0.6), 0.85);
  return s;
};
// A solid sheet of ice on the floor (level 4 onward).
const iceSheet = (from, to) => `<path d="M${m(from)},${FLOOR + 1} L${m(to)},${FLOOR + 1} L${m(to) - 10},${FLOOR + 9} L${m(from) + 6},${FLOOR + 7} Z" fill="#cdefff" opacity="0.85"/>
  <path d="M${m(from)},${FLOOR + 1} L${m(to)},${FLOOR + 1}" stroke="#ffffff" stroke-width="2"/>
  ${Array.from({ length: 14 }, (_, i) => { const x = m(from + ((to - from) * (i + rnd())) / 14); return `<line x1="${x}" y1="${FLOOR + 2}" x2="${x + 8 + rnd() * 10}" y2="${FLOOR + 7}" stroke="#79b6dd" stroke-width="1"/>`; }).join('')}`;

// One crystal pillar standing at metre `at`: height in metres, width in metres, lean in degrees.
function pillar(at, h, w = 0.5, lean = 8, o = 1) {
  const x = m(at), hp = h * PX, wp = w * PX, tip = hp * 0.22;
  const pts = (a, b) => `${x - wp / 2 + a},${FLOOR} ${x - wp / 2 + a},${FLOOR - hp + tip} ${x + b},${FLOOR - hp} ${x + wp / 2},${FLOOR - hp + tip * 1.2} ${x + wp / 2},${FLOOR}`;
  return `<g transform="rotate(${lean} ${x} ${FLOOR})" opacity="${o}">
    <polygon points="${pts(0, 0)}" fill="url(#iceL)" stroke="#f2feff" stroke-width="1.2"/>
    <polygon points="${x + wp * 0.08},${FLOOR} ${x + wp * 0.08},${FLOOR - hp + tip * 0.6} ${x},${FLOOR - hp} ${x + wp / 2},${FLOOR - hp + tip * 1.2} ${x + wp / 2},${FLOOR}" fill="url(#iceR)" opacity="0.85"/>
    <line x1="${x - wp * 0.2}" y1="${FLOOR - hp * 0.2}" x2="${x - wp * 0.05}" y2="${FLOOR - hp * 0.75}" stroke="#ffffff" stroke-width="1" opacity="0.6"/>
  </g>`;
}

// An eruption field: `count` pillars from `from` to `to` metres, growing toward the far end.
function field(count, from, to, hNear, hFar, wNear, wFar) {
  let s = '';
  const items = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 1 : (i + rnd() * 0.6) / count;
    const at = from + (to - from) * Math.pow(t, 0.8);
    const h = (hNear + (hFar - hNear) * Math.pow(t, 1.6)) * (0.7 + rnd() * 0.45);
    const w = (wNear + (wFar - wNear) * t) * (0.7 + rnd() * 0.5);
    items.push({ at, h, w, lean: 4 + rnd() * 14 - (rnd() < 0.3 ? 14 : 0), o: 0.75 + rnd() * 0.25 });
  }
  items.sort((a, b) => b.h - a.h); // tall ones behind
  for (const p of items) s += pillar(p.at, p.h, p.w, p.lean, p.o);
  return s;
}

const debris = (at, n = 10, spread = 1.2, height = 2) => Array.from({ length: n }, () => {
  const x = m(at + (rnd() - 0.5) * spread * 2), y = FLOOR - rnd() * height * PX, s = 2 + rnd() * 4;
  return `<polygon points="${x},${y - s} ${x + s * 0.6},${y} ${x},${y + s} ${x - s * 0.6},${y}" fill="#dff6ff" opacity="${0.5 + rnd() * 0.5}"/>`;
}).join('');
const glitter = (from, to, n = 40, height = 4) => Array.from({ length: n }, () => `<circle cx="${m(from + rnd() * (to - from))}" cy="${FLOOR - rnd() * height * PX}" r="${(rnd() * 1.8 + 0.6).toFixed(1)}" fill="#ffffff" opacity="${(rnd() * 0.7 + 0.3).toFixed(2)}"/>`).join('');
const shock = (at, r) => `<ellipse cx="${m(at)}" cy="${FLOOR + 2}" rx="${r * PX}" ry="${r * 6}" fill="none" stroke="#5fd0ff" stroke-width="3" opacity="0.8"/><ellipse cx="${m(at)}" cy="${FLOOR + 2}" rx="${r * PX * 0.92}" ry="${r * 5.4}" fill="none" stroke="#f2feff" stroke-width="1.2" opacity="0.7"/>`;
const bigGlow = (at, r, o = 1) => `<ellipse cx="${m(at)}" cy="${FLOOR - r * 22}" rx="${r * PX}" ry="${r * 40}" fill="url(#glow)" opacity="${o}"/>`;
const shake = () => `<g stroke="#8adaff" stroke-width="2" opacity="0.5">${[0, 1, 2].map(i => `<path d="M${W - 40 - i * 12},150 l-6,10 l6,10 l-6,10" fill="none"/>`).join('')}</g>`;

// A cone of frost spraying from the hand to `reach` metres, icing the floor.
function spray(reach) {
  const x1 = m(reach);
  let dots = '';
  for (let i = 0; i < 160; i++) {
    const t = Math.pow(rnd(), 0.8), x = HAND.x + (x1 - HAND.x) * t;
    const spreadY = 8 + t * 95, y = HAND.y + t * 60 + (rnd() - 0.5) * spreadY;
    if (y > FLOOR) continue;
    dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1 + rnd() * 3 * (1 - t * 0.5)).toFixed(1)}" fill="#e9fbff" opacity="${(0.25 + rnd() * 0.5) * (1 - t * 0.6)}"/>`;
  }
  return `<polygon points="${HAND.x},${HAND.y - 4} ${x1},${HAND.y + 10} ${x1},${FLOOR} ${HAND.x + 40},${FLOOR} ${HAND.x},${HAND.y + 6}" fill="url(#spray)" filter="url(#blur)" opacity="0.6"/>${dots}`;
}


// Level 1: the shard hits and shatters into small spikes on the floor.
function shatter(at) {
  let s = '';
  for (let i = 0; i < 7; i++) {
    const off = (i - 3) * 0.28 + (rnd() - 0.5) * 0.15, h = 0.25 + rnd() * 0.35;
    s += pillar(at + off, h, 0.12, (i - 3) * 9, 0.9);
  }
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI * (0.15 + rnd() * 0.7), r = 20 + rnd() * 40, x = m(at) + Math.cos(a) * r, y = FLOOR - 30 + Math.sin(a) * r;
    s += `<polygon points="${x},${y - 3} ${x + 2},${y} ${x},${y + 3} ${x - 2},${y}" fill="#dff6ff" opacity="0.8"/>`;
  }
  return frost(at, 1.3) + `<circle cx="${m(at)}" cy="${FLOOR - 30}" r="30" fill="url(#glow)"/>` + s;
}
// Level 7: pillars erupt as a wave racing out; ghosted ones are still to come.
function wave(count, from, to, front) {
  let s = '';
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count, at = from + (to - from) * t, h = 0.6 + 2.6 * Math.pow(t, 1.5);
    const grown = at < front ? 1 : 0, rising = Math.abs(at - front) < 0.9;
    s += pillar(at, rising ? h * 0.45 : grown ? h : 0.12, 0.35 + 0.45 * t, 8, grown || rising ? 0.95 : 0.25);
  }
  const fx = m(front);
  return s + `<g stroke="#ffcf5f" stroke-width="2.5" fill="none" opacity="0.85"><path d="M${fx - 30},${FLOOR - 120} l40,0 m-12,-10 l12,10 l-12,10"/></g>
    <text x="${fx - 30}" y="${FLOOR - 132}" fill="#ffcf5f" font-size="13">wave</text>`;
}
// Level 8: a shockwave that pushes (arrows outward).
const push = (at) => `<g stroke="#ffcf5f" stroke-width="2.5" fill="none" opacity="0.85">
  <path d="M${m(at) + 70},${FLOOR - 40} l45,0 m-12,-10 l12,10 l-12,10"/><path d="M${m(at) - 70},${FLOOR - 40} l-45,0 m12,-10 l-12,10 l12,10"/></g>
  <text x="${m(at)}" y="${FLOOR - 62}" fill="#ffcf5f" font-size="13" text-anchor="middle">push / slow</text>`;
// Level 9: the far pillars shatter into shards that fly on.
function burstShards(at) {
  let s = '';
  for (let i = 0; i < 6; i++) {
    const x = m(at + 0.6 + rnd() * 1.6), y = FLOOR - 60 - rnd() * 140, a = -25 + rnd() * 50, size = 0.55 + rnd() * 0.3;
    s += `<g transform="rotate(${a.toFixed(0)} ${x} ${y})"><rect x="${x - 70 * size}" y="${y - 2}" width="${70 * size}" height="4" fill="url(#shard)"/>
      <polygon points="${x + 24 * size},${y} ${x},${y - 5 * size} ${x - 12 * size},${y} ${x},${y + 5 * size}" fill="url(#iceL)" stroke="#fff" stroke-width="0.8"/></g>`;
  }
  return s;
}
// Glacier levels keep the pillars as possible walls (duel idea).
const wallNote = (at) => `<text x="${m(at)}" y="${FLOOR - 205}" fill="#9fe0b0" font-size="12" text-anchor="middle">duel idea: pillars block like walls</text>`;
const L = [
  [0, 'Ice shard', 'One shard flies from your hand like a bullet.', 9, 'Shard', false, 'very short',
    shard(5.6) + `<line x1="${HAND.x}" y1="${HAND.y + 8}" x2="${m(9)}" y2="${FLOOR - 92}" stroke="#8adaff" stroke-dasharray="2 8" opacity="0.4"/>`],
  [1, 'Shatter on hit', 'The shard bursts into small ice spikes where it lands (or: hold to charge a bigger shard).', 9, 'Shard', false, 'very short',
    `<line x1="${HAND.x}" y1="${HAND.y + 8}" x2="${m(8)}" y2="${FLOOR - 30}" stroke="#8adaff" stroke-dasharray="2 8" opacity="0.4"/>` + shatter(8)],
  [2, 'Two shards', 'Two shards at once.', 9, 'Shard', false, 'very short',
    shard(5.8, 104) + shard(4.9, 82)],
  [3, 'Frost trail', 'The shards leave a line of frost on the floor below them.', 9, 'Shard', false, 'short',
    frostTrail(1.5, 5.6, 0.55, 0.8) + shard(5.8, 104) + shard(4.9, 82)],
  [4, 'Frost spray', 'Evolves into frost: a cone sprays from the hand and ices the floor (slippery / slow).', 6, 'Frost', true, 'short',
    iceSheet(1.2, 6.2) + frostTrail(1.4, 6, 0.5, 1.3) + spray(6.2)],
  [5, 'First pillar', 'Evolves into glacier: one pillar bursts out of the frozen floor.', 10, 'Glacier', true, 'medium',
    iceSheet(1, 10) + frostTrail(1, 10, 0.6, 1.2) + pillar(9.6, 2.2, 0.8, 10) + debris(9.6, 12, 1, 2.6)],
  [6, 'A few pillars', 'Three or four pillars, small near you, tall at the end.', 11, 'Glacier', false, 'medium',
    iceSheet(1, 11) + frostTrail(1, 11, 0.6, 1.3) + field(5, 5, 10.8, 0.7, 2.5, 0.4, 0.8) + debris(10.6, 10, 1, 2.6)],
  [7, 'The wave', 'Pillars erupt one after another, racing from your feet to the target.', 12, 'Glacier', false, 'medium',
    iceSheet(1, 12) + frostTrail(1, 12, 0.6, 1.4) + wave(11, 1.5, 12, 8.2)],
  [8, 'Shockwave', 'At the end, a shockwave ring pushes or slows whoever is near.', 13, 'Glacier', false, 'long',
    iceSheet(1, 13) + frostTrail(1, 13, 0.5, 1.6) + shock(12.6, 3.2) + field(16, 2.5, 12.8, 0.6, 3.2, 0.35, 0.9) + debris(12.5, 16, 1.5, 3.2) + push(12.6)],
  [9, 'Shards return', 'The tallest pillars shatter into flying shards: level 0 comes back inside the big spell.', 14, 'Glacier', false, 'long',
    iceSheet(1, 14) + frostTrail(1, 14, 0.5, 1.7) + shock(13.4, 3.4) + field(20, 2.5, 13.4, 0.6, 3.4, 0.35, 0.95) + debris(13.4, 20, 1.6, 3.4) + burstShards(13.4)],
  [10, 'Full ice blast', 'Everything: wave, tall field, shockwave, flying shards, glow and shake.', 15, 'Glacier', false, 'longest',
    bigGlow(12, 6, 1) + iceSheet(0.8, 15) + frostTrail(0.8, 15, 0.45, 1.9) + shock(14.6, 4.2) + field(28, 1.5, 14.8, 0.5, 4.2, 0.3, 1.05) + debris(14.5, 26, 1.8, 4) + glitter(3, 15, 60, 4.5) + burstShards(14.2) + shake() + wallNote(5.5)],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const thumbs = [];
for (const [level, title, caption, range, form, evolve, cooldown, inner] of L) {
  const svg = scene(inner, level, title, caption, range, form, evolve, cooldown);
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
  <div style="padding:16px 20px 6px;font-size:22px;font-weight:bold">Ice spell v2: three forms, a new trick per level (concept)</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:16px 10px;padding:10px 15px">
  ${thumbs.map(s => s.replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`)).join('')}
  </div></body></html>`);
await page.screenshot({ path: `${out}overview.png`, fullPage: true });
console.log('wrote', `${out}overview.png`);
await browser.close();
await writeFile(`${out}.generated`, new Date().toISOString());
