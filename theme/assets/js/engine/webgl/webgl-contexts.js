import { contextLimits as webglBudget } from "../limits.js";

// Lost contexts can still count toward WebKit's lifetime limit. Reuse a bounded
// set of canvases; their programs/buffers are deleted and idle contexts are lost.
const pools = new Map();
const owners = new WeakMap();
let leasedCount = 0;
const restorationTimeout = webglBudget.contextRestoreTimeout;

function release(entry) {
  if (!entry.leased) return;
  entry.leased = false;
  leasedCount--;
  entry.canvas.remove();
  entry.canvas.width = entry.canvas.height = 1;
  if (!entry.gl.isContextLost()) {
    entry.lossReady = new Promise(resolve => {
      const lost = event => { event.preventDefault(); resolve(); };
      entry.canvas.addEventListener("webglcontextlost", lost, { once: true });
    });
    entry.extension?.loseContext();
  }
  for (const pool of pools.values()) pool.wake();
}

function restore(entry) {
  if (!entry.gl.isContextLost()) return entry;
  return new Promise((resolve, reject) => {
    let timer;
    let settled = false;
    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      entry.canvas.removeEventListener("webglcontextrestored", restored);
      if (error) { release(entry); reject(error); }
      else resolve(entry);
    }
    function restored() { finish(); }
    entry.canvas.addEventListener("webglcontextrestored", restored, { once: true });
    timer = setTimeout(() => finish(new Error("WebGL context restoration timed out.")), restorationTimeout);
    Promise.resolve(entry.lossReady).then(() => {
      // Restoration is allowed only after the loss event has finished dispatching.
      setTimeout(() => {
        if (settled) return;
        if (entry.gl.isContextLost()) entry.extension?.restoreContext();
        else finish();
      }, 0);
    }).catch(finish);
  });
}

function acquire(type, signal) {
  if (signal.aborted) throw signal.reason;
  let pool = pools.get(type);
  if (!pool) {
    pool = {
      entries: [],
      waiters: new Set(),
      wake() { for (const waiter of [...this.waiters]) waiter(); },
    };
    pools.set(type, pool);
  }
  if (pool.disabled) return null;
  let entry = leasedCount < webglBudget.maximumContexts ? pool.entries.find(candidate => !candidate.leased) : null;
  if (!entry && leasedCount < webglBudget.maximumContexts && pool.entries.length < webglBudget.maximumContexts) {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext(type, { alpha: type === "webgl", antialias: true, powerPreference: type === "webgl" ? "low-power" : "high-performance" });
    if (!gl) return null;
    entry = { canvas, gl, extension: gl.getExtension("WEBGL_lose_context"), pool, leased: false };
    // Without explicit loss/restoration the CSS fallback is preferable to an
    // unbounded series of allocations on a browser that cannot recycle them.
    if (!entry.extension) { pool.disabled = true; return null; }
    pool.entries.push(entry);
    owners.set(gl, entry);
  }
  if (entry) {
    entry.leased = true;
    leasedCount++;
    return restore(entry);
  }
  return new Promise((resolve, reject) => {
    function cleanup() { pool.waiters.delete(ready); signal.removeEventListener("abort", aborted); }
    function aborted() { cleanup(); reject(signal.reason); }
    function ready() {
      if (leasedCount >= webglBudget.maximumContexts || (!pool.entries.some(candidate => !candidate.leased) && pool.entries.length >= webglBudget.maximumContexts)) return;
      cleanup();
      try { resolve(acquire(type, signal)); } catch (error) { reject(error); }
    }
    pool.waiters.add(ready);
    signal.addEventListener("abort", aborted, { once: true });
  });
}

export function mountWebGlContext(type, signal, initialize) {
  function ready(entry) {
    if (!entry) return false;
    if (signal.aborted) { release(entry); return false; }
    entry.canvas.removeAttribute("style");
    entry.canvas.removeAttribute("id");
    entry.canvas.className = "";
    entry.canvas.setAttribute("aria-hidden", "true");
    try { initialize(entry); } catch (error) { release(entry); throw error; }
    return true;
  }
  const context = acquire(type, signal);
  return context?.then ? context.then(ready) : ready(context);
}

export function releaseWebGlContext(gl) {
  const entry = owners.get(gl);
  if (entry) release(entry);
  else if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
}

export function webGlContextPoolSnapshot() {
  return {
    leased: leasedCount,
    contexts: [...pools].flatMap(([type, pool]) => pool.entries.map(entry => ({
      type, leased: entry.leased, lost: entry.gl.isContextLost(), canvas: entry.canvas.className,
    }))),
  };
}
