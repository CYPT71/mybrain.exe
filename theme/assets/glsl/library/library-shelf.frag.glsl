// Walnut niche (uKind 0), leather-bound books (uKind 1) and a brass bookend (uKind 2), lit by the room (scene/room-light.js).
precision mediump float;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormal;
uniform float uKind;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uDepth;
uniform vec3 uLightDirection;
uniform vec3 uLightColor;
uniform float uLamp;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 base;
  if (uKind < 0.5) {
    // Planks: vertical on the walls, running back to front on the floor and ceiling.
    vec2 p = abs(n.z) > 0.5 ? vWorld.xy : (abs(n.y) > 0.5 ? vWorld.xz : vWorld.zy);
    float seam = smoothstep(0.93, 0.97, fract(p.x / 48.0)) * (1.0 - smoothstep(0.97, 1.0, fract(p.x / 48.0)));
    float grain = noise(vec2(p.x * 0.06, p.y * 0.004)) * 0.6 + noise(p * vec2(0.4, 0.02)) * 0.4;
    base = mix(vec3(0.24, 0.12, 0.055), vec3(0.40, 0.22, 0.11), grain) * (1.0 - seam * 0.5);
    if (n.y > 0.5) base *= 1.3;
  } else if (uKind > 1.5) {
    // Brushed, slightly patinated brass; its edges catch more light.
    float brushed = noise(vec2(vWorld.x * 0.08, vWorld.y * 1.6)) * 0.5 + noise(vWorld.zy * 0.9) * 0.5;
    base = mix(vec3(0.55, 0.38, 0.13), vec3(0.98, 0.78, 0.36), brushed);
    base = mix(base, vec3(0.32, 0.40, 0.28), 0.12 * noise(vWorld.xy * 0.05));
    base *= 1.0 + 0.25 * max(n.y, 0.0) + 0.15 * max(n.x, 0.0);
  } else {
    bool paper = abs(vLocal.x) < 0.43 && vLocal.z < -0.04;
    if (paper) {
      // The head of the text block: leaves seen edge-on, soft bands of uneven paper, no hard stripes.
      float bands = noise(vec2(vWorld.x * 0.07, vLocal.z * 2.0)) * 0.7 + noise(vec2(vWorld.x * 0.16, vLocal.z * 5.0)) * 0.3;
      base = vec3(0.92, 0.87, 0.75) * (0.86 + 0.12 * bands);
      // Older paper yellows towards the fore-edge.
      base *= mix(vec3(1.0), vec3(0.96, 0.92, 0.84), smoothstep(-0.4, -1.0, vLocal.z));
      // The covers stand higher: their shadow falls on the outer leaves.
      base *= mix(0.62, 1.0, smoothstep(0.43, 0.38, abs(vLocal.x)));
      // Headband: a narrow silk roll where the leaves meet the spine.
      if (n.y > 0.5 && vLocal.z > -0.07) {
        base = mix(vec3(0.52, 0.12, 0.10), vec3(0.80, 0.62, 0.36), 0.2 + 0.2 * noise(vec2(vWorld.x * 0.12, 0.0)));
      }
    } else {
      float grain = noise(vWorld.xy * 0.45 + vWorld.z * 0.3) * 0.5 + noise(vWorld.zy * 1.3) * 0.5;
      base = uColor * (0.86 + grain * 0.22);
      if (n.y > 0.5) base = mix(base, base * 1.25 + 0.03, 0.6);
    }
  }
  float diffuse = max(dot(n, normalize(uLightDirection)), 0.0);
  vec3 light = vec3(0.38) + 0.75 * diffuse * uLightColor;
  // The lamp warms whatever faces right after dusk.
  light += uLamp * max(n.x, 0.0) * vec3(0.18, 0.09, 0.02);
  // Deeper in the niche is darker; the back wall sits in shadow.
  float depth = clamp(-vWorld.z / uDepth, 0.0, 1.0);
  gl_FragColor = vec4(base * light * mix(1.0, 0.45, depth), uAlpha);
}
