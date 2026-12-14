// Phase 14 concept: arena puzzles only ice can solve (owner 2026-12-14: "some
// sort of puzzle only the ice can solve to show proficient with the ice power";
// picked 1 freeze the braziers, 2 ice stairs, 3 the cracked seal).
// Solving the round's puzzle opens the altar; you claim the power at the end
// of the wave (the shrine storyboard, ../shrine/).
// Run: node devlog/Phase_14_EarnPower/concept/ice-puzzles/make-sketches-ice-puzzles.mjs
import { writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = dirname(fileURLToPath(import.meta.url)) + '/';
const W = 900, H = 520, FLOOR = 400;
const ICE = '#9fe4ff', ICE_CORE = '#e8fbff', GOLD = '#ffcf5f', DIM = '#9fb4cc', FIRE = '#ff9a3c', STONE = '#4a5568';

let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);

const DEFS = `<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05080f"/><stop offset="1" stop-color="#0d1828"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2434"/><stop offset="1" stop-color="#0b111b"/></linearGradient>
  <linearGradient id="icecol" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2b4a66"/><stop offset="0.5" stop-color="#7fc4e8"/><stop offset="1" stop-color="#22394f"/></linearGradient>
  <linearGradient id="stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6578"/><stop offset="1" stop-color="#2e3644"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${ICE}" stop-opacity="0.7"/><stop offset="1" stop-color="${ICE}" stop-opacity="0"/></radialGradient>
  <radialGradient id="fire"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.9"/><stop offset="0.5" stop-color="${FIRE}" stop-opacity="0.5"/><stop offset="1" stop-color="${FIRE}" stop-opacity="0"/></radialGradient>
  <radialGradient id="gold"><stop offset="0" stop-color="${GOLD}" stop-opacity="0.8"/><stop offset="1" stop-color="${GOLD}" stop-opacity="0"/></radialGradient>
  <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${GOLD}"/></marker>
  <marker id="arrI" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ICE}"/></marker>
  <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>`;

const label = (x, y, t, c = GOLD, a = 'middle', s = 12, w = 'normal') => `<text x="${x}" y="${y}" fill="${c}" font-size="${s}" font-weight="${w}" text-anchor="${a}">${t}</text>`;
const arrow = (x1, y1, x2, y2, ice = false) => `<path d="M${x1},${y1} L${x2},${y2}" stroke="${ice ? ICE : GOLD}" stroke-width="${ice ? 2.5 : 1.5}" fill="none" marker-end="url(#${ice ? 'arrI' : 'arr'})"/>`;
const stars = () => Array.from({ length: 40 }, () => `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * 220).toFixed(0)}" r="${(rnd() * 1.2 + 0.3).toFixed(1)}" fill="#fff" opacity="${(rnd() * 0.5 + 0.2).toFixed(2)}"/>`).join('');
const notes = (lines) => lines.map((t, i) => label(24, FLOOR + 50 + i * 18, t, DIM, 'start', 13)).join('');

/** Side-view frame. px per metre `px`, player feet at x0. */
function side(n, title, caption, inner, lines, px, x0) {
  seed = 3 + n * 13;
  const ticks = Array.from({ length: 30 }, (_, i) => {
    const x = x0 + i * px; if (x > W - 10) return '';
    return `<line x1="${x}" y1="${FLOOR}" x2="${x}" y2="${FLOOR + (i % 2 ? 4 : 8)}" stroke="#3a4a60"/>` + (i % 2 ? '' : label(x, FLOOR + 21, `${i} m`, '#5f7590', 'middle', 11));
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${DEFS}
    <rect width="${W}" height="${H}" fill="url(#sky)"/>${stars()}
    <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="url(#floor)"/><line x1="0" y1="${FLOOR}" x2="${W}" y2="${FLOOR}" stroke="#2c3a4e"/>${ticks}
    ${inner}${notes(lines)}
    <text x="24" y="40" fill="#fff" font-size="26" font-weight="bold">${title}</text>
    <text x="24" y="66" fill="${DIM}" font-size="14">${caption}</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept sketch, side view, not final art</text></svg>`;
}

/** Stick player at feet (x, y), right hand to (hx, hy); px per metre. */
function player(x, y, px, hx, hy, { jump = false } = {}) {
  const h = (m) => y - m * px;
  const legs = jump
    ? `<line x1="${x - 6}" y1="${h(0.85)}" x2="${x - 18}" y2="${h(0.4)}"/><line x1="${x - 18}" y1="${h(0.4)}" x2="${x - 4}" y2="${h(0.05)}"/><line x1="${x - 6}" y1="${h(0.85)}" x2="${x + 10}" y2="${h(0.45)}"/><line x1="${x + 10}" y1="${h(0.45)}" x2="${x + 4}" y2="${h(0.08)}"/>`
    : `<line x1="${x - 6}" y1="${h(0.85)}" x2="${x - 18}" y2="${y}"/><line x1="${x - 6}" y1="${h(0.85)}" x2="${x + 8}" y2="${y}"/>`;
  return `<g stroke="#cfd8e6" stroke-width="${Math.max(3, px / 22)}" stroke-linecap="round" fill="none">
    <circle cx="${x - 2}" cy="${h(1.62)}" r="${px * 0.13}" fill="#cfd8e6" stroke="none"/>
    <line x1="${x - 4}" y1="${h(1.48)}" x2="${x - 6}" y2="${h(0.85)}"/>${legs}
    <line x1="${x - 4}" y1="${h(1.4)}" x2="${hx}" y2="${hy}"/></g>`;
}

/** A brazier at x (1.5 m tall bowl on a stand), lit or frozen. */
function brazier(x, px, state) {
  const top = FLOOR - 1.5 * px, bw = 0.62 * px;
  const stand = `<path d="M${x - 0.25 * px},${FLOOR} L${x - 0.12 * px},${top + 10} L${x + 0.12 * px},${top + 10} L${x + 0.25 * px},${FLOOR} Z" fill="url(#stone)"/>` +
    `<path d="M${x - bw},${top} Q${x},${top + 0.45 * px} ${x + bw},${top} Z" fill="#3a4252" stroke="#6b7689"/>`;
  if (state === 'lit') {
    return stand + `<circle cx="${x}" cy="${top - 0.25 * px}" r="${0.9 * px}" fill="url(#fire)"/>` +
      Array.from({ length: 5 }, (_, i) => `<path d="M${x + (i - 2) * 0.18 * px},${top} q${rr(-6, 6)},${-rr(0.4, 0.8) * px} ${rr(-4, 4)},${-rr(0.6, 1.0) * px}" stroke="${i % 2 ? '#ffd27a' : FIRE}" stroke-width="3" fill="none" stroke-linecap="round"/>`).join('');
  }
  // frozen: an ice cap over the bowl, icicles hanging
  return stand + `<circle cx="${x}" cy="${top - 0.1 * px}" r="${0.7 * px}" fill="url(#glow)"/>` +
    `<path d="M${x - bw},${top} L${x - bw * 0.6},${top - 0.35 * px} L${x - bw * 0.1},${top - 0.55 * px} L${x + bw * 0.4},${top - 0.4 * px} L${x + bw},${top} Z" fill="#cfefff" fill-opacity="0.55" stroke="${ICE_CORE}"/>` +
    Array.from({ length: 4 }, (_, i) => { const ix = x - bw * 0.7 + i * bw * 0.45; return `<path d="M${ix - 3},${top + 4} L${ix},${top + 4 + rr(10, 22)} L${ix + 3},${top + 4} Z" fill="${ICE_CORE}" opacity="0.8"/>`; }).join('');
}

/** The altar: a stone plinth with a sealed crystal. */
function altar(x, y, px, { open = false, sealed = 'fire' } = {}) {
  const w = 0.5 * px, top = y - 0.9 * px;
  let s = `<rect x="${x - w}" y="${top}" width="${w * 2}" height="${y - top}" fill="url(#stone)" stroke="#6b7689"/>`;
  const cy = top - 0.35 * px;
  s += `<circle cx="${x}" cy="${cy}" r="${(open ? 0.9 : 0.5) * px}" fill="url(#${open ? 'gold' : 'glow'})" opacity="${open ? 1 : 0.5}"/>` +
    `<path d="M${x},${cy - 0.3 * px} L${x + 0.15 * px},${cy} L${x},${cy + 0.25 * px} L${x - 0.15 * px},${cy} Z" fill="${open ? '#fff3c4' : '#7f9fb4'}" stroke="${open ? GOLD : '#9fb4cc'}"/>`;
  if (!open && sealed === 'fire') s += `<circle cx="${x}" cy="${cy}" r="${0.42 * px}" fill="none" stroke="${FIRE}" stroke-width="3" stroke-dasharray="6 4" opacity="0.9"/>`;
  return s;
}

const F = [];

// 0. Where it all is (top-down).
{
  seed = 5;
  const cx = 450, cy = 300, S = 7.2; // px per metre
  const P = (r, deg) => ({ x: cx + Math.sin(deg * Math.PI / 180) * r * S, y: cy - Math.cos(deg * Math.PI / 180) * r * S });
  const braziers = [67.5, 157.5, 247.5, 337.5].map((a, i) => { const p = P(21, a); return `<circle cx="${p.x}" cy="${p.y}" r="16" fill="url(#fire)"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="${FIRE}"/>${label(p.x, p.y + 24, `brazier ${i + 1}`, FIRE, 'middle', 11)}`; }).join('');
  const gates = ['N', 'E', 'S', 'W'].map((g, i) => { const p = P(26.5, i * 90); return label(p.x, p.y + 4, `gate ${g}`, '#5f7590', 'middle', 11); }).join('');
  const ledge = P(10, 315), seal = P(11, 200);
  F.push(['arena-map', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${DEFS}
    <rect width="${W}" height="${H}" fill="#070b14"/>
    <circle cx="${cx}" cy="${cy}" r="${29.5 * S}" fill="#111a27" stroke="#2c3a4e" stroke-width="6"/>
    <circle cx="${cx}" cy="${cy}" r="${24 * S}" fill="none" stroke="#223044" stroke-dasharray="4 6"/>
    ${gates}${braziers}
    <circle cx="${cx}" cy="${cy}" r="${2.1 * S}" fill="#2a3446" stroke="${ICE}" stroke-width="1.5"/>${label(cx, cy + 4, 'altar', '#cfd8e6', 'middle', 11)}
    <circle cx="${ledge.x}" cy="${ledge.y}" r="10" fill="url(#stone)" stroke="${GOLD}"/><circle cx="${ledge.x}" cy="${ledge.y - 2}" r="9" fill="url(#glow)"/>${label(ledge.x - 16, ledge.y + 4, 'broken pillar, ice core on top (puzzle 2)', GOLD, 'end', 12)}
    <circle cx="${seal.x}" cy="${seal.y}" r="12" fill="url(#glow)"/><rect x="${seal.x - 8}" y="${seal.y - 8}" width="16" height="16" fill="#9fd6f0" stroke="${ICE_CORE}"/>${label(seal.x + 18, seal.y + 4, 'cracked ice seal (puzzle 3)', ICE_CORE, 'start', 12)}
    ${label(P(21, 67.5).x + 20, P(21, 67.5).y - 22, 'puzzle 1: freeze all four', FIRE, 'start', 12)}
    <text x="24" y="40" fill="#fff" font-size="26" font-weight="bold">The arena, from above</text>
    <text x="24" y="66" fill="${DIM}" font-size="14">Uses what is already there: the four braziers (21 m out, between the gates). The altar is in the centre. Adds a seal.</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept sketch, plan view, not final art</text></svg>`]);
}

// 1. Freeze the braziers.
{
  const px = 52, x0 = 70;
  const mx = (m) => x0 + m * px;
  F.push(['1-braziers', side(1, '1. Freeze the braziers', 'The altar is sealed by fire. Put out every brazier with ice before the first one you froze thaws.',
    `${brazier(mx(7), px, 'frozen')}${label(mx(7), FLOOR - 2.45 * px, 'frozen: holds 20 s', ICE_CORE)}
     ${brazier(mx(13), px, 'lit')}${label(mx(13), FLOOR - 2.6 * px, 'still burning', FIRE)}
     <path d="M${mx(0.5)},${FLOOR - 1.35 * px} Q${mx(3.5)},${FLOOR - 2.2 * px} ${mx(6.8)},${FLOOR - 1.7 * px}" stroke="${ICE}" stroke-width="2" fill="none" stroke-dasharray="5 5"/>
     ${arrow(mx(6.2), FLOOR - 1.82 * px, mx(6.8), FLOOR - 1.68 * px, true)}${label(mx(3.6), FLOOR - 2.3 * px, 'ice shard (any level)', ICE)}
     ${player(mx(0), FLOOR, px, mx(0.5), FLOOR - 1.35 * px)}
     <g transform="translate(${W - 250},110)"><rect width="226" height="92" rx="8" fill="#0b1220" stroke="#2c3a4e"/>
       ${label(14, 24, 'Seal on the altar', DIM, 'start', 12)}
       ${[0, 1, 2, 3].map((i) => `<circle cx="${30 + i * 44}" cy="56" r="14" fill="${i < 2 ? '#cfefff' : FIRE}" opacity="${i < 2 ? 0.9 : 0.7}" stroke="${i < 2 ? ICE_CORE : '#ffd27a'}"/>`).join('')}
       ${label(113, 84, '2 of 4 frozen', ICE_CORE, 'middle', 11)}</g>`,
    ['Skill: aiming at range. A brazier is 21 m out, ice reaches 8.5-10 m, so you have to move round the arena between enemies.',
      'Each frozen brazier thaws after 20 s. Freeze all four in time and the fire seal on the altar goes out.',
      'Feel: hiss and a crackle of ice; the seal on the altar shows how many are frozen.'], px, x0)]);
}

// 2. Ice stairs (owner 2026-12-14, after the Quest test of the ice step: "we
// have pillars around the game and broken ones, can we use the pillars as
// where we should reach to obtain ice pillars to put into the altar").
// The real broken cover pillar: (-7.1, -7.1), 10 m NW of the centre, collider
// top 2.04 m (1.74 shaft + 0.3 plinth), flat, 1.9 m wide. Jump 1.5 m.
{
  const px = 62, x0 = 60;
  const mx = (m) => x0 + m * px, my = (m) => FLOOR - m * px;
  const step = `<path d="M${mx(4.4)},${FLOOR} L${mx(4.4)},${my(1.1)} L${mx(4.65)},${my(1.25)} L${mx(5.15)},${my(1.2)} L${mx(5.4)},${my(1.05)} L${mx(5.4)},${FLOOR} Z" fill="url(#icecol)" stroke="${ICE_CORE}" stroke-width="1.5"/>
    <rect x="${mx(4.4)}" y="${my(1.12)}" width="${px}" height="8" fill="${ICE_CORE}" opacity="0.5"/>`;
  // broken pillar: plinth 1.9 m wide x 0.3, shaft ~1.4 m wide, jagged top near 2.0 m
  const pc = 7.2;
  const pillar = `<rect x="${mx(pc - 0.95)}" y="${my(0.3)}" width="${1.9 * px}" height="${0.3 * px}" fill="url(#stone)" stroke="#6b7689"/>
    <path d="M${mx(pc - 0.7)},${my(0.3)} L${mx(pc - 0.7)},${my(1.95)} L${mx(pc - 0.4)},${my(2.04)} L${mx(pc - 0.1)},${my(1.7)} L${mx(pc + 0.2)},${my(1.98)} L${mx(pc + 0.5)},${my(1.75)} L${mx(pc + 0.7)},${my(1.9)} L${mx(pc + 0.7)},${my(0.3)} Z" fill="url(#stone)" stroke="#6b7689"/>
    <rect x="${mx(pc - 0.7)}" y="${my(1.15)}" width="${1.4 * px}" height="5" fill="${ICE}" opacity="0.35"/>`;
  const cy = my(2.45);
  const core = `<circle cx="${mx(pc)}" cy="${cy}" r="${0.6 * px}" fill="url(#glow)"/>
    <path d="M${mx(pc)},${cy - 0.32 * px} L${mx(pc + 0.13)},${cy} L${mx(pc)},${cy + 0.3 * px} L${mx(pc - 0.13)},${cy} Z" fill="${ICE_CORE}" stroke="#fff"/>`;
  F.push(['2-stairs', side(2, '2. Climb the broken pillar', 'An ice core sits on a broken pillar, too high to jump. Raise an ice step, climb up, take the core to the altar.',
    `${pillar}${core}${label(mx(pc), cy - 0.55 * px, 'ice core: squeeze to take it', ICE_CORE)}
     ${label(mx(pc + 1.1), my(1.6), 'broken pillar', DIM, 'start')}${label(mx(pc + 1.1), my(1.35), 'top 2.0 m: too high', '#5f7590', 'start')}
     ${step}${label(mx(4.9), my(1.5), 'ice step 1.2 m, 15 s', ICE_CORE)}
     <ellipse cx="${mx(4.9)}" cy="${FLOOR + 3}" rx="${0.75 * px}" ry="5" fill="none" stroke="${ICE}" opacity="0.8"/>
     <path d="M${mx(1.4)},${my(0.3)} Q${mx(2.9)},${my(2.6)} ${mx(4.7)},${my(1.25)}" stroke="${GOLD}" stroke-width="1.5" fill="none" stroke-dasharray="4 4" marker-end="url(#arr)"/>
     <path d="M${mx(5.1)},${my(1.25)} Q${mx(5.8)},${my(3.3)} ${mx(6.7)},${my(2.08)}" stroke="${GOLD}" stroke-width="1.5" fill="none" stroke-dasharray="4 4" marker-end="url(#arr)"/>
     ${label(mx(2.6), my(2.35), '1. jump (A) onto the step', GOLD)}${label(mx(5.5), my(3.2), '2. jump to the top', GOLD)}
     ${player(mx(1.2), FLOOR, px, mx(1.7), my(1.2))}
     <g transform="translate(${W - 238},96)"><rect width="222" height="104" rx="8" fill="#0b1220" stroke="#2c3a4e"/>
       ${label(14, 22, '3. carry it to the centre', GOLD, 'start', 12)}
       <circle cx="40" cy="64" r="16" fill="url(#glow)"/><path d="M40,52 L47,64 L40,76 L33,64 Z" fill="${ICE_CORE}"/>
       ${arrow(64, 64, 130, 64)}${label(97, 56, '10 m', DIM, 'middle', 11)}
       <rect x="146" y="58" width="44" height="34" fill="url(#stone)" stroke="#6b7689"/><circle cx="168" cy="50" r="14" fill="url(#gold)"/>
       ${label(168, 100, 'altar opens', GOLD, 'middle', 11)}</g>`,
    ['Skill: placing ice exactly. Aim a level 5+ cast so the pillar line crosses the frost mark at the pillar\'s foot.',
      'The step holds you 15 s: jump on, jump to the top, squeeze the ice core to take it. Then bring it to the altar in the centre.',
      'Uses the real broken pillar 10 m from the centre (NW). Miss the mark: no step, try again after the cooldown.'], px, x0)]);
}

// 3. The cracked seal.
{
  const px = 60, x0 = 80;
  const mx = (m) => x0 + m * px, my = (m) => FLOOR - m * px;
  const wallX = mx(8);
  const cracks = Array.from({ length: 7 }, () => { let x = wallX + rr(10, 60), y = my(rr(0.4, 2.4)); let d = `M${x},${y}`; for (let k = 0; k < 4; k++) { x += rr(-10, 10); y += rr(6, 16); d += ` L${x.toFixed(1)},${y.toFixed(1)}`; } return `<path d="${d}" stroke="${ICE_CORE}" stroke-width="1.2" fill="none" opacity="0.8"/>`; }).join('');
  F.push(['3-seal', side(3, '3. Shatter the cracked seal', 'A wall of old ice blocks the altar. Weak hits bounce off. Only a full charge breaks it.',
    `<rect x="${wallX}" y="${my(2.8)}" width="${0.9 * px}" height="${2.8 * px}" fill="#9fd6f0" fill-opacity="0.45" stroke="${ICE_CORE}" stroke-width="2"/>${cracks}
     ${label(wallX + 0.45 * px, my(2.95), 'ice seal', ICE_CORE)}
     ${altar(mx(10.6), FLOOR, px, { sealed: 'none' })}
     ${arrow(mx(0.6), my(1.3), wallX - 4, my(1.35), true)}
     <circle cx="${mx(0.6)}" cy="${my(1.3)}" r="26" fill="url(#glow)"/>
     ${[0, 1, 2, 3, 4].map((i) => `<path d="M${mx(0.6) + Math.cos(i * 1.26) * 30},${my(1.3) + Math.sin(i * 1.26) * 30} a30,30 0 0,1 ${Math.cos(i * 1.26 + 1.1) * 30 - Math.cos(i * 1.26) * 30},${Math.sin(i * 1.26 + 1.1) * 30 - Math.sin(i * 1.26) * 30}" stroke="${ICE}" stroke-width="3" fill="none"/>`).join('')}
     ${label(mx(0.6), my(2.05), 'full charge ring', ICE)}
     ${label(mx(4.4), my(1.55), 'only your top level breaks it', GOLD)}
     <g transform="translate(${W - 300},96)"><rect width="276" height="70" rx="8" fill="#0b1220" stroke="#2c3a4e"/>
       ${label(14, 24, 'weaker hit:', DIM, 'start', 12)}${label(96, 24, 'a crack, a dull clink, heals in 5 s', DIM, 'start', 12)}
       ${label(14, 50, 'full charge:', ICE_CORE, 'start', 12)}${label(96, 50, 'the seal bursts into chunks', ICE_CORE, 'start', 12)}</g>
     ${player(mx(0), FLOOR, px, mx(0.6), my(1.3))}`,
    ['Skill: charging under pressure. Hold the trigger to your top level while enemies close in, then let go on the seal.',
      'Overcharge backfires (as now), so you must let go in time. Feel: the full-charge buzz, then a heavy crack.',
      'The bar to break rises as you earn more levels, so it always means "your best charge".'], px, x0)]);
}

// 4. The ice ladder: each puzzle uses the ice you have to earn the next form
// (owner 2026-12-14: freeze the fire -> stronger spell; later, pillars;
// finally unlock the Ice Crown).
{
  const stages = [
    { form: 'SHARDS', lv: 'levels 1-4', puzzle: 'Freeze the braziers', how: 'shards put out the fire on the altar', gets: 'next shard level; the 4th altar gives the first pillar (L5)', c: ICE },
    { form: 'PILLARS', lv: 'levels 5-8', puzzle: 'Build ice stairs', how: 'a pillar is the step up to the altar ledge', gets: 'next pillar level, up to L8', c: ICE_CORE },
    { form: 'ICE CROWN', lv: 'levels 9-10', puzzle: 'Shatter the cracked seal', how: 'only your best charge (L8) breaks it', gets: 'the Glacial Crown (L9), then L10', c: GOLD },
  ];
  const body = stages.map((st, i) => {
    const x = 40 + i * 284, y = 110;
    return `<rect x="${x}" y="${y}" width="256" height="300" rx="10" fill="#0e1a2a" stroke="${st.c}" stroke-opacity="0.6"/>
      ${label(x + 128, y + 34, st.form, st.c, 'middle', 22, 'bold')}${label(x + 128, y + 56, st.lv, DIM, 'middle', 13)}
      <line x1="${x + 20}" y1="${y + 74}" x2="${x + 236}" y2="${y + 74}" stroke="#223044"/>
      ${label(x + 20, y + 104, 'Puzzle', '#5f7590', 'start', 12)}${label(x + 20, y + 126, st.puzzle, '#fff', 'start', 16, 'bold')}
      ${label(x + 20, y + 148, st.how, DIM, 'start', 12)}
      ${label(x + 20, y + 190, 'Open the altar, claim', '#5f7590', 'start', 12)}
      ${label(x + 20, y + 212, st.gets.split('; ')[0], GOLD, 'start', 13)}${st.gets.includes('; ') ? label(x + 20, y + 232, st.gets.split('; ')[1], GOLD, 'start', 13) : ''}
      ${i < 2 ? arrow(x + 258, y + 150, x + 282, y + 150) : ''}`;
  }).join('');
  F.push(['4-ladder', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${DEFS}
    <rect width="${W}" height="${H}" fill="#070b14"/>${body}
    ${label(40, 450, 'Each puzzle uses the ice you have now to earn the next, stronger form.', GOLD, 'start', 14)}
    ${label(40, 474, 'Solve it during a wave and the altar opens; claim the power at the end of the wave.', DIM, 'start', 13)}
    <text x="24" y="40" fill="#fff" font-size="26" font-weight="bold">The ice ladder: shards, then pillars, then the crown</text>
    <text x="24" y="66" fill="${DIM}" font-size="14">You start with one shard. Every puzzle you solve makes your ice stronger.</text>
    <text x="${W - 16}" y="${H - 12}" fill="#4a5d75" font-size="11" text-anchor="end">concept, not final</text></svg>`]);
}

// ---- render -----------------------------------------------------------------
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
for (const [i, [name, svg]] of F.entries()) {
  await page.setContent(`<html><body style="margin:0;background:#000">${svg}</body></html>`);
  const file = `${OUT}${String(i).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
  console.log('wrote', file);
}
const cols = 2, tw = W / 2, th = H / 2;
await page.setViewportSize({ width: cols * tw + 40, height: Math.ceil(F.length / cols) * (th + 16) + 70 });
await page.setContent(`<html><body style="margin:0;background:#05080f;font-family:Helvetica,Arial;color:#fff">
  <div style="padding:16px 20px 6px;font-size:22px;font-weight:bold">Ice puzzles in the arena (proposal)</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:16px 10px;padding:10px 15px">
  ${F.map(([, s]) => s.replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`)).join('')}
  </div></body></html>`);
await page.screenshot({ path: `${OUT}overview.png`, fullPage: true });
console.log('wrote', `${OUT}overview.png`);
await browser.close();
await writeFile(`${OUT}.generated`, new Date().toISOString());
