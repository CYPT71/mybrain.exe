precision mediump float;

uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uProgress;
uniform float uTime;
varying vec2 vUv;

void main() {
  float progress = clamp(uProgress, 0.0, 1.0);
  float crumple = smoothstep(0.14, 0.83, progress);
  vec2 point = vUv - 0.5;
  point.x *= uResolution.x / uResolution.y;

  vec2 pointer = (uPointer - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
  vec2 center = mix(vec2(-0.02, 0.035), pointer, 0.12);
  vec2 offset = point - center;
  float radius = mix(1.16, 0.17, crumple);
  float distanceToCenter = length(offset);
  float silhouette = 1.0 - smoothstep(radius - 0.025, radius + 0.035, distanceToCenter);
  float angle = atan(offset.y, offset.x);

  float broadCreases = abs(sin(angle * 5.0 + distanceToCenter * 18.0 + progress * 7.0));
  float fineCreases = abs(sin(angle * 9.0 - distanceToCenter * 31.0 - progress * 4.0));
  float crease = max(
    smoothstep(0.91, 0.99, broadCreases),
    smoothstep(0.955, 0.998, fineCreases)
  );
  float creaseStrength = smoothstep(0.2, 0.68, progress);
  float highlight = pow(max(0.0, 1.0 - distanceToCenter / max(radius, 0.001)), 7.0);
  float lightSweep = 0.5 + 0.5 * sin(angle * 2.0 + uTime * 2.1 + uPointer.x * 2.0);
  float alpha = silhouette * (crease * creaseStrength * 0.29 + highlight * (0.08 + lightSweep * 0.08));
  alpha *= smoothstep(0.035, 0.22, progress);

  vec3 creaseInk = vec3(0.25, 0.15, 0.075);
  vec3 paperLight = vec3(1.0, 0.91, 0.72);
  vec3 colour = mix(creaseInk, paperLight, highlight * 0.82 + lightSweep * 0.08);
  gl_FragColor = vec4(colour, clamp(alpha, 0.0, 0.36));
}
