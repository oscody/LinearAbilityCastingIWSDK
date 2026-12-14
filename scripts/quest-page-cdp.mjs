/** Connect only to this project's Quest tab; unrelated browser targets stay alone. */

// Other IWSDK apps can also be served on :8081 (or an old LAN IP), so URL alone is
// not enough. Prefer a tab whose runtime actually has CastSystem, then localhost.
const PROJECT_URL = /:808[123]\//;
const HAS_CAST = '!!globalThis.FRAMEWORK_MCP_RUNTIME?.world?.getSystems().some(s => s.constructor.name === "CastSystem")';

async function openSocket(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.close(); reject(new Error('CDP connection timed out')); }, 10000);
    socket.onopen = () => { clearTimeout(timer); resolve(); };
    socket.onerror = () => { clearTimeout(timer); reject(new Error('CDP connection failed')); };
  });
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(JSON.stringify(message.error)));
    else request.resolve(message.result);
  };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timed out')); }, 30000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression, userGesture = false) => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor = async expression => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    throw new Error('Timed out waiting for ' + expression);
  };
  return { id: target.id, call, evaluate, waitFor, url: target.url, close: () => socket.close() };
}

/** Project tabs on the Quest, best guess first (localhost before LAN IPs). */
export async function listQuestTargets(port = 9223) {
  const targets = await (await fetch(`http://localhost:${port}/json/list`)).json();
  return targets
    .filter(t => t.type === 'page' && t.webSocketDebuggerUrl && PROJECT_URL.test(t.url))
    // This checkout serves :8081; another worktree of the same game (also with
    // CastSystem) may be open on :8082 and must be left alone.
    .sort((a, b) => Number(b.url.includes(':8081/')) - Number(a.url.includes(':8081/'))
      || Number(b.url.includes('localhost')) - Number(a.url.includes('localhost')));
}

export async function connectQuestPage(port = 9223) {
  const targets = await listQuestTargets(port);
  if (!targets.length) throw new Error('Open the project in Quest Browser first.');
  for (const target of targets) {
    const page = await openSocket(target).catch(() => null);
    if (!page) continue;
    if (await page.evaluate(HAS_CAST).catch(() => false)) return page;
    page.close();
  }
  // Nothing running yet (e.g. still loading): fall back to the best URL match.
  return openSocket(targets[0]);
}
