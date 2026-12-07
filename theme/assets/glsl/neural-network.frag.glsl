uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uRotation;
  varying vec2 vUv;
  float countFor(int layer) { return layer == 1 || layer == 2 ? 5.0 : 4.0; }

  // Four depth slices of a stylised cerebral volume.  The alternating sides,
  // the central gap and the varying height form two hemispheres rather than
  // the columns of a conventional neural-network diagram.
  vec2 node(int layer, int index) {
    float item = float(index);
    float depth = float(layer) / 3.0 - 0.5;
    float side = mod(item, 2.0) * 2.0 - 1.0;
    float row = floor(item * 0.5);
    float x = side * (0.20 + row * 0.12) + sin(float(layer) * 2.1 + item) * 0.035;
    float y = (row - 0.92) * 0.31 + cos(float(layer) * 1.7 + item) * 0.075;
    float rotatedX = x * cos(uRotation) + depth * sin(uRotation) * 0.52;
    float rotatedDepth = depth * cos(uRotation) - x * sin(uRotation) * 0.55;
    vec2 parallax = (uPointer - 0.5) * vec2(0.13, 0.08) * (0.65 + depth * 0.3);
    return vec2(rotatedX, y) * (1.0 - rotatedDepth * 0.17) + parallax;
  }
  vec2 segment(vec2 point, vec2 start, vec2 end) {
    vec2 direction = end - start;
    float progress = clamp(dot(point - start, direction) / dot(direction, direction), 0.0, 1.0);
    return vec2(length(point - start - direction * progress), progress);
  }
  void main() {
    vec2 point = vUv - 0.5; point.x *= uResolution.x / uResolution.y;
    float links = 0.0; float pulses = 0.0; float nodes = 0.0;
    for (int layer = 0; layer < 3; layer++) for (int sourceIndex = 0; sourceIndex < 5; sourceIndex++) for (int targetIndex = 0; targetIndex < 5; targetIndex++) {
      if (float(sourceIndex) < countFor(layer) && float(targetIndex) < countFor(layer + 1)) {
        float reveal = smoothstep(float(layer) * 0.72, float(layer) * 0.72 + 0.42, mod(uTime, 4.0));
        vec2 hit = segment(point, node(layer, sourceIndex), node(layer + 1, targetIndex));
        float line = exp(-hit.x * 115.0); float travel = fract(uTime * 0.18 + float(layer * 17 + sourceIndex * 5 + targetIndex) * 0.071);
        links += line * reveal; pulses += line * reveal * exp(-pow((hit.y - travel) * 15.0, 2.0));
      }
    }
    for (int layer = 0; layer < 4; layer++) for (int index = 0; index < 5; index++) if (float(index) < countFor(layer)) {
      float reveal = smoothstep(float(layer) * 0.72, float(layer) * 0.72 + 0.42, mod(uTime, 4.0));
      float activation = 0.42 + 0.58 * (sin(uTime * 1.5 + float(layer * 5 + index) * 1.73) * 0.5 + 0.5);
      nodes += exp(-length(point - node(layer, index)) * 105.0) * activation * reveal;
    }

    // A soft anatomical silhouette: two oval hemispheres, a narrow
    // interhemispheric fissure and subtle folded cortical bands.
    float leftHemisphere = length((point - vec2(-0.22, 0.01)) / vec2(0.52, 0.60));
    float rightHemisphere = length((point - vec2(0.22, 0.01)) / vec2(0.52, 0.60));
    float cerebralShape = 1.0 - smoothstep(0.91, 1.04, min(leftHemisphere, rightHemisphere));
    float fissure = exp(-pow(point.x * 18.0, 2.0)) * smoothstep(-0.50, 0.38, point.y);
    float folds = sin(point.y * 29.0 + sin(point.x * 10.0) * 2.4) * 0.5 + 0.5;
    float cortex = cerebralShape * (0.055 + folds * 0.075) * (1.0 - fissure * 0.72);
    float rim = cerebralShape * (1.0 - smoothstep(0.75, 1.0, min(leftHemisphere, rightHemisphere)));
    vec3 colour = vec3(0.004, 0.009, 0.028);
    colour += vec3(0.025, 0.13, 0.30) * cortex;
    colour += vec3(0.04, 0.26, 0.56) * rim * 0.32;
    colour += vec3(0.015, 0.13, 0.42) * links + vec3(0.04, 0.72, 1.0) * pulses + vec3(0.45, 0.92, 1.0) * nodes;
    gl_FragColor = vec4(colour, 1.0);
  }
