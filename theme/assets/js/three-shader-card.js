import { mountWebGlContext, releaseWebGlContext } from "./webgl-contexts.js";
import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import { observeWebGlScene, isWebGlSceneActive, renderWebGlScene, webGlContextLost, webGlContextRestored } from "./webgl-registry.js";

let nextCardId = 0;
function createCard(root, THREE, sources) {
  const id = `card-${++nextCardId}`;
  let canvas = root.querySelector("canvas");
  if (!canvas) throw new Error("Three.js card is missing its canvas.");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 10);
  camera.position.z = 2.62;
  const startedAt = performance.now();
  let renderer;
  let animationFrame;
  let renderedWidth = 0;
  let renderedHeight = 0;
  const targetLight = { x: .56, y: .42 };
  const uniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uPointer: { value: new THREE.Vector2(targetLight.x, targetLight.y) },
    uRotation: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: sources[0],
    fragmentShader: root.dataset.variant === "neural-network" ? sources[2] : sources[1],
    uniforms,
  });
  const geometry = new THREE.PlaneGeometry(2, 2, 44, 30);
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  function resize() {
    if (!renderer) return;
    const bounds = root.getBoundingClientRect();
    const width = Math.round(bounds.width);
    const height = Math.round(bounds.height);
    if (!width || !height || (width === renderedWidth && height === renderedHeight)) return;
    renderedWidth = width;
    renderedHeight = height;
    renderer.setPixelRatio(webglPixelRatio("card"));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    mesh.scale.set(camera.aspect * 1.04, 1.04, 1);
    uniforms.uResolution.value.set(width, height);
  }
  function updatePageLight() {
    const bounds = root.getBoundingClientRect();
    const offsetX = (bounds.left + bounds.width * .5 - innerWidth * .5) / Math.max(1, innerWidth);
    const offsetY = (bounds.top + bounds.height * .5 - innerHeight * .5) / Math.max(1, innerHeight);
    targetLight.x = THREE.MathUtils.clamp(.62 - offsetX * .18, .42, .82);
    targetLight.y = THREE.MathUtils.clamp(.42 + offsetY * .14, .28, .62);
    if (motion.matches) renderWebGlScene(id);
  }
  function render(time = performance.now()) {
    if (!renderer) return;
    resize();
    uniforms.uTime.value = motion.matches ? 0 : (time - startedAt) * .001;
    uniforms.uPointer.value.x += (targetLight.x - uniforms.uPointer.value.x) * (motion.matches ? 1 : .1);
    uniforms.uPointer.value.y += (targetLight.y - uniforms.uPointer.value.y) * (motion.matches ? 1 : .1);
    renderer.render(scene, camera);
  }
  function animate(time) {
    animationFrame = undefined;
    renderWebGlScene(id, time);
    if (!motion.matches && isWebGlSceneActive(id)) animationFrame = requestAnimationFrame(animate);
  }
  function pause() {
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
  }
  function resume() {
    pause();
    updatePageLight();
    renderWebGlScene(id);
    if (!motion.matches && isWebGlSceneActive(id)) animationFrame = requestAnimationFrame(animate);
  }
  function onLost(event) {
    // Drop Three.js listeners/caches before this context can be restored or lent
    // to another renderer. Disposed geometry/material objects remain reusable.
    geometry.dispose();
    material.dispose();
    webGlContextLost(id, event);
  }
  function onRestored() { webGlContextRestored(id); }
  function unmount() {
    pause();
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    if (renderer) { geometry.dispose(); material.dispose(); renderer.dispose(); }
    if (renderer) releaseWebGlContext(renderer.getContext());
    renderer = undefined;
    renderedWidth = renderedHeight = 0;
  }
  const rotationControl = root.querySelector("[data-neural-rotation]");
  function updateRotation() {
    if (!rotationControl) return;
    uniforms.uRotation.value = Number(rotationControl.value) * 1.15;
    renderWebGlScene(id);
  }
  const observer = new ResizeObserver(() => { resize(); if (motion.matches) renderWebGlScene(id); });
  observer.observe(root);
  window.addEventListener("scroll", updatePageLight, { passive: true });
  rotationControl?.addEventListener("input", updateRotation);
  motion.addEventListener("change", resume);
  updateRotation();

  const unregister = observeWebGlScene(id, root, {
    mount(signal) {
      return mountWebGlContext("webgl2", signal, context => {
        root.querySelector("canvas")?.remove();
        canvas = context.canvas;
        canvas.className = "three-shader-card-canvas";
        root.prepend(canvas);
        renderer = new THREE.WebGLRenderer({ canvas, context: context.gl, antialias: true, alpha: false });
        canvas.addEventListener("webglcontextlost", onLost);
        canvas.addEventListener("webglcontextrestored", onRestored);
        root.classList.remove("three-shader-card--fallback");
        root.dataset.shaderState = "active";
      });
    },
    render, pause, resume, resize, unmount,
    onContextLost() { root.classList.add("three-shader-card--fallback"); },
    onContextRestored() {
      renderedWidth = renderedHeight = 0;
      root.classList.remove("three-shader-card--fallback");
    },
    onError(error) { failCard(root, error); },
    destroy() {
      observer.disconnect();
      window.removeEventListener("scroll", updatePageLight);
      rotationControl?.removeEventListener("input", updateRotation);
      motion.removeEventListener("change", resume);
      geometry.dispose();
      material.dispose();
    },
  }, { priority: 100 });
  return { dispose: unregister };
}

const activeCards = new Map();
const pendingCards = new WeakSet();
const failedCards = new WeakSet();
let cardDependencies;

function loadCardDependencies() {
  if (!cardDependencies) {
    cardDependencies = Promise.all([
      Promise.any([
        import("https://cdn.jsdelivr.net/npm/three@0.181.0/build/three.module.js"),
        import("https://unpkg.com/three@0.181.0/build/three.module.js"),
      ]),
      Promise.all([
        loadGlsl("../glsl/cards/three-card.vert.glsl", import.meta.url),
        loadGlsl("../glsl/cards/three-card.frag.glsl", import.meta.url),
        loadGlsl("../glsl/cards/neural-network.frag.glsl", import.meta.url),
      ]),
    ]).catch((error) => { cardDependencies = undefined; throw error; });
  }
  return cardDependencies;
}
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
  console.warn("Unable to initialize the Three.js card.", error);
}
function initializeCards() {
  for (const [root, card] of activeCards) {
    if (!root.isConnected) { card.dispose(); activeCards.delete(root); }
  }
  if (document.documentElement.dataset.shadersActive !== "true") return;
  const roots = [...document.querySelectorAll("[data-three-shader-card]")].filter((root) => (
    !activeCards.has(root) && !pendingCards.has(root) && !failedCards.has(root)
  ));
  if (!roots.length) return;
  roots.forEach((root) => {
    pendingCards.add(root);
    root.dataset.shaderState = "loading";
    setCardStatus(root, "Chargement du shader 3D…");
  });
  loadCardDependencies().then(([THREE, sources]) => {
    roots.forEach((root) => {
      pendingCards.delete(root);
      if (!root.isConnected || document.documentElement.dataset.shadersActive !== "true") return;
      try {
        activeCards.set(root, createCard(root, THREE, sources));
        setCardStatus(root, root.dataset.variant === "neural-network" ? "Propagation visuelle calculée en temps réel" : "Reflets calculés en temps réel");
      } catch (error) { failCard(root, error); }
    });
  }).catch((error) => {
    roots.forEach((root) => { pendingCards.delete(root); if (root.isConnected) failCard(root, error); });
  });
}
window.addEventListener("mybrain:shaders-change", (event) => {
  for (const root of activeCards.keys()) {
    root.dataset.shaderState = event.detail.active ? "active" : "disabled";
    setCardStatus(root, event.detail.active ? "Reflets calculés en temps réel" : "Shaders désactivés pour le débogage.");
  }
  if (event.detail.active) initializeCards();
});
document.addEventListener("click", (event) => {
  const root = event.target instanceof Element && event.target.closest("[data-shader-retry]")?.closest("[data-three-shader-card]");
  if (!root) return;
  activeCards.get(root)?.dispose();
  activeCards.delete(root);
  failedCards.delete(root);
  const retry = root.querySelector("[data-shader-retry]");
  if (retry) retry.hidden = true;
  initializeCards();
});
document.addEventListener("site:navigation", initializeCards);
initializeCards();
