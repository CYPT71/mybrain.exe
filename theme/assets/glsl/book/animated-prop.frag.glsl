precision mediump float;
uniform sampler2D uCoverTexture;
uniform sampler2D uLeft;
uniform sampler2D uRight;
uniform vec3 uCover;
uniform mediump float uShadow;
varying vec2 vUv;
varying vec3 vNormal;
void main() {
  if (uShadow > .5) { gl_FragColor = vec4(0., 0., 0., .08); return; }
  float role = floor(vUv.x / 2.);
  vec2 uv = vec2(vUv.x - role * 2., vUv.y);
  vec3 color = uCover;
  if (role < .5) color = texture2D(uCoverTexture, uv).rgb;
  else if (role < 1.5) color = texture2D(uLeft, uv).rgb;
  else if (role < 2.5) color = texture2D(uRight, uv).rgb;
  else if (role > 4.5) color = vec3(.87, .69, .35);
  else if (role > 3.5) color = vec3(.98) * (.985 + .015 * step(.5, fract(uv.y * 150.)));
  vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  float light = .78 + .22 * max(0., dot(normal, normalize(vec3(-.4,.65,1.))));
  // Printed paper stays neutral white. Strong leather lighting belongs only
  // to the boards/gilding; printed cover ink keeps its contrast as well.
  bool paper = role < 2.5 || (role > 3.5 && role < 4.5);
  gl_FragColor = vec4(color * (paper ? 1. : light), 1.);
}
