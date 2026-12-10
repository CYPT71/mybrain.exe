import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import {
  bindPositionAttribute,
  createStaticBuffer,
  createWebGlProgram,
  destroyWebGlResources,
  releaseWebGlContext,
  resizeWebGlCanvas,
} from "./webgl-utils.js";
import {
  registerWebGlScene,
  renderWebGlScene,
  webGlScenePriority,
} from "./webgl-registry.js";

let vertexSource;
let fragmentSource;
// Loading the optional material must never delay pagination or reader controls.
// A turn started before the sources arrive uses the complete CSS leaf instead.
Promise.all([
  loadGlsl("../glsl/reader-page-curl.vert.glsl", import.meta.url),
  loadGlsl("../glsl/reader-page-curl.frag.glsl", import.meta.url),
]).then((sources) => {
  [vertexSource, fragmentSource] = sources;
}).catch(() => {
  // Missing/offline shader assets leave the CSS reader available.
});
let pageCurlSceneNumber = 0;

function createMesh(columns = 44, rows = 24) {
  const vertices = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      vertices.push(column / columns, row / rows);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const first = row * (columns + 1) + column;
      indices.push(first, first + 1, first + columns + 1, first + 1, first + columns + 2, first + columns + 1);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export function createPageCurlRenderer(leaf, turnsForward) {
  if (!vertexSource || !fragmentSource
    || document.documentElement.dataset.shadersActive === "false"
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const canvas = document.createElement("canvas");
  canvas.className = "reader-page-curl-webgl";
  canvas.setAttribute("aria-hidden", "true");
  leaf.prepend(canvas);

  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) {
    canvas.remove();
    return null;
  }

  let program;
  let vertexBuffer;
  let indexBuffer;
  let observer;
  let contextLost = false;
  let paused = false;
  let progress = 0;
  let elapsed = 0;
  const mesh = createMesh();

  function disposeResources() {
    destroyWebGlResources(gl, { buffers: [vertexBuffer, indexBuffer], program });
    vertexBuffer = undefined;
    indexBuffer = undefined;
    program = undefined;
  }

  function initializeResources() {
    program = createWebGlProgram(gl, vertexSource, fragmentSource, "WebGL page curl");
    vertexBuffer = createStaticBuffer(gl, gl.ARRAY_BUFFER, mesh.vertices, "WebGL page curl");
    indexBuffer = createStaticBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices, "WebGL page curl");
    gl.useProgram(program);
    bindPositionAttribute(gl, program, vertexBuffer);
    program.uniforms = {
      progress: gl.getUniformLocation(program, "uProgress"),
      direction: gl.getUniformLocation(program, "uDirection"),
      time: gl.getUniformLocation(program, "uTime"),
    };
    program.indexCount = mesh.indices.length;
  }

  try {
    initializeResources();
  } catch (error) {
    console.warn("The WebGL page curl is unavailable; using the book fallback.", error);
    disposeResources();
    releaseWebGlContext(gl);
    canvas.remove();
    return null;
  }

  const resize = (force = false) => {
    const ratio = webglPixelRatio("reader");
    const width = Math.max(1, Math.round(leaf.clientWidth * ratio));
    const height = Math.max(1, Math.round(leaf.clientHeight * ratio));
    if (!force && !resizeWebGlCanvas(gl, canvas, width, height)) return;
    if (force) resizeWebGlCanvas(gl, canvas, width, height);
  };
  if ("ResizeObserver" in window) {
    observer = new ResizeObserver(() => resize());
    observer.observe(leaf);
  } else window.addEventListener("resize", resize, { passive: true });
  const sceneId = `reader-page-curl-${pageCurlSceneNumber += 1}`;
  const onShadersChange = (event) => {
    if (event.detail?.active === false) unregister();
  };
  const unregister = registerWebGlScene(sceneId, {
    mount() {},
    render() {
      if (contextLost || paused || document.hidden || !leaf.isConnected || !program) return;
      resize();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform1f(program.uniforms.progress, progress);
      gl.uniform1f(program.uniforms.direction, turnsForward ? 1 : -1);
      gl.uniform1f(program.uniforms.time, elapsed);
      gl.drawElements(gl.TRIANGLES, program.indexCount, gl.UNSIGNED_SHORT, 0);
    },
    pause() { paused = true; },
    resume() { paused = false; },
    resize,
    destroy() {
      window.removeEventListener("mybrain:shaders-change", onShadersChange);
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
      disposeResources();
      releaseWebGlContext(gl);
      canvas.remove();
    },
    onContextLost() { contextLost = true; },
    onContextRestored() {
      try {
        disposeResources();
        initializeResources();
        contextLost = false;
        resize(true);
      } catch (error) {
        console.warn("The WebGL page curl could not be restored; using the book fallback.", error);
      }
    },
  }, { canvas, priority: webGlScenePriority.interaction });
  window.addEventListener("mybrain:shaders-change", onShadersChange);

  return {
    render(nextProgress, nextElapsed) {
      progress = nextProgress;
      elapsed = nextElapsed;
      renderWebGlScene(sceneId, elapsed);
    },
    destroy: unregister,
  };
}
