import { access, writeFile } from 'node:fs/promises';
import { connectQuestPage } from './quest-page-cdp.mjs';

const output = process.argv[2];
if (!output) throw new Error('Pass an unused output JSON path.');
try { await access(output); throw new Error('Output already exists.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

const page = await connectQuestPage();
const dispatch = (name, args = {}) => page.evaluate(
  `globalThis.FRAMEWORK_MCP_RUNTIME.dispatch(${JSON.stringify(name)}, ${JSON.stringify(args)})`,
);
const state = () => page.evaluate(`(() => {
  const world = globalThis.FRAMEWORK_MCP_RUNTIME.world;
  const cast = world.getSystems().find(s => s.constructor.name === 'CastSystem');
  const lights = cast.ctx.lights.lights;
  return {
    run: cast.debugRunNumber, phase: cast.debugRunState, wait: cast.debugRunSeconds,
    abilities: cast.abilities.active.length, particles: cast.liveParticles(),
    decals: cast.ctx.decals.active.length, fissures: cast.ctx.fissures.active.length,
    bursts: cast.ctx.bursts.active.length,
    lights: lights.filter(v => v.inUse || v.light.intensity > 0.001).length,
    flash: cast.ctx.flash.strength, shake: cast.ctx.shake.trauma,
    session: world.renderer.xr.getSession()?.visibilityState,
  };
})()`);
const step = async (count) => {
  const result = await dispatch('ecs_step', { count, delta: 1 / 72 });
  return { result, state: await state() };
};

try {
  const url = new URL(page.url);
  url.searchParams.set('bench', 'off');
  url.searchParams.set('vfx', 'v2');
  url.searchParams.set('work', 'cache');
  url.searchParams.set('debug', 'cycle'); // the automatic test spell is off without it (Phase 4)
  await page.call('Page.navigate', { url: url.href });
  await page.waitFor('!!globalThis.FRAMEWORK_MCP_RUNTIME?.world?.getSystems().find(s => s.constructor.name === "CastSystem")');
  await page.evaluate('globalThis.FRAMEWORK_MCP_RUNTIME.world.launchXR()', true);
  await page.waitFor('globalThis.FRAMEWORK_MCP_RUNTIME.world.renderer.xr.getSession()?.visibilityState === "visible"');
  await dispatch('ecs_pause');
  await page.evaluate(`(() => {
    const cast = globalThis.FRAMEWORK_MCP_RUNTIME.world.getSystems().find(s => s.constructor.name === 'CastSystem');
    cast.clearAll(); cast.benchControlled = false;
    cast.debugRunState = 'stabilizing'; cast.debugRunSeconds = 5;
    cast.debugRunNumber = 0; cast.debugPollTimer = 0;
  })()`);
  const before = await dispatch('ecs_snapshot', { label: 'isolated-before' });
  const checkpoints = [{ label: 'reset', state: await state() }];

  // Start small, then use 20-frame batches as prescribed by the debug workflow.
  checkpoints.push({ label: 'first-3-frames', ...(await step(3)) });
  let stepped = 3;
  while ((await state()).run === 0 && stepped < 500) {
    checkpoints.push({ label: 'waiting-first-run', ...(await step(20)) });
    stepped += 20;
  }
  const firstCastFrame = stepped;
  if ((await state()).run !== 1) throw new Error('First run did not start');

  // Let the effect retire naturally; never clear it between runs.
  while ((await state()).phase !== 'stabilizing' && stepped < 1600) {
    checkpoints.push({ label: 'natural-cleanup', ...(await step(20)) });
    stepped += 20;
  }
  const clean = await state();
  const cleanupFrame = stepped;
  if (clean.phase !== 'stabilizing' || clean.abilities || clean.particles || clean.decals
    || clean.fissures || clean.bursts || clean.lights || clean.flash || clean.shake) {
    throw new Error('Stabilization began before full cleanup');
  }
  const afterCleanup = await dispatch('ecs_snapshot', { label: 'isolated-after-cleanup' });
  const diff = await dispatch('ecs_diff', { from: 'isolated-before', to: 'isolated-after-cleanup' });

  // Advance to just before the five-second quiet period ends.
  const quietFramesBeforeCast = Math.max(0, Math.ceil(clean.wait * 72) - 1);
  let remaining = quietFramesBeforeCast;
  while (remaining > 0) {
    const count = Math.min(20, remaining);
    await step(count);
    remaining -= count;
  }
  const beforeSecond = await state();
  if (beforeSecond.run !== 1 || beforeSecond.phase !== 'stabilizing') {
    throw new Error('Second run started before the quiet period ended');
  }
  let triggerSteps = 0;
  while ((await state()).run === 1 && triggerSteps < 3) {
    await step(1);
    triggerSteps++;
  }
  const second = await state();
  if (second.run !== 2 || second.phase !== 'running' || second.abilities !== 1) {
    throw new Error('Second isolated run did not start after stabilization');
  }

  await writeFile(output, JSON.stringify({
    capturedAt: new Date().toISOString(), url: await page.evaluate('location.href'),
    fixedDelta: 1 / 72, firstCastFrame, cleanupFrame, quietFramesBeforeCast,
    triggerSteps, before, checkpoints, clean, afterCleanup, diff, beforeSecond, second,
    passed: true,
    note: 'Paused before the cycle, stepped in 3/20-frame batches, allowed natural cleanup, then proved a five-second quiet interval before run 2.',
  }, null, 2), { flag: 'wx' });
  console.log(JSON.stringify({ firstCastFrame, cleanupFrame, quietFramesBeforeCast,
    beforeSecond, second, passed: true }, null, 2));
} finally {
  await dispatch('ecs_resume').catch(() => {});
  page.close();
}
