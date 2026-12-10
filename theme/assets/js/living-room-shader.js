import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";

let roomShaderActivated = false;
let roomShaderActivating = false;
let roomShaderContext;
let roomShaderFrame;
let roomShaderStart = () => {};
let roomShaderStop = () => { cancelAnimationFrame(roomShaderFrame); roomShaderFrame = undefined; };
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
  const shader = (type, source) => {
    const item = gl.createShader(type);
    if (!item) throw new Error("WebGL could not allocate a room shader.");
    gl.shaderSource(item, source); gl.compileShader(item);
    if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(item) || "Unknown GLSL compilation error.";
      gl.deleteShader(item);
      throw new Error(message);
    }
    return item;
  };
  const program = gl.createProgram();
  if (!program) throw new Error("WebGL could not allocate the room shader program.");
  try {
    const vertexShader = shader(gl.VERTEX_SHADER, vertex);
    const fragmentShader = shader(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Unknown WebGL link error.");
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error("WebGL could not allocate the room geometry buffer.");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    if (position < 0) throw new Error("The room shader position attribute is missing.");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms = Object.fromEntries(
      ["resolution", "hour", "time", "pointer"].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    const roomPointer = { x: .5, y: .42 };
    const followPointer = (event) => {
      roomPointer.x += ((event.clientX / Math.max(1, innerWidth)) - roomPointer.x) * .06;
      roomPointer.y += ((event.clientY / Math.max(1, innerHeight)) - roomPointer.y) * .06;
    };
    const render = (now = performance.now()) => {
      if (document.documentElement.dataset.shadersActive !== "true") return;
      const scale = webglPixelRatio("ambient");
      const width = Math.max(1, Math.round(innerWidth * scale));
      const height = Math.max(1, Math.round(innerHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      const date = new Date();
      const hour = Number.isFinite(window.mybrainDebugHour)
        ? window.mybrainDebugHour
        : date.getHours() + date.getMinutes() / 60;
      gl.uniform2f(uniforms.resolution, width, height);
      gl.uniform1f(uniforms.hour, hour);
      gl.uniform1f(uniforms.time, now * .001);
      gl.uniform2f(uniforms.pointer, roomPointer.x, roomPointer.y);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
    const stopAnimation = () => {
      cancelAnimationFrame(roomShaderFrame);
      roomShaderFrame = undefined;
    };
    const animate = (now) => {
      render(now);
      if (!roomShaderReducedMotion && !document.hidden && document.documentElement.dataset.shadersActive === "true") {
        roomShaderFrame = requestAnimationFrame(animate);
      }
    };
    const startAnimation = () => {
      stopAnimation();
      render();
      if (!roomShaderReducedMotion && !document.hidden) roomShaderFrame = requestAnimationFrame(animate);
    };
    roomShaderStart = startAnimation;
    roomShaderStop = stopAnimation;
    roomShaderActivated = true;
    roomShaderActivating = false;
    document.documentElement.classList.add("ink-experience-ready");
    startAnimation();
    addEventListener("resize", render, { passive: true });
    addEventListener("pointermove", followPointer, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAnimation();
      } else if (document.documentElement.dataset.shadersActive === "true") {
        startAnimation();
      }
    });
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      stopAnimation();
      roomShaderActivated = false;
      document.documentElement.classList.remove("ink-experience-ready");
    });
  } catch (error) {
    roomShaderActivating = false;
    gl.deleteProgram(program);
    console.error("The room shader could not be activated.", error);
  }
}

function setLivingRoomShaderEnabled(enabled) {
  if (!enabled) {
    roomShaderStop();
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
  roomShaderStart();
}

window.addEventListener("mybrain:shaders-change", (event) => {
  setLivingRoomShaderEnabled(event.detail.active);
});
if (document.documentElement.dataset.shadersActive === "true") setLivingRoomShaderEnabled(true);
