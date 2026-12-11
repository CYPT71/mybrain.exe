attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUv;
uniform mediump vec4 uPage;
uniform mediump float uDirection;
uniform mediump float uShadow;
uniform mediump float uLayer;
varying vec2 vUv;
varying vec3 vNormal;
varying float vHeight;
void main() {
  vec3 p = aPosition;
  vec2 flat = vec2(uPage.x + p.x * uPage.z * uDirection, uPage.y + p.y * uPage.w);
  float height = max(0.0, p.z);
  float perspective = 1.0 - height * .21 * (1.0 - uShadow);
  flat.x -= height * .18 * uShadow;
  flat.y += height * (.08 + .12 * uShadow);
  gl_Position = vec4(flat, -.20 - height * .45 - uLayer * .002, perspective);
  vUv = aUv;
  vNormal = vec3(aNormal.x * uDirection, aNormal.y, aNormal.z);
  vHeight = height;
}
