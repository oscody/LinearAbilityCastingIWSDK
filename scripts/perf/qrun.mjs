// usage: qrun.mjs <file.js> [prefix-js]   runs an async page script body in the background and polls for its return value
import { readFileSync } from 'node:fs';
import { connectQuestPage } from '/Users/bogle/Dev/VR/Learning/Playground-v1/LinearAbilityCastingIWSDK/scripts/quest-page-cdp.mjs';
const body = (process.argv[3] ?? '') + '\n' + readFileSync(process.argv[2], 'utf8');
const p = await connectQuestPage();
await p.evaluate(`globalThis.__qr = 'running'; (async () => { ${body} })().then(v => globalThis.__qr = String(v), e => globalThis.__qr = 'ERROR ' + (e && e.stack || e)); 'started'`, true);
for (let i = 0; i < 150; i++) {
  await new Promise(r => setTimeout(r, 2000));
  const v = await p.evaluate('globalThis.__qr', false);
  if (v !== 'running') { console.log(v); break; }
}
p.close(); process.exit(0);
