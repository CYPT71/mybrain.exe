precision mediump float;

attribute vec2 aPosition;
uniform mediump float uHover;
uniform mediump float uTime;
varying vec2 vUv;
varying float vWave;
void main() {
  vUv = aPosition;
  float edge = 1.0 - abs(aPosition.x * 2.0 - 1.0);
  float wave = sin(aPosition.y * 12.566 + uTime * .0012) * uHover * .009;
  float contour = sin(aPosition.y * 3.14159) * edge * uHover;
  float x = (aPosition.x - .5) * 2.0 + wave;
  float y = (.5 - aPosition.y) * 2.0 + contour * .005;
  gl_Position = vec4(x, y, 0.0, 1.0);
  vWave = wave + contour * .35;
}
