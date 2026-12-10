/**
 * Domain: WebGL infrastructure.
 * Provides the small, failure-safe primitives shared by custom WebGL scenes.
 */
export function createWebGlProgram(gl, vertexSource, fragmentSource, label = "WebGL") {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`${label} could not allocate a shader.`);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader) || `${label} shader compilation failed.`;
    gl.deleteShader(shader);
    throw new Error(message);
  };

  let vertexShader;
  let fragmentShader;
  let program;
  try {
    vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
    fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    if (!program) throw new Error(`${label} could not allocate a program.`);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    throw new Error(gl.getProgramInfoLog(program) || `${label} program linking failed.`);
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
  }
}

export function createStaticBuffer(gl, target, data, label = "WebGL") {
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error(`${label} could not allocate a buffer.`);
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buffer;
}

export function bindPositionAttribute(gl, program, buffer, attribute = "aPosition", size = 2) {
  const position = gl.getAttribLocation(program, attribute);
  if (position < 0) throw new Error(`WebGL position attribute ${attribute} is missing.`);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, size, gl.FLOAT, false, 0, 0);
}

// Returns whether the drawing buffer changed so callers can skip redundant
// viewport work while still keeping CSS-sized and full-window canvases alike.
export function resizeWebGlCanvas(gl, canvas, width, height) {
  const nextWidth = Math.max(1, Math.round(width));
  const nextHeight = Math.max(1, Math.round(height));
  if (canvas.width === nextWidth && canvas.height === nextHeight) return false;
  canvas.width = nextWidth;
  canvas.height = nextHeight;
  gl.viewport(0, 0, nextWidth, nextHeight);
  return true;
}

export function destroyWebGlResources(gl, { buffers = [], program } = {}) {
  buffers.filter(Boolean).forEach((buffer) => gl.deleteBuffer(buffer));
  if (program) gl.deleteProgram(program);
}

// Browsers are allowed to postpone reclamation after a canvas is removed.
// Explicitly releasing short-lived interaction contexts avoids exhausting the
// per-page WebGL context limit during rapid reader navigation.
export function releaseWebGlContext(gl) {
  gl.getExtension("WEBGL_lose_context")?.loseContext();
}
