precision mediump float;
uniform mediump float uSeed;
varying vec3 vNormal;
varying vec3 vPosition;
varying float vFold;

void main() {
  vec3 normal = normalize(vNormal);
  float light = .4 + .6 * max(0.0, dot(normal, normalize(vec3(-.6, .8, 1.2))));
  float crease = smoothstep(-.075, .035, vFold);
  float grain = fract(sin(dot(vPosition.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5);
  vec3 paper = mix(vec3(.64, .54, .39), vec3(.99, .95, .83), crease * .55 + .45);
  gl_FragColor = vec4(paper * light + grain * .018, 1.0);
}
