precision mediump float;
uniform mediump float uProgress;
uniform mediump float uDirection;
uniform float uTime;
varying vec2 vUv;
varying float vBend;
varying float vDepth;

float gaussian(float value, float center, float width) {
  float distance = (value - center) / width;
  return exp(-distance * distance);
}

void main() {
  float directionProgress = uDirection > 0.0 ? uProgress : 1.0 - uProgress;
  float foldCenter = mix(.96, .12, directionProgress);
  float fold = gaussian(vUv.x, foldCenter, .09 + vBend * .08) * sin(uProgress * 3.14159265);
  float rim = smoothstep(.0, .055, vUv.x) * smoothstep(.0, .055, 1.0 - vUv.x);
  float grain = fract(sin(dot(vUv * vec2(223.17, 147.31), vec2(12.9898, 78.233)) + uTime * .002) * 43758.5453) - .5;
  float shade = fold * (.42 + vBend * .42) + (1.0 - rim) * .12;
  // Light stays on the window side, independently of navigation direction.
  float highlight = gaussian(vUv.x, foldCenter - .035, .025) * vBend * .34;
  vec3 ink = mix(vec3(.18, .105, .047), vec3(.98, .84, .54), highlight);
  float alpha = clamp(shade + highlight + abs(grain) * .022 * vBend, 0.0, .55);
  gl_FragColor = vec4(ink, alpha * sin(uProgress * 3.14159265));
}
