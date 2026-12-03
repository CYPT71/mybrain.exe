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
  varying vec2 vUv;

  // Analytic ray / sphere intersections give the card's surface a reflected
  // environment, rather than a flat animated colour gradient.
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
    float rippleX = sin(uv.y * 15.0 + uTime * 0.45 + pointer.x * 3.0) * 0.12;
    float rippleY = cos(uv.x * 13.0 - uTime * 0.35 + pointer.y * 3.0) * 0.1;
    vec3 normal = normalize(vec3(rippleX, rippleY, 1.0));
    vec3 viewDirection = normalize(vec3(uv * 0.22, 1.0));
    vec3 reflectedRay = reflect(-viewDirection, normal);
    vec3 reflection = traceMetalReflection(vec3(uv, 0.0), reflectedRay);
    // The virtual light is anchored to the page viewport. Scrolling moves the
    // reflected environment across the card without introducing a visible orb.
    vec3 movingLight = normalize(vec3(pointer * 0.7 + vec2(-0.1, 0.18), 1.0));
    float light = max(dot(normal, movingLight), 0.0);
    float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0);
    float grain = sin(uv.x * 110.0 + uv.y * 37.0) * 0.5 + 0.5;
    vec3 base = vec3(0.012, 0.042, 0.095) + vec3(0.015, 0.055, 0.11) * grain;
    vec3 color = base;
    color += reflection * (0.14 + fresnel * 0.28);
    color += vec3(0.08, 0.32, 0.62) * light * 0.34;
    color += pow(light, 20.0) * vec3(0.65, 0.86, 1.0) * 0.42;
    gl_FragColor = vec4(color, 1.0);
  }
`;

const neuralNetworkFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uRotation;
  varying vec2 vUv;
  float countFor(int layer) { if (layer == 0) return 3.0; if (layer == 1) return 5.0; if (layer == 2) return 4.0; return 2.0; }
  vec2 node(int layer, int index) {
    float count = countFor(layer);
    float depth = float(layer) / 3.0 - 0.5;
    float perspective = mix(1.12, 0.68, depth);
    vec2 parallax = (uPointer - 0.5) * vec2(0.16, 0.1) * (0.25 + depth);
    float x = -0.74 + float(layer) * 0.49;
    float rotatedX = x * cos(uRotation) + depth * sin(uRotation) * 0.75;
    float rotatedDepth = depth * cos(uRotation) - x * sin(uRotation) * 0.32;
    return vec2(rotatedX, (float(index) - (count - 1.0) * 0.5) * (1.08 / max(count - 1.0, 1.0)) * perspective) * (1.0 - rotatedDepth * 0.12) + parallax;
  }
  vec2 segment(vec2 point, vec2 start, vec2 end) {
    vec2 direction = end - start;
    float progress = clamp(dot(point - start, direction) / dot(direction, direction), 0.0, 1.0);
    return vec2(length(point - start - direction * progress), progress);
  }
  void main() {
    vec2 point = vUv - 0.5; point.x *= uResolution.x / uResolution.y;
    float links = 0.0; float pulses = 0.0; float nodes = 0.0;
    for (int layer = 0; layer < 3; layer++) for (int sourceIndex = 0; sourceIndex < 5; sourceIndex++) for (int targetIndex = 0; targetIndex < 5; targetIndex++) {
      if (float(sourceIndex) < countFor(layer) && float(targetIndex) < countFor(layer + 1)) {
        float reveal = smoothstep(float(layer) * 0.72, float(layer) * 0.72 + 0.42, mod(uTime, 4.0));
        vec2 hit = segment(point, node(layer, sourceIndex), node(layer + 1, targetIndex));
        float line = exp(-hit.x * 115.0); float travel = fract(uTime * 0.18 + float(layer * 17 + sourceIndex * 5 + targetIndex) * 0.071);
        links += line * reveal; pulses += line * reveal * exp(-pow((hit.y - travel) * 15.0, 2.0));
      }
    }
    for (int layer = 0; layer < 4; layer++) for (int index = 0; index < 5; index++) if (float(index) < countFor(layer)) {
      float reveal = smoothstep(float(layer) * 0.72, float(layer) * 0.72 + 0.42, mod(uTime, 4.0));
      float activation = 0.42 + 0.58 * (sin(uTime * 1.5 + float(layer * 5 + index) * 1.73) * 0.5 + 0.5);
      nodes += exp(-length(point - node(layer, index)) * 105.0) * activation * reveal;
    }
    vec3 colour = vec3(0.006, 0.014, 0.042) + vec3(0.015, 0.13, 0.42) * links + vec3(0.04, 0.72, 1.0) * pulses + vec3(0.45, 0.92, 1.0) * nodes;
    gl_FragColor = vec4(colour, 1.0);
  }
`;

function createCard(root) {
  const canvas = root.querySelector("canvas");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const uniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uPointer: { value: new THREE.Vector2(0.56, 0.42) },
    uRotation: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: root.dataset.variant === "neural-network" ? neuralNetworkFragmentShader : fragmentShader,
    uniforms,
  });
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

  function updatePageLight() {
    const bounds = root.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth, 1);
    const viewportHeight = Math.max(window.innerHeight, 1);
    const centerX = bounds.left + bounds.width * 0.5;
    const centerY = bounds.top + bounds.height * 0.5;
    const offsetX = (centerX - viewportWidth * 0.5) / viewportWidth;
    const offsetY = (centerY - viewportHeight * 0.5) / viewportHeight;
    uniforms.uPointer.value.set(
      THREE.MathUtils.clamp(0.62 - offsetX * 0.18, 0.42, 0.82),
      THREE.MathUtils.clamp(0.42 + offsetY * 0.14, 0.28, 0.62),
    );
  }

  new ResizeObserver(resize).observe(root);
  const rotationControl = root.querySelector("[data-neural-rotation]");
  rotationControl?.addEventListener("input", () => {
    uniforms.uRotation.value = Number(rotationControl.value) * 1.15;
  });
  window.addEventListener("scroll", updatePageLight, { passive: true });
  window.addEventListener("resize", updatePageLight, { passive: true });
  resize();
  updatePageLight();
  render();
}

document.querySelectorAll("[data-three-shader-card]").forEach((root) => {
  try {
    createCard(root);
  } catch {
    root.classList.add("three-shader-card--fallback");
  }
});
