attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUv;
uniform mediump vec4 uRect;
uniform mediump vec2 uTravel;
uniform mediump float uShadow;
uniform mediump float uDepth;
varying vec2 vUv;
varying vec3 vNormal;
void main() {
  vec3 p = aPosition;
  vec2 projected = vec2(uRect.x + p.x * uRect.z, uRect.y + p.y * uRect.w);
  projected += uTravel;
  projected += vec2(.07, -.055) * max(0., p.z) * uShadow;
  gl_Position = vec4(projected, uShadow > .5 ? .9 : clamp(-p.z * uDepth, -.85, .85), 1.);
  vUv = aUv;
  vNormal = aNormal;
}
