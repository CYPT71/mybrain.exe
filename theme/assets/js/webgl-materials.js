import { loadGlsl } from "./glsl-loader.js";
import { webglBudget, webglPixelRatio } from "./webgl-budget.js";
import { registerWebGlScene, setWebGlSceneVisible, isWebGlSceneActive, renderWebGlScene, webGlContextLost, webGlContextRestored } from "./webgl-registry.js";
import { createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "./webgl-utils.js";

let sourceRequest;
let sources;
function prepareSources() {
  sourceRequest ??= Promise.all([
    loadGlsl("../glsl/material-surface.vert.glsl", import.meta.url),
    loadGlsl("../glsl/material-surface.frag.glsl", import.meta.url),
  ]).then((loaded) => { sources = loaded; return loaded; }).catch((error) => {
    sourceRequest = undefined;
    throw error;
  });
  return sourceRequest;
}
const materialSurfaces = new Map();
const stageId = "decorative-materials";
let materialFrame;
let materialStage;
let stageLoading = false;
let roomDaylight = Number(getComputedStyle(document.documentElement).getPropertyValue("--room-daylight")) || 0;
const stageLight = { x: .54, y: .28 };
const stageLightTarget = { ...stageLight };

function scheduleMaterialFrame() {
  if (materialFrame || !isWebGlSceneActive(stageId)) return;
  materialFrame = requestAnimationFrame((now) => {
    materialFrame = undefined;
    renderWebGlScene(stageId, now);
    if (materialStage.needsAnotherFrame) scheduleMaterialFrame();
  });
}
function pauseMaterials() {
  cancelAnimationFrame(materialFrame);
  materialFrame = undefined;
}
function updateStageVisibility() {
  setWebGlSceneVisible(stageId, [...materialSurfaces.values()].some((surface) => surface.visible));
  scheduleMaterialFrame();
}
const visibilityObserver = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
  entries.forEach(({ target, isIntersecting }) => {
    const surface = materialSurfaces.get(target);
    if (surface) surface.visible = isIntersecting;
  });
  updateStageVisibility();
}) : null;

function gridMesh(columns = 28, rows = 18) {
  const vertices = [];
  const indices = [];
  for (let y = 0; y <= rows; y += 1) for (let x = 0; x <= columns; x += 1) vertices.push(x / columns, y / rows);
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
    const start = y * (columns + 1) + x;
    indices.push(start, start + 1, start + columns + 1, start + 1, start + columns + 2, start + columns + 1);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
function toneFor(element) {
  const style = getComputedStyle(element);
  const probe = document.createElement("span");
  probe.style.color = style.getPropertyValue("--book-cover").trim() || style.getPropertyValue("--note-paper").trim() || "#9d6a42";
  probe.hidden = true;
  element.append(probe);
  const parsed = getComputedStyle(probe).color.match(/\d+/g)?.map(Number) || [157, 106, 66];
  probe.remove();
  return parsed.slice(0, 3).map((channel) => channel / 255);
}
function createMaterialStage() {
  let canvas, gl, program, vertexBuffer, indexBuffer, uniforms;
  const mesh = gridMesh();
  function buildResources() {
    program = createWebGlProgram(gl, sources[0], sources[1]);
    vertexBuffer = createWebGlBuffer(gl, mesh.vertices);
    indexBuffer = createWebGlBuffer(gl, mesh.indices, gl.ELEMENT_ARRAY_BUFFER);
    bindWebGlPosition(gl, program, vertexBuffer);
    uniforms = Object.fromEntries(["uHover", "uTime", "uTone", "uDaylight", "uLight"].map((name) => [name, gl.getUniformLocation(program, name)]));
  }
  function onLost(event) { webGlContextLost(stageId, event); }
  function onRestored() { webGlContextRestored(stageId); }
  const stage = {
    needsAnotherFrame: false,
    mount() {
      canvas = document.createElement("canvas");
      canvas.className = "webgl-material-stage";
      canvas.setAttribute("aria-hidden", "true");
      document.body.append(canvas);
      gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
      if (!gl) return false;
      buildResources();
      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
    },
    resize() {
      if (gl) resizeWebGlCanvas(gl, canvas, innerWidth, innerHeight, webglPixelRatio("material"));
    },
    render(now) {
      stage.resize();
      stageLight.x += (stageLightTarget.x - stageLight.x) * .12;
      stageLight.y += (stageLightTarget.y - stageLight.y) * .12;
      stage.needsAnotherFrame = Math.abs(stageLightTarget.x - stageLight.x) > webglBudget.materialSettleThreshold
        || Math.abs(stageLightTarget.y - stageLight.y) > webglBudget.materialSettleThreshold;
      const ratio = canvas.width / Math.max(1, innerWidth);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      gl.useProgram(program);
      materialSurfaces.forEach((surface, element) => {
        if (!surface.visible || !element.isConnected) return;
        const bounds = element.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= innerHeight || bounds.right <= 0 || bounds.left >= innerWidth) return;
        surface.hover += (surface.targetHover - surface.hover) * .11;
        stage.needsAnotherFrame ||= Math.abs(surface.targetHover - surface.hover) > webglBudget.materialSettleThreshold;
        const x = Math.round(Math.max(0, bounds.left) * ratio);
        const y = Math.round(Math.max(0, innerHeight - bounds.bottom) * ratio);
        const width = Math.max(1, Math.round(Math.min(innerWidth, bounds.right) * ratio) - x);
        const height = Math.max(1, Math.round(Math.min(innerHeight, bounds.bottom) * ratio) - y);
        gl.viewport(x, y, width, height);
        gl.scissor(x, y, width, height);
        gl.uniform1f(uniforms.uHover, surface.hover);
        gl.uniform1f(uniforms.uTime, now * .001);
        gl.uniform3fv(uniforms.uTone, surface.tone);
        gl.uniform1f(uniforms.uDaylight, roomDaylight);
        gl.uniform2f(uniforms.uLight, stageLight.x, stageLight.y);
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
      });
      gl.disable(gl.SCISSOR_TEST);
    },
    pause: pauseMaterials,
    resume: scheduleMaterialFrame,
    unmount() {
      pauseMaterials();
      canvas?.removeEventListener("webglcontextlost", onLost);
      canvas?.removeEventListener("webglcontextrestored", onRestored);
      destroyWebGlResources(gl, program, [vertexBuffer, indexBuffer]);
      canvas?.remove();
      canvas = gl = program = vertexBuffer = indexBuffer = undefined;
    },
    onContextRestored: buildResources,
    onError(error) { console.warn("WebGL material unavailable; keeping CSS materials.", error); },
  };
  materialStage = stage;
  registerWebGlScene(stageId, stage, { priority: 20, visible: false });
  updateStageVisibility();
}
function attachMaterial(element) {
  if (materialSurfaces.has(element)) return;
  const events = new AbortController();
  const surface = { hover: 0, targetHover: 0, tone: toneFor(element), visible: !visibilityObserver, events };
  materialSurfaces.set(element, surface);
  element.classList.add("webgl-material-host");
  element.addEventListener("pointerenter", () => { surface.targetHover = 1; scheduleMaterialFrame(); }, { signal: events.signal, passive: true });
  element.addEventListener("pointerleave", () => { surface.targetHover = 0; scheduleMaterialFrame(); }, { signal: events.signal, passive: true });
  visibilityObserver?.observe(element);
}
function initializeMaterials() {
  for (const [element, surface] of materialSurfaces) {
    if (!element.isConnected) { surface.events.abort(); visibilityObserver?.unobserve(element); materialSurfaces.delete(element); }
  }
  // Only decorative shells are painted; editorial content remains outside this layer.
  document.querySelectorAll(".post-card, .presentation-book-cover, .site-header, .site-footer").forEach(attachMaterial);
  if (!materialStage && !stageLoading && document.documentElement.dataset.shadersActive !== "false") {
    stageLoading = true;
    prepareSources().then(createMaterialStage).catch((error) => console.warn("WebGL materials unavailable; keeping CSS materials.", error)).finally(() => { stageLoading = false; });
  }
  updateStageVisibility();
}

document.addEventListener("site:navigation", initializeMaterials);
window.addEventListener("mybrain:shaders-change", (event) => { if (event.detail.active) initializeMaterials(); });
window.addEventListener("roomlightchange", (event) => { roomDaylight = Number(event.detail?.daylight) || 0; scheduleMaterialFrame(); });
window.addEventListener("pointermove", (event) => {
  stageLightTarget.x = event.clientX / Math.max(1, innerWidth);
  stageLightTarget.y = event.clientY / Math.max(1, innerHeight);
  scheduleMaterialFrame();
}, { passive: true });
window.addEventListener("scroll", scheduleMaterialFrame, { passive: true });
window.addEventListener("resize", scheduleMaterialFrame, { passive: true });
initializeMaterials();
