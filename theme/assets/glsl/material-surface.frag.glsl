precision mediump float;
uniform mediump float uHover;
uniform mediump float uTime;
uniform vec3 uTone;
uniform float uDaylight;
uniform vec2 uLight;
varying vec2 vUv;
varying float vWave;
float hash(vec2 point) { return fract(sin(dot(point, vec2(41.31, 289.17))) * 43758.5453); }

void main() {
  float grain = hash(floor(vUv * vec2(280.0, 420.0)) + uTime * .0001) - .5;
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float rim = 1.0 - smoothstep(.0, .09, edge);
  float lightPath = mix(.22, .78, uLight.x);
  float sheen = pow(max(0.0, 1.0 - abs(vUv.x - mix(lightPath, .52, uHover)) * 2.6), 5.0) * (.22 + uHover * .78);
  vec3 nightTone = vec3(1.18, .62, .29);
  vec3 roomTone = mix(nightTone, vec3(1.0, .93, .78), uDaylight);
  vec3 color = mix(uTone * .28, uTone * 1.18, .55 + sheen * .42) * roomTone;
  float alpha = .10 + rim * .12 + abs(grain) * .065 + sheen * .16 + abs(vWave) * 2.4;
  gl_FragColor = vec4(color, alpha);
}
