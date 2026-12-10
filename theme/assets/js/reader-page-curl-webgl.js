import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import { registerWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "./webgl-registry.js";
import { createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "./webgl-utils.js";

let sources;
let sourceRequest;

function prepareSources() {
  if (!sourceRequest) {
    sourceRequest = Promise.all([
      loadGlsl("../glsl/reader-page-curl.vert.glsl", import.meta.url),
      loadGlsl("../glsl/reader-page-curl.frag.glsl", import.meta.url),
    ]).then((loaded) => { sources = loaded; }).catch(() => {
      sourceRequest = undefined;
    });
  }
}

prepareSources();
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

let nextTurnId = 0;
export function createPageCurlRenderer(leaf, turnsForward) {
  if (document.documentElement.dataset.shadersActive === "false") return null;
  if (!sources) { prepareSources(); return null; }
  const id = `page-curl-${++nextTurnId}`;
  const mesh = createMesh();
  let canvas, gl, program, vertexBuffer, indexBuffer, uniforms;
  function buildResources() {
    program = createWebGlProgram(gl, sources[0], sources[1]);
    vertexBuffer = createWebGlBuffer(gl, mesh.vertices);
    indexBuffer = createWebGlBuffer(gl, mesh.indices, gl.ELEMENT_ARRAY_BUFFER);
    bindWebGlPosition(gl, program, vertexBuffer);
    uniforms = ["uProgress", "uDirection", "uTime"].map((name) => gl.getUniformLocation(program, name));
  }
  function resize() {
    if (gl) resizeWebGlCanvas(gl, canvas, leaf.clientWidth, leaf.clientHeight, webglPixelRatio("reader"));
  }
  function onLost(event) { webGlContextLost(id, event); }
  function onRestored() { webGlContextRestored(id); }
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  observer?.observe(leaf);
  const destroy = registerWebGlScene(id, {
    mount() {
      canvas = document.createElement("canvas");
      canvas.className = "reader-page-curl-webgl";
      canvas.setAttribute("aria-hidden", "true");
      leaf.prepend(canvas);
      gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" });
      if (!gl) return false;
      buildResources();
      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
      resize();
    },
    render(progress, elapsed) {
      if (!leaf.isConnected) return;
      resize();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform1f(uniforms[0], progress);
      gl.uniform1f(uniforms[1], turnsForward ? 1 : -1);
      gl.uniform1f(uniforms[2], elapsed);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    },
    resize,
    unmount() {
      canvas?.removeEventListener("webglcontextlost", onLost);
      canvas?.removeEventListener("webglcontextrestored", onRestored);
      destroyWebGlResources(gl, program, [vertexBuffer, indexBuffer]);
      canvas?.remove();
      canvas = gl = program = vertexBuffer = indexBuffer = undefined;
    },
    onContextRestored: buildResources,
    onError(error) { console.warn("The WebGL page curl is unavailable; using the book fallback.", error); },
    destroy() { observer?.disconnect(); },
  }, { priority: 300 });
  return { render: (progress, elapsed) => renderWebGlScene(id, progress, elapsed), destroy };
}
