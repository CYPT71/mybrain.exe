import { loadGlsl } from "./glsl-loader.js";
import { webglBudget, webglPixelRatio } from "./webgl-budget.js";
import {
  bindPositionAttribute,
  createStaticBuffer,
  createWebGlProgram,
  destroyWebGlResources,
  releaseWebGlContext,
  resizeWebGlCanvas,
} from "./webgl-utils.js";
import {
  pauseWebGlScene,
  registerWebGlScene,
  renderWebGlScene,
  resumeWebGlScene,
  webGlScenePriority,
} from "./webgl-registry.js";

let vertexSource;
let fragmentSource;
const ballSources = Promise.all([
  loadGlsl("../glsl/paper-ball.vert.glsl", import.meta.url),
  loadGlsl("../glsl/paper-ball.frag.glsl", import.meta.url),
]).catch(() => null);
Promise.all([
  loadGlsl("../glsl/material-surface.vert.glsl", import.meta.url),
  loadGlsl("../glsl/material-surface.frag.glsl", import.meta.url),
]).then((sources) => {
  [vertexSource, fragmentSource] = sources;
  initializeMaterials();
}).catch(() => { /* Keep the CSS surfaces if their optional material fails. */ });

const materialSurfaces = new Map();
let materialFrame;
let shadersEnabled = document.documentElement.dataset.shadersActive !== "false";
let roomDaylight = Number(getComputedStyle(document.documentElement).getPropertyValue("--room-daylight")) || 0;
let materialStage;
const materialSceneId = "material-stage";
let materialSceneUnregister;
const stageLight = { x: .54, y: .28 };
const stageLightTarget = { ...stageLight };
const quadVertices = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
let transientSceneNumber = 0;

function renderMaterials(now) {
  materialFrame = undefined;
  if (!shadersEnabled || document.hidden || !materialStage) return;
  renderWebGlScene(materialSceneId, now);
  if (materialStage.needsAnotherFrame) scheduleMaterialFrame();
}

function scheduleMaterialFrame() {
  if (!materialFrame && shadersEnabled && !document.hidden) {
    materialFrame = requestAnimationFrame(renderMaterials);
  }
}

function gridMesh(columns = 16, rows = 10) {
  const vertices = [];
  const indices = [];
  for (let y = 0; y <= rows; y += 1) for (let x = 0; x <= columns; x += 1) vertices.push(x / columns, y / rows);
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
    const start = y * (columns + 1) + x;
    indices.push(start, start + 1, start + columns + 1, start + 1, start + columns + 2, start + columns + 1);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

function createQuadBuffer(gl) {
  return createStaticBuffer(gl, gl.ARRAY_BUFFER, quadVertices);
}

function toneFor(element) {
  const color = getComputedStyle(element).getPropertyValue("--book-cover").trim() || getComputedStyle(element).getPropertyValue("--note-paper").trim();
  const probe = document.createElement("span");
  probe.style.color = color || "#9d6a42";
  probe.hidden = true;
  element.append(probe);
  const parsed = getComputedStyle(probe).color.match(/\d+/g)?.map(Number) || [157, 106, 66];
  probe.remove();
  return parsed.slice(0, 3).map((channel) => channel / 255);
}

function createMaterialStage() {
  if (materialStage || !document.body || !vertexSource || !fragmentSource) return materialStage;
  const canvas = document.createElement("canvas");
  canvas.className = "webgl-material-stage";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) { canvas.remove(); return null; }
  let program;
  let vertexBuffer;
  let indexBuffer;
  let contextLost = false;
  let paused = false;
  const mesh = gridMesh(28, 18);
  const disposeResources = () => {
    destroyWebGlResources(gl, { buffers: [vertexBuffer, indexBuffer], program });
    vertexBuffer = undefined;
    indexBuffer = undefined;
    program = undefined;
  };
  const initializeResources = () => {
    program = createWebGlProgram(gl, vertexSource, fragmentSource, "WebGL material");
    // A denser mesh keeps the material's shallow contour continuous without
    // spending the fragment budget of a full-resolution post-process.
    vertexBuffer = createStaticBuffer(gl, gl.ARRAY_BUFFER, mesh.vertices, "WebGL material");
    indexBuffer = createStaticBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices, "WebGL material");
    gl.useProgram(program);
    bindPositionAttribute(gl, program, vertexBuffer);
    program.uniforms = { hover: gl.getUniformLocation(program, "uHover"), time: gl.getUniformLocation(program, "uTime"), tone: gl.getUniformLocation(program, "uTone"), daylight: gl.getUniformLocation(program, "uDaylight"), light: gl.getUniformLocation(program, "uLight") };
    program.count = mesh.indices.length;
  };
  try {
    initializeResources();
  } catch (error) {
    console.warn("WebGL material unavailable.", error);
    disposeResources();
    releaseWebGlContext(gl);
    canvas.remove();
    return null;
  }

  const resize = () => {
    const ratio = webglPixelRatio("material");
    const width = Math.max(1, Math.round(innerWidth * ratio));
    const height = Math.max(1, Math.round(innerHeight * ratio));
    resizeWebGlCanvas(gl, canvas, width, height);
  };

  materialStage = {
    needsAnotherFrame: false,
    render(now) {
      if (contextLost || paused || !program) return;
      resize();
      stageLight.x += (stageLightTarget.x - stageLight.x) * .12;
      stageLight.y += (stageLightTarget.y - stageLight.y) * .12;
      let needsAnotherFrame = Math.abs(stageLightTarget.x - stageLight.x) > webglBudget.materialSettleThreshold
        || Math.abs(stageLightTarget.y - stageLight.y) > webglBudget.materialSettleThreshold;
      const ratio = canvas.width / Math.max(1, innerWidth);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      gl.useProgram(program);
      materialSurfaces.forEach((surface, element) => {
        if (!element.isConnected) { materialSurfaces.delete(element); return; }
        const bounds = element.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= innerHeight || bounds.right <= 0 || bounds.left >= innerWidth) return;
        surface.hover += (surface.targetHover - surface.hover) * .11;
        needsAnotherFrame ||= Math.abs(surface.targetHover - surface.hover) > webglBudget.materialSettleThreshold;
        const x = Math.round(Math.max(0, bounds.left) * ratio);
        const y = Math.round(Math.max(0, innerHeight - bounds.bottom) * ratio);
        const width = Math.max(1, Math.round(Math.min(innerWidth, bounds.right) * ratio) - x);
        const height = Math.max(1, Math.round(Math.min(innerHeight, bounds.bottom) * ratio) - y);
        gl.viewport(x, y, width, height); gl.scissor(x, y, width, height);
        gl.uniform1f(program.uniforms.hover, surface.hover); gl.uniform1f(program.uniforms.time, now);
        gl.uniform3fv(program.uniforms.tone, surface.tone); gl.uniform1f(program.uniforms.daylight, roomDaylight); gl.uniform2f(program.uniforms.light, stageLight.x, stageLight.y);
        gl.drawElements(gl.TRIANGLES, program.count, gl.UNSIGNED_SHORT, 0);
      });
      gl.disable(gl.SCISSOR_TEST);
      this.needsAnotherFrame = needsAnotherFrame;
    },
  };
  materialSceneUnregister = registerWebGlScene(materialSceneId, {
    mount() {},
    render: (now) => materialStage?.render(now),
    pause() {
      paused = true;
      materialStage.needsAnotherFrame = false;
      cancelAnimationFrame(materialFrame);
      materialFrame = undefined;
    },
    resume() {
      paused = false;
      scheduleMaterialFrame();
    },
    resize,
    destroy() {
      cancelAnimationFrame(materialFrame);
      materialFrame = undefined;
      disposeResources();
      releaseWebGlContext(gl);
      canvas.remove();
      materialStage = undefined;
      materialSceneUnregister = undefined;
    },
    onContextLost() { contextLost = true; },
    onContextRestored() {
      try {
        disposeResources();
        initializeResources();
        contextLost = false;
        resize();
      } catch (error) {
        console.warn("WebGL material could not be restored.", error);
      }
    },
  }, { canvas, priority: webGlScenePriority.reflection });
  return materialStage;
}

function attachMaterial(element) {
  if (materialSurfaces.has(element)) return;
  if (!createMaterialStage()) return;
  element.classList.add("webgl-material-host");
  const surface = { hover: 0, targetHover: 0, tone: toneFor(element) };
  materialSurfaces.set(element, surface);
  element.addEventListener("pointerenter", () => { surface.targetHover = 1; scheduleMaterialFrame(); }, { passive: true });
  element.addEventListener("pointerleave", () => { surface.targetHover = 0; scheduleMaterialFrame(); }, { passive: true });
  scheduleMaterialFrame();
}

function createBallMesh() {
  const columns = webglBudget.paperBallColumns;
  const rows = webglBudget.paperBallRows;
  const vertices = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    const latitude = row / rows * Math.PI;
    for (let column = 0; column <= columns; column++) {
      const longitude = column / columns * Math.PI * 2;
      vertices.push(Math.sin(latitude) * Math.cos(longitude), Math.cos(latitude), Math.sin(latitude) * Math.sin(longitude));
    }
  }
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const first = row * (columns + 1) + column;
    indices.push(first, first + columns + 1, first + 1, first + 1, first + columns + 1, first + columns + 2);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export async function createCrumpledBallRenderer(root, duration = webglBudget.paperFlightDuration, signal) {
  const allowed = () => root.isConnected && !document.hidden
    && document.documentElement.dataset.shadersActive !== "false"
    && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!allowed()) return null;
  if (signal?.aborted) return null;
  let onAbort;
  const cancelled = new Promise(resolve => {
    onAbort = () => resolve(null);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  const sources = await Promise.race([ballSources, cancelled]);
  signal?.removeEventListener("abort", onAbort);
  if (!sources || signal?.aborted || !allowed()) return null;
  const [ballVertexSource, ballFragmentSource] = sources;
  const canvas = document.createElement("canvas");
  canvas.className = "paper-ball-webgl";
  canvas.setAttribute("aria-hidden", "true");
  root.append(canvas);
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!gl) { canvas.remove(); return null; }
  let program;
  let vertexBuffer;
  let indexBuffer;
  let contextLost = false;
  let paused = false;
  let frame;
  let unregister;
  const started = performance.now();
  const sceneNumber = ++transientSceneNumber;
  const sceneId = `paper-ball-${sceneNumber}`;
  const mesh = createBallMesh();
  const disposeResources = () => {
    destroyWebGlResources(gl, { buffers: [vertexBuffer, indexBuffer], program });
    vertexBuffer = undefined;
    indexBuffer = undefined;
    program = undefined;
  };
  const initializeResources = () => {
    program = createWebGlProgram(gl, ballVertexSource, ballFragmentSource, "Paper ball");
    vertexBuffer = createStaticBuffer(gl, gl.ARRAY_BUFFER, mesh.vertices, "Paper ball");
    indexBuffer = createStaticBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices, "Paper ball");
    gl.useProgram(program);
    bindPositionAttribute(gl, program, vertexBuffer, "aPosition", 3);
    program.time = gl.getUniformLocation(program, "uTime");
    gl.uniform1f(gl.getUniformLocation(program, "uSeed"), sceneNumber * .731);
    gl.enable(gl.DEPTH_TEST);
  };
  try { initializeResources(); }
  catch { disposeResources(); releaseWebGlContext(gl); canvas.remove(); return null; }
  const resize = () => {
    const ratio = webglPixelRatio("interaction");
    const side = Math.max(1, Math.round(root.clientWidth * ratio));
    resizeWebGlCanvas(gl, canvas, side, side);
  };
  const render = (now) => {
    if (contextLost || paused || !allowed() || !program) return;
    resize();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform1f(program.time, now - started);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  };
  const schedule = () => {
    if (frame || paused || contextLost) return;
    frame = requestAnimationFrame((now) => {
      frame = undefined;
      if (!allowed() || now - started > duration + 120) return unregister?.();
      renderWebGlScene(sceneId, now);
      schedule();
    });
  };
  const onShadersChange = event => { if (event.detail?.active === false) unregister?.(); };
  unregister = registerWebGlScene(sceneId, {
    mount() { root.classList.add("has-webgl-ball"); },
    render,
    pause() { paused = true; cancelAnimationFrame(frame); frame = undefined; },
    resume() { paused = false; schedule(); },
    resize,
    destroy() {
      cancelAnimationFrame(frame);
      window.removeEventListener("mybrain:shaders-change", onShadersChange);
      root.classList.remove("has-webgl-ball");
      disposeResources();
      releaseWebGlContext(gl);
      canvas.remove();
    },
    onContextLost() {
      contextLost = true;
      cancelAnimationFrame(frame);
      frame = undefined;
      root.classList.remove("has-webgl-ball");
    },
    onContextRestored() {
      try {
        disposeResources(); initializeResources(); contextLost = false; resize();
        root.classList.add("has-webgl-ball");
      } catch { unregister?.(); }
    },
  }, { canvas, priority: webGlScenePriority.interaction });
  window.addEventListener("mybrain:shaders-change", onShadersChange);
  return { destroy: unregister };
}

function initializeMaterials() {
  if (document.documentElement.dataset.shadersActive === "false") return;
  // This canvas is composited above the document.  It is deliberately limited
  // to decorative shells: applying a colour-treatment over reading paper
  // muddies syntax highlighting, Mermaid and editorial type.
  const surfaces = document.querySelectorAll(".post-card, .presentation-book-cover, .site-header, .site-footer");
  [...surfaces].forEach(attachMaterial);
}

document.addEventListener("DOMContentLoaded", initializeMaterials);
document.addEventListener("site:navigation", initializeMaterials);
window.addEventListener("mybrain:shaders-change", (event) => {
  shadersEnabled = event.detail?.active !== false;
  if (shadersEnabled) {
    initializeMaterials();
    resumeWebGlScene(materialSceneId);
    scheduleMaterialFrame();
  } else {
    pauseWebGlScene(materialSceneId);
  }
});
window.addEventListener("roomlightchange", (event) => {
  roomDaylight = Number(event.detail?.daylight) || 0;
  scheduleMaterialFrame();
});
window.addEventListener("pointermove", (event) => {
  stageLightTarget.x = event.clientX / Math.max(1, innerWidth);
  stageLightTarget.y = event.clientY / Math.max(1, innerHeight);
  scheduleMaterialFrame();
}, { passive: true });
window.addEventListener("scroll", scheduleMaterialFrame, { passive: true });
window.addEventListener("resize", scheduleMaterialFrame, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseWebGlScene(materialSceneId);
  else {
    resumeWebGlScene(materialSceneId);
    scheduleMaterialFrame();
  }
});
