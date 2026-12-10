/**
 * Domain: WebGL orchestration.
 * Owns scene lifecycle, visibility, priority arbitration, and context loss.
 */
const scenes = new Map();
const maximumContexts = 4;
const sceneMethods = ["mount", "render", "pause", "resume", "resize", "destroy", "onContextLost", "onContextRestored"];
let frameBudgetNoticeSent = false;
const frameStats = { count: 0, total: 0, longest: 0, last: 0 };

export const webGlScenePriority = Object.freeze({
  interaction: 10,
  reader: 20,
  card: 30,
  ambient: 40,
  reflection: 50,
});

function assertSceneContract(scene) {
  const missing = sceneMethods.filter((method) => typeof scene?.[method] !== "function");
  if (missing.length) throw new TypeError("WebGL scene contract is incomplete: " + missing.join(", ") + ".");
}

function activeEntries() {
  return [...scenes.values()].filter(({ contextLost, paused, visible }) => !contextLost && !paused && visible);
}

function leastImportant(entries) {
  return [...entries].sort((left, right) => right.priority - left.priority)[0];
}

function enforceContextBudget() {
  const active = activeEntries();
  if (active.length <= maximumContexts) return;
  active
    .sort((left, right) => left.priority - right.priority)
    .slice(maximumContexts)
    .forEach(({ id }) => pauseWebGlScene(id));
}

function bindContextLoss(entry, canvas) {
  if (!canvas) return;
  const onContextLost = (event) => {
    event.preventDefault();
    entry.wasPausedBeforeContextLoss = entry.paused;
    entry.contextLost = true;
    entry.paused = true;
    entry.scene.onContextLost(event);
  };
  const onContextRestored = (event) => {
    entry.contextLost = false;
    entry.scene.onContextRestored(event);
    entry.scene.resize();
    if (entry.visible && !entry.wasPausedBeforeContextLoss) resumeWebGlScene(entry.id);
    entry.wasPausedBeforeContextLoss = false;
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  entry.detachContextListeners = () => {
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
  };
}

export function registerWebGlScene(id, scene, options = {}) {
  if (!id) throw new TypeError("A WebGL scene needs an id.");
  assertSceneContract(scene);
  unregisterWebGlScene(id);

  const entry = {
    id,
    scene,
    priority: options.priority ?? webGlScenePriority.reflection,
    visible: options.visible !== false,
    // A scene registered off screen must enter the same paused state as one
    // hidden later by IntersectionObserver, otherwise its first resume is lost.
    paused: options.paused === true || options.visible === false,
    contextLost: false,
    wasPausedBeforeContextLoss: false,
    detachContextListeners: undefined,
  };
  scenes.set(id, entry);
  bindContextLoss(entry, options.canvas);
  scene.mount();
  scene.resize();
  if (!entry.contextLost && !entry.paused && entry.visible) scene.resume();
  enforceContextBudget();
  return () => unregisterWebGlScene(id);
}

export function unregisterWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry) return;
  pauseWebGlScene(id);
  entry.detachContextListeners?.();
  entry.scene.destroy();
  scenes.delete(id);
}

export function pauseWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry || entry.paused) return;
  entry.paused = true;
  entry.scene.pause();
}

export function resumeWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry || entry.contextLost || !entry.visible || !entry.paused) return;
  const active = activeEntries();
  if (active.length >= maximumContexts) {
    const candidate = leastImportant(active);
    if (!candidate || candidate.priority <= entry.priority) return;
    pauseWebGlScene(candidate.id);
  }
  entry.paused = false;
  entry.scene.resume();
}

export function renderWebGlScene(id, timestamp) {
  const entry = scenes.get(id);
  if (!entry || entry.contextLost || entry.paused || !entry.visible) return;
  const startedAt = performance.now();
  entry.scene.render(timestamp);
  reportWebGlFrameTime(performance.now() - startedAt);
}

export function resizeWebGlScene(id) {
  scenes.get(id)?.scene.resize();
}

export function setWebGlSceneVisible(id, visible) {
  const entry = scenes.get(id);
  if (!entry) return;
  entry.visible = visible;
  if (visible) resumeWebGlScene(id);
  else pauseWebGlScene(id);
}

export function webGlSceneDebugSnapshot() {
  return {
    registered: scenes.size,
    active: activeEntries().length,
    maximumContexts,
    frameTime: {
      last: frameStats.last,
      average: frameStats.count ? frameStats.total / frameStats.count : 0,
      longest: frameStats.longest,
      samples: frameStats.count,
    },
  };
}

function updateWebGlDebugPanel() {
  if (typeof document === "undefined") return;
  const panel = document.querySelector("[data-webgl-debug-stats]");
  if (!panel) return;
  const { active, maximumContexts, frameTime } = webGlSceneDebugSnapshot();
  panel.textContent = `WebGL ${active}/${maximumContexts} · ${frameTime.last.toFixed(1)} ms · moy. ${frameTime.average.toFixed(1)} ms`;
}

export function reportWebGlFrameTime(duration) {
  frameStats.count += 1;
  frameStats.total += duration;
  frameStats.longest = Math.max(frameStats.longest, duration);
  frameStats.last = duration;
  updateWebGlDebugPanel();
  if (duration < 24 || frameBudgetNoticeSent || typeof document === "undefined") return;
  frameBudgetNoticeSent = true;
  document.documentElement.dataset.webglDegraded = "true";
  window.dispatchEvent(new CustomEvent("mybrain:webgl-frame-budget", {
    detail: { duration, activeScenes: webGlSceneDebugSnapshot().active },
  }));
}

export function observeWebGlScene(id, element, scene, options = {}) {
  const unregister = registerWebGlScene(id, scene, options);
  if (!element || typeof IntersectionObserver !== "function") return unregister;
  const observer = new IntersectionObserver(([entry]) => {
    setWebGlSceneVisible(id, entry.isIntersecting);
  }, { rootMargin: options.rootMargin ?? "80px" });
  observer.observe(element);
  return () => {
    observer.disconnect();
    unregister();
  };
}
