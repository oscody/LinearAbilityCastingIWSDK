import assert from 'node:assert/strict';
import test from 'node:test';
import { COL, COLS, PlayLog, runName } from '../src/debug/playLog.js';
import { handMeetings, leftPulls, quantile, summary } from '../src/debug/playLogStats.js';

/** A log from plain objects: every column not named is 0; `vr`, `wave` default to fighting. */
function logOf(frames) {
  const rows = new Float32Array(frames.length * COLS.length);
  frames.forEach((fr, r) => {
    const row = { vr: 1, wave: 1, t: r / 90, frameMs: 1000 / 90, handGap: 0.5, ...fr };
    for (const k in row) { assert.ok(k in COL, k); rows[r * COLS.length + COL[k]] = row[k]; }
  });
  return { rows, cols: [...COLS] };
}

test('the log holds rows, hands them over once, and counts what it drops', () => {
  const log = new PlayLog(3);
  for (let k = 0; k < 2; k++) { const o = log.next(); log.buf[o + COL.t] = k + 1; }
  const out = log.take();
  assert.equal(out.length, 2 * COLS.length);
  assert.equal(out[COL.t], 1);
  assert.equal(out[COLS.length + COL.t], 2);
  assert.equal(log.take(), null);
  for (let k = 0; k < 4; k++) log.next();
  assert.equal(log.dropped, 3);
  assert.equal(log.n, 1);
});

test('a run is named by when it started, and nothing else', () => {
  assert.equal(runName(new Date(2026, 11, 19, 9, 5, 7)), '20261219-090507');
});

test('hands meeting: one visit is one meeting, however long it lasts', () => {
  const far = { handGap: 0.5 }, near = { handGap: 0.1 };
  const log = logOf([far, near, near, near, far, far, near, far]);
  assert.equal(handMeetings(log, 0.12).meetings, 2);
  assert.equal(handMeetings(log, 0.08).meetings, 0);
});

test('hands meeting: a gap wobbling on the limit is still one meeting', () => {
  const log = logOf([{ handGap: 0.5 }, { handGap: 0.11 }, { handGap: 0.13 }, { handGap: 0.11 }, { handGap: 0.5 }]);
  assert.equal(handMeetings(log, 0.12).meetings, 1);
});

test('hands meeting: counted with the right trigger, and with both in the same frame', () => {
  const log = logOf([
    { handGap: 0.1, rightTrigger: 1 }, { handGap: 0.5 },
    { handGap: 0.1, rightTrigger: 1, leftTrigger: 1 }, { handGap: 0.5 },
    { handGap: 0.1, leftTrigger: 1 }, { handGap: 0.1, rightTrigger: 1 }, { handGap: 0.5 },
  ]);
  const m = handMeetings(log, 0.12);
  assert.equal(m.meetings, 3);
  assert.equal(m.whileRight, 3);
  assert.equal(m.whileBoth, 1);
});

test('hands meeting: breaks, game over and the browser game do not count', () => {
  const near = { handGap: 0.05 };
  const log = logOf([{ ...near, onBreak: 1 }, { ...near, over: 1 }, { ...near, vr: 0 }, { ...near, wave: 0 }]);
  assert.equal(handMeetings(log, 0.12).meetings, 0);
});

test('left trigger pulls: each press once, and whether the stick was pushed', () => {
  const log = logOf([{}, { leftTrigger: 1 }, { leftTrigger: 1 }, {}, { leftTrigger: 1, leftStickY: -0.9 }, {}]);
  assert.deepEqual(leftPulls(log), { pulls: 2, moving: 1 });
});

test('summary: counts are the change over the run, frame time is over fighting frames', () => {
  const log = logOf([
    { casts: 2, kills: 1, frameMs: 10 }, { casts: 3, kills: 1, frameMs: 20 },
    { casts: 5, kills: 4, frameMs: 100, onBreak: 1 }, { casts: 6, kills: 4, frameMs: 12, headX: 3 },
  ]);
  const s = summary(log);
  assert.equal(s.casts, 4);
  assert.equal(s.kills, 3);
  assert.equal(s.frameWorst, 20);
  assert.ok(Math.abs(s.frameMean - 14) < 1e-4);
  assert.ok(Math.abs(s.over139 - 1 / 3) < 1e-6);
  assert.equal(s.moved, 3);
});

test('quantile picks from a sorted list', () => {
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(quantile([1, 2, 3, 4, 5], 1), 5);
  assert.ok(Number.isNaN(quantile([], 0.5)));
});
