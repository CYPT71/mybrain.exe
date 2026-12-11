import { releaseWebGlContext } from "./webgl-contexts.js";

export function createWebGlProgram(gl, vertexSource, fragmentSource) {
  const shaders = [];
  let program;
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("WebGL shader allocation failed.");
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || "GLSL compilation failed.");
    }
    program = gl.createProgram();
    if (!program) throw new Error("WebGL program allocation failed.");
    shaders.forEach((shader) => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "WebGL program linking failed.");
    return program;
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    shaders.forEach((shader) => gl.deleteShader(shader));
  }
}

export function createWebGlBuffer(gl, data, target = gl.ARRAY_BUFFER) {
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error("WebGL buffer allocation failed.");
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buffer;
}

export function bindWebGlPosition(gl, program, buffer, name = "aPosition", size = 2) {
  const position = gl.getAttribLocation(program, name);
  if (position < 0) throw new Error(`Missing WebGL attribute: ${name}`);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, size, gl.FLOAT, false, 0, 0);
}

export function resizeWebGlCanvas(gl, canvas, width, height, ratio) {
  const nextWidth = Math.max(1, Math.round(width * ratio));
  const nextHeight = Math.max(1, Math.round(height * ratio));
  if (canvas.width === nextWidth && canvas.height === nextHeight) return false;
  canvas.width = nextWidth;
  canvas.height = nextHeight;
  gl.viewport(0, 0, nextWidth, nextHeight);
  return true;
}

export function destroyWebGlResources(gl, program, buffers = [], { loseContext = true } = {}) {
  if (!gl) return;
  buffers.forEach((buffer) => { if (buffer) gl.deleteBuffer(buffer); });
  if (program) gl.deleteProgram(program);
  if (loseContext) releaseWebGlContext(gl);
}
