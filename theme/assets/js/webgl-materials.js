import { loadGlsl } from "./glsl-loader.js";
import { webglBudget, webglPixelRatio } from "./webgl-budget.js";

const [vertexSource, fragmentSource, ballVertexSource, ballFragmentSource, discardFragmentSource] = await Promise.all([
  loadGlsl("../glsl/material-surface.vert.glsl", import.meta.url),
  loadGlsl("../glsl/material-surface.frag.glsl", import.meta.url),
  loadGlsl("../glsl/paper-ball.vert.glsl", import.meta.url),
  loadGlsl("../glsl/paper-ball.frag.glsl", import.meta.url),
  loadGlsl("../glsl/discard-scene.frag.glsl", import.meta.url),
]);

const materialSurfaces = new Map();
let materialFrame;
let shadersEnabled = document.documentElement.dataset.shadersActive !== "false";
let roomDaylight = Number(getComputedStyle(document.documentElement).getPropertyValue("--room-daylight")) || 0;
let materialStage;
const stageLight = { x: .54, y: .28 };
const stageLightTarget = { ...stageLight };
const quadVertices = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);

function renderMaterials(now) {
  materialFrame = undefined;
  if (!shadersEnabled || document.hidden || !materialStage) return;
  if (materialStage.render(now)) scheduleMaterialFrame();
}

function scheduleMaterialFrame() {
  if (!materialFrame && shadersEnabled && !document.hidden) {
    materialFrame = requestAnimationFrame(renderMaterials);
  }
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Shader allocation failed.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || "Shader compilation failed.");
  return shader;
}

function programFor(gl, vertex, fragment) {
  const program = gl.createProgram();
  if (!program) throw new Error("Program allocation failed.");
  const vertexShader = compile(gl, gl.VERTEX_SHADER, vertex);
  const fragmentShader = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "Program link failed.");
  return program;
}

function gridMesh(columns = 16, rows = 10) {
  const vertices = [];
  const indices = [];
  for (let y = 0; y <= rows; y += 1) for (let x = 0; x <= columns; x += 1) vertices.push(x / columns, y / rows);
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
    const start = y * (columns + 1) + x;
    indices.push(start, start + 1, start + columns + 1, start + 1, start + columns + 2, start + columns + 1);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

function createQuadBuffer(gl) {
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error("WebGL buffer allocation failed.");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, quadVertices, gl.STATIC_DRAW);
  return buffer;
}

function bindPosition(gl, program, buffer) {
  const position = gl.getAttribLocation(program, "aPosition");
  if (position < 0) throw new Error("WebGL position attribute is missing.");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
}

function toneFor(element) {
  const color = getComputedStyle(element).getPropertyValue("--book-cover").trim() || getComputedStyle(element).getPropertyValue("--note-paper").trim();
  const probe = document.createElement("span");
  probe.style.color = color || "#9d6a42";
  probe.hidden = true;
  element.append(probe);
  const parsed = getComputedStyle(probe).color.match(/\d+/g)?.map(Number) || [157, 106, 66];
  probe.remove();
  return parsed.slice(0, 3).map((channel) => channel / 255);
}

function createMaterialStage() {
  if (materialStage || !document.body) return materialStage;
  const canvas = document.createElement("canvas");
  canvas.className = "webgl-material-stage";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) { canvas.remove(); return null; }
  let program;
  let vertexBuffer;
  let indexBuffer;
  try {
    program = programFor(gl, vertexSource, fragmentSource);
    // A denser mesh keeps the material's shallow contour continuous without
    // spending the fragment budget of a full-resolution post-process.
    const mesh = gridMesh(28, 18);
    vertexBuffer = gl.createBuffer();
    indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.useProgram(program);
    bindPosition(gl, program, vertexBuffer);
    program.uniforms = { hover: gl.getUniformLocation(program, "uHover"), time: gl.getUniformLocation(program, "uTime"), tone: gl.getUniformLocation(program, "uTone"), daylight: gl.getUniformLocation(program, "uDaylight"), light: gl.getUniformLocation(program, "uLight") };
    program.count = mesh.indices.length;
  } catch (error) {
    console.warn("WebGL material unavailable.", error);
    canvas.remove();
    return null;
  }

  const resize = () => {
    const ratio = webglPixelRatio("material");
    const width = Math.max(1, Math.round(innerWidth * ratio));
    const height = Math.max(1, Math.round(innerHeight * ratio));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height);
  };

  materialStage = {
    render(now) {
      resize();
      stageLight.x += (stageLightTarget.x - stageLight.x) * .12;
      stageLight.y += (stageLightTarget.y - stageLight.y) * .12;
      let needsAnotherFrame = Math.abs(stageLightTarget.x - stageLight.x) > webglBudget.materialSettleThreshold
        || Math.abs(stageLightTarget.y - stageLight.y) > webglBudget.materialSettleThreshold;
      const ratio = canvas.width / Math.max(1, innerWidth);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      gl.useProgram(program);
      materialSurfaces.forEach((surface, element) => {
        if (!element.isConnected) { materialSurfaces.delete(element); return; }
        const bounds = element.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= innerHeight || bounds.right <= 0 || bounds.left >= innerWidth) return;
        surface.hover += (surface.targetHover - surface.hover) * .11;
        needsAnotherFrame ||= Math.abs(surface.targetHover - surface.hover) > webglBudget.materialSettleThreshold;
        const x = Math.round(Math.max(0, bounds.left) * ratio);
        const y = Math.round(Math.max(0, innerHeight - bounds.bottom) * ratio);
        const width = Math.max(1, Math.round(Math.min(innerWidth, bounds.right) * ratio) - x);
        const height = Math.max(1, Math.round(Math.min(innerHeight, bounds.bottom) * ratio) - y);
        gl.viewport(x, y, width, height); gl.scissor(x, y, width, height);
        gl.uniform1f(program.uniforms.hover, surface.hover); gl.uniform1f(program.uniforms.time, now);
        gl.uniform3fv(program.uniforms.tone, surface.tone); gl.uniform1f(program.uniforms.daylight, roomDaylight); gl.uniform2f(program.uniforms.light, stageLight.x, stageLight.y);
        gl.drawElements(gl.TRIANGLES, program.count, gl.UNSIGNED_SHORT, 0);
      });
      gl.disable(gl.SCISSOR_TEST);
      return needsAnotherFrame;
    },
  };
  return materialStage;
}

function attachMaterial(element) {
  if (materialSurfaces.has(element)) return;
  if (!createMaterialStage()) return;
  element.classList.add("webgl-material-host");
  const surface = { hover: 0, targetHover: 0, tone: toneFor(element) };
  materialSurfaces.set(element, surface);
  element.addEventListener("pointerenter", () => { surface.targetHover = 1; scheduleMaterialFrame(); }, { passive: true });
  element.addEventListener("pointerleave", () => { surface.targetHover = 0; scheduleMaterialFrame(); }, { passive: true });
  scheduleMaterialFrame();
}

export function createCrumpledBallRenderer(root, duration = 1700) {
  const canvas = document.createElement("canvas");
  canvas.className = "paper-ball-webgl";
  canvas.setAttribute("aria-hidden", "true");
  root.append(canvas);
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) { canvas.remove(); return null; }
  let program;
  let buffer;
  try {
    program = programFor(gl, ballVertexSource, ballFragmentSource);
    buffer = createQuadBuffer(gl);
    gl.useProgram(program);
    bindPosition(gl, program, buffer);
    program.time = gl.getUniformLocation(program, "uTime");
  } catch (error) { canvas.remove(); return null; }
  const resize = () => {
    const ratio = webglPixelRatio("interaction");
    const side = Math.max(1, Math.round(root.clientWidth * ratio));
    if (canvas.width === side) return;
    canvas.width = side; canvas.height = side; gl.viewport(0, 0, side, side);
  };
  const started = performance.now();
  const render = (now) => {
    if (!root.isConnected || now - started > duration + 120) return;
    resize(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(program);
    gl.uniform1f(program.time, now - started); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);
  return { destroy: () => { gl.deleteBuffer(buffer); gl.deleteProgram(program); canvas.remove(); } };
}

export function createDiscardSceneRenderer(scene, track, trashPoint, duration = 1740) {
  const canvas = document.createElement("canvas");
  canvas.className = "paper-discard-webgl";
  canvas.setAttribute("aria-hidden", "true");
  scene.prepend(canvas);
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) { canvas.remove(); return null; }
  let program;
  let buffer;
  try {
    program = programFor(gl, ballVertexSource, discardFragmentSource);
    buffer = createQuadBuffer(gl);
    gl.useProgram(program);
    bindPosition(gl, program, buffer);
    program.uniforms = ["uResolution", "uBall", "uTrash"].map((name) => gl.getUniformLocation(program, name));
  } catch (error) { canvas.remove(); return null; }
  scene.classList.add("has-webgl-trash");
  const start = performance.now();
  const sample = (progress) => {
    const scaled = progress * (track.length - 1);
    const first = Math.floor(scaled);
    const second = Math.min(track.length - 1, first + 1);
    const mix = scaled - first;
    return {
      x: track[first].x + (track[second].x - track[first].x) * mix,
      y: track[first].y + (track[second].y - track[first].y) * mix,
    };
  };
  const render = (now) => {
    if (!scene.isConnected || now - start > duration + 80) return;
    const ratio = webglPixelRatio("ambient");
    const width = Math.max(1, Math.round(innerWidth * ratio));
    const height = Math.max(1, Math.round(innerHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
    const point = sample(Math.min(1, (now - start) / duration));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(program);
    gl.uniform2f(program.uniforms[0], width, height); gl.uniform2f(program.uniforms[1], point.x / innerWidth, point.y / innerHeight);
    gl.uniform2f(program.uniforms[2], trashPoint.x / innerWidth, trashPoint.y / innerHeight);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);
  return { destroy: () => { gl.deleteBuffer(buffer); gl.deleteProgram(program); canvas.remove(); } };
}

function initializeMaterials() {
  if (document.documentElement.dataset.shadersActive === "false") return;
  // This canvas is composited above the document.  It is deliberately limited
  // to decorative shells: applying a colour-treatment over reading paper
  // muddies syntax highlighting, Mermaid and editorial type.
  const surfaces = document.querySelectorAll(".post-card, .presentation-book-cover, .site-header, .site-footer");
  [...surfaces].forEach(attachMaterial);
}

document.addEventListener("DOMContentLoaded", initializeMaterials);
document.addEventListener("site:navigation", initializeMaterials);
window.addEventListener("mybrain:shaders-change", (event) => {
  shadersEnabled = event.detail?.active !== false;
  if (shadersEnabled) {
    initializeMaterials();
    scheduleMaterialFrame();
  } else {
    cancelAnimationFrame(materialFrame);
    materialFrame = undefined;
  }
});
window.addEventListener("roomlightchange", (event) => {
  roomDaylight = Number(event.detail?.daylight) || 0;
  scheduleMaterialFrame();
});
window.addEventListener("pointermove", (event) => {
  stageLightTarget.x = event.clientX / Math.max(1, innerWidth);
  stageLightTarget.y = event.clientY / Math.max(1, innerHeight);
  scheduleMaterialFrame();
}, { passive: true });
window.addEventListener("scroll", scheduleMaterialFrame, { passive: true });
window.addEventListener("resize", scheduleMaterialFrame, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) scheduleMaterialFrame();
});
