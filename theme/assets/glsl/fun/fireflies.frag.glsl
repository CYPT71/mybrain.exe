precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
// Beginner-friendly companion effect, available in the local shader workshop.
const vec3 LIGHT_COLOR = vec3(.55, 1., .68);
const float SPEED = .4;
void main() {
  vec2 p = (vUv - .5) * vec2(uResolution.x / max(1., uResolution.y), 1.);
  float light = 0.;
  for (int i = 0; i < 16; i++) {
    float seed = float(i);
    vec2 center = vec2(sin(seed * 3.7 + uTime * SPEED), cos(seed * 2.3 + uTime * SPEED * .7)) * .42;
    light += exp(-length(p - center) * 110.) * (.5 + .5 * sin(uTime + seed));
  }
  gl_FragColor = vec4(LIGHT_COLOR * light, min(1., light));
}
