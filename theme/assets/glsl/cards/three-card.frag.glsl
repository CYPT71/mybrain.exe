uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  varying vec2 vUv;
  varying float vDepth;
  varying vec3 vSurfaceNormal;

  // Analytic ray / sphere intersections give the card's surface a reflected
  // environment, rather than a flat animated colour gradient.
  float intersectSphere(vec3 origin, vec3 direction, vec3 center, float radius) {
    vec3 offset = origin - center;
    float projection = dot(offset, direction);
    float discriminant = projection * projection - dot(offset, offset) + radius * radius;
    if (discriminant < 0.0) return -1.0;
    return -projection - sqrt(discriminant);
  }

  vec3 traceMetalReflection(vec3 origin, vec3 direction) {
    vec3 horizon = mix(vec3(0.012, 0.035, 0.085), vec3(0.15, 0.42, 0.76), direction.y * 0.5 + 0.5);
    float warmHit = intersectSphere(origin, direction, vec3(-0.72, 0.42, 1.5), 0.26);
    float coolHit = intersectSphere(origin, direction, vec3(0.68, -0.25, 1.25), 0.4);
    if (warmHit > 0.0) horizon += vec3(1.0, 0.42, 0.08) * 1.5;
    if (coolHit > 0.0) horizon += vec3(0.24, 0.8, 1.0) * 0.85;
    return horizon;
  }

  void main() {
    vec2 uv = vUv - 0.5;
    uv.x *= uResolution.x / uResolution.y;
    vec2 pointer = (uPointer - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
    float rippleX = sin(uv.y * 15.0 + uTime * 0.45 + pointer.x * 3.0) * 0.12;
    float rippleY = cos(uv.x * 13.0 - uTime * 0.35 + pointer.y * 3.0) * 0.1;
    vec3 meshNormal = normalize(vSurfaceNormal);
    vec3 normal = normalize(vec3(rippleX, rippleY, 1.0) + meshNormal * .18);
    vec3 viewDirection = normalize(vec3(uv * 0.22, 1.0));
    vec3 reflectedRay = reflect(-viewDirection, normal);
    vec3 reflection = traceMetalReflection(vec3(uv, 0.0), reflectedRay);
    // The virtual light is anchored to the page viewport. Scrolling moves the
    // reflected environment across the card without introducing a visible orb.
    vec3 movingLight = normalize(vec3(pointer * 0.7 + vec2(-0.1, 0.18), 1.0));
    float light = max(dot(normal, movingLight), 0.0);
    float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0);
    float grain = sin(uv.x * 110.0 + uv.y * 37.0) * 0.5 + 0.5;
    vec3 base = vec3(0.012, 0.042, 0.095) + vec3(0.015, 0.055, 0.11) * grain;
    vec3 color = base;
    color += reflection * (0.14 + fresnel * 0.28);
    color += vec3(0.08, 0.32, 0.62) * light * 0.34;
    color += pow(light, 20.0) * vec3(0.65, 0.86, 1.0) * 0.42;
    color += vec3(.08, .16, .24) * clamp(vDepth * 5.0, 0.0, 1.0) * .22;
    gl_FragColor = vec4(color, 1.0);
  }
