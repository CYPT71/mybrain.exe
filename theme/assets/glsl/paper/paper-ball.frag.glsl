precision mediump float;
uniform mediump float uSeed;
varying vec3 vNormal;
varying vec3 vPosition;
uniform vec3 uColor;

void main() {
  vec3 normal = normalize(vNormal);
  float light = .4 + .6 * max(0.0, dot(normal, normalize(vec3(-.6, .8, 1.2))));
  float grain = fract(sin(dot(vPosition.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5);
  vec3 paper = uColor;
  gl_FragColor = vec4(paper * light + grain * .018, 1.0);
}
