import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";

const [vertex, fragment] = await Promise.all([
  loadGlsl("../glsl/external-link.vert.glsl", import.meta.url),
  loadGlsl("../glsl/external-link.frag.glsl", import.meta.url),
]);

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function external(anchor) {
  try {
    const url = new URL(anchor.href, location.href);
    return /^https?:$/.test(url.protocol) && url.origin !== location.origin;
  } catch {
    return false;
  }
}

function decorate(anchor) {
  if (!external(anchor) || anchor.dataset.externalShader) return;
  anchor.dataset.externalShader = "true";
  anchor.classList.add("external-link");
  anchor.rel = `${anchor.rel} noopener noreferrer`.trim();

  const canvas = document.createElement("canvas");
  canvas.className = "external-link-canvas";
  canvas.setAttribute("aria-hidden", "true");
  anchor.append(canvas);

  let gl;
  let program;
  let frame;

  function paint(now = 0) {
    if (!gl || document.documentElement.dataset.shadersActive !== "true") return;
    const bounds = anchor.getBoundingClientRect();
    const scale = webglPixelRatio("link");
    const width = Math.max(1, Math.round(bounds.width * scale));
    const height = Math.max(1, Math.round(bounds.height * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform2f(gl.getUniformLocation(program, "resolution"), width, height);
    gl.uniform1f(gl.getUniformLocation(program, "time"), now * .001);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!reducedMotion && anchor.matches(":hover")) frame = requestAnimationFrame(paint);
  }

  function start() {
    if (document.documentElement.dataset.shadersActive !== "true") return;
    if (!gl) {
      gl = canvas.getContext("webgl", { alpha: true, antialias: false });
      if (!gl) return;
      const shader = (type, source) => {
        const value = gl.createShader(type);
        gl.shaderSource(value, source);
        gl.compileShader(value);
        return value;
      };
      program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    }
    cancelAnimationFrame(frame);
    paint(performance.now());
  }

  anchor.addEventListener("pointerenter", start);
  anchor.addEventListener("focus", start);
  anchor.addEventListener("mybrain:external-shader-enable", start);
  anchor.addEventListener("pointerleave", () => {
    cancelAnimationFrame(frame);
    paint(0);
  });
}

function decorateExternalLinks() {
  document.querySelectorAll("a[href]").forEach(decorate);
}

window.addEventListener("mybrain:shaders-change", (event) => {
  if (!event.detail.active) return;
  document.querySelectorAll(".external-link:hover, .external-link:focus").forEach((anchor) => {
    anchor.dispatchEvent(new Event("mybrain:external-shader-enable"));
  });
});

decorateExternalLinks();
document.addEventListener("site:navigation", decorateExternalLinks);
