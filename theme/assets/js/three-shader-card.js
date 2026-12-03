import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.181.0/build/three.module.js";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform sampler2D uTextMap;
  varying vec2 vUv;

  float ring(vec2 point, float radius, float width) {
    return smoothstep(width, 0.0, abs(length(point) - radius));
  }

  // Analytic ray / sphere intersections give the metallic letters actual
  // reflected highlights instead of a flat colour gradient.
  float intersectSphere(vec3 origin, vec3 direction, vec3 center, float radius) {
    vec3 offset = origin - center;
    float projection = dot(offset, direction);
    float discriminant = projection * projection - dot(offset, offset) + radius * radius;
    if (discriminant < 0.0) return -1.0;
    return -projection - sqrt(discriminant);
  }

  vec3 traceMetalReflection(vec3 origin, vec3 direction) {
    vec3 horizon = mix(vec3(0.012, 0.035, 0.085), vec3(0.15, 0.42, 0.76), direction.y * 0.5 + 0.5);
    float warmHit = intersectSphere(origin, direction, vec3(-0.72, 0.42, 1.5), 0.26);
    float coolHit = intersectSphere(origin, direction, vec3(0.68, -0.25, 1.25), 0.4);
    if (warmHit > 0.0) horizon += vec3(1.0, 0.42, 0.08) * 1.5;
    if (coolHit > 0.0) horizon += vec3(0.24, 0.8, 1.0) * 0.85;
    return horizon;
  }

  void main() {
    vec2 uv = vUv - 0.5;
    uv.x *= uResolution.x / uResolution.y;
    vec2 pointer = (uPointer - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
    float distanceToPointer = length(uv - pointer);
    float waves = sin(16.0 * distanceToPointer - uTime * 1.8) * 0.5 + 0.5;
    float halo = smoothstep(0.68, 0.0, distanceToPointer);
    float orbit = ring(uv + vec2(0.18, -0.08), 0.31 + sin(uTime * 0.7) * 0.025, 0.008);
    float grid = smoothstep(0.996, 1.0, sin((uv.x + uTime * 0.008) * 38.0) * sin(uv.y * 38.0));
    vec3 night = vec3(0.015, 0.045, 0.11);
    vec3 blue = vec3(0.06, 0.55, 1.0);
    vec3 amber = vec3(1.0, 0.47, 0.14);
    vec3 color = night + blue * (halo * (0.24 + waves * 0.38) + orbit * 1.25 + grid * 0.12);
    color += amber * smoothstep(0.32, 0.0, distanceToPointer) * 0.7;

    float glyph = texture2D(uTextMap, vUv).a;
    vec2 sampleStep = vec2(1.0) / uResolution;
    float gradientX = texture2D(uTextMap, vUv + vec2(sampleStep.x, 0.0)).a - texture2D(uTextMap, vUv - vec2(sampleStep.x, 0.0)).a;
    float gradientY = texture2D(uTextMap, vUv + vec2(0.0, sampleStep.y)).a - texture2D(uTextMap, vUv - vec2(0.0, sampleStep.y)).a;
    vec3 normal = normalize(vec3(-gradientX * 10.0, -gradientY * 10.0, 0.62));
    vec3 viewDirection = normalize(vec3(uv * 0.25 + pointer * 0.3, 1.0));
    vec3 reflectedRay = reflect(-viewDirection, normal);
    vec3 metal = traceMetalReflection(vec3(uv, 0.0), reflectedRay);
    metal += pow(max(dot(normal, normalize(vec3(-0.35, 0.65, 1.0))), 0.0), 72.0) * vec3(1.0, 0.86, 0.58);
    float textMask = smoothstep(0.12, 0.72, glyph);
    color = mix(color, metal, textMask);
    gl_FragColor = vec4(color, 1.0);
  }
`;

function createTextTexture(text) {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 2048;
  textureCanvas.height = 512;
  const context = textureCanvas.getContext("2d");
  const padding = 140;
  const maxWidth = textureCanvas.width - padding * 2;
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";

  context.font = "700 76px system-ui, sans-serif";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  const lineHeight = Math.min(108, (textureCanvas.height - padding) / Math.max(lines.length, 1));
  const fontSize = Math.min(76, lineHeight * 0.72);
  context.clearRect(0, 0, textureCanvas.width, textureCanvas.height);
  context.fillStyle = "#ffffff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `700 ${fontSize}px system-ui, sans-serif`;
  const firstBaseline = textureCanvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((lineText, index) => {
    context.fillText(lineText, textureCanvas.width / 2, firstBaseline + index * lineHeight);
  });

  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createCard(root) {
  const canvas = root.querySelector("canvas");
  const metalText = root.dataset.metalText?.trim() || "Lorem ipsum";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const uniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uPointer: { value: new THREE.Vector2(0.56, 0.42) },
    uTextMap: { value: createTextTexture(metalText) },
  };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  function resize() {
    const { width, height } = root.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    uniforms.uResolution.value.set(width, height);
  }

  function render(time = 0) {
    uniforms.uTime.value = time * 0.001;
    renderer.render(scene, camera);
    if (!reducedMotion) requestAnimationFrame(render);
  }

  root.addEventListener("pointermove", (event) => {
    const bounds = root.getBoundingClientRect();
    const pointerX = (event.clientX - bounds.left) / bounds.width;
    const pointerY = 1.0 - (event.clientY - bounds.top) / bounds.height;
    uniforms.uPointer.value.set(pointerX, pointerY);

    if (!reducedMotion) {
      root.style.setProperty("--three-tilt-x", `${(pointerY - 0.5) * -3}deg`);
      root.style.setProperty("--three-tilt-y", `${(pointerX - 0.5) * 5}deg`);
    }
  });

  root.addEventListener("pointerleave", () => {
    root.style.removeProperty("--three-tilt-x");
    root.style.removeProperty("--three-tilt-y");
  });

  new ResizeObserver(resize).observe(root);
  resize();
  render();
}

document.querySelectorAll("[data-three-shader-card]").forEach((root) => {
  try {
    createCard(root);
  } catch {
    root.classList.add("three-shader-card--fallback");
  }
});
