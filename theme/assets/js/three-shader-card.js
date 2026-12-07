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
  float countFor(int layer) { return layer == 1 || layer == 2 ? 5.0 : 4.0; }

  // Four depth slices of a stylised cerebral volume.  The alternating sides,
  // the central gap and the varying height form two hemispheres rather than
  // the columns of a conventional neural-network diagram.
  vec2 node(int layer, int index) {
    float item = float(index);
    float depth = float(layer) / 3.0 - 0.5;
    float side = mod(item, 2.0) * 2.0 - 1.0;
    float row = floor(item * 0.5);
    float x = side * (0.20 + row * 0.12) + sin(float(layer) * 2.1 + item) * 0.035;
    float y = (row - 0.92) * 0.31 + cos(float(layer) * 1.7 + item) * 0.075;
    float rotatedX = x * cos(uRotation) + depth * sin(uRotation) * 0.52;
    float rotatedDepth = depth * cos(uRotation) - x * sin(uRotation) * 0.55;
    vec2 parallax = (uPointer - 0.5) * vec2(0.13, 0.08) * (0.65 + depth * 0.3);
    return vec2(rotatedX, y) * (1.0 - rotatedDepth * 0.17) + parallax;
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

    // A soft anatomical silhouette: two oval hemispheres, a narrow
    // interhemispheric fissure and subtle folded cortical bands.
    float leftHemisphere = length((point - vec2(-0.22, 0.01)) / vec2(0.52, 0.60));
    float rightHemisphere = length((point - vec2(0.22, 0.01)) / vec2(0.52, 0.60));
    float cerebralShape = 1.0 - smoothstep(0.91, 1.04, min(leftHemisphere, rightHemisphere));
    float fissure = exp(-pow(point.x * 18.0, 2.0)) * smoothstep(-0.50, 0.38, point.y);
    float folds = sin(point.y * 29.0 + sin(point.x * 10.0) * 2.4) * 0.5 + 0.5;
    float cortex = cerebralShape * (0.055 + folds * 0.075) * (1.0 - fissure * 0.72);
    float rim = cerebralShape * (1.0 - smoothstep(0.75, 1.0, min(leftHemisphere, rightHemisphere)));
    vec3 colour = vec3(0.004, 0.009, 0.028);
    colour += vec3(0.025, 0.13, 0.30) * cortex;
    colour += vec3(0.04, 0.26, 0.56) * rim * 0.32;
    colour += vec3(0.015, 0.13, 0.42) * links + vec3(0.04, 0.72, 1.0) * pulses + vec3(0.45, 0.92, 1.0) * nodes;
    gl_FragColor = vec4(colour, 1.0);
  }
`;

function createCard(root, THREE) {
  const previousCanvas = root.querySelector("canvas");
  if (!previousCanvas) throw new Error("Three.js card is missing its canvas.");
  // WebGL cannot switch an existing canvas to a different context type.
  const canvas = document.createElement("canvas");
  canvas.className = "three-shader-card-canvas";
  canvas.setAttribute("aria-hidden", "true");
  previousCanvas.replaceWith(canvas);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const startedAt = performance.now();
  let enabled = document.documentElement.dataset.shadersActive === "true";
  let visible = false;
  let animationFrame = 0;
  let disposed = false;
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
  const geometry = new THREE.PlaneGeometry(2, 2);
  scene.add(new THREE.Mesh(geometry, material));

  function resize() {
    if (disposed) return;
    const { width, height } = root.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    uniforms.uResolution.value.set(width, height);
    if (reducedMotion) render();
  }

  function render(time = performance.now()) {
    if (!enabled || disposed) return;
    uniforms.uTime.value = reducedMotion ? 0 : (time - startedAt) * 0.001;
    renderer.render(scene, camera);
  }

  function animate(time) {
    animationFrame = 0;
    render(time);
    if (enabled && !reducedMotion && visible && !document.hidden && !disposed) {
      animationFrame = requestAnimationFrame(animate);
    }
  }

  function startAnimation() {
    if (!enabled || reducedMotion || !visible || document.hidden || disposed || animationFrame) return;
    animationFrame = requestAnimationFrame(animate);
  }

  function stopAnimation() {
    if (!animationFrame) return;
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function updatePageLight() {
    if (!visible || disposed) return;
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
    if (reducedMotion) render();
  }

  const resizeObserver = new ResizeObserver(resize);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      resize();
      updatePageLight();
      render();
      startAnimation();
    } else {
      stopAnimation();
    }
  }, { rootMargin: "80px" });
  const rotationControl = root.querySelector("[data-neural-rotation]");
  const updateRotation = () => {
    uniforms.uRotation.value = Number(rotationControl.value) * 1.15;
    if (reducedMotion) render();
  };
  rotationControl?.addEventListener("input", updateRotation);
  updateRotation();
  window.addEventListener("scroll", updatePageLight, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", startAnimation);
  resizeObserver.observe(root);
  intersectionObserver.observe(root);
  resize();
  render();

  return {
    setEnabled(value) {
      enabled = value;
      if (enabled && visible) {
        render();
        startAnimation();
      } else {
        stopAnimation();
      }
    },
    dispose() {
      disposed = true;
      stopAnimation();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("scroll", updatePageLight);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", startAnimation);
      rotationControl?.removeEventListener("input", updateRotation);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}

const activeCards = new Map();
const pendingCards = new WeakSet();
const failedCards = new WeakSet();
let threeModulePromise;

function setCardStatus(root, message) {
  const status = root.querySelector("[data-shader-status]");
  if (status) status.textContent = message;
}

function failCard(root, error) {
  failedCards.add(root);
  root.dataset.shaderState = "unavailable";
  root.classList.add("three-shader-card--fallback");
  const retry = root.querySelector("[data-shader-retry]");
  if (retry) retry.hidden = false;
  setCardStatus(root, "L’aperçu 3D est en pause.");
  console.error("Unable to initialize the Three.js card.", error);
}

function retryCard(root) {
  failedCards.delete(root);
  root.classList.remove("three-shader-card--fallback");
  const retry = root.querySelector("[data-shader-retry]");
  if (retry) retry.hidden = true;
  initializeCards();
}

function initializeCards() {
  if (document.documentElement.dataset.shadersActive !== "true") return;

  for (const [root, dispose] of activeCards) {
    if (!root.isConnected) {
      dispose();
      activeCards.delete(root);
    }
  }

  const roots = [...document.querySelectorAll("[data-three-shader-card]")].filter((root) => (
    !activeCards.has(root) && !pendingCards.has(root) && !failedCards.has(root)
  ));
  if (!roots.length) return;

  roots.forEach((root) => {
    pendingCards.add(root);
    root.dataset.shaderState = "loading";
    setCardStatus(root, "Chargement du shader 3D…");
  });

  // A blocked CDN must not be mistaken for missing 3D support. Safari on macOS
  // commonly reaches the fallback provider when a privacy extension blocks one.
  const providers = [
    import("https://cdn.jsdelivr.net/npm/three@0.181.0/build/three.module.js"),
    import("https://unpkg.com/three@0.181.0/build/three.module.js"),
  ];
  threeModulePromise ??= typeof Promise.any === "function" ? Promise.any(providers) : providers[0];
  threeModulePromise.then((THREE) => {
    roots.forEach((root) => {
      pendingCards.delete(root);
      if (!root.isConnected) return;
      if (document.documentElement.dataset.shadersActive !== "true") {
        root.dataset.shaderState = "disabled";
        setCardStatus(root, "Shaders désactivés pour le débogage.");
        return;
      }
      try {
        activeCards.set(root, createCard(root, THREE));
        root.dataset.shaderState = "active";
        setCardStatus(
          root,
          root.dataset.variant === "neural-network"
            ? "Propagation visuelle calculée en temps réel"
            : "Reflets calculés en temps réel",
        );
      } catch (error) {
        failCard(root, error);
      }
    });
  }).catch((error) => {
    roots.forEach((root) => {
      pendingCards.delete(root);
      if (root.isConnected) failCard(root, error);
    });
  });
}

function synchronizeShaderState(event) {
  const enabled = event.detail.active;
  for (const [root, card] of activeCards) {
    card.setEnabled(enabled);
    root.dataset.shaderState = enabled ? "active" : "disabled";
    setCardStatus(
      root,
      enabled
        ? root.dataset.variant === "neural-network"
          ? "Propagation visuelle calculée en temps réel"
          : "Reflets calculés en temps réel"
        : "Shaders désactivés pour le débogage.",
    );
  }
  if (enabled) initializeCards();
}

window.addEventListener("mybrain:shaders-change", synchronizeShaderState);
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const retry = event.target.closest("[data-shader-retry]");
  const root = retry?.closest("[data-three-shader-card]");
  if (root) retryCard(root);
});
document.addEventListener("site:navigation", initializeCards);
if (document.documentElement.dataset.shadersActive === "true") initializeCards();
