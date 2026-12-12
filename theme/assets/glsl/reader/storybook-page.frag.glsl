precision mediump float;
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform mediump float uDirection;
uniform mediump float uShadow;
uniform mediump float uProgress;
uniform mediump float uTextured;
varying vec2 vUv;
varying vec3 vNormal;
varying float vHeight;
void main() {
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  if (uShadow > .5) {
    float opacity = sin(uProgress * 3.14159265) * .23 * smoothstep(0.0, .025, edge);
    gl_FragColor = vec4(.19, .105, .055, opacity);
    return;
  }
  bool front = (uDirection > 0.0) == gl_FrontFacing;
  vec2 uv = vec2(front ? vUv.x : 1.0 - vUv.x, vUv.y);
  vec4 paper = front ? texture2D(uFront, uv) : texture2D(uBack, uv);
  paper.rgb = mix(vec3(.958, .928, .861), paper.rgb, uTextured);
  vec3 normal = normalize(vNormal) * (front ? 1.0 : -1.0);
  float diffuse = max(0.0, dot(normal, normalize(vec3(-.48, .55, 1.0))));
  float light = .86 + .14 * diffuse;
  float grain = (fract(sin(dot(vUv * 900.0, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012;
  vec3 color = paper.rgb * light + grain;
  color = mix(vec3(.67, .49, .24), color, smoothstep(0.0, .0025, edge));
  gl_FragColor = vec4(color, 1.0);
}
