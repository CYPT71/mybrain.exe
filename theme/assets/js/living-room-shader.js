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
  pauseWebGlScene,
  registerWebGlScene,
  renderWebGlScene,
  resumeWebGlScene,
  webGlScenePriority,
} from "./webgl-registry.js";

const roomSceneId = "living-room";
const roomVertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
let roomShaderActivated = false;
let roomShaderActivating = false;
let roomShaderContext;
let roomShaderFrame;
let roomShaderQuality = 1;
let lastRoomShaderFrame;
const roomShaderReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

async function activateLivingRoomShader() {
  if (roomShaderActivated || roomShaderActivating) return;
  roomShaderActivating = true;
  const canvas = document.querySelector("#ink-grain");
  if (!canvas) { roomShaderActivating = false; return; }
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) {
    console.error("The room shader could not create a WebGL context.");
    roomShaderActivating = false;
    return;
  }
  roomShaderContext = gl;

  let vertex;
  let fragment;
  try {
    [vertex, fragment] = await Promise.all([
      loadGlsl("../glsl/living-room.vert.glsl", import.meta.url),
      loadGlsl("../glsl/living-room.frag.glsl", import.meta.url),
    ]);
  } catch (error) {
    roomShaderActivating = false;
    console.error("The room GLSL sources could not be loaded.", error);
    return;
  }

  let program;
  let buffer;
  let uniforms;
  let contextLost = false;
  const roomPointer = { x: .5, y: .42 };
  const disposeResources = () => {
    destroyWebGlResources(gl, { buffers: [buffer], program });
    buffer = undefined;
    program = undefined;
    uniforms = undefined;
  };
  const initializeResources = () => {
    program = createWebGlProgram(gl, vertex, fragment, "Living room");
    buffer = createStaticBuffer(gl, gl.ARRAY_BUFFER, roomVertices, "Living room");
    gl.useProgram(program);
    bindPositionAttribute(gl, program, buffer, "position");
    uniforms = Object.fromEntries(
      ["resolution", "hour", "time", "pointer"].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
  };
  const resize = () => {
    const scale = webglPixelRatio("ambient") * roomShaderQuality;
    resizeWebGlCanvas(gl, canvas, innerWidth * scale, innerHeight * scale);
  };
  const render = (now = performance.now()) => {
    if (contextLost || !program || document.documentElement.dataset.shadersActive !== "true") return;
    resize();
    const date = new Date();
    const hour = Number.isFinite(window.mybrainDebugHour)
      ? window.mybrainDebugHour
      : date.getHours() + date.getMinutes() / 60;
    gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
    gl.uniform1f(uniforms.hour, hour);
    gl.uniform1f(uniforms.time, now * .001);
    gl.uniform2f(uniforms.pointer, roomPointer.x, roomPointer.y);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // The desk is atmosphere, never a reason to lower the reading budget.
    if (roomShaderFrame && lastRoomShaderFrame && now - lastRoomShaderFrame > 24 && roomShaderQuality > .65) {
      roomShaderQuality = Math.max(.65, roomShaderQuality - .15);
      document.documentElement.dataset.webglDegraded = "true";
    }
    lastRoomShaderFrame = now;
  };
  const stopAnimation = () => {
    cancelAnimationFrame(roomShaderFrame);
    roomShaderFrame = undefined;
  };
  const animate = (now) => {
    renderWebGlScene(roomSceneId, now);
    if (!roomShaderReducedMotion && !document.hidden && document.documentElement.dataset.shadersActive === "true") {
      roomShaderFrame = requestAnimationFrame(animate);
    }
  };
  const startAnimation = () => {
    stopAnimation();
    render(performance.now());
    if (!roomShaderReducedMotion && !document.hidden) roomShaderFrame = requestAnimationFrame(animate);
  };
  const followPointer = (event) => {
    roomPointer.x += ((event.clientX / Math.max(1, innerWidth)) - roomPointer.x) * .06;
    roomPointer.y += ((event.clientY / Math.max(1, innerHeight)) - roomPointer.y) * .06;
  };

  try {
    initializeResources();
    roomShaderActivated = true;
    roomShaderActivating = false;
    document.documentElement.classList.add("ink-experience-ready");
    registerWebGlScene(roomSceneId, {
      mount() {},
      render,
      pause: stopAnimation,
      resume: startAnimation,
      resize,
      destroy() {
        stopAnimation();
        disposeResources();
        releaseWebGlContext(gl);
        roomShaderActivated = false;
      },
      onContextLost() {
        contextLost = true;
        stopAnimation();
        document.documentElement.classList.remove("ink-experience-ready");
      },
      onContextRestored() {
        try {
          disposeResources();
          initializeResources();
          contextLost = false;
          resize();
          document.documentElement.classList.add("ink-experience-ready");
        } catch (error) {
          console.error("The room shader could not be restored.", error);
        }
      },
    }, { canvas, priority: webGlScenePriority.ambient });
    addEventListener("resize", resize, { passive: true });
    addEventListener("pointermove", followPointer, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseWebGlScene(roomSceneId);
      else if (document.documentElement.dataset.shadersActive === "true") resumeWebGlScene(roomSceneId);
    });
  } catch (error) {
    disposeResources();
    releaseWebGlContext(gl);
    roomShaderActivating = false;
    console.error("The room shader could not be activated.", error);
  }
}

function setLivingRoomShaderEnabled(enabled) {
  if (!enabled) {
    pauseWebGlScene(roomSceneId);
    document.documentElement.classList.remove("ink-experience-ready");
    if (roomShaderContext) {
      roomShaderContext.clearColor(0, 0, 0, 0);
      roomShaderContext.clear(roomShaderContext.COLOR_BUFFER_BIT);
    }
    return;
  }

  if (!roomShaderActivated) {
    activateLivingRoomShader();
    return;
  }

  document.documentElement.classList.add("ink-experience-ready");
  resumeWebGlScene(roomSceneId);
}

window.addEventListener("mybrain:shaders-change", (event) => {
  setLivingRoomShaderEnabled(event.detail.active);
});
if (document.documentElement.dataset.shadersActive === "true") setLivingRoomShaderEnabled(true);
