// Library shelf (library/library-shelf-webgl.js): unit models placed in CSS pixels.
// World space is the shelf's padding box: x right, y up (minus the CSS top), z toward the reader.
attribute vec3 aPosition;
attribute vec3 aNormal;
uniform mat4 uViewProjection;
uniform vec3 uScale;
uniform vec3 uOffset;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vLocal = aPosition;
  vWorld = aPosition * uScale + uOffset;
  // Axis-aligned faces scaled by positive factors keep their normal (dividing by the scale would
  // make tiny vectors that mediump cannot normalize on mobile GPUs).
  vNormal = aNormal;
  gl_Position = uViewProjection * vec4(vWorld, 1.0);
}
