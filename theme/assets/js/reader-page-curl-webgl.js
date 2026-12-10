import { loadGlsl } from "./glsl-loader.js";
import { webglPixelRatio } from "./webgl-budget.js";

const [vertexSource, fragmentSource] = await Promise.all([
  loadGlsl("../glsl/reader-page-curl.vert.glsl", import.meta.url),
  loadGlsl("../glsl/reader-page-curl.frag.glsl", import.meta.url),
]);

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("WebGL shader allocation failed.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "WebGL shader compilation failed.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createMesh(columns = 44, rows = 24) {
  const vertices = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      vertices.push(column / columns, row / rows);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const first = row * (columns + 1) + column;
      indices.push(first, first + 1, first + columns + 1, first + 1, first + columns + 2, first + columns + 1);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export function createPageCurlRenderer(leaf, turnsForward) {
  const canvas = document.createElement("canvas");
  canvas.className = "reader-page-curl-webgl";
  canvas.setAttribute("aria-hidden", "true");
  leaf.prepend(canvas);

  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) {
    canvas.remove();
    return null;
  }

  let program;
  let vertexBuffer;
  let indexBuffer;
  let observer;
  let contextLost = false;
  try {
    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    if (!program) throw new Error("WebGL program allocation failed.");
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "WebGL program linking failed.");

    const mesh = createMesh();
    vertexBuffer = gl.createBuffer();
    indexBuffer = gl.createBuffer();
    if (!vertexBuffer || !indexBuffer) throw new Error("WebGL mesh allocation failed.");
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.useProgram(program);
    const position = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    program.uniforms = {
      progress: gl.getUniformLocation(program, "uProgress"),
      direction: gl.getUniformLocation(program, "uDirection"),
      time: gl.getUniformLocation(program, "uTime"),
    };
    program.indexCount = mesh.indices.length;
  } catch (error) {
    console.warn("The WebGL page curl is unavailable; using the book fallback.", error);
    gl.deleteBuffer(vertexBuffer);
    gl.deleteBuffer(indexBuffer);
    gl.deleteProgram(program);
    canvas.remove();
    return null;
  }

  const resize = () => {
    const ratio = webglPixelRatio("reader");
    const width = Math.max(1, Math.round(leaf.clientWidth * ratio));
    const height = Math.max(1, Math.round(leaf.clientHeight * ratio));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  };
  if ("ResizeObserver" in window) {
    observer = new ResizeObserver(resize);
    observer.observe(leaf);
  } else window.addEventListener("resize", resize, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); contextLost = true; });
  resize();

  return {
    render(progress, elapsed) {
      if (contextLost || !leaf.isConnected) return;
      resize();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform1f(program.uniforms.progress, progress);
      gl.uniform1f(program.uniforms.direction, turnsForward ? 1 : -1);
      gl.uniform1f(program.uniforms.time, elapsed);
      gl.drawElements(gl.TRIANGLES, program.indexCount, gl.UNSIGNED_SHORT, 0);
    },
    destroy() {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteProgram(program);
      canvas.remove();
    },
  };
}
