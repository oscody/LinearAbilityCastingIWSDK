// Shared drawing code for the Phase 9 spell concept sketches (beam, meteor,
// snare, glacier). Same look as thunder/v2: side view, player on the left, the
// spell travelling right, a metre scale on the floor. Not final art.
// Each spell's make-sketches-<spell>.mjs builds a table of levels and calls render().
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

export const W = 900, H = 440, FLOOR = 340, PX = 30; // px per metre (the beam reaches 26 m)
export const X0 = 80; // the player's feet
export const m = (metres) => X0 + metres * PX;
export const HAND = { x: X0 + 36, y: FLOOR - 100 };

// Deterministic randomness so the sketches don't change between runs.
let seed = 11;
export const reseed = (s) => { seed = s; };
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const rr = (a, b) => a + rnd() * (b - a);

/** Colour gradients keyed by name, plus the common ones. */
function defs(theme) {
  const g = Object.entries(theme.glows ?? {}).map(([id, c]) =>
    `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="0.6"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05080f"/><stop offset="1" stop-color="#0d1828"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2434"/><stop offset="1" stop-color="#0b111b"/></linearGradient>
    <radialGradient id="scorch"><stop offset="0" stop-color="#05070b" stop-opacity="0.95"/><stop offset="1" stop-color="#05070b" stop-opacity="0"/></radialGradient>
    <radialGradient id="smoke"><stop offset="0" stop-color="#4a5566" stop-opacity="0.45"/><stop offset="1" stop-color="#4a5566" stop-opacity="0"/></radialGradient>
    <radialGradient id="mist"><stop offset="0" stop-color="#cfefff" stop-opacity="0.35"/><stop offset="1" stop-color="#cfefff" stop-opacity="0"/></radialGradient>
    ${g}
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ffcf5f"/></marker>
    <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="blur2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="1.4"/></filter>
  </defs>`;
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

export function scene(theme, inner, level, title, caption, rangeM) {
  const stars = Array.from({ length: 40 }, () => `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * 200).toFixed(0)}" r="${(rnd() * 1.2 + 0.3).toFixed(1)}" fill="#ffffff" opacity="${(rnd() * 0.5 + 0.2).toFixed(2)}"/>`).join('');
  const ticks = Array.from({ length: 28 }, (_, i) => `<line x1="${m(i)}" y1="${FLOOR}" x2="${m(i)}" y2="${FLOOR + (i % 5 ? 5 : 10)}" stroke="#3a4a60"/>` + (i % 5 ? '' : `<text x="${m(i)}" y="${FLOOR + 24}" fill="#5f7590" font-size="12" text-anchor="middle">${i} m</text>`)).join('');
  const range = rangeM ? `<line x1="${m(rangeM)}" y1="${FLOOR - 4}" x2="${m(rangeM)}" y2="${FLOOR + 32}" stroke="#ffcf5f" stroke-dasharray="3 3"/><text x="${m(rangeM) + (m(rangeM) > W - 80 ? -4 : 4)}" y="${FLOOR + 44}" fill="#ffcf5f" font-size="12" text-anchor="${m(rangeM) > W - 80 ? 'end' : 'start'}">range ${rangeM} m</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${defs(theme)}
    <rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}
    <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="url(#floor)"/>
    <line x1="0" y1="${FLOOR}" x2="${W}" y2="${FLOOR}" stroke="#2c3a4e"/>${ticks}${range}
    ${inner}
    ${player()}
    <text x="24" y="40" fill="#ffffff" font-size="26" font-weight="bold">Level ${level}</text>
    <text x="24" y="68" fill="${theme.titleColor}" font-size="18" font-weight="bold">${title}</text>
    <text x="24" y="92" fill="#9fb4cc" font-size="14">${caption}</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept sketch, side view, not final art</text>
  </svg>`;
}

/** A form label for a title, e.g. form('RAY') or form('LANCE', true). */
export const form = (name, evolution = false) => `<tspan fill="#ffcf5f">${name}${evolution ? ' (evolution)' : ''}</tspan> `;

// ---- shared pieces ---------------------------------------------------------
/** A jagged path between two points (px), kinked `kink` px sideways. */
export function zig(x0, y0, x1, y1, n, kink) {
  let d = `M${x0},${y0}`;
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    const k = i < n ? (rnd() - 0.5) * kink * Math.sin(t * Math.PI) : 0;
    const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
    d += ` L${(x + (nx / l) * k).toFixed(1)},${(y + (ny / l) * k).toFixed(1)}`;
  }
  return d;
}
/** A glowing stroke: blurred colour under a hot core. */
export const glowPath = (d, glow, core, w = 1, o = 1) =>
  `<path d="${d}" stroke="${glow}" stroke-width="${7 * w}" fill="none" opacity="${0.45 * o}" filter="url(#blur)" stroke-linecap="round"/>` +
  `<path d="${d}" stroke="${core}" stroke-width="${1.8 * w}" fill="none" opacity="${o}" stroke-linejoin="bevel" stroke-linecap="round"/>`;
/** A soft glow blob on/above the floor at metre `at`. */
export const light = (id, at, r, o = 1, y = FLOOR - 30) => `<ellipse cx="${m(at)}" cy="${y}" rx="${r * PX}" ry="${r * 18}" fill="url(#${id})" opacity="${o}"/>`;
/** Sparks flying up from floor metre `at`. */
export const spray = (at, n, color = '#fff2c0', len = 28) => Array.from({ length: n }, () => {
  const x = m(at), y = FLOOR - 2, a = -Math.PI * (0.1 + rnd() * 0.8), l = 8 + rnd() * len;
  return `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(a) * l).toFixed(1)}" y2="${(y + Math.sin(a) * l).toFixed(1)}" stroke="${color}" stroke-width="1.2" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`;
}).join('');
/** Puffs of `id` gradient (smoke, mist) between metres a..b, up to `high` px. */
export const puffs = (id, a, b, n, high = 40, size = 1) => Array.from({ length: n }, () => `<ellipse cx="${m(rr(a, b)).toFixed(1)}" cy="${(FLOOR - 8 - rnd() * high).toFixed(1)}" rx="${(18 + rnd() * 20) * size}" ry="${(10 + rnd() * 10) * size}" fill="url(#${id})"/>`).join('');
/** Little floating motes between metres a..b. */
export const motes = (a, b, n, color) => Array.from({ length: n }, () => `<circle cx="${m(rr(a, b)).toFixed(1)}" cy="${(FLOOR - 20 - rnd() * 120).toFixed(1)}" r="${(1 + rnd() * 1.8).toFixed(1)}" fill="${color}" opacity="${(0.4 + rnd() * 0.5).toFixed(2)}"/>`).join('');
/** A flat ring on the floor seen from the side (an ellipse). */
export const floorRing = (at, r, color, w = 3, o = 0.85) => `<ellipse cx="${m(at)}" cy="${FLOOR + 2}" rx="${r * PX}" ry="${Math.max(3, r * 4)}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${o}"/>`;
/** A filled floor patch (a burn, frost) at metre `at`, radius `r` metres. */
export const floorPatch = (at, r, fill, o = 0.6) => `<ellipse cx="${m(at)}" cy="${FLOOR + 3}" rx="${r * PX}" ry="${Math.max(3, r * 4)}" fill="${fill}" opacity="${o}" filter="url(#soft)"/>`;
/** "The ground shakes" marks at the top right. */
export const shake = (color = '#ffcf5f') => `<g stroke="${color}" stroke-width="2" opacity="0.5">${[0, 1, 2].map(i => `<path d="M${W - 40 - i * 12},150 l-6,10 l6,10 l-6,10" fill="none"/>`).join('')}</g>`;
/** An arrow with a note under the floor between metres a..b. */
export const note = (a, b, text) => `<path d="M${m(a)},${FLOOR + 58} L${m(b) - 8},${FLOOR + 58}" stroke="#ffcf5f" stroke-width="1.5" marker-end="url(#arr)"/><text x="${m((a + b) / 2)}" y="${FLOOR + 76}" fill="#ffcf5f" font-size="12" text-anchor="middle">${text}</text>`;
/** A label in the air. */
export const label = (x, y, text) => `<text x="${x}" y="${y}" fill="#ffcf5f" font-size="12" text-anchor="middle">${text}</text>`;

/** Draw every level to level-NN.png and an overview.png sheet in `out`. */
export async function render(L, theme, out, sheetTitle) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const thumbs = [];
  for (const [level, title, caption, range, inner] of L) {
    const svg = scene(theme, inner, level, title, caption, range);
    thumbs.push(svg);
    await page.setContent(`<html><body style="margin:0;background:#000">${svg}</body></html>`);
    const file = `${out}level-${String(level).padStart(2, '0')}.png`;
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
    console.log('wrote', file);
  }
  const cols = 3, tw = W / 2, th = H / 2;
  await page.setViewportSize({ width: cols * tw + 40, height: Math.ceil(thumbs.length / cols) * (th + 16) + 70 });
  await page.setContent(`<html><body style="margin:0;background:#05080f;font-family:Helvetica,Arial;color:#fff">
    <div style="padding:16px 20px 6px;font-size:22px;font-weight:bold">${sheetTitle}</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:16px 10px;padding:10px 15px">
    ${thumbs.map(s => s.replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`)).join('')}
    </div></body></html>`);
  await page.screenshot({ path: `${out}overview.png`, fullPage: true });
  console.log('wrote', `${out}overview.png`);
  await browser.close();
  await writeFile(`${out}.generated`, new Date().toISOString());
}
