precision mediump float;
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform mediump float uDirection;
uniform mediump float uShadow;
uniform mediump float uProgress;
uniform mediump float uShadowOpacity;
uniform mediump vec3 uPaperColor;
varying vec2 vUv;
varying vec3 vNormal;
varying float vHeight;
void main() {
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  if (uShadow > .5) {
    float opacity = sin(uProgress * 3.14159265) * uShadowOpacity * smoothstep(0.0, .025, edge);
    gl_FragColor = vec4(.19, .105, .055, opacity);
    return;
  }
  // uDirection=-1 mirrors x in the vertex shader, reversing triangle winding,
  // so gl_FrontFacing is inverted for backward turns.
  bool front = uDirection > 0.0 ? gl_FrontFacing : !gl_FrontFacing;
  vec2 uv = vec2(front ? vUv.x : 1.0 - vUv.x, vUv.y);
  if (uDirection < 0.0) uv.x = 1.0 - uv.x;
  vec4 paper = front ? texture2D(uFront, uv) : texture2D(uBack, uv);
  vec3 color = paper.rgb * uPaperColor;
  color = mix(vec3(.86), color, smoothstep(0.0, .001 + abs(normalize(vNormal).z) * .0003, edge));
  gl_FragColor = vec4(color, 1.0);
}
