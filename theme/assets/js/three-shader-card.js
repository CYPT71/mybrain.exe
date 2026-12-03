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

  float ring(vec2 point, float radius, float width) {
    return smoothstep(width, 0.0, abs(length(point) - radius));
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
    gl_FragColor = vec4(color, 1.0);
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
    uniforms.uPointer.value.set(
      (event.clientX - bounds.left) / bounds.width,
      1.0 - (event.clientY - bounds.top) / bounds.height,
    );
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
