import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import {
  pauseWebGlScene,
  registerWebGlScene,
  renderWebGlScene,
  resumeWebGlScene,
  setWebGlSceneVisible,
  webGlScenePriority,
} from "./webgl-registry.js";

const [vertexShader, fragmentShader, neuralNetworkFragmentShader] = await Promise.all([
  loadGlsl("../glsl/three-card.vert.glsl", import.meta.url),
  loadGlsl("../glsl/three-card.frag.glsl", import.meta.url),
  loadGlsl("../glsl/neural-network.frag.glsl", import.meta.url),
]);
let cardSceneNumber = 0;

function createCard(root, THREE) {
  const previousCanvas = root.querySelector("canvas");
  if (!previousCanvas) throw new Error("Three.js card is missing its canvas.");
  // WebGL cannot switch an existing canvas to a different context type.
  const canvas = document.createElement("canvas");
  canvas.className = "three-shader-card-canvas";
  canvas.setAttribute("aria-hidden", "true");
  previousCanvas.replaceWith(canvas);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 10);
  camera.position.z = 2.62;
  const startedAt = performance.now();
  let enabled = document.documentElement.dataset.shadersActive === "true";
  let visible = false;
  let animationFrame = 0;
  let paused = false;
  let sceneId;
  let unregisterScene;
  let disposed = false;
  let renderedWidth = 0;
  let renderedHeight = 0;
  const uniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uPointer: { value: new THREE.Vector2(0.56, 0.42) },
    uRotation: { value: 0 },
  };
  const targetPointer = uniforms.uPointer.value.clone();
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: root.dataset.variant === "neural-network" ? neuralNetworkFragmentShader : fragmentShader,
    uniforms,
  });
  // Real subdivisions let the vertex shader bend the visual surface; two
  // triangles can only fake depth in the fragment stage.
  const geometry = new THREE.PlaneGeometry(2, 2, 44, 30);
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  function resize() {
    if (disposed) return;
    const { width: rawWidth, height: rawHeight } = root.getBoundingClientRect();
    const width = Math.round(rawWidth);
    const height = Math.round(rawHeight);
    if (!width || !height) return;
    if (width === renderedWidth && height === renderedHeight) return;
    renderedWidth = width;
    renderedHeight = height;
    renderer.setPixelRatio(webglPixelRatio("card"));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Keep the curved plane slightly beyond the frustum; a perspective camera
    // otherwise exposes empty margins on wide article cards.
    mesh.scale.set(camera.aspect * 1.04, 1.04, 1);
    uniforms.uResolution.value.set(width, height);
  }

  function render(time = performance.now()) {
    if (!enabled || disposed) return;
    // Scroll events can arrive in uneven bursts.  Damping the virtual light
    // keeps the surface anchored instead of making it visibly chatter.
    uniforms.uPointer.value.lerp(targetPointer, reducedMotion ? 1 : 0.085);
    uniforms.uTime.value = reducedMotion ? 0 : (time - startedAt) * 0.001;
    renderer.render(scene, camera);
  }

  function animate(time) {
    animationFrame = 0;
    renderWebGlScene(sceneId, time);
    if (enabled && !paused && !reducedMotion && visible && !document.hidden && !disposed) {
      animationFrame = requestAnimationFrame(animate);
    }
  }

  function startAnimation() {
    if (!enabled || paused || reducedMotion || !visible || document.hidden || disposed || animationFrame) return;
    animationFrame = requestAnimationFrame(animate);
  }

  function stopAnimation() {
    if (!animationFrame) return;
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function updatePageLight() {
    if (!visible || disposed) return;
    const bounds = root.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth, 1);
    const viewportHeight = Math.max(window.innerHeight, 1);
    const centerX = bounds.left + bounds.width * 0.5;
    const centerY = bounds.top + bounds.height * 0.5;
    const offsetX = (centerX - viewportWidth * 0.5) / viewportWidth;
    const offsetY = (centerY - viewportHeight * 0.5) / viewportHeight;
    targetPointer.set(
      THREE.MathUtils.clamp(0.62 - offsetX * 0.18, 0.42, 0.82),
      THREE.MathUtils.clamp(0.42 + offsetY * 0.14, 0.28, 0.62),
    );
    if (reducedMotion && sceneId) renderWebGlScene(sceneId, performance.now());
  }

  const resizeObserver = new ResizeObserver(resize);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    setWebGlSceneVisible(sceneId, visible);
    if (visible) {
      resize();
      updatePageLight();
      renderWebGlScene(sceneId, performance.now());
    }
  }, { rootMargin: "80px" });
  const rotationControl = root.querySelector("[data-neural-rotation]");
  const updateRotation = () => {
    uniforms.uRotation.value = Number(rotationControl.value) * 1.15;
    if (reducedMotion && sceneId) renderWebGlScene(sceneId, performance.now());
  };
  const updateDocumentVisibility = () => {
    if (document.hidden) pauseWebGlScene(sceneId);
    else resumeWebGlScene(sceneId);
  };
  rotationControl?.addEventListener("input", updateRotation);
  updateRotation();
  window.addEventListener("scroll", updatePageLight, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", updateDocumentVisibility);
  resizeObserver.observe(root);
  intersectionObserver.observe(root);

  sceneId = `three-shader-card-${cardSceneNumber += 1}`;
  unregisterScene = registerWebGlScene(sceneId, {
    mount() {},
    render,
    pause() {
      paused = true;
      stopAnimation();
    },
    resume() {
      paused = false;
      if (!enabled || !visible || disposed) return;
      render();
      startAnimation();
    },
    resize,
    destroy() {
      disposed = true;
      stopAnimation();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("scroll", updatePageLight);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", updateDocumentVisibility);
      rotationControl?.removeEventListener("input", updateRotation);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
    onContextLost() {
      paused = true;
      stopAnimation();
    },
    onContextRestored() { resize(); },
  }, { canvas, priority: webGlScenePriority.card, visible: false });

  return {
    setEnabled(value) {
      enabled = value;
      if (enabled && visible) {
        resumeWebGlScene(sceneId);
        renderWebGlScene(sceneId, performance.now());
      } else {
        pauseWebGlScene(sceneId);
      }
    },
    dispose() {
      unregisterScene?.();
    },
  };
}

const activeCards = new Map();
const pendingCards = new WeakSet();
const failedCards = new WeakSet();
let threeModulePromise;

function setCardStatus(root, message) {
  const status = root.querySelector("[data-shader-status]");
  if (status) status.textContent = message;
}

function failCard(root, error) {
  failedCards.add(root);
  root.dataset.shaderState = "unavailable";
  root.classList.add("three-shader-card--fallback");
  const retry = root.querySelector("[data-shader-retry]");
  if (retry) retry.hidden = false;
  setCardStatus(root, "L’aperçu 3D est en pause.");
  console.error("Unable to initialize the Three.js card.", error);
}

function retryCard(root) {
  failedCards.delete(root);
  root.classList.remove("three-shader-card--fallback");
  const retry = root.querySelector("[data-shader-retry]");
  if (retry) retry.hidden = true;
  initializeCards();
}

function initializeCards() {
  if (document.documentElement.dataset.shadersActive !== "true") return;

  for (const [root, dispose] of activeCards) {
    if (!root.isConnected) {
      dispose();
      activeCards.delete(root);
    }
  }

  const roots = [...document.querySelectorAll("[data-three-shader-card]")].filter((root) => (
    !activeCards.has(root) && !pendingCards.has(root) && !failedCards.has(root)
  ));
  if (!roots.length) return;

  roots.forEach((root) => {
    pendingCards.add(root);
    root.dataset.shaderState = "loading";
    setCardStatus(root, "Chargement du shader 3D…");
  });

  // A blocked CDN must not be mistaken for missing 3D support. Safari on macOS
  // commonly reaches the fallback provider when a privacy extension blocks one.
  const providers = [
    import("https://cdn.jsdelivr.net/npm/three@0.181.0/build/three.module.js"),
    import("https://unpkg.com/three@0.181.0/build/three.module.js"),
  ];
  threeModulePromise ??= typeof Promise.any === "function" ? Promise.any(providers) : providers[0];
  threeModulePromise.then((THREE) => {
    roots.forEach((root) => {
      pendingCards.delete(root);
      if (!root.isConnected) return;
      if (document.documentElement.dataset.shadersActive !== "true") {
        root.dataset.shaderState = "disabled";
        setCardStatus(root, "Shaders désactivés pour le débogage.");
        return;
      }
      try {
        activeCards.set(root, createCard(root, THREE));
        root.dataset.shaderState = "active";
        setCardStatus(
          root,
          root.dataset.variant === "neural-network"
            ? "Propagation visuelle calculée en temps réel"
            : "Reflets calculés en temps réel",
        );
      } catch (error) {
        failCard(root, error);
      }
    });
  }).catch((error) => {
    roots.forEach((root) => {
      pendingCards.delete(root);
      if (root.isConnected) failCard(root, error);
    });
  });
}

function synchronizeShaderState(event) {
  const enabled = event.detail.active;
  for (const [root, card] of activeCards) {
    card.setEnabled(enabled);
    root.dataset.shaderState = enabled ? "active" : "disabled";
    setCardStatus(
      root,
      enabled
        ? root.dataset.variant === "neural-network"
          ? "Propagation visuelle calculée en temps réel"
          : "Reflets calculés en temps réel"
        : "Shaders désactivés pour le débogage.",
    );
  }
  if (enabled) initializeCards();
}

window.addEventListener("mybrain:shaders-change", synchronizeShaderState);
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const retry = event.target.closest("[data-shader-retry]");
  const root = retry?.closest("[data-three-shader-card]");
  if (root) retryCard(root);
});
document.addEventListener("site:navigation", initializeCards);
if (document.documentElement.dataset.shadersActive === "true") initializeCards();
