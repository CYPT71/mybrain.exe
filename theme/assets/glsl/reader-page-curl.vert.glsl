precision mediump float;

attribute vec2 aPosition;
uniform mediump float uProgress;
uniform mediump float uDirection;
varying vec2 vUv;
varying float vBend;
varying float vDepth;

void main() {
  vUv = aPosition;
  float hingeDistance = uDirection > 0.0 ? aPosition.x : 1.0 - aPosition.x;
  float turn = sin(uProgress * 3.14159265);
  float wave = sin(hingeDistance * 3.14159265) * turn;
  float edgeLift = pow(hingeDistance, 1.65) * turn;
  float x = (aPosition.x - .5) * 2.0 + uDirection * wave * .085;
  float y = (.5 - aPosition.y) * 2.0 + sin(aPosition.y * 9.42477) * wave * .018;
  float z = wave * .18 + edgeLift * .075;
  float perspective = 1.0 / (1.0 - z * .38);
  gl_Position = vec4(x * perspective, y * perspective, 0.0, 1.0);
  vBend = wave;
  vDepth = z;
}
