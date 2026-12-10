precision mediump float;
uniform mediump float uTime;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
void main() {
  vec2 point = vUv * 2.0 - 1.0;
  float radius = length(point);
  if (radius > .94) discard;
  float z = sqrt(max(.0, .94 * .94 - radius * radius));
  vec3 normal = normalize(vec3(point.x + sin(point.y * 16.0 + uTime * .006) * .045, point.y, z));
  vec3 light = normalize(vec3(-.45, -.62, .78));
  float diffuse = max(.0, dot(normal, light));
  float wrinkles = sin(atan(point.y, point.x) * 9.0 + radius * 31.0 - uTime * .009) * .5 + .5;
  wrinkles *= smoothstep(.12, .88, radius) * .32;
  float grain = hash(floor(point * 92.0)) - .5;
  vec3 paper = vec3(.78, .72, .62) + diffuse * vec3(.24, .22, .18) + wrinkles * vec3(.18, .15, .11) + grain * .09;
  float alpha = smoothstep(.95, .86, radius);
  gl_FragColor = vec4(paper, alpha);
}
