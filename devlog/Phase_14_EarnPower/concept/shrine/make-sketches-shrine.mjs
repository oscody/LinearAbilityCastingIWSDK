// Phase 14 concept storyboard: the ice shrine and the claim moment (owner
// 2026-12-14: "sketch the shrine and the claim moment first for your approval").
// Same look as the spell sketches (dark sky, metre scale), but a storyboard:
// one frame per beat, then a timeline. Not final art.
// Run: node devlog/Phase_14_EarnPower/concept/shrine/make-sketches-shrine.mjs
import { writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = dirname(fileURLToPath(import.meta.url)) + '/';
const W = 900, H = 520, FLOOR = 380, PX = 110; // close-up side view: 110 px per metre
const X0 = 150; // the player's feet
const mx = (metres) => X0 + metres * PX;
const my = (metres) => FLOOR - metres * PX;

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);

const ICE = '#9fe4ff', ICE_CORE = '#e8fbff', GOLD = '#ffcf5f', DIM = '#9fb4cc';

const DEFS = `<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05080f"/><stop offset="1" stop-color="#0d1828"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2434"/><stop offset="1" stop-color="#0b111b"/></linearGradient>
  <linearGradient id="pillar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2b4a66"/><stop offset="0.5" stop-color="#5fa6cf"/><stop offset="1" stop-color="#22394f"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${ICE}" stop-opacity="0.7"/><stop offset="1" stop-color="${ICE}" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowHot"><stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="0.4" stop-color="${ICE}" stop-opacity="0.6"/><stop offset="1" stop-color="${ICE}" stop-opacity="0"/></radialGradient>
  <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${GOLD}"/></marker>
  <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="1.4"/></filter>
</defs>`;

// ---- pieces -----------------------------------------------------------------
/** The player, side view, right hand out at (hx, hy) metres from the feet. */
function player({ hx = 0.45, hy = 1.2, glowArm = 0, gloveFrost = 0 } = {}) {
  const x = X0, f = FLOOR;
  const sh = { x: x - 4, y: f - 1.42 * PX }; // shoulder
  const hand = { x: mx(hx), y: my(hy) };
  const el = { x: (sh.x + hand.x) / 2 + 4, y: (sh.y + hand.y) / 2 + 14 }; // elbow
  const arm = `M${sh.x},${sh.y} L${el.x},${el.y} L${hand.x},${hand.y}`;
  const glow = glowArm > 0
    ? `<path d="${arm}" stroke="${ICE}" stroke-width="${14 * glowArm}" fill="none" opacity="${0.55 * glowArm}" filter="url(#blur)" stroke-linecap="round"/>`
    : '';
  const frost = gloveFrost > 0
    ? `<circle cx="${hand.x}" cy="${hand.y}" r="${16 * gloveFrost}" fill="url(#glow)"/>` +
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3, l = 9 * gloveFrost;
        return `<line x1="${hand.x}" y1="${hand.y}" x2="${(hand.x + Math.cos(a) * l).toFixed(1)}" y2="${(hand.y + Math.sin(a) * l).toFixed(1)}" stroke="${ICE_CORE}" stroke-width="1.2" opacity="0.9"/>`;
      }).join('')
    : '';
  return `<g stroke="#cfd8e6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <circle cx="${x - 2}" cy="${f - 1.62 * PX}" r="15" fill="#cfd8e6" stroke="none"/>
    <rect x="${x + 8}" y="${f - 1.66 * PX}" width="14" height="10" rx="3" fill="#cfd8e6" stroke="none"/>
    <line x1="${x - 4}" y1="${f - 1.48 * PX}" x2="${x - 6}" y2="${f - 0.85 * PX}"/>
    <line x1="${x - 6}" y1="${f - 0.85 * PX}" x2="${x - 22}" y2="${f}"/>
    <line x1="${x - 6}" y1="${f - 0.85 * PX}" x2="${x + 10}" y2="${f}"/>
  </g>${glow}<path d="${arm}" stroke="#cfd8e6" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="${hand.x - 8}" y="${hand.y - 6}" width="18" height="12" rx="4" fill="#cfd8e6" transform="rotate(-10 ${hand.x} ${hand.y})"/>${frost}`;
}

/** An ice shrine at metre `at`: a hexagonal pillar (1.0 m) and a floating crystal at 1.2 m. */
function shrine(at, { rise = 1, bright = 0.5, preview = '', name = '', sink = 0, cracked = false } = {}) {
  const top = 1.0 * rise - sink, cx = mx(at), w = 0.36 * PX;
  const pillarTop = my(top), crystalY = my(top + 0.22);
  const pillar = `<path d="M${cx - w / 2},${FLOOR} L${cx - w / 2},${pillarTop + 8} L${cx - w / 2 + 8},${pillarTop} L${cx + w / 2 - 8},${pillarTop} L${cx + w / 2},${pillarTop + 8} L${cx + w / 2},${FLOOR} Z" fill="url(#pillar)" stroke="${ICE}" stroke-width="1.2" opacity="0.95"/>` +
    `<path d="M${cx - 6},${pillarTop + 14} l6,14 l-4,12 l7,16" stroke="${ICE_CORE}" stroke-width="1" fill="none" opacity="0.5"/>` +
    // rune band
    `<line x1="${cx - w / 2}" y1="${pillarTop + 26}" x2="${cx + w / 2}" y2="${pillarTop + 26}" stroke="${ICE}" stroke-width="2" opacity="${0.4 + bright * 0.6}"/>`;
  const s = 26; // crystal half-height px
  const crystal = cracked ? '' :
    `<circle cx="${cx}" cy="${crystalY}" r="${40 + bright * 40}" fill="url(#glow)" opacity="${0.4 + bright * 0.6}"/>` +
    `<path d="M${cx},${crystalY - s} L${cx + 15},${crystalY - 4} L${cx + 8},${crystalY + s} L${cx - 8},${crystalY + s} L${cx - 15},${crystalY - 4} Z" fill="#cfefff" fill-opacity="${0.25 + bright * 0.35}" stroke="${ICE_CORE}" stroke-width="1.5"/>` +
    preview;
  const nameTag = name ? `<text x="${cx}" y="${crystalY - s - 16}" fill="${ICE_CORE}" font-size="14" font-weight="bold" text-anchor="middle">${name}</text>` : '';
  return pillar + crystal + nameTag;
}

/** Tiny shards splitting inside a crystal at metre `at` (the "Split Shards" preview). */
const splitPreview = (at, top = 1.22) => {
  const cx = mx(at), cy = my(top);
  return `<g stroke="${ICE_CORE}" stroke-width="1.6" stroke-linecap="round">
    <line x1="${cx - 9}" y1="${cy + 4}" x2="${cx - 1}" y2="${cy}"/>
    <line x1="${cx}" y1="${cy}" x2="${cx + 8}" y2="${cy - 6}"/><line x1="${cx}" y1="${cy}" x2="${cx + 8}" y2="${cy + 6}"/></g>`;
};

const snowflakes = (n, a, b, top = 2.2) => Array.from({ length: n }, () => {
  const x = mx(rr(a, b)), y = my(rr(0.2, top)), r = rr(1, 2.4);
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${ICE_CORE}" opacity="${rr(0.4, 0.9).toFixed(2)}"/>`;
}).join('');

const floorRing = (at, r, color, w = 3, o = 0.85) => `<ellipse cx="${mx(at)}" cy="${FLOOR + 2}" rx="${r * PX}" ry="${Math.max(3, r * 9)}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${o}"/>`;
const label = (x, y, text, color = GOLD, anchor = 'middle', size = 12) => `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}">${text}</text>`;
const arrow = (x1, y1, x2, y2) => `<path d="M${x1},${y1} L${x2},${y2}" stroke="${GOLD}" stroke-width="1.5" fill="none" marker-end="url(#arr)"/>`;
/** "Feel / hear" notes, bottom-left, under the floor line. */
const senses = (lines) => lines.map((t, i) => label(24, FLOOR + 74 + i * 18, t, DIM, 'start', 13)).join('');

/** Side-view frame. */
function frame(n, title, caption, inner, { dim = 0, sense = [] } = {}) {
  seed = 7 + n;
  const stars = Array.from({ length: 40 }, () => `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * 200).toFixed(0)}" r="${(rnd() * 1.2 + 0.3).toFixed(1)}" fill="#ffffff" opacity="${(rnd() * 0.5 + 0.2).toFixed(2)}"/>`).join('');
  const ticks = Array.from({ length: 7 }, (_, i) => `<line x1="${mx(i)}" y1="${FLOOR}" x2="${mx(i)}" y2="${FLOOR + 8}" stroke="#3a4a60"/>${label(mx(i), FLOOR + 22, `${i} m`, '#5f7590')}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${DEFS}
    <rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}
    <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="url(#floor)"/>
    <line x1="0" y1="${FLOOR}" x2="${W}" y2="${FLOOR}" stroke="#2c3a4e"/>${ticks}
    ${dim ? `<rect width="${W}" height="${H}" fill="#02040a" opacity="${dim}"/>` : ''}
    ${inner}
    ${senses(sense)}
    <text x="24" y="40" fill="#ffffff" font-size="26" font-weight="bold">${n}. ${title}</text>
    <text x="24" y="66" fill="${DIM}" font-size="14">${caption}</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept sketch, side view, not final art</text>
  </svg>`;
}

/** Bare frame with no floor (top-down plan, timeline). */
function plain(n, title, caption, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${DEFS}
    <rect width="${W}" height="${H}" fill="#070b14"/>
    ${inner}
    <text x="24" y="40" fill="#ffffff" font-size="26" font-weight="bold">${n}. ${title}</text>
    <text x="24" y="66" fill="${DIM}" font-size="14">${caption}</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept sketch, not final art</text>
  </svg>`;
}

// ---- frames -----------------------------------------------------------------
const F = [];

// 1. Wave cleared: the last imp shatters, the floor wakes.
F.push(['wave-cleared', frame(1, 'Wave cleared', 'The last imp shatters. The music drops out. A frost rune ring spreads across the floor in front of you.',
  `${floorRing(1.6, 1.4, ICE, 2, 0.35)}${floorRing(1.6, 0.9, ICE, 1.5, 0.55)}${floorRing(1.6, 0.45, ICE, 1, 0.7)}
   ${Array.from({ length: 14 }, () => { const a = rr(-Math.PI, 0), l = rr(10, 40), x = mx(5.2), y = my(0.6); return `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(a) * l).toFixed(1)}" y2="${(y + Math.sin(a) * l).toFixed(1)}" stroke="${ICE_CORE}" stroke-width="2"/>`; }).join('')}
   <circle cx="${mx(5.2)}" cy="${my(0.6)}" r="30" fill="url(#glow)"/>
   ${label(mx(5.2), my(1.05), 'last imp shatters')}
   ${label(mx(1.6), FLOOR + 44, 'rune ring grows out from 1.5 m ahead')}
   ${player()}`,
  { sense: ['Hear: a long, falling chime; the battle hum fades out.', 'Feel: one soft pulse in both hands.'] })]);

// 2. Shrines rise (top-down plan).
{
  const cx = 450, cy = 440, S = 170; // px per metre in the plan
  const at = (deg, r) => ({ x: cx + Math.sin(deg * Math.PI / 180) * r * S, y: cy - Math.cos(deg * Math.PI / 180) * r * S });
  const picks = [[-42, 'Split Shards', 'each shard splits in two'], [0, 'Deeper Charge', 'hold to charge one level higher'], [42, 'Frozen Ground', 'shards leave ice that slows imps']];
  const shrines = picks.map(([deg, name, what]) => {
    const p = at(deg, 1.5);
    return `<circle cx="${p.x}" cy="${p.y}" r="34" fill="url(#glow)"/><polygon points="${Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return `${(p.x + Math.cos(a) * 16).toFixed(1)},${(p.y + Math.sin(a) * 16).toFixed(1)}`; }).join(' ')}" fill="#5fa6cf" stroke="${ICE_CORE}" stroke-width="1.5"/>
      ${label(p.x, p.y - 44, name, ICE_CORE, 'middle', 14)}${label(p.x, p.y - 28, what, DIM, 'middle', 11)}`;
  }).join('');
  const fov = `<path d="M${cx},${cy} L${at(-55, 2.1).x},${at(-55, 2.1).y} A ${2.1 * S} ${2.1 * S} 0 0 1 ${at(55, 2.1).x},${at(55, 2.1).y} Z" fill="${ICE}" opacity="0.05"/>`;
  F.push(['shrines-rise', plain(2, 'Three ice shrines rise', 'Seen from above. They grind up out of the floor in an arc, 1.5 m away: one step, or a lean, to reach. All three in view at once.',
    `<circle cx="${cx}" cy="${cy}" r="${1.5 * S}" fill="none" stroke="#2c3a4e" stroke-dasharray="4 5"/>
     ${label(cx + 1.5 * S + 6, cy + 4, '1.5 m', '#5f7590', 'start')}
     ${fov}${label(at(-58, 2.1).x, at(-58, 2.1).y, '±42°: a small head turn', '#5f7590', 'end')}
     ${shrines}
     <circle cx="${cx}" cy="${cy}" r="14" fill="#cfd8e6"/><path d="M${cx - 6},${cy - 12} L${cx},${cy - 24} L${cx + 6},${cy - 12}" fill="#cfd8e6"/>
     ${label(cx, cy + 34, 'you', '#cfd8e6')}
     ${label(cx, 100, 'Three different ice upgrades (examples). Pick one; the other two sink back into the floor.', GOLD)}`)]);
}

// 3. Choosing: hand near the crystal.
F.push(['choose', frame(3, 'Reach toward one', 'Each crystal plays a tiny preview of its upgrade inside it. As your hand gets close it brightens and hums.',
  `${floorRing(1.5, 0.5, ICE, 1.5, 0.5)}
   ${shrine(1.5, { bright: 0.75, preview: splitPreview(1.5), name: 'Split Shards' })}
   ${label(mx(1.5), my(1.22) + 48, 'preview: a shard splitting, on loop', DIM)}
   ${shrine(3.6, { bright: 0.35, name: 'Deeper Charge' })}
   ${shrine(5.4, { bright: 0.35, name: 'Frozen Ground' })}
   ${label(mx(4.5), my(1.75), '(the other two, further round the arc)', '#5f7590')}
   ${arrow(mx(0.62), my(1.3), mx(1.25), my(1.24))}
   ${player({ hx: 0.55, hy: 1.25 })}`,
  { sense: ['Feel: a faint buzz that grows as your hand nears the crystal.', 'Hear: each crystal has its own soft note; the near one gets louder.'] })]);

// 4. Claim: hand in, trigger held, time slows.
F.push(['claim', frame(4, 'Claim it', 'Push your hand into the crystal and squeeze the trigger. Time slows: snow hangs in the air, the world dims, the other shrines sink.',
  `${snowflakes(40, 0.2, 6)}
   ${shrine(1.5, { bright: 1, preview: splitPreview(1.5), name: '' })}
   <circle cx="${mx(1.5)}" cy="${my(1.22)}" r="70" fill="url(#glowHot)" opacity="0.8"/>
   ${shrine(3.6, { bright: 0.1, sink: 0.55 })}${shrine(5.4, { bright: 0.1, sink: 0.7 })}
   ${arrow(mx(3.6) + 30, my(0.6), mx(3.6) + 30, my(0.2))}${arrow(mx(5.4) + 30, my(0.45), mx(5.4) + 30, my(0.05))}
   ${label(mx(4.5), my(0.95), 'sinking', '#5f7590')}
   ${label(mx(3), my(2.1), 'snow stops falling and hangs', DIM)}
   ${player({ hx: 1.3, hy: 1.22 })}`,
  { dim: 0.35, sense: ['Hold the trigger 0.5 s to confirm (a quick touch does nothing, so no accidental picks).', 'Hear: everything muffles, like going under water. Feel: a steady low buzz.'] })]);

// 5. Power pours up your arm.
{
  // a frost spiral from the hand to the shoulder
  const hand = { x: mx(1.3), y: my(1.22) }, sh = { x: X0 - 4, y: FLOOR - 1.42 * PX };
  let d = `M${hand.x},${hand.y}`;
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, x = hand.x + (sh.x - hand.x) * t, y = hand.y + (sh.y - hand.y) * t + Math.sin(t * Math.PI * 7) * 10;
    d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
  }
  const motes = Array.from({ length: 22 }, () => { const t = rnd(); return `<circle cx="${(hand.x + (sh.x - hand.x) * t + rr(-8, 8)).toFixed(1)}" cy="${(hand.y + (sh.y - hand.y) * t + rr(-14, 14)).toFixed(1)}" r="${rr(1.2, 2.6).toFixed(1)}" fill="${ICE_CORE}"/>`; }).join('');
  F.push(['pour', frame(5, 'Power pours up your arm', 'The crystal drains into your hand. Frost spirals up your arm to your shoulder over 1.5 s, getting brighter.',
    `${snowflakes(40, 0.2, 6)}
     ${shrine(1.5, { bright: 0.3, preview: '' })}
     ${player({ hx: 1.3, hy: 1.22, glowArm: 1 })}
     <path d="${d}" stroke="${ICE}" stroke-width="8" fill="none" opacity="0.5" filter="url(#blur)"/>
     <path d="${d}" stroke="${ICE_CORE}" stroke-width="2" fill="none"/>${motes}
     ${arrow(hand.x - 30, hand.y - 40, sh.x + 30, sh.y - 30)}
     ${label((hand.x + sh.x) / 2, sh.y - 48, 'hand → shoulder, 1.5 s', GOLD)}
     ${label(mx(1.5), my(1.22) + 50, 'crystal fades as it empties', DIM)}`,
    { dim: 0.35, sense: ['Hear: the charge hum, rising in pitch all the way up (the sound you already know from charging).', 'Feel: the rumble climbs from soft to strong, like a full charge.'] })]);
}

// 6. Burst: the power lands.
F.push(['burst', frame(6, 'Burst', 'A frost ring bursts out across the floor, time snaps back, and the shrine crumbles. Frost stays on your glove: you can see you are stronger.',
  `${floorRing(0.9, 2.9, ICE, 4, 0.9)}${floorRing(0.9, 2.2, ICE_CORE, 2, 0.6)}${floorRing(0.9, 1.4, ICE, 1.5, 0.4)}
   ${Array.from({ length: 18 }, () => { const x = mx(rr(0.9, 2.2)), y = my(rr(0, 0.5)); return `<path d="M${x.toFixed(1)},${y.toFixed(1)} l${rr(-6, 6).toFixed(1)},${rr(-14, -6).toFixed(1)} l${rr(4, 8).toFixed(1)},${rr(2, 8).toFixed(1)} z" fill="#7fb8d9" opacity="0.8"/>`; }).join('')}
   ${label(mx(1.8), my(0.7), 'shrine crumbles into ice chunks', DIM)}
   <circle cx="${mx(0.45)}" cy="${my(1.2)}" r="44" fill="url(#glowHot)" opacity="0.6"/>
   ${player({ hx: 0.45, hy: 1.2, gloveFrost: 1.4 })}
   ${arrow(mx(0.45) + 70, my(1.55), mx(0.45) + 16, my(1.28))}
   ${label(mx(0.45) + 74, my(1.58), 'frost stays on the glove (grows with every claim)', GOLD, 'start')}
   ${label(mx(4.6), my(2.1), '"Split Shards"  +  "Next wave in 5"', ICE_CORE, 'middle', 15)}`,
  { sense: ['Hear: a deep crack and a bright shimmer, then the music comes back.', 'Feel: one strong thump in the hand, then quiet.'] })]);

// 7. Timeline.
{
  const L = 110, R = W - 50, T = 130, B = 420, sec = (s) => L + (s / 5) * (R - L);
  const lane = (y0, h, name, color, pts) => {
    const d = pts.map(([s, v], i) => `${i ? 'L' : 'M'}${sec(s).toFixed(1)},${(y0 + h - v * h).toFixed(1)}`).join(' ');
    return `<line x1="${L}" y1="${y0 + h}" x2="${R}" y2="${y0 + h}" stroke="#223044"/>${label(L - 10, y0 + h - 4, name, color, 'end', 12)}<path d="${d}" stroke="${color}" stroke-width="2.5" fill="none"/>`;
  };
  const beats = [[0, 'hand in + trigger'], [0.5, 'confirmed'], [2.0, 'burst'], [2.6, 'back to normal'], [5, 'next wave']];
  const marks = beats.map(([s, t]) => `<line x1="${sec(s)}" y1="${T - 8}" x2="${sec(s)}" y2="${B + 6}" stroke="#2c3a4e" stroke-dasharray="3 4"/>${label(sec(s), T - 14, t, GOLD, 'middle', 11)}`).join('');
  const axis = Array.from({ length: 6 }, (_, s) => label(sec(s), B + 22, `${s} s`, '#5f7590')).join('');
  F.push(['timeline', plain(7, 'The claim, second by second', 'About 2.5 s from touch to burst, then a few seconds before the next wave. Let go before 0.5 s and nothing happens.',
    `${marks}${axis}
     ${lane(T, 50, 'game speed', '#cfd8e6', [[0, 1], [0.5, 0.25], [2.0, 0.25], [2.3, 1], [5, 1]])}
     ${lane(T + 75, 50, 'hum pitch', ICE, [[0, 0.2], [0.5, 0.3], [2.0, 1], [2.05, 0], [5, 0]])}
     ${lane(T + 150, 50, 'rumble', GOLD, [[0, 0.15], [0.5, 0.25], [2.0, 0.8], [2.02, 1], [2.15, 0], [5, 0]])}
     ${lane(T + 225, 50, 'world dim', '#7f8fa6', [[0, 0], [0.5, 0.6], [2.0, 0.6], [2.6, 0], [5, 0]])}`)]);
}

// ---- render -----------------------------------------------------------------
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
for (const [i, [name, svg]] of F.entries()) {
  await page.setContent(`<html><body style="margin:0;background:#000">${svg}</body></html>`);
  const file = `${OUT}${String(i + 1).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
  console.log('wrote', file);
}
const cols = 2, tw = W / 2, th = H / 2;
await page.setViewportSize({ width: cols * tw + 40, height: Math.ceil(F.length / cols) * (th + 16) + 70 });
await page.setContent(`<html><body style="margin:0;background:#05080f;font-family:Helvetica,Arial;color:#fff">
  <div style="padding:16px 20px 6px;font-size:22px;font-weight:bold">Ice shrine and the claim moment (storyboard, proposal)</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:16px 10px;padding:10px 15px">
  ${F.map(([, s]) => s.replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`)).join('')}
  </div></body></html>`);
await page.screenshot({ path: `${OUT}overview.png`, fullPage: true });
console.log('wrote', `${OUT}overview.png`);
await browser.close();
await writeFile(`${OUT}.generated`, new Date().toISOString());
