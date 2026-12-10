precision mediump float;

attribute vec2 aPosition;
uniform mediump float uTime;
varying vec2 vUv;
void main() { vUv = aPosition; gl_Position = vec4(aPosition * 2.0 - 1.0, 0.0, 1.0); }
