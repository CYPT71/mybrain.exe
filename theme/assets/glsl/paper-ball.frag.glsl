precision mediump float;
varying vec3 vSurface;
varying vec3 vNormal;
varying float vFold;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 normal = normalize(vNormal);
  float diffuse = max(0.0, dot(normal, normalize(vec3(-.5, .65, .8))));
  float crease = smoothstep(.83, .91, vFold);
  float grain = hash(floor(vSurface * 130.0)) - .5;
  vec3 paper = vec3(.64, .60, .51) + diffuse * vec3(.33, .32, .29) + crease * .055 + grain * .035;
  gl_FragColor = vec4(paper, 1.0);
}
