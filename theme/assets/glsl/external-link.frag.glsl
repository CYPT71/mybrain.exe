precision mediump float;
  uniform vec2 resolution;
  uniform float time;
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    float grain = sin(uv.x * 130. + sin(uv.y * 19. + time * .24) * 5.) * .5 + .5;
    float sweep = .5 + .5 * sin(uv.x * 5. - uv.y * 3. + time * .48);
    float sheen = sweep * .1;
    float edge = smoothstep(.0, .18, uv.y) * smoothstep(.0, .18, 1. - uv.y);
    vec3 wood = mix(vec3(.12, .047, .017), vec3(.34, .14, .045), grain);
    vec3 brass = vec3(.76, .48, .12) * (sheen + .13);
    vec3 colour = mix(wood + brass, vec3(.16, .06, .018), 1. - edge);
    gl_FragColor = vec4(colour, .92);
  }
