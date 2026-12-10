import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import { registerWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "./webgl-registry.js";
import { createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "./webgl-utils.js";

function sphereMesh(columns = 48, rows = 32) {
  const vertices = [], indices = [];
  for (let row = 0; row <= rows; row += 1) {
    const latitude = row / rows * Math.PI;
    for (let column = 0; column <= columns; column += 1) {
      const longitude = column / columns * Math.PI * 2;
      vertices.push(Math.sin(latitude) * Math.cos(longitude), Math.cos(latitude), Math.sin(latitude) * Math.sin(longitude));
    }
  }
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    const first = row * (columns + 1) + column;
    indices.push(first, first + 1, first + columns + 1, first + 1, first + columns + 2, first + columns + 1);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
let nextBallId = 0;
export function createCrumpledBallRenderer(root) {
  const id = `paper-ball-${++nextBallId}`;
  const mesh = sphereMesh();
  const seed = Math.random() * 6.28;
  let disposed = false;
  let unregister;
  let canvas, gl, program, vertexBuffer, indexBuffer, uniforms, sources;
  function buildResources() {
    program = createWebGlProgram(gl, sources[0], sources[1]);
    vertexBuffer = createWebGlBuffer(gl, mesh.vertices);
    indexBuffer = createWebGlBuffer(gl, mesh.indices, gl.ELEMENT_ARRAY_BUFFER);
    bindWebGlPosition(gl, program, vertexBuffer, "aPosition", 3);
    uniforms = ["uSeed", "uProgress"].map((name) => gl.getUniformLocation(program, name));
  }
  function onLost(event) { webGlContextLost(id, event); }
  function onRestored() { webGlContextRestored(id); }
  Promise.all([
    loadGlsl("../glsl/paper-ball.vert.glsl", import.meta.url),
    loadGlsl("../glsl/paper-ball.frag.glsl", import.meta.url),
  ]).then((loaded) => {
    if (disposed || !root.isConnected) return;
    sources = loaded;
    unregister = registerWebGlScene(id, {
      mount() {
        canvas = document.createElement("canvas");
        canvas.className = "paper-ball-webgl";
        canvas.setAttribute("aria-hidden", "true");
        root.append(canvas);
        gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "low-power" });
        if (!gl) return false;
        buildResources();
        canvas.addEventListener("webglcontextlost", onLost);
        canvas.addEventListener("webglcontextrestored", onRestored);
      },
      render(progress) {
        resizeWebGlCanvas(gl, canvas, root.clientWidth, root.clientHeight, webglPixelRatio("interaction"));
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform1f(uniforms[0], seed);
        gl.uniform1f(uniforms[1], progress);
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
        root.classList.add("is-webgl-ready");
      },
      unmount() {
        root.classList.remove("is-webgl-ready");
        canvas?.removeEventListener("webglcontextlost", onLost);
        canvas?.removeEventListener("webglcontextrestored", onRestored);
        destroyWebGlResources(gl, program, [vertexBuffer, indexBuffer]);
        canvas?.remove();
        canvas = gl = program = vertexBuffer = indexBuffer = undefined;
      },
      onContextLost() { root.classList.remove("is-webgl-ready"); },
      onContextRestored: buildResources,
      onError() { root.classList.remove("is-webgl-ready"); },
    }, { priority: 300 });
  }).catch(() => { /* The CSS ball stays visible if GLSL cannot be loaded. */ });
  return {
    render(progress) { renderWebGlScene(id, progress); },
    destroy() { if (disposed) return; disposed = true; unregister?.(); },
  };
}
