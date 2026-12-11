precision mediump float;
attribute vec3 aPosition;
attribute vec3 aNormal;
uniform mediump float uSeed;
uniform float uProgress;
varying vec3 vNormal;
varying vec3 vPosition;

void main() {
  vec3 point = aPosition;
  vec3 normal = aNormal;
  float spin = uProgress * 7.0 + uSeed;
  mat3 rotateY = mat3(cos(spin), 0.0, -sin(spin), 0.0, 1.0, 0.0, sin(spin), 0.0, cos(spin));
  float tilt = .4 + uProgress * 2.0;
  mat3 rotateX = mat3(1.0, 0.0, 0.0, 0.0, cos(tilt), sin(tilt), 0.0, -sin(tilt), cos(tilt));
  point = rotateX * rotateY * point;
  vNormal = rotateX * rotateY * normal;
  vPosition = aPosition;
  gl_Position = vec4(point.xy * 1.7, -point.z * .25, 2.3 - point.z * .3);
}
