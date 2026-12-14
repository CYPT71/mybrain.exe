attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUv;
uniform mediump vec4 uPage;
uniform mediump float uDirection;
uniform mediump float uShadow;
uniform mediump float uLayer;
uniform mediump float uCurlHeight;
varying vec2 vUv;
varying vec3 vNormal;
varying float vHeight;
void main() {
  vec3 p = aPosition;
  p.z *= uCurlHeight;
  vec2 projected = vec2(uPage.x + p.x * uPage.z * uDirection, uPage.y + p.y * uPage.w);
  float height = max(0.0, p.z);
  float perspective = 1.0 - height * .10 * (1.0 - uShadow);
  projected.x += height * .14 * uShadow;
  projected.y = uPage.y + p.y * uPage.w * (1.0 - height * .22 * (1.0 - uShadow));
  projected.y += height * (.025 - .12 * uShadow);
  gl_Position = vec4(projected, -.20 - height * .45 - uLayer * .002, perspective);
  vUv = aUv;
  vNormal = vec3(aNormal.x * uDirection, aNormal.y, aNormal.z);
  vHeight = height;
}
