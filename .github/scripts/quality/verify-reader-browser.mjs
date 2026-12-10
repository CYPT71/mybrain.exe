/** Run the real reader modules and theme CSS in a local Chromium browser. */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const profile = await mkdtemp(resolve(tmpdir(), 'mybrain-reader-'));
const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.glsl': 'text/plain' };
const fixture = `<!doctype html><html lang="fr"><meta charset="utf-8">
<link rel="stylesheet" href="/theme/assets/css/style.css"><title>Reader regression fixture</title>
<body><main><article class="article-page"><div class="reader-toolbar">
<button data-reader-previous>Précédent</button><button data-reader-next>Suivant</button>
<button data-reader-expand>Ouvrir</button><button data-reader-fullscreen>Plein écran</button>
<button data-reader-font="increase">A+</button></div>
<a class="reader-close-book" data-reader-close href="/mybrain.exe/r/" aria-label="Fermer le livre et revenir au journal">
<span class="reader-close-book-mark" aria-hidden="true">×</span><span>Fermer le livre</span></a>
<div class="article-content shell--narrow prose" data-reader-pages></div></article></main></body></html>`;
let shaderFailureMode;
const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url, 'http://localhost');
  if (requestUrl.pathname === '/') {
    shaderFailureMode = requestUrl.searchParams.get('shader');
    res.setHeader('Content-Type', 'text/html');
    return res.end(fixture);
  }
  if (requestUrl.pathname.includes('/glsl/reader-page-curl.') && shaderFailureMode) {
    if (shaderFailureMode === 'missing') { res.writeHead(404); return res.end(); }
    // Keep shader responses pending until the next navigation aborts them.
    if (shaderFailureMode === 'pending') return;
  }
  if (req.url === '/favicon.ico') { res.writeHead(204); return res.end(); }
  const file = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream'); res.end(await readFile(file)); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const executable = process.env.CHROME_BIN || (process.platform === 'darwin'
  ? '/Applications/Chromium.app/Contents/MacOS/Chromium' : 'chromium');
const browser = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check',
  '--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--remote-debugging-port=0', '--window-size=1440,1000', `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
let socket;
let sequence = 0;
const pending = new Map();
const browserErrors = [];
try {
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chromium startup timed out')), 15000);
    let output = '';
    browser.once('error', error => { clearTimeout(timer); reject(error); });
    browser.once('exit', code => { clearTimeout(timer); reject(new Error(`Chromium exited: ${code}\n${output}`)); });
    browser.stderr.on('data', chunk => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  const address = new URL(endpoint);
  const targets = await (await fetch(`http://${address.host}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') browserErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
      browserErrors.push(message.params.args.map(arg => arg.value || arg.description).join(' '));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 60000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await send('Page.navigate', { url: origin });
  // Wait for this document, rather than evaluating in the departing about:blank.
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await send('Runtime.evaluate', { expression: `location.origin === ${JSON.stringify(origin)} && document.readyState === 'complete'` });
    if (result.result.value) break;
    if (attempt === 99) throw new Error('Reader fixture did not load');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!process.argv.includes('--mermaid-only')) {
    const result = await send('Runtime.evaluate', {
      expression: `import('/.github/scripts/quality/fixtures/reader-checks.mjs').then(module => module.runReaderChecks())`,
      awaitPromise: true, returnByValue: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    const fallback = await send('Runtime.evaluate', {
      expression: `import('/.github/scripts/quality/fixtures/reader-checks.mjs').then(module => module.runFallbackChecks())`,
      awaitPromise: true, returnByValue: true,
    });
    if (fallback.exceptionDetails) throw new Error(fallback.exceptionDetails.exception?.description || fallback.exceptionDetails.text);
    console.log(JSON.stringify(fallback.result.value, null, 2));
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const links = await send('Runtime.evaluate', {
      expression: `import('/.github/scripts/quality/fixtures/reader-checks.mjs').then(module => module.runExternalLinkChecks())`,
      awaitPromise: true, returnByValue: true,
    });
    if (links.exceptionDetails) throw new Error(links.exceptionDetails.exception?.description || links.exceptionDetails.text);
    console.log(JSON.stringify(links.result.value, null, 2));
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const reduced = await send('Runtime.evaluate', {
      expression: `import('/.github/scripts/quality/fixtures/reader-checks.mjs').then(module => module.runReducedMotionChecks())`,
      awaitPromise: true, returnByValue: true,
    });
    if (reduced.exceptionDetails) throw new Error(reduced.exceptionDetails.exception?.description || reduced.exceptionDetails.text);
    if (browserErrors.length) throw new Error(browserErrors.join('\n'));
    console.log(JSON.stringify(reduced.result.value, null, 2));
    console.log(JSON.stringify(result.result.value, null, 2));
    const closing = await send('Runtime.evaluate', {
      expression: `import('/.github/scripts/quality/fixtures/reader-checks.mjs').then(module => module.runReaderCloseChecks())`,
      awaitPromise: true, returnByValue: true,
    });
    if (closing.exceptionDetails) throw new Error(closing.exceptionDetails.exception?.description || closing.exceptionDetails.text);
    console.log(JSON.stringify(closing.result.value, null, 2));
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    for (const mode of ['missing', 'pending']) {
      const url = `${origin}/?shader=${mode}`;
      await send('Page.navigate', { url });
      for (let attempt = 0; attempt < 100; attempt++) {
        const state = await send('Runtime.evaluate', { expression: `location.href === ${JSON.stringify(url)} && document.readyState === 'complete'` });
        if (state.result.value) break;
        if (attempt === 99) throw new Error('Shader failure fixture did not load');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      const unavailable = await send('Runtime.evaluate', {
        expression: `import('/.github/scripts/quality/fixtures/reader-checks.mjs').then(module => module.runUnavailableShaderChecks(${JSON.stringify(mode)}))`,
        awaitPromise: true, returnByValue: true,
      });
      if (unavailable.exceptionDetails) throw new Error(unavailable.exceptionDetails.exception?.description || unavailable.exceptionDetails.text);
      console.log(JSON.stringify(unavailable.result.value, null, 2));
    }
  }
  for (const unavailableCdn of [false, true]) {
    await send('Network.enable');
    await send('Network.setBlockedURLs', { urls: unavailableCdn ? ['*cdn.jsdelivr.net/npm/mermaid@*'] : [] });
    const url = `${origin}/?rich=${unavailableCdn ? 'mermaid-offline' : 'mermaid'}`;
    await send('Page.navigate', { url });
    for (let attempt = 0; attempt < 100; attempt++) {
      const state = await send('Runtime.evaluate', { expression: `location.href === ${JSON.stringify(url)} && document.readyState === 'complete'` });
      if (state.result.value) break;
      if (attempt === 99) throw new Error('Mermaid fixture did not load');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const method = unavailableCdn ? 'runMermaidUnavailableChecks' : 'runMermaidChecks';
    const rich = await send('Runtime.evaluate', {
      expression: `import('/.github/scripts/quality/fixtures/mermaid-checks.mjs').then(module => module.${method}())`,
      awaitPromise: true, returnByValue: true,
    });
    if (rich.exceptionDetails) throw new Error((rich.exceptionDetails.exception?.description || rich.exceptionDetails.text) + '\n' + browserErrors.join('\n'));
    console.log(JSON.stringify(rich.result.value, null, 2));
    if (!unavailableCdn) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      const reducedMermaid = await send('Runtime.evaluate', {
        expression: `import('/.github/scripts/quality/fixtures/mermaid-checks.mjs').then(module => module.runMermaidReducedMotionChecks())`,
        awaitPromise: true, returnByValue: true,
      });
      if (reducedMermaid.exceptionDetails) throw new Error(reducedMermaid.exceptionDetails.exception?.description || reducedMermaid.exceptionDetails.text);
      console.log(JSON.stringify(reducedMermaid.result.value, null, 2));
      if (process.env.MERMAID_SCREENSHOT) {
        await send('Runtime.evaluate', {
          expression: `(async () => {
            document.querySelector('.mermaid-diagram[data-render-state="ready"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            await new Promise(resolve => setTimeout(resolve, 200));
          })()`, awaitPromise: true,
        });
        const screenshot = await send('Page.captureScreenshot', { format: 'png' });
        await writeFile(process.env.MERMAID_SCREENSHOT, Buffer.from(screenshot.data, 'base64'));
      }
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    }
  }
  if (browserErrors.length) throw new Error(browserErrors.join('\n'));
} finally {
  socket?.close();
  if (browser.pid && browser.exitCode === null && browser.signalCode === null) {
    const exited = new Promise(resolve => browser.once('exit', resolve));
    browser.kill('SIGTERM');
    await exited;
  }
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
