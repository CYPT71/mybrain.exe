const canvas = document.querySelector("#ink-grain");
const gl = canvas?.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });

if (gl) {
  const vertex = `
    attribute vec2 position;
    void main() {
      gl_Position = vec4(position, 0.0, 1.0);
    }`;
  const fragment = `
    precision mediump float;
    uniform vec2 resolution;
    uniform float hour;

    float hash(vec2 point) {
      return fract(sin(dot(point, vec2(41.17, 289.31))) * 43758.54);
    }

    float noise(vec2 point) {
      vec2 cell = floor(point);
      vec2 blend = fract(point);
      blend = blend * blend * (3.0 - 2.0 * blend);
      float lower = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x);
      float upper = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), blend.x);
      return mix(lower, upper, blend.y);
    }

    float fbm(vec2 point) {
      float value = 0.0;
      float amplitude = 0.5;
      for (int octave = 0; octave < 4; octave++) {
        value += amplitude * noise(point);
        point = point * 2.03 + vec2(17.1, 9.2);
        amplitude *= 0.5;
      }
      return value;
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy * 2.0 - resolution) / resolution.y;
      float daylight = smoothstep(5.5, 8.0, hour) * (1.0 - smoothstep(17.0, 20.0, hour));

      float boardCoordinate = (uv.x + resolution.x / resolution.y) / 1.4;
      float boardIndex = floor(boardCoordinate);
      float boardPhase = fract(boardCoordinate);
      float seamDistance = min(boardPhase, 1.0 - boardPhase);
      float seam = 1.0 - smoothstep(0.0, 0.012, seamDistance);
      float boardTint = (hash(vec2(boardIndex, 4.0)) - 0.5) * 0.035;

      float broadVariation = fbm(vec2(boardIndex * 3.1 + boardPhase * 1.6, uv.y * 1.4));
      float warp = (broadVariation - 0.5) * 0.19 + sin(boardCoordinate * 1.6) * 0.024;
      float grainPosition = uv.y + warp;
      float grainWarp = fbm(vec2(boardIndex * 2.7 + boardPhase * 1.2, uv.y * 2.1)) - 0.5;
      float broadGrain = sin(grainPosition * 33.0 + grainWarp * 7.0);
      float fineGrain = sin(grainPosition * 142.0 + (fbm(vec2(uv.x * 2.5, uv.y * 5.0)) - 0.5) * 10.0);
      float pores = fbm(vec2((uv.x + resolution.x / resolution.y) * 38.0, grainPosition * 12.0));
      float tone = clamp(
        0.5 + (broadVariation - 0.5) * 0.24 + broadGrain * 0.065 +
        fineGrain * 0.022 + (pores - 0.5) * 0.055 + boardTint - seam * 0.16,
        0.18,
        0.82
      );
      vec3 wood = mix(vec3(0.09, 0.03, 0.012), vec3(0.36, 0.14, 0.052), tone);

      float angle = (hour - 6.0) / 14.0 * 1.8 - 0.9;
      vec2 lamp = mix(vec2(-0.8, 0.7), vec2(sin(angle) * 1.4, 1.0), daylight);
      vec2 reflectionVector = (uv - lamp) * vec2(0.62, 1.2);
      float softReflection = exp(-dot(reflectionVector, reflectionVector) * 2.0) * 0.22;
      float varnishRibbon = pow(max(0.0, 1.0 - abs(uv.x * 0.19 + uv.y * 0.88 - 0.32)), 24.0) * 0.045;
      vec3 warmLight = mix(vec3(1.0, 0.57, 0.32), vec3(1.0, 0.86, 0.68), daylight);
      vec3 colour = wood * (0.91 + daylight * 0.07) + warmLight * (softReflection + varnishRibbon);
      float vignette = 0.82 + 0.18 * (1.0 - smoothstep(0.15, 2.0, length(uv * vec2(0.65, 1.0))));
      gl_FragColor = vec4(colour, vignette * 0.62);
    }`;
  const shader = (type, source) => {
    const item = gl.createShader(type);
    gl.shaderSource(item, source); gl.compileShader(item);
    return item;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms = Object.fromEntries(
      ["resolution", "hour"].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    const render = () => {
      const scale = Math.min(devicePixelRatio || 1, 1.25);
      const width = Math.max(1, Math.round(innerWidth * scale));
      const height = Math.max(1, Math.round(innerHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      const date = new Date();
      const hour = date.getHours() + date.getMinutes() / 60;
      gl.uniform2f(uniforms.resolution, width, height);
      gl.uniform1f(uniforms.hour, hour);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
    document.documentElement.classList.add("ink-experience-ready");
    render();
    addEventListener("resize", render, { passive: true });
  }
}
