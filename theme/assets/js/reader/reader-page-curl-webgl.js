import { createMorphMesh, mountWebGlContext, loadGlsl, createWebGlProgram, resizeWebGlCanvas, destroyWebGlResources } from "@/engine/index.js";
import { readGltfPageParameters } from "@/reader/gltf-page-parameters.js";
import { loadPageAnimation } from "@/reader/glb-page-animation.js";
import { createGlbPageContent } from "@/editorial/glb-page-content.js";
import { webglPixelRatio } from "@/scene/webgl-budget.js";
import { registerWebGlScene, renderWebGlScene, webGlContextLost, webGlContextRestored } from "@/scene/webgl-registry.js";
import { warmWhere } from "@/shared/when-idle.js";
let prepared;
let preparation;
let nextTurnId = 0;
export function preparePageTurn() {
  preparation ??= Promise.all([
    loadPageAnimation(),
    loadGlsl("../../glsl/reader/storybook-page.vert.glsl", import.meta.url),
    loadGlsl("../../glsl/reader/storybook-page.frag.glsl", import.meta.url),
  ]).then(([asset, vertex, fragment]) => {
    prepared = { asset, vertex, fragment };
    return prepared;
  }).catch(() => { preparation = undefined; return null; });
  return preparation;
}
warmWhere(".article-page", preparePageTurn);

export function getPageTurnParameters(overrides = {}) {
  return readGltfPageParameters(prepared?.asset.gltf, overrides);
}
export function createPageCurlRenderer(leaf, turnsForward, { pages = leaf, turningPage, landingPage, stackSize = 0, sheetContents, pageParameters, resources, onError } = {}) {
  if (document.documentElement.dataset.shadersActive === "false") return null;
  if (!prepared && !resources) {
    let cancelled = false;
    let delegate;
    preparePageTurn().then((ready) => {
      if (!cancelled && ready && leaf.isConnected) {
        delegate = createPageCurlRenderer(leaf, turnsForward, { pages, turningPage, landingPage, stackSize, sheetContents, pageParameters });
      }
    });
    return {
      render: (progress) => delegate?.render(progress),
      destroy() { cancelled = true; delegate?.destroy(); },
    };
  }
  const { asset, vertex, fragment } = resources || prepared;
  const parameters = readGltfPageParameters(asset.gltf, pageParameters);
  const id = `page-curl-${++nextTurnId}`;
  const snapshots = sheetContents?.flat() || (turningPage && landingPage ? [createGlbPageContent(turningPage), createGlbPageContent(landingPage)] : []);
  let mesh;
  let canvas;
  let gl;
  let program;
  let buffers = [];
  let textures = [];
  let uniforms;
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  let snapshotRevisions = [];
  const bounds = turningPage?.getBoundingClientRect() || leaf.getBoundingClientRect();

  function texture(snapshot) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (snapshot) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshot);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    }
    return tex;
  }
  function buildResources() {
    program = createWebGlProgram(gl, vertex, fragment);
    mesh = createMorphMesh(gl, program, asset);
    buffers = mesh.buffers;
    uniforms = Object.fromEntries(
      ["uPage", "uDirection", "uShadow", "uLayer", "uFront", "uBack", "uProgress", "uPaperColor", "uShadowOpacity", "uCurlHeight"]
        .map((name) => [name, gl.getUniformLocation(program, name)])
    );
    textures = (snapshots.length ? snapshots : [undefined, undefined]).map(texture);
    snapshotRevisions = snapshots.map((snapshot) => snapshot.textureRevision);
  }
  function resize() {
    if (gl) resizeWebGlCanvas(gl, canvas, pages.clientWidth, pages.clientHeight, webglPixelRatio("reader"));
  }
  function lost(event) { webGlContextLost(id, event); }
  function restored() { webGlContextRestored(id); }
  function fallback() { pages.classList.remove("is-glb-turn"); delete leaf.dataset.turnModel; }

  const destroy = registerWebGlScene(id, {
    mount(signal) {
      return mountWebGlContext("webgl", signal, (context) => {
        canvas = context.canvas;
        gl = context.gl;
        canvas.className = "reader-page-curl-webgl reader-page-curl-webgl--glb";
        canvas.dataset.model = "storybook-page.glb";
        canvas.dataset.progress = "0";
        canvas.dataset.turnId = id;
        canvas.dataset.sheets = String(stackSize + 1);
        canvas.dataset.frontTextLength = String(snapshots.filter((_, index) => index % 2 === 0).reduce((count, face) => count + (face?.pageText?.length || 0), 0));
        canvas.dataset.backTextLength = String(snapshots.filter((_, index) => index % 2 === 1).reduce((count, face) => count + (face?.pageText?.length || 0), 0));
        canvas.dataset.textureBytes = String(snapshots.reduce((bytes, source) => bytes + (source?.width || 1) * (source?.height || 1) * 4, 0));
        pages.append(canvas);
        buildResources();
        resize();
        canvas.addEventListener("webglcontextlost", lost);
        canvas.addEventListener("webglcontextrestored", restored);
      });
    },
    resume() { resolveReady(true); },
    render(progress) {
      if (!leaf.isConnected) return;
      resize();
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Endpoint frames are intentionally transparent: the real DOM page owns
      // the resting pose, including diagrams and fully interactive content.
      if (progress <= 0 || progress >= 1) return;
      const area = pages.getBoundingClientRect();
      const hinge = turnsForward ? bounds.left : bounds.right;
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE);
      gl.frontFace(gl.CCW);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform4f(uniforms.uPage, (hinge - area.left) / area.width * 2 - 1, 1 - ((bounds.top + bounds.height / 2) - area.top) / area.height * 2, bounds.width / area.width * 2, bounds.height / area.height * 2);
      gl.uniform1f(uniforms.uDirection, turnsForward ? 1 : -1);
      gl.uniform3fv(uniforms.uPaperColor, parameters.paperColor);
      gl.uniform1f(uniforms.uShadowOpacity, parameters.shadowOpacity);
      gl.uniform1f(uniforms.uCurlHeight, parameters.curlHeight);
      canvas.dataset.gltfPageParameters = JSON.stringify(parameters);
      gl.uniform1i(uniforms.uFront, 0);
      gl.uniform1i(uniforms.uBack, 1);
      for (let sheet = stackSize; sheet >= 0; sheet--) {
        const pair = sheetContents ? sheet * 2 : 0;
        for (let unit = 0; unit < 2; unit++) {
          const index = pair + unit;
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, textures[index]);
          if (snapshots[index] && snapshotRevisions[index] !== snapshots[index].textureRevision) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshots[index]);
            snapshotRevisions[index] = snapshots[index].textureRevision;
          }
        }
        canvas.dataset.pageTextLength = String(snapshots.reduce((count, source) => count + (source?.pageText?.length || 0), 0));
        const local = Math.max(0, Math.min(1, (progress - sheet * .045) / (1 - stackSize * .045)));
        mesh.update(local);
        gl.uniform1f(uniforms.uLayer, stackSize - sheet);
        gl.uniform1f(uniforms.uProgress, local);
        gl.uniform1f(uniforms.uShadow, 1);
        gl.depthMask(false);
        gl.drawElements(gl.TRIANGLES, asset.indices.length, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(uniforms.uShadow, 0);
        gl.depthMask(true);
        gl.drawElements(gl.TRIANGLES, asset.indices.length, gl.UNSIGNED_SHORT, 0);
      }
      pages.classList.add("is-glb-turn");
      leaf.dataset.turnModel = "glb";
      canvas.dataset.progress = progress.toFixed(3);
    },
    resize,
    unmount() {
      fallback();
      canvas?.removeEventListener("webglcontextlost", lost);
      canvas?.removeEventListener("webglcontextrestored", restored);
      textures.forEach((value) => gl?.deleteTexture(value));
      textures = [];
      destroyWebGlResources(gl, program, buffers);
      buffers = [];
      canvas?.remove();
      canvas = gl = program = undefined;
    },
    onContextRestored: buildResources,
    onError(error) {
      resolveReady(false);
      fallback();
      onError?.(error);
      console.warn("The animated GLB page is unavailable; using the accessible book fallback.", error);
    },
  }, { priority: 300 });
  return { ready, render: (progress) => renderWebGlScene(id, progress), destroy() { resolveReady(false); destroy(); } };
}
