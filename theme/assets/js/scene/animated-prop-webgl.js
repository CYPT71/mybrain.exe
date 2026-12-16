import { createMorphMesh, mountWebGlContext, createWebGlProgram, resizeWebGlCanvas, destroyWebGlResources } from "@/engine/index.js";
import { webglPixelRatio } from "@/scene/webgl-budget.js";
import { createGlbBookContent } from "@/editorial/glb-page-content.js";
import { prepareAnimatedProp, propModelName } from "@/scene/prop-assets.js";
import { hexToRgb } from "@/books/book-identity.js";
import { registerWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "@/scene/webgl-registry.js";
export { prepareAnimatedProp } from "@/scene/prop-assets.js";
let nextId = 0;
export function createAnimatedProp(root, { model = "book", color = "#78412e", cover, left, right, pageContent, resources, onError } = {}) {
  const id = `animated-prop-${++nextId}`;
  let initialBounds;
  let disposed = false;
  let release;
  let state;
  let mesh;
  let canvas;
  let gl;
  let program;
  let buffers = [];
  let textures = [];
  let uniforms;
  const contentTextures = createGlbBookContent(pageContent);
  let sources = [cover, contentTextures[0] ?? left, contentTextures[1] ?? right];
  let revisions = [];
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  if (document.documentElement.dataset.shadersActive === "false") {
    resolveReady(false);
    return { ready, render() {}, destroy() {}, setTextures() {}, setPageContent() { return Promise.resolve(); } };
  }
  (resources ? Promise.resolve([resources.asset, resources.vertex, resources.fragment]) : prepareAnimatedProp(model)).then(async ([asset, vertex, fragment]) => {
    await Promise.allSettled(sources.map((source) => source?.ready));
    if (disposed || !root.isConnected) { resolveReady(false); return; }
    initialBounds = [0, 1, 2].map((axis) => {
      const values = asset.positions.filter((_, index) => index % 3 === axis);
      return [Math.min(...values), Math.max(...values)];
    });
    function texture(source) {
      const value = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, value);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (source) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      }
      return value;
    }
    function build() {
      program = createWebGlProgram(gl, vertex, fragment);
      mesh = createMorphMesh(gl, program, asset);
      buffers = mesh.buffers;
      uniforms = Object.fromEntries(
        ["uRect", "uTravel", "uShadow", "uDepth", "uCoverTexture", "uLeft", "uRight", "uCover", "uLightDirection", "uLightColor"]
          .map((name) => [name, gl.getUniformLocation(program, name)])
      );
      textures = sources.map(texture);
      revisions = sources.map((source) => source?.textureRevision);
    }
    function lost(event) { root.classList.remove("is-glb-prop"); webGlContextLost(id, event); }
    function restored() { webGlContextRestored(id); }
    release = registerWebGlScene(id, {
      mount(signal) {
        return mountWebGlContext("webgl", signal, (context) => {
          canvas = context.canvas;
          gl = context.gl;
          canvas.className = "animated-prop-webgl";
          canvas.dataset.model = propModelName(model);
          root.append(canvas);
          build();
          canvas.addEventListener("webglcontextlost", lost);
          canvas.addEventListener("webglcontextrestored", restored);
          resolveReady(true);
        });
      },
      render() {
        if (!state || disposed) return;
        const { progress, rect, travel = [0, 0] } = state;
        const area = root.getBoundingClientRect();
        resizeWebGlCanvas(gl, canvas, area.width, area.height, webglPixelRatio("interaction"));
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        mesh.update(progress);
        gl.uniform4f(uniforms.uRect, (rect.left - area.left) / area.width * 2 - 1, 1 - (rect.top + rect.height / 2 - area.top) / area.height * 2, rect.width / area.width * 2, rect.height / area.height * 2);
        gl.uniform2f(uniforms.uTravel, travel[0] / area.width * 2, -travel[1] / area.height * 2);
        gl.uniform1f(uniforms.uDepth, .55);
        gl.uniform3f(uniforms.uCover, ...hexToRgb(color));
        // The room's light (scene/room-light.js), or the former fixed key light before it has run.
        const light = window.mybrainRoomLight;
        gl.uniform3f(uniforms.uLightDirection, ...(light?.direction || [-.4, .65, 1]));
        gl.uniform3f(uniforms.uLightColor, ...(light?.color || [1, 1, 1]));
        textures.forEach((value, index) => {
          gl.activeTexture(gl.TEXTURE0 + index);
          gl.bindTexture(gl.TEXTURE_2D, value);
          if (sources[index] && revisions[index] !== sources[index].textureRevision) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sources[index]);
            revisions[index] = sources[index].textureRevision;
          }
        });
        gl.uniform1i(uniforms.uCoverTexture, 0);
        gl.uniform1i(uniforms.uLeft, 1);
        gl.uniform1i(uniforms.uRight, 2);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);
        gl.uniform1f(uniforms.uShadow, 1);
        gl.depthMask(false);
        gl.drawElements(gl.TRIANGLES, asset.indices.length, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(uniforms.uShadow, 0);
        gl.depthMask(true);
        gl.drawElements(gl.TRIANGLES, asset.indices.length, gl.UNSIGNED_SHORT, 0);
        root.classList.add("is-glb-prop");
        canvas.dataset.progress = progress.toFixed(3);
        canvas.dataset.pageTextLength = String(sources.slice(1).reduce((count, source) => count + (source?.pageText?.length || 0), 0));
      },
      unmount() {
        root.classList.remove("is-glb-prop");
        canvas?.removeEventListener("webglcontextlost", lost);
        canvas?.removeEventListener("webglcontextrestored", restored);
        textures.forEach((value) => gl?.deleteTexture(value));
        destroyWebGlResources(gl, program, buffers);
        canvas?.remove();
      },
      onContextRestored() { build(); if (state) renderWebGlScene(id); },
      onError(error) { onError?.(error); root.classList.remove("is-glb-prop"); resolveReady(false); },
    }, { priority: 310 });
    if (disposed) release();
  }).catch(() => resolveReady(false));
  return {
    ready,
    get bounds() { return initialBounds; },
    render(progress, rect, travel) { state = { progress, rect, travel }; renderWebGlScene(id); },
    setTextures(next) { sources = [next.cover ?? sources[0], next.left ?? sources[1], next.right ?? sources[2]]; revisions = sources.map(() => -1); },
    setPageContent(content) {
      const next = createGlbBookContent(content);
      sources = [sources[0], next[0] ?? sources[1], next[1] ?? sources[2]];
      revisions = sources.map(() => -1);
      return Promise.all(sources.slice(1).map((source) => source?.ready));
    },
    destroy() { if (disposed) return; disposed = true; resolveReady(false); release?.(); },
  };
}
