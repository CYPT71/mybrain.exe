precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
// A brief trail of gilded dust follows the book towards the reading desk.
void main() {
  vec2 p = (vUv - .5) * vec2(uResolution.x / max(1., uResolution.y), 1.);
  float glow = 0.;
  for (int i = 0; i < 22; i++) {
    float f = float(i);
    float age = fract(uTime * .23 + f * .618);
    vec2 center = vec2(sin(f * 2.4 + age * 2.) * (.12 + age * .28), -.15 + age * .55);
    vec2 q = p - center;
    float star = exp(-length(q) * 260.) + .3 * exp(-abs(q.x) * 1300. - abs(q.y) * 100.);
    glow += star * sin(age * 3.14159);
  }
  float alpha = min(.65, glow) * smoothstep(0., .4, uTime);
  gl_FragColor = vec4(vec3(1., .78, .36) * alpha, alpha);
}
