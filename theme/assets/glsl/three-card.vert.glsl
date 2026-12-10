varying vec2 vUv;
uniform float uTime;
uniform vec2 uPointer;
varying float vDepth;
varying vec3 vSurfaceNormal;

void main() {
  vUv = uv;
  vec3 surface = position;
  vec2 light = (uPointer - .5) * 2.0;
  float radial = max(0.0, 1.0 - dot(uv - .5, uv - .5) * 3.15);
  float broadBend = radial * .115;
  // Keep a quiet living surface: a high-frequency bend reads as jitter when
  // browser frames are not perfectly regular.
  float fineBend = sin(uv.x * 3.6 + uTime * .08 + light.x * .8)
    * sin(uv.y * 2.4 - uTime * .05 + light.y * .6) * .005;
  surface.z = broadBend + fineBend;
  surface.x += (uv.x - .5) * broadBend * .075;
  surface.y += (uv.y - .5) * broadBend * .045;
  vDepth = surface.z;
  vSurfaceNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(surface, 1.0);
}
