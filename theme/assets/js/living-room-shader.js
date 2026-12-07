let roomShaderActivated = false;
let roomShaderContext;
let roomShaderRender;
let roomShaderFrame;
const roomShaderReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function activateLivingRoomShader() {
  if (roomShaderActivated) return;
  const canvas = document.querySelector("#ink-grain");
  if (!canvas) return;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) {
    console.error("The room shader could not create a WebGL context.");
    return;
  }
  roomShaderContext = gl;

  const vertex = `
    attribute vec2 position;
    void main() {
      gl_Position = vec4(position, 0.0, 1.0);
    }`;
  const fragment = `
    precision mediump float;
    uniform vec2 resolution;
    uniform float hour;
    uniform float time;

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

    float roundedBox(vec2 point, vec2 halfSize, float radius) {
      vec2 distance = abs(point) - halfSize + radius;
      return length(max(distance, 0.0)) + min(max(distance.x, distance.y), 0.0) - radius;
    }

    float softBox(vec2 point, vec2 halfSize, float radius, float blur) {
      return 1.0 - smoothstep(-blur, blur, roundedBox(point, halfSize, radius));
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy * 2.0 - resolution) / resolution.y;
      float aspect = resolution.x / resolution.y;
      float daylight = smoothstep(5.5, 8.0, hour) * (1.0 - smoothstep(17.0, 20.0, hour));
      float night = 1.0 - daylight;

      float boardCoordinate = (uv.x + aspect) / 1.4;
      float boardIndex = floor(boardCoordinate);
      float boardPhase = fract(boardCoordinate);
      float seamDistance = min(boardPhase, 1.0 - boardPhase);
      float seam = 1.0 - smoothstep(0.0, 0.012, seamDistance);
      float boardTint = (hash(vec2(boardIndex, 4.0)) - 0.5) * 0.045;
      float broadVariation = fbm(vec2(boardIndex * 2.1 + boardPhase * 2.4, uv.y * 1.15));
      float warp = (broadVariation - 0.5) * 0.14 + sin(boardCoordinate * 1.6) * 0.016;
      float grainPosition = uv.y + warp;
      float grainWarp = fbm(vec2(boardIndex * 2.7 + boardPhase * 1.8, uv.y * 1.7)) - 0.5;
      float cathedral = sin((grainPosition + sin(boardPhase * 3.14159) * 0.12) * 22.0 + grainWarp * 6.0);
      float broadGrain = sin(grainPosition * 48.0 + grainWarp * 10.0);
      float fineGrain = sin(grainPosition * 188.0 + (fbm(vec2(boardPhase * 7.0, uv.y * 4.5)) - 0.5) * 14.0);
      float pores = fbm(vec2(boardCoordinate * 34.0, grainPosition * 15.0));
      float poreSpecks = step(0.91, hash(floor(vec2(boardCoordinate * 92.0, grainPosition * 31.0))));
      float knotX = 0.18 + hash(vec2(boardIndex, 19.0)) * 0.64;
      float knotY = (hash(vec2(boardIndex, 23.0)) - 0.5) * 1.2;
      vec2 knotPoint = vec2((boardPhase - knotX) * 2.3, (uv.y - knotY) * 0.72);
      float knotRadius = length(knotPoint);
      float knotPresence = smoothstep(0.76, 0.94, hash(vec2(boardIndex, 29.0)));
      float knotRings = sin(knotRadius * 118.0 + grainWarp * 3.0) * exp(-knotRadius * 12.0) * knotPresence;
      float tone = clamp(
        0.5 + (broadVariation - 0.5) * 0.38 + cathedral * 0.14 + broadGrain * 0.14 +
        fineGrain * 0.055 + (pores - 0.5) * 0.12 + boardTint - seam * 0.22 -
        poreSpecks * 0.065 + knotRings * 0.08 - exp(-knotRadius * 18.0) * knotPresence * 0.13,
        0.14,
        0.86
      );
      vec3 wood = mix(vec3(0.065, 0.018, 0.007), vec3(0.43, 0.19, 0.068), tone);
      float scratchField = fbm(vec2(boardCoordinate * 148.0, grainPosition * 2.8));
      float hairlineScratch = smoothstep(0.79, 0.85, scratchField) * (1.0 - smoothstep(0.85, 0.92, scratchField));
      wood += vec3(0.045, 0.021, 0.008) * hairlineScratch;

      float angle = (hour - 6.0) / 14.0 * 1.8 - 0.9;
      vec2 lamp = mix(vec2(-aspect * 0.48, 0.7), vec2(sin(angle) * aspect * 0.48, 0.88), daylight);
      vec2 reflectionVector = (uv - lamp) * vec2(0.62, 1.2);
      float softReflection = exp(-dot(reflectionVector, reflectionVector) * 2.0) * 0.27;
      float varnishRibbon = pow(max(0.0, 1.0 - abs(uv.x * 0.15 + uv.y * 0.92 - 0.27)), 30.0) * 0.08;
      float breathingSheen = sin(time * 0.22 + uv.x * 4.0 - uv.y * 2.4) * 0.5 + 0.5;
      vec3 warmLight = mix(vec3(1.0, 0.57, 0.32), vec3(1.0, 0.86, 0.68), daylight);
      vec3 colour = wood * (0.88 + daylight * 0.08) + warmLight * (softReflection + varnishRibbon * (.82 + breathingSheen * .18));

      vec2 windowPoint = uv - vec2(-aspect * 0.48, 0.42);
      vec2 windowSize = vec2(min(0.42, aspect * 0.31), 0.27);
      float windowGlass = softBox(windowPoint, windowSize, 0.045, 0.09);
      float windowBarX =
        exp(-abs(windowPoint.x - windowSize.x * 0.28) * 44.0) +
        exp(-abs(windowPoint.x + windowSize.x * 0.28) * 44.0);
      float windowBarY = exp(-abs(windowPoint.y) * 42.0);
      float windowBars = clamp(windowBarX + windowBarY, 0.0, 1.0) * windowGlass;
      float windowOutline = 1.0 - smoothstep(
        0.012,
        0.06,
        abs(roundedBox(windowPoint, windowSize, 0.045))
      );
      float windowReflection = windowGlass * (0.14 + daylight * 0.14) + windowOutline * 0.055;
      colour += mix(vec3(0.68, 0.39, 0.2), vec3(1.0, 0.81, 0.58), daylight) * windowReflection;
      colour *= 1.0 - windowBars * 0.045;

      vec2 lampPoint = uv - vec2(aspect * 0.61, 0.28);
      float lampShade = softBox(lampPoint - vec2(0.0, 0.13), vec2(0.22, 0.065), 0.04, 0.055);
      float lampStem = softBox(lampPoint - vec2(0.0, 0.005), vec2(0.018, 0.11), 0.01, 0.03);
      float lampBase = softBox(lampPoint - vec2(0.0, -0.12), vec2(0.09, 0.02), 0.014, 0.03);
      float lampGlow = exp(-dot(lampPoint * vec2(1.0, 0.88), lampPoint * vec2(1.0, 0.88)) * 4.0);
      float reflectedLamp = (lampShade * 0.09 + lampStem * 0.04 + lampBase * 0.055 + lampGlow * 0.12) * (1.0 - daylight * 0.55);
      colour += vec3(1.0, 0.69, 0.39) * reflectedLamp;

      // The desk is not empty: a plant and a small stack of books appear only as
      // softened reflections in the varnish, so the journal remains the hero.
      vec2 plantPoint = uv - vec2(-aspect * 0.82, -0.56);
      float pot = softBox(plantPoint - vec2(0.0, -0.075), vec2(0.13, 0.09), 0.035, 0.055);
      float potRim = softBox(plantPoint + vec2(0.0, 0.005), vec2(0.145, 0.022), 0.018, 0.038);
      float leaves = 0.0;
      for (int leaf = 0; leaf < 6; leaf++) {
        float leafAngle = float(leaf) * 1.047 + .38;
        vec2 direction = vec2(cos(leafAngle), sin(leafAngle));
        vec2 leafPoint = plantPoint - direction * .14;
        vec2 leafAxes = vec2(dot(leafPoint, direction), dot(leafPoint, vec2(-direction.y, direction.x)));
        leaves += exp(-(leafAxes.x * leafAxes.x * 42.0 + leafAxes.y * leafAxes.y * 145.0));
      }
      float plantReflection = clamp(pot * .62 + potRim * .42 + leaves * .24, 0.0, 1.0);
      // At night the nearby bulb reveals the objects more clearly in the varnish.
      colour = mix(colour, colour * vec3(.72, .91, .65), plantReflection * (.09 + night * .15));

      vec2 bookReflectionPoint = uv - vec2(aspect * .47, -.70);
      float bookOne = softBox(bookReflectionPoint, vec2(.24, .026), .012, .032);
      float bookTwo = softBox(bookReflectionPoint - vec2(.035, -.065), vec2(.20, .024), .012, .032);
      float bookReflection = clamp(bookOne + bookTwo, 0.0, 1.0);
      colour += vec3(.70, .38, .14) * bookReflection * (.065 + night * .11);

      // A daylight beam moves at the pace of the room, not the visitor.
      float windowBeam = exp(-abs((uv.x + aspect * .18) * .29 + uv.y - .10) * 7.5);
      float beamTexture = .72 + .28 * sin(time * .16 + uv.y * 9.0);
      colour += vec3(1.0, .79, .52) * windowBeam * beamTexture * daylight * .025;

      // A few slow motes keep the room alive. They are intentionally tied to time,
      // never to the pointer: the light belongs to the room, not to the cursor.
      vec2 dustCell = floor(uv * vec2(26.0, 15.0));
      float dustSeed = hash(dustCell);
      vec2 dustOffset = fract(vec2(dustSeed * 31.7, dustSeed * 79.1) + vec2(time * .007, -time * .012));
      vec2 dustPoint = fract(uv * vec2(26.0, 15.0)) - dustOffset;
      float dust = (1.0 - smoothstep(0.0, .055, length(dustPoint))) * smoothstep(.62, .92, dustSeed);
      colour += mix(vec3(.30, .15, .06), vec3(1.0, .78, .48), daylight) * dust * (.035 + daylight * .06);

      vec2 bookPoint = uv - vec2(aspect * 0.94, -0.57);
      float bookTop = softBox(bookPoint - vec2(0.0, 0.055), vec2(0.25, 0.026), 0.012, 0.04);
      float bookBottom = softBox(bookPoint - vec2(-0.035, 0.0), vec2(0.21, 0.025), 0.012, 0.04);
      colour *= 1.0 - (bookTop + bookBottom) * 0.045;

      float vignette = 0.8 + 0.2 * (1.0 - smoothstep(0.12, 2.0, length(uv * vec2(0.65, 1.0))));
      gl_FragColor = vec4(colour, vignette * 0.66);
    }`;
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
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Unknown WebGL link error.");
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error("WebGL could not allocate the room geometry buffer.");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms = Object.fromEntries(
      ["resolution", "hour", "time"].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    const render = (now = performance.now()) => {
      if (document.documentElement.dataset.shadersActive !== "true") return;
      const scale = Math.min(devicePixelRatio || 1, 1.25);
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
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
    const animate = (now) => {
      render(now);
      if (!roomShaderReducedMotion && !document.hidden && document.documentElement.dataset.shadersActive === "true") {
        roomShaderFrame = requestAnimationFrame(animate);
      }
    };
    const startAnimation = () => {
      cancelAnimationFrame(roomShaderFrame);
      render();
      if (!roomShaderReducedMotion && !document.hidden) roomShaderFrame = requestAnimationFrame(animate);
    };
    roomShaderRender = render;
    roomShaderActivated = true;
    document.documentElement.classList.add("ink-experience-ready");
    startAnimation();
    addEventListener("resize", render, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        cancelAnimationFrame(roomShaderFrame);
      } else if (document.documentElement.dataset.shadersActive === "true") {
        startAnimation();
      }
    });
  } catch (error) {
    gl.deleteProgram(program);
    console.error("The room shader could not be activated.", error);
  }
}

function setLivingRoomShaderEnabled(enabled) {
  if (!enabled) {
    cancelAnimationFrame(roomShaderFrame);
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
  roomShaderRender?.();
  if (!roomShaderReducedMotion && !document.hidden) {
    cancelAnimationFrame(roomShaderFrame);
    roomShaderFrame = requestAnimationFrame(function animate(now) {
      roomShaderRender?.(now);
      if (!document.hidden && document.documentElement.dataset.shadersActive === "true") {
        roomShaderFrame = requestAnimationFrame(animate);
      }
    });
  }
}

window.addEventListener("mybrain:shaders-change", (event) => {
  setLivingRoomShaderEnabled(event.detail.active);
});
if (document.documentElement.dataset.shadersActive === "true") setLivingRoomShaderEnabled(true);
