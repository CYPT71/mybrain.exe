precision mediump float;
uniform sampler2D uCoverTexture;
uniform sampler2D uLeft;
uniform sampler2D uRight;
uniform vec3 uCover;
uniform mediump float uShadow;
// Light of the room (scene/room-light.js): window by day, desk lamp at night.
uniform vec3 uLightDirection;
uniform vec3 uLightColor;
varying vec2 vUv;
varying vec3 vNormal;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.17, 289.31))) * 43758.54); }
float noise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(c), hash(c + vec2(1., 0.)), f.x), mix(hash(c + vec2(0., 1.)), hash(c + vec2(1., 1.)), f.x), f.y);
}
void main() {
  if (uShadow > .5) { gl_FragColor = vec4(0., 0., 0., .08); return; }
  float role = floor(vUv.x / 2.);
  vec2 uv = vec2(vUv.x - role * 2., vUv.y);
  // Leather boards: a fine pebble grain over a broader mottling, procedural (no image).
  vec3 color = uCover * (.9 + (noise(vUv * 420.) * .6 + noise(vUv * 90.) * .4) * .16);
  if (role < .5) color = texture2D(uCoverTexture, uv).rgb;
  else if (role < 1.5) color = texture2D(uLeft, uv).rgb;
  else if (role < 2.5) color = texture2D(uRight, uv).rgb;
  else if (role > 4.5) color = vec3(.87, .69, .35);
  else if (role > 3.5) color = vec3(.98) * (.985 + .015 * step(.5, fract(uv.y * 150.)));
  vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  float light = .74 + .26 * max(0., dot(normal, normalize(uLightDirection)));
  // Printed paper stays neutral white. Strong leather lighting belongs only
  // to the boards/gilding; printed cover ink keeps its contrast as well.
  bool paper = role < 2.5 || (role > 3.5 && role < 4.5);
  gl_FragColor = vec4(paper ? color : color * light * uLightColor, 1.);
}
