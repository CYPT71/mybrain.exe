precision mediump float;
attribute vec3 aPosition;
uniform mediump float uTime;
uniform mediump float uSeed;
varying vec3 vSurface;
varying vec3 vNormal;
varying float vFold;

float relief(vec3 p) {
  float a = abs(sin(dot(p, vec3(9.3, 5.7, -3.2)) + uSeed));
  float b = abs(sin(dot(p, vec3(-4.1, 11.7, 7.3)) - uSeed * .7));
  float c = abs(sin(dot(p, vec3(6.6, -2.9, 13.1)) + uSeed * .3));
  return .82 + .065 * a + .055 * b + .035 * c;
}
void main() {
  vec3 p = normalize(aPosition);
  float radius = relief(p);
  float e = .012;
  vec3 gradient = vec3(
    relief(normalize(p + vec3(e, 0.0, 0.0))) - relief(normalize(p - vec3(e, 0.0, 0.0))),
    relief(normalize(p + vec3(0.0, e, 0.0))) - relief(normalize(p - vec3(0.0, e, 0.0))),
    relief(normalize(p + vec3(0.0, 0.0, e))) - relief(normalize(p - vec3(0.0, 0.0, e)))
  ) / (2.0 * e);
  vec3 normal = normalize(p - gradient * .55);
  float angle = uTime * .00018;
  mat3 turn = mat3(cos(angle), 0.0, -sin(angle), 0.0, 1.0, 0.0, sin(angle), 0.0, cos(angle));
  vec3 surface = turn * (p * radius);
  vSurface = p;
  vNormal = turn * normal;
  vFold = radius;
  gl_Position = vec4(surface.xy, -surface.z * .5, 1.0);
}
