const vertexUrl = new URL("./paper-crumple.vert.glsl", import.meta.url);
const fragmentUrl = new URL("./paper-crumple.frag.glsl", import.meta.url);
const vertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

async function loadShader(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load paper shader: ${url.pathname}`);
  return response.text();
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("WebGL could not allocate a paper shader.");

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Unknown GLSL compilation error.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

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
  let observer;
  let isContextLost = false;
  try {
    const [vertexSource, fragmentSource] = await Promise.all([
      loadShader(vertexUrl),
      loadShader(fragmentUrl),
    ]);
    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    if (!program) throw new Error("WebGL could not allocate a paper program.");
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Unknown WebGL link error.");
    }
  } catch (error) {
    if (program) gl.deleteProgram(program);
    canvas.remove();
    console.error("Paper WebGL effect unavailable; using the CSS fold instead.", error);
    return null;
  }

  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    canvas.remove();
    console.error("WebGL could not allocate the paper geometry buffer.");
    return null;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = {
    resolution: gl.getUniformLocation(program, "uResolution"),
    pointer: gl.getUniformLocation(program, "uPointer"),
    progress: gl.getUniformLocation(program, "uProgress"),
    time: gl.getUniformLocation(program, "uTime"),
  };
  const resize = () => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.4);
    const areaScale = Math.sqrt(1000000 / Math.max(1, page.clientWidth * page.clientHeight));
    const scale = Math.min(pixelRatio, areaScale);
    const width = Math.max(1, Math.round(page.clientWidth * scale));
    const height = Math.max(1, Math.round(page.clientHeight * scale));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  };

  if ("ResizeObserver" in window) {
    observer = new window.ResizeObserver(resize);
    observer.observe(page);
  } else {
    window.addEventListener("resize", resize, { passive: true });
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    isContextLost = true;
  });
  resize();

  return {
    render(progress, pointer, elapsed) {
      if (isContextLost || !page.isConnected) return;
      resize();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
      gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
      gl.uniform1f(uniforms.progress, progress);
      gl.uniform1f(uniforms.time, elapsed);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    destroy() {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      canvas.remove();
    },
  };
}
