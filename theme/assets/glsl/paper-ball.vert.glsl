precision mediump float;
attribute vec3 aPosition;
uniform mediump float uSeed;
uniform float uProgress;
varying vec3 vNormal;
varying vec3 vPosition;
varying float vFold;

void main() {
  float fold = sin(dot(aPosition, vec3(13.0, 7.0, 9.0)) + uSeed) * .044
    + sin(dot(aPosition, vec3(-6.0, 16.0, 11.0)) - uSeed * .7) * .034
    + sin(dot(aPosition, vec3(19.0, -8.0, 4.0)) + uSeed * .4) * .024;
  vec3 point = aPosition * (1.0 + fold);
  vec3 normal = normalize(aPosition + vec3(fold * 2.5, -fold * 1.8, fold));
  float spin = uProgress * 7.0 + uSeed;
  mat3 rotateY = mat3(cos(spin), 0.0, -sin(spin), 0.0, 1.0, 0.0, sin(spin), 0.0, cos(spin));
  float tilt = .4 + uProgress * 2.0;
  mat3 rotateX = mat3(1.0, 0.0, 0.0, 0.0, cos(tilt), sin(tilt), 0.0, -sin(tilt), cos(tilt));
  point = rotateX * rotateY * point;
  vNormal = rotateX * rotateY * normal;
  vPosition = aPosition;
  vFold = fold;
  gl_Position = vec4(point.xy * 1.7, -point.z * .25, 2.3 - point.z * .3);
}
