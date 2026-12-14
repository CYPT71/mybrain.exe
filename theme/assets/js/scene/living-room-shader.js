import { mountWebGlContext } from "../engine/webgl/webgl-contexts.js";
import { loadGlsl } from "../engine/resources/glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";
import { registerWebGlScene, isWebGlSceneActive, renderWebGlScene, webGlContextLost, webGlContextRestored } from "./webgl-registry.js";
import { createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "../engine/webgl/webgl-utils.js";

const id = "living-room";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const pointer = { x: .5, y: .42 };
let loading;
let registered = false;
let canvas = document.querySelector("#ink-grain");
let gl, program, buffer, uniforms, sources, frame;

function buildResources() {
  program = createWebGlProgram(gl, sources[0], sources[1]);
  buffer = createWebGlBuffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  bindWebGlPosition(gl, program, buffer, "position");
  uniforms = Object.fromEntries(["resolution", "hour", "time", "pointer"].map((name) => [name, gl.getUniformLocation(program, name)]));
}
function onLost(event) { webGlContextLost(id, event); }
function onRestored() { webGlContextRestored(id); }
function pause() {
  cancelAnimationFrame(frame);
  frame = undefined;
}
function animate(now) {
  frame = undefined;
  renderWebGlScene(id, now);
  if (!motion.matches && isWebGlSceneActive(id)) frame = requestAnimationFrame(animate);
}
function resume() {
  pause();
  if (!isWebGlSceneActive(id)) return;
  document.documentElement.classList.add("ink-experience-ready");
  renderWebGlScene(id);
  if (!motion.matches) frame = requestAnimationFrame(animate);
}
function render(now = performance.now()) {
  resizeWebGlCanvas(gl, canvas, innerWidth, innerHeight, webglPixelRatio("ambient"));
  const date = new Date();
  const hour = Number.isFinite(window.mybrainDebugHour) ? window.mybrainDebugHour : date.getHours() + date.getMinutes() / 60;
  gl.useProgram(program);
  gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
  gl.uniform1f(uniforms.hour, hour);
  gl.uniform1f(uniforms.time, now * .001);
  gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function initializeRoom() {
  if (registered || loading || !canvas || document.documentElement.dataset.shadersActive === "false") return;
  loading = Promise.all([
    loadGlsl("../../glsl/room/living-room.vert.glsl", import.meta.url),
    loadGlsl("../../glsl/room/living-room.frag.glsl", import.meta.url),
  ]).then((loaded) => {
    sources = loaded;
    registered = true;
    registerWebGlScene(id, {
      mount(signal) {
        return mountWebGlContext("webgl", signal, context => {
          document.querySelector("#ink-grain")?.remove();
          canvas = context.canvas;
          gl = context.gl;
          canvas.id = "ink-grain";
          document.body.prepend(canvas);
          buildResources();
          canvas.addEventListener("webglcontextlost", onLost);
          canvas.addEventListener("webglcontextrestored", onRestored);
        });
      },
      render, pause, resume,
      resize() { if (isWebGlSceneActive(id)) renderWebGlScene(id); },
      unmount() {
        pause();
        document.documentElement.classList.remove("ink-experience-ready");
        canvas?.removeEventListener("webglcontextlost", onLost);
        canvas?.removeEventListener("webglcontextrestored", onRestored);
        destroyWebGlResources(gl, program, [buffer]);
        gl = program = buffer = undefined;
      },
      onContextLost() { document.documentElement.classList.remove("ink-experience-ready"); },
      onContextRestored: buildResources,
      onError(error) { console.warn("Room shader unavailable; keeping the CSS desk.", error); },
    }, { priority: 10 });
  }).catch((error) => console.warn("Room shader sources unavailable; keeping the CSS desk.", error)).finally(() => { loading = undefined; });
}
window.addEventListener("mybrain:shaders-change", (event) => { if (event.detail.active) initializeRoom(); });
window.addEventListener("resize", () => renderWebGlScene(id), { passive: true });
window.addEventListener("pointermove", (event) => {
  pointer.x += (event.clientX / Math.max(1, innerWidth) - pointer.x) * .06;
  pointer.y += (event.clientY / Math.max(1, innerHeight) - pointer.y) * .06;
  if (motion.matches) renderWebGlScene(id);
}, { passive: true });
window.addEventListener("mybrain:room-hour", () => renderWebGlScene(id));
motion.addEventListener("change", resume);
initializeRoom();
