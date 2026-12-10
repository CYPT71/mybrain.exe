const scenes = new Map();
const maximumContexts = 4;
let frameBudgetNoticeSent = false;

export function registerWebGlScene(id, scene, options = {}) {
  if (!id || !scene) throw new TypeError("A WebGL scene needs an id and a scene contract.");
  const previous = scenes.get(id);
  previous?.destroy?.();

  scenes.set(id, {
    id,
    scene,
    priority: options.priority ?? 50,
    visible: options.visible !== false,
    paused: options.paused === true,
  });

  const activeCount = [...scenes.values()].filter(({ paused, visible }) => !paused && visible).length;
  if (activeCount > maximumContexts) {
    const candidates = [...scenes.values()]
      .filter(({ paused, visible }) => !paused && visible)
      .sort((left, right) => right.priority - left.priority);
    candidates.slice(maximumContexts).forEach(({ id: inactiveId }) => pauseWebGlScene(inactiveId));
  }
  return () => unregisterWebGlScene(id);
}

export function unregisterWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry) return;
  entry.scene.destroy?.();
  scenes.delete(id);
}

export function pauseWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry) return;
  entry.paused = true;
  entry.scene.pause?.();
}

export function resumeWebGlScene(id) {
  const entry = scenes.get(id);
  if (!entry || !entry.visible) return;
  const activeCount = [...scenes.values()].filter(({ paused, visible }) => !paused && visible).length;
  if (activeCount >= maximumContexts) return;
  entry.paused = false;
  entry.scene.resume?.();
}

export function setWebGlSceneVisible(id, visible) {
  const entry = scenes.get(id);
  if (!entry) return;
  entry.visible = visible;
  if (visible) resumeWebGlScene(id);
  else entry.scene.pause?.();
}

export function webGlSceneDebugSnapshot() {
  return {
    registered: scenes.size,
    active: [...scenes.values()].filter(({ paused, visible }) => !paused && visible).length,
    maximumContexts,
  };
}

export function reportWebGlFrameTime(duration) {
  if (duration < 24 || frameBudgetNoticeSent) return;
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
  const unregisterObserver = unregister;
  return () => {
    observer.disconnect();
    unregisterObserver();
  };
}
