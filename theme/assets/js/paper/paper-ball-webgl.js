import { mountWebGlContext } from "../engine/webgl/webgl-contexts.js";
import { loadPaperBallMesh } from "./glb-mesh.js";
import { loadGlsl } from "../engine/resources/glsl-loader.js";
import { webglPixelRatio } from "../scene/webgl-budget.js";
import { registerWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "../scene/webgl-registry.js";
import { createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "../engine/webgl/webgl-utils.js";

let nextBallId = 0;
export function createCrumpledBallRenderer(root) {
  const id = `paper-ball-${++nextBallId}`;
  let mesh;
  const seed = Math.random() * 6.28;
  let disposed = false;
  let unregister;
  let canvas, gl, program, vertexBuffer, normalBuffer, indexBuffer, uniforms, sources;
  function buildResources() {
    program = createWebGlProgram(gl, sources[0], sources[1]);
    vertexBuffer = createWebGlBuffer(gl, mesh.vertices);
    normalBuffer = createWebGlBuffer(gl, mesh.normals);
    indexBuffer = createWebGlBuffer(gl, mesh.indices, gl.ELEMENT_ARRAY_BUFFER);
    bindWebGlPosition(gl, program, vertexBuffer, "aPosition", 3);
    bindWebGlPosition(gl, program, normalBuffer, "aNormal", 3);
    uniforms = ["uSeed", "uProgress", "uColor"].map((name) => gl.getUniformLocation(program, name));
  }
  function onLost(event) { webGlContextLost(id, event); }
  function onRestored() { webGlContextRestored(id); }
  Promise.all([
    loadPaperBallMesh(),
    loadGlsl("../../glsl/paper/paper-ball.vert.glsl", import.meta.url),
    loadGlsl("../../glsl/paper/paper-ball.frag.glsl", import.meta.url),
  ]).then((loaded) => {
    if (disposed || !root.isConnected) return;
    [mesh, ...sources] = loaded;
    unregister = registerWebGlScene(id, {
      mount(signal) {
        return mountWebGlContext("webgl", signal, context => {
          canvas = context.canvas;
          gl = context.gl;
          canvas.className = "paper-ball-webgl";
          root.append(canvas);
          buildResources();
          canvas.addEventListener("webglcontextlost", onLost);
          canvas.addEventListener("webglcontextrestored", onRestored);
        });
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
        gl.uniform3fv(uniforms[2], mesh.color);
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
        root.classList.add("is-webgl-ready");
      },
      unmount() {
        root.classList.remove("is-webgl-ready");
        canvas?.removeEventListener("webglcontextlost", onLost);
        canvas?.removeEventListener("webglcontextrestored", onRestored);
        destroyWebGlResources(gl, program, [vertexBuffer, normalBuffer, indexBuffer]);
        canvas?.remove();
        canvas = gl = program = vertexBuffer = normalBuffer = indexBuffer = undefined;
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
