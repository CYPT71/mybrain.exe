import { mountWebGlContext, loadGlsl, createWebGlProgram, createWebGlBuffer, bindWebGlPosition, resizeWebGlCanvas, destroyWebGlResources } from "@/engine/index.js";
import { webglPixelRatio } from "@/scene/webgl-budget.js";
import { registerWebGlScene, isWebGlSceneActive, renderWebGlScene, webGlContextLost, webGlContextRestored } from "@/scene/webgl-registry.js";

const id = "living-room";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const pointer = { x: .5, y: .42 };
let loading;
let registered = false;
let canvas = document.querySelector("#ink-grain");
let gl, program, buffer, uniforms, sources, frame;
// The walnut is drawn once into this texture (living-room-wood.frag.glsl), and again only when the size changes.
let woodProgram, woodTexture, woodFramebuffer, woodResolution, bakedSize = "";

function buildResources() {
  program = createWebGlProgram(gl, sources[0], sources[1]);
  woodProgram = createWebGlProgram(gl, sources[0], sources[2]);
  buffer = createWebGlBuffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  uniforms = Object.fromEntries(["resolution", "daylightLevel", "sunAngle", "woodTexture", "time", "pointer"].map((name) => [name, gl.getUniformLocation(program, name)]));
  woodResolution = gl.getUniformLocation(woodProgram, "resolution");
  woodTexture = gl.createTexture();
  woodFramebuffer = gl.createFramebuffer();
  bakedSize = "";
}
function bakeWood() {
  const size = `${canvas.width}x${canvas.height}`;
  if (size === bakedSize) return;
  gl.bindTexture(gl.TEXTURE_2D, woodTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, woodFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, woodTexture, 0);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(woodProgram);
  bindWebGlPosition(gl, woodProgram, buffer, "position");
  gl.uniform2f(woodResolution, canvas.width, canvas.height);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  bakedSize = size;
}
// Light of the room (scene/room-light.js); the same formula if that script has not run yet.
function roomLight() {
  if (window.mybrainRoomLight) return window.mybrainRoomLight;
  const date = new Date();
  const hour = Number.isFinite(window.mybrainDebugHour) ? window.mybrainDebugHour : date.getHours() + date.getMinutes() / 60;
  const daylight = Math.max(0, Math.min(1, (hour - 5.5) / 2.5)) * (1 - Math.max(0, Math.min(1, (hour - 17) / 3)));
  return { daylight, sun: (hour - 6) / 14 * 1.8 - .9 };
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
  bakeWood();
  const light = roomLight();
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(program);
  bindWebGlPosition(gl, program, buffer, "position");
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, woodTexture);
  gl.uniform1i(uniforms.woodTexture, 0);
  gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
  gl.uniform1f(uniforms.daylightLevel, light.daylight);
  gl.uniform1f(uniforms.sunAngle, light.sun);
  gl.uniform1f(uniforms.time, now * .001);
  gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function initializeRoom() {
  if (registered || loading || !canvas || document.documentElement.dataset.shadersActive === "false") return;
  loading = Promise.all([
    loadGlsl("../../glsl/room/living-room.vert.glsl", import.meta.url),
    loadGlsl("../../glsl/room/living-room.frag.glsl", import.meta.url),
    loadGlsl("../../glsl/room/living-room-wood.frag.glsl", import.meta.url),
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
        if (gl) {
          gl.deleteProgram(woodProgram);
          gl.deleteTexture(woodTexture);
          gl.deleteFramebuffer(woodFramebuffer);
        }
        destroyWebGlResources(gl, program, [buffer]);
        gl = program = buffer = woodProgram = woodTexture = woodFramebuffer = undefined;
        bakedSize = "";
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
// room-light.js runs after this module: follow its change event (several per update, one frame).
let lightFrame = 0;
window.addEventListener("roomlightchange", () => {
  lightFrame ||= requestAnimationFrame(() => { lightFrame = 0; renderWebGlScene(id); });
});
motion.addEventListener("change", resume);
initializeRoom();
