// Phase 12 E0: the new enemies' looks, on the Quest. Reloads https://localhost:8081/?bench=off&vfx=v2,
// enters VR with waves off, and stands an imp, a stalker, a bruiser and the
// boss in a row in front of you, facing you, for a picture.
// usage: node scripts/perf/lineup-quest.mjs [seconds=20] [distance=5] [turn=0]
import { execFileSync } from 'node:child_process';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const adb = (...a) => execFileSync('adb', ['-s', '2G0YC5ZG8B08SY', ...a], { encoding: 'utf8' });
const SECONDS = Number(process.argv[2] ?? 20);
const DIST = Number(process.argv[3] ?? 5);
const TURN = Number(process.argv[4] ?? 0);
adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
adb('shell', 'am', 'broadcast', '-a', 'com.oculus.vrpowermanager.prox_close');
adb('reverse', 'tcp:8081', 'tcp:8081');
const sock = adb('shell', 'cat', '/proc/net/unix').match(/chrome_devtools_remote\w*/)?.[0];
adb('forward', 'tcp:9223', `localabstract:${sock}`);
let p = await connectQuestPage();
await p.evaluate('location.reload()').catch(() => {});
p.close?.();
await new Promise((q) => setTimeout(q, 12000));
p = await connectQuestPage();
await fetch(`http://localhost:9223/json/activate/${p.id}`).catch(() => {});
console.log(await p.evaluate(`(async () => {
  const w = globalThis.FRAMEWORK_MCP_RUNTIME.world, r = w.renderer;
  const sys = n => w.getSystems().find(s => s.constructor.name === n);
  if (!r.xr.isPresenting) await w.launchXR();
  for (let i = 0; i < 30 && r.xr.getSession()?.visibilityState !== 'visible'; i++) await new Promise(q => setTimeout(q, 300));
  const { makeEnemyBody } = await import('/src/enemies/enemyBodies.ts');
  const game = sys('GameSystem'), imp = sys('ImpSystem'), P = imp.pool;
  // The running components (a fresh import can be a second copy after files change).
  const GameState = game.state.getComponents().find(c => c.id === 'GameState');
  const ImpState = imp.state.getComponents().find(c => c.id === 'ImpState');
  game.state.setValue(GameState, 'waves', false); game.state.setValue(GameState, 'godMode', true);
  for (let i = 0; i < P.max; i++) P.kill(i);
  imp.state.setValue(ImpState, 'wanted', 1);
  const head = new w.camera.position.constructor(), fwd = new w.camera.position.constructor();
  w.camera.getWorldPosition(head); w.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = { x: -fwd.z, z: fwd.x };
  const cx = head.x + fwd.x * ${DIST}, cz = head.z + fwd.z * ${DIST};
  const face = Math.atan2(head.x - cx, head.z - cz) + ${TURN};
  // The meshes: same classes the game uses (taken from the imps' own meshes).
  const Mesh = imp.bodies.constructor.__proto__; // InstancedMesh -> Mesh
  const Std = imp.bodies.material.constructor, Basic = imp.eyes.material.constructor;
  const root = imp.bodies.parent;
  globalThis.__lineup?.forEach(m => { m.removeFromParent(); });
  w.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = false; }); // out of the picture
  globalThis.__lineup = [];
  const place = (kind, off) => {
    const b = makeEnemyBody(kind);
    const x = cx + side.x * off, z = cz + side.z * off;
    const mb = new Mesh(b.body, new Std({ color: b.bodyColor, roughness: 0.8, metalness: 0.05, flatShading: true }));
    const mg = new Mesh(b.glow, new Basic({ color: b.glowColor, toneMapped: false }));
    for (const m of [mb, mg]) { m.position.set(x, 0, z); m.rotation.y = face; root.add(m); globalThis.__lineup.push(m); }
    return b.height;
  };
  // Imp at the left, then stalker, bruiser, boss.
  const ix = cx - side.x * 3.4, iz = cz - side.z * 3.4;
  P.spawn(ix, iz, face, 1e6);
  imp.state.setValue(ImpState, 'wanted', 1);
  const h = [place('stalker', -1.9), place('bruiser', -0.2), place('boss', 2.3)];
  const { groundHeightAt } = await import('/src/arena/layout.ts');
  for (const m of globalThis.__lineup) m.position.y = groundHeightAt(m.position.x, m.position.z);
  const im = { toArray: () => [ix, groundHeightAt(ix, iz), iz] };
  globalThis.__lineupFreeze = setInterval(() => { for (let i = 0; i < P.max; i++) if (P.alive[i]) { P.x[i] = ix; P.z[i] = iz; P.heading[i] = face; } }, 16);
  return JSON.stringify({ heights: h, impAt: im.toArray().map(v => +v.toFixed(2)) });
})()`, true));
await new Promise((q) => setTimeout(q, SECONDS * 1000));
await p.evaluate(`clearInterval(globalThis.__lineupFreeze); globalThis.__lineup?.forEach(m => m.removeFromParent()); FRAMEWORK_MCP_RUNTIME.world.scene.traverse(o => { if (o.name === 'FPS readout') o.visible = true; });`).catch(() => {});
p.close?.();
process.exit(0);
