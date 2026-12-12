import { mountWebGlContext } from "./webgl-contexts.js";
import { loadGlsl } from "./glsl-loader.js";
import { loadPageAnimation, samplePageAnimation } from "./glb-page-animation.js";
import { createPageTexture } from "./reader-page-texture.js";
import { webglPixelRatio } from "./webgl-budget.js";
import { registerWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "./webgl-registry.js";
import { createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "./webgl-utils.js";
let prepared, preparation, nextTurnId = 0;
export function preparePageTurn() {
  preparation ??= Promise.all([
    loadPageAnimation(),
    loadGlsl("../glsl/reader/storybook-page.vert.glsl", import.meta.url),
    loadGlsl("../glsl/reader/storybook-page.frag.glsl", import.meta.url),
  ]).then(([asset, vertex, fragment]) => { prepared = {asset, vertex, fragment}; return prepared; })
    .catch(() => { preparation = undefined; return null; });
  return preparation;
}
preparePageTurn();

export function createPageCurlRenderer(leaf, turnsForward, { pages = leaf, turningPage, landingPage, stackSize = 0 } = {}) {
  if (document.documentElement.dataset.shadersActive === "false") return null;
  if (!prepared) {
    let cancelled = false, delegate;
    preparePageTurn().then(ready => {
      if (!cancelled && ready && leaf.isConnected) delegate = createPageCurlRenderer(leaf, turnsForward, { pages, turningPage, landingPage, stackSize });
    });
    return {
      render: progress => delegate?.render(progress),
      destroy() { cancelled = true; delegate?.destroy(); },
    };
  }
  const { asset, vertex, fragment } = prepared;
  const id = `page-curl-${++nextTurnId}`;
  const positions = new Float32Array(asset.positions.length), normals = new Float32Array(asset.normals.length);
  const snapshots = turningPage && landingPage ? [createPageTexture(turningPage), createPageTexture(landingPage)] : [];
  let canvas, gl, program, buffers = [], textures = [], uniforms;
  const bounds = turningPage?.getBoundingClientRect() || leaf.getBoundingClientRect();
  function texture(snapshot) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (snapshot) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshot);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([245, 240, 229, 255]));
    return texture;
  }
  function buildResources() {
    program = createWebGlProgram(gl, vertex, fragment);
    buffers = [createWebGlBuffer(gl, positions), createWebGlBuffer(gl, normals), createWebGlBuffer(gl, asset.uv), createWebGlBuffer(gl, asset.indices, gl.ELEMENT_ARRAY_BUFFER)];
    bindWebGlPosition(gl, program, buffers[0], "aPosition", 3);
    bindWebGlPosition(gl, program, buffers[1], "aNormal", 3);
    bindWebGlPosition(gl, program, buffers[2], "aUv", 2);
    uniforms = Object.fromEntries(["uPage", "uDirection", "uShadow", "uLayer", "uFront", "uBack", "uProgress", "uTextured"].map(name => [name, gl.getUniformLocation(program, name)]));
    textures = [texture(snapshots[0]), texture(snapshots[1])];
  }
  function resize() {
    if (gl) resizeWebGlCanvas(gl, canvas, pages.clientWidth, pages.clientHeight, webglPixelRatio("reader"));
  }
  function lost(event) { webGlContextLost(id, event); }
  function restored() { webGlContextRestored(id); }
  function fallback() { pages.classList.remove("is-glb-turn"); delete leaf.dataset.turnModel; }
  const destroy = registerWebGlScene(id, {
    mount(signal) {
      return mountWebGlContext("webgl", signal, context => {
        canvas = context.canvas; gl = context.gl;
        canvas.className = "reader-page-curl-webgl reader-page-curl-webgl--glb";
        canvas.dataset.model = "storybook-page.glb";
        canvas.dataset.sheets = String(stackSize + 1);
        pages.append(canvas);
        buildResources(); resize();
        canvas.addEventListener("webglcontextlost", lost);
        canvas.addEventListener("webglcontextrestored", restored);
      });
    },
    render(progress) {
      if (!leaf.isConnected) return;
      resize();
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Endpoint frames are intentionally transparent: the real DOM page owns
      // the resting pose, including diagrams and fully interactive content.
      if (progress <= 0 || progress >= 1) return;
      const area = pages.getBoundingClientRect();
      const hinge = turnsForward ? bounds.left : bounds.right;
      gl.useProgram(program);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.uniform4f(uniforms.uPage, (hinge - area.left) / area.width * 2 - 1, 1 - ((bounds.top + bounds.height / 2) - area.top) / area.height * 2, bounds.width / area.width * 2, bounds.height / area.height * 2);
      gl.uniform1f(uniforms.uDirection, turnsForward ? 1 : -1);
      textures.forEach((value, index) => { gl.activeTexture(gl.TEXTURE0 + index); gl.bindTexture(gl.TEXTURE_2D, value); });
      gl.uniform1i(uniforms.uFront, 0); gl.uniform1i(uniforms.uBack, 1);
      for (let sheet = stackSize; sheet >= 0; sheet--) {
        const local = Math.max(0, Math.min(1, (progress - sheet * .045) / (1 - stackSize * .045)));
        samplePageAnimation(asset, local, positions, normals);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, normals);
        gl.uniform1f(uniforms.uLayer, stackSize - sheet);
        gl.uniform1f(uniforms.uProgress, local);
        gl.uniform1f(uniforms.uTextured, sheet === 0 ? 1 : .55);
        gl.uniform1f(uniforms.uShadow, 1); gl.depthMask(false);
        gl.drawElements(gl.TRIANGLES, asset.indices.length, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(uniforms.uShadow, 0); gl.depthMask(true);
        gl.drawElements(gl.TRIANGLES, asset.indices.length, gl.UNSIGNED_SHORT, 0);
      }
      pages.classList.add("is-glb-turn"); leaf.dataset.turnModel = "glb";
      canvas.dataset.progress = progress.toFixed(3);
    },
    resize,
    unmount() {
      fallback();
      canvas?.removeEventListener("webglcontextlost", lost);
      canvas?.removeEventListener("webglcontextrestored", restored);
      textures.forEach(value => gl?.deleteTexture(value)); textures = [];
      destroyWebGlResources(gl, program, buffers); buffers = [];
      canvas?.remove(); canvas = gl = program = undefined;
    },
    onContextRestored: buildResources,
    onError(error) { fallback(); console.warn("The animated GLB page is unavailable; using the accessible book fallback.", error); },
  }, { priority: 300 });
  return { render: progress => renderWebGlScene(id, progress), destroy };
}
