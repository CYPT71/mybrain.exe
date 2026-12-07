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
  float fineBend = sin(uv.x * 11.0 + uTime * .34 + light.x * 2.2)
    * sin(uv.y * 8.0 - uTime * .21 + light.y * 1.7) * .018;
  surface.z = broadBend + fineBend;
  surface.x += (uv.x - .5) * broadBend * .075;
  surface.y += (uv.y - .5) * broadBend * .045;
  vDepth = surface.z;
  vSurfaceNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(surface, 1.0);
}
