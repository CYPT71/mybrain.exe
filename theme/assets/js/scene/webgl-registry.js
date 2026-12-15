import { webglBudget } from "@/scene/webgl-budget.js";

const scenes = new Map();
const maximumContexts = webglBudget.maximumContexts;
let shadersEnabled = document.documentElement.dataset.shadersActive !== "false";
let frameBudgetNoticeSent = false;
let reconciling = false;
let lastDebugUpdate = -Infinity;

function publishDebug(force = false) {
  const now = performance.now();
  if (!force && now - lastDebugUpdate < 500) return;
  lastDebugUpdate = now;
  const output = document.querySelector?.("[data-webgl-scenes]");
  if (!output) return;
  const snapshot = webGlSceneDebugSnapshot();
  const frames = snapshot.scenes.reduce((total, scene) => total + scene.frames, 0);
  output.textContent = `GPU : ${snapshot.contexts}/${maximumContexts} contextes · ${snapshot.active} scènes actives · ${frames} frames`;
}

function release(entry) {
  if (entry.running) {
    entry.running = false;
    entry.scene.pause?.();
  }
  if (entry.mounted) {
    entry.mounted = false;
    entry.mounting = false;
    entry.controller?.abort();
    entry.lost = false;
    entry.scene.unmount?.();
  }
}

function mountScene(entry) {
          entry.mounted = true;
          const controller = entry.controller = new AbortController();
          const mounted = entry.scene.mount?.(controller.signal);
          if (mounted?.then) {
            entry.mounting = true;
            Promise.resolve(mounted).then(result => {
              if (controller.signal.aborted) return;
              entry.mounting = false;
              if (result === false) throw new Error("WebGL scene could not be mounted.");
              reconcile();
            }).catch(error => {
              if (controller.signal.aborted) return;
              entry.failed = true;
              release(entry);
              entry.scene.onError?.(error);
              reconcile();
            });
          } else if (mounted === false) throw new Error("WebGL scene could not be mounted.");
}

function reconcile() {
  if (reconciling) return;
  reconciling = true;
  let retry = false;
  try {
    const candidates = [...scenes.values()]
      .filter((entry) => shadersEnabled && !document.hidden && entry.visible && !entry.paused && !entry.failed)
      .sort((left, right) => right.priority - left.priority);
    const selected = new Set(candidates.slice(0, maximumContexts));
    // Release lower-priority resources before allocating any replacement context.
    for (const entry of scenes.values()) if (!selected.has(entry)) release(entry);
    for (const entry of selected) {
      try {
        if (!entry.mounted) mountScene(entry);
        if (!entry.running && !entry.lost && !entry.mounting) {
          entry.running = true;
          entry.scene.resume?.();
        }
      } catch (error) {
        entry.failed = true;
        retry = true;
        release(entry);
        entry.scene.onError?.(error);
      }
    }
  } finally {
    reconciling = false;
  }
  if (retry) reconcile();
  else publishDebug(true);
}

export function registerWebGlScene(id, scene, options = {}) {
  if (!id || !scene) throw new TypeError("A WebGL scene needs an id and a scene contract.");
  unregisterWebGlScene(id);
  const entry = {
    id, scene, priority: options.priority ?? 50,
    visible: options.visible !== false, paused: options.paused === true,
    mounted: false, mounting: false, running: false, lost: false, failed: false,
    frames: 0, lastFrameMs: 0,
  };
  scenes.set(id, entry);
  reconcile();
  return () => {
    if (scenes.get(id) === entry) unregisterWebGlScene(id);
  };
}

export function unregisterWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry) return;
  scenes.delete(id);
  release(entry);
  entry.scene.destroy?.();
  reconcile();
}

export function pauseWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry) return;
  entry.paused = true;
  reconcile();
}

export function resumeWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry) return;
  entry.paused = false;
  entry.failed = false;
  reconcile();
}

export function setWebGlSceneVisible(id, visible) {
  const entry = scenes.get(id);
  if (!entry || entry.visible === visible) return;
  entry.visible = visible;
  reconcile();
}

export function isWebGlSceneActive(id) {
  return scenes.get(id)?.running === true;
}

export function renderWebGlScene(id, ...args) {
  const entry = scenes.get(id);
  if (!entry?.running || entry.lost) return false;
  const started = performance.now();
  try {
    entry.scene.render?.(...args);
  } catch (error) {
    entry.failed = true;
    release(entry);
    entry.scene.onError?.(error);
    reconcile();
    return false;
  }
  entry.lastFrameMs = performance.now() - started;
  entry.frames += 1;
  reportWebGlFrameTime(entry.lastFrameMs);
  publishDebug();
  return true;
}

export function webGlContextLost(id, event) {
  event.preventDefault();
  const entry = scenes.get(id);
  if (!entry?.mounted) return;
  entry.lost = true;
  entry.running = false;
  entry.scene.pause?.();
  entry.scene.onContextLost?.();
  publishDebug(true);
}

export function webGlContextRestored(id) {
  const entry = scenes.get(id);
  if (!entry?.mounted || !entry.lost) return;
  try {
    entry.scene.onContextRestored?.();
    entry.lost = false;
  } catch (error) {
    entry.failed = true;
    release(entry);
    entry.scene.onError?.(error);
  }
  reconcile();
}

export function webGlSceneDebugSnapshot() {
  const entries = [...scenes.values()];
  return {
    registered: entries.length,
    active: entries.filter(({ running }) => running).length,
    contexts: entries.filter(({ mounted }) => mounted).length,
    maximumContexts,
    scenes: entries.map(({ id, priority, visible, mounted, running, lost, frames, lastFrameMs }) => ({
      id, priority, visible, mounted, active: running, lost, frames, lastFrameMs,
    })),
  };
}

export function reportWebGlFrameTime(duration) {
  if (duration < webglBudget.slowFrameMs || frameBudgetNoticeSent) return;
  frameBudgetNoticeSent = true;
  document.documentElement.dataset.webglDegraded = "true";
  window.dispatchEvent(new CustomEvent("mybrain:webgl-frame-budget", {
    detail: { duration, activeScenes: webGlSceneDebugSnapshot().active },
  }));
}

export function observeWebGlScene(id, element, scene, options = {}) {
  const canObserve = element && typeof IntersectionObserver === "function";
  const unregister = registerWebGlScene(id, scene, { ...options, visible: canObserve ? false : options.visible });
  if (!canObserve) return unregister;
  const observer = new IntersectionObserver(([entry]) => {
    if (scenes.get(id)?.scene === scene) setWebGlSceneVisible(id, entry.isIntersecting);
  }, { rootMargin: options.rootMargin ?? "0px" });
  observer.observe(element);
  return () => { observer.disconnect(); unregister(); };
}

window.addEventListener("mybrain:shaders-change", (event) => {
  shadersEnabled = event.detail.active;
  if (shadersEnabled) for (const entry of scenes.values()) entry.failed = false;
  reconcile();
});
document.addEventListener("visibilitychange", reconcile);
