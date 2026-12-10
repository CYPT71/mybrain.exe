import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import {
  bindPositionAttribute,
  createStaticBuffer,
  createWebGlProgram,
  destroyWebGlResources,
  resizeWebGlCanvas,
} from "./webgl-utils.js";
import {
  registerWebGlScene,
  renderWebGlScene,
  webGlScenePriority,
} from "./webgl-registry.js";

const vertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
let paperSceneNumber = 0;

export async function createPaperRenderer(page) {
  const canvas = document.createElement("canvas");
  canvas.className = "paper-crumple-canvas";
  canvas.setAttribute("aria-hidden", "true");
  page.append(canvas);

  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!gl) {
    canvas.remove();
    return null;
  }

  let program;
  let buffer;
  let observer;
  let isContextLost = false;
  let paused = false;
  let progress = 0;
  let pointer = { x: 0, y: 0 };
  let elapsed = 0;
  let vertexSource;
  let fragmentSource;

  function disposeResources() {
    destroyWebGlResources(gl, { buffers: [buffer], program });
    buffer = undefined;
    program = undefined;
  }

  function initializeResources() {
    program = createWebGlProgram(gl, vertexSource, fragmentSource, "Paper WebGL");
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    buffer = createStaticBuffer(gl, gl.ARRAY_BUFFER, vertices, "Paper WebGL");
    bindPositionAttribute(gl, program, buffer);
    program.uniforms = {
      resolution: gl.getUniformLocation(program, "uResolution"),
      pointer: gl.getUniformLocation(program, "uPointer"),
      progress: gl.getUniformLocation(program, "uProgress"),
      time: gl.getUniformLocation(program, "uTime"),
    };
  }

  try {
    [vertexSource, fragmentSource] = await Promise.all([
      loadGlsl("../glsl/paper-crumple.vert.glsl", import.meta.url),
      loadGlsl("../glsl/paper-crumple.frag.glsl", import.meta.url),
    ]);
    initializeResources();
  } catch (error) {
    disposeResources();
    canvas.remove();
    console.error("Paper WebGL effect unavailable; using the CSS fold instead.", error);
    return null;
  }

  const resize = (force = false) => {
    const pixelRatio = webglPixelRatio("interaction");
    const areaScale = Math.sqrt(1000000 / Math.max(1, page.clientWidth * page.clientHeight));
    const scale = Math.min(pixelRatio, areaScale);
    const width = Math.max(1, Math.round(page.clientWidth * scale));
    const height = Math.max(1, Math.round(page.clientHeight * scale));
    if (!force && !resizeWebGlCanvas(gl, canvas, width, height)) return;
    if (force) resizeWebGlCanvas(gl, canvas, width, height);
  };

  if ("ResizeObserver" in window) {
    observer = new window.ResizeObserver(() => resize());
    observer.observe(page);
  } else {
    window.addEventListener("resize", resize, { passive: true });
  }
  const sceneId = `paper-crumple-${paperSceneNumber += 1}`;
  const unregister = registerWebGlScene(sceneId, {
    mount() {},
    render() {
      if (isContextLost || paused || !page.isConnected || !program) return;
      resize();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(program.uniforms.resolution, canvas.width, canvas.height);
      gl.uniform2f(program.uniforms.pointer, pointer.x, pointer.y);
      gl.uniform1f(program.uniforms.progress, progress);
      gl.uniform1f(program.uniforms.time, elapsed);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    pause() { paused = true; },
    resume() { paused = false; },
    resize,
    destroy() {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
      disposeResources();
      canvas.remove();
    },
    onContextLost() { isContextLost = true; },
    onContextRestored() {
      try {
        disposeResources();
        initializeResources();
        isContextLost = false;
        resize(true);
      } catch (error) {
        console.warn("Paper WebGL effect could not be restored; using the CSS fold instead.", error);
      }
    },
  }, { canvas, priority: webGlScenePriority.interaction });

  return {
    render(nextProgress, nextPointer, nextElapsed) {
      progress = nextProgress;
      pointer = nextPointer;
      elapsed = nextElapsed;
      renderWebGlScene(sceneId, elapsed);
    },
    destroy: unregister,
  };
}
