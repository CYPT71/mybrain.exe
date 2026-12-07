precision mediump float;
uniform vec2 uResolution;
uniform vec2 uBall;
uniform vec2 uTrash;
float ellipse(vec2 point, vec2 radius) { return length(point / radius); }
float box(vec2 point, vec2 halfSize) { vec2 distance = abs(point) - halfSize; return length(max(distance, 0.0)) + min(max(distance.x, distance.y), 0.0); }
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 ball = vec2(uBall.x, 1.0 - uBall.y);
  vec2 trash = vec2(uTrash.x, 1.0 - uTrash.y);
  vec3 colour = vec3(0.0);
  float alpha = 0.0;
  float lift = clamp((ball.y - .052) / .75, 0.0, 1.0);
  float shadow = 1.0 - smoothstep(.0, 1.0, ellipse(uv - vec2(ball.x, .052), vec2(.095 + lift * .08, .014 + lift * .012)));
  colour = mix(colour, vec3(.045, .025, .012), shadow);
  alpha = max(alpha, shadow * (.34 - lift * .19));
  vec2 canPoint = uv - trash;
  float body = 1.0 - smoothstep(-.004, .006, box(canPoint + vec2(0.0, .027), vec2(.032, .061)));
  float rim = 1.0 - smoothstep(.0, .013, abs(ellipse(canPoint - vec2(0.0, .038), vec2(.043, .013)) - 1.0));
  float opening = 1.0 - smoothstep(.0, 1.0, ellipse(canPoint - vec2(0.0, .038), vec2(.033, .008)));
  vec3 metal = mix(vec3(.10, .105, .10), vec3(.60, .57, .49), clamp(.5 - canPoint.x * 8.0, 0.0, 1.0));
  colour = mix(colour, metal, body);
  colour = mix(colour, vec3(.72, .67, .55), rim);
  colour = mix(colour, vec3(.035, .03, .023), opening);
  alpha = max(alpha, max(body, rim));
  gl_FragColor = vec4(colour, alpha);
}
