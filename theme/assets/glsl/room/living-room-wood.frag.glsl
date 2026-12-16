precision mediump float;
    // The walnut desk itself: boards, seams, grain, pores, knots and scratches.
    // None of it moves, so it is drawn once into a texture (again only on resize)
    // and living-room.frag.glsl adds the moving light on top every frame.
    // rgb = varnished wood; a = fibre highlight mask for the anisotropic varnish.
    uniform vec2 resolution;

    float hash(vec2 point) {
      return fract(sin(dot(point, vec2(41.17, 289.31))) * 43758.54);
    }

    float noise(vec2 point) {
      vec2 cell = floor(point);
      vec2 blend = fract(point);
      blend = blend * blend * (3.0 - 2.0 * blend);
      float lower = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x);
      float upper = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), blend.x);
      return mix(lower, upper, blend.y);
    }

    float fbm(vec2 point) {
      float value = 0.0;
      float amplitude = 0.5;
      for (int octave = 0; octave < 4; octave++) {
        value += amplitude * noise(point);
        point = point * 2.03 + vec2(17.1, 9.2);
        amplitude *= 0.5;
      }
      return value;
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy * 2.0 - resolution) / resolution.y;
      float aspect = resolution.x / resolution.y;

      float boardCoordinate = (uv.x + aspect) / 1.4;
      float boardIndex = floor(boardCoordinate);
      float boardPhase = fract(boardCoordinate);
      float seamDistance = min(boardPhase, 1.0 - boardPhase);
      float seam = 1.0 - smoothstep(0.0, 0.012, seamDistance);
      float boardTint = (hash(vec2(boardIndex, 4.0)) - 0.5) * 0.045;
      float broadVariation = fbm(vec2(boardIndex * 2.1 + boardPhase * 2.4, uv.y * 1.15));
      float warp = (broadVariation - 0.5) * 0.14 + sin(boardCoordinate * 1.6) * 0.016;
      float grainPosition = uv.y + warp;
      float grainWarp = fbm(vec2(boardIndex * 2.7 + boardPhase * 1.8, uv.y * 1.7)) - 0.5;
      float cathedral = sin((grainPosition + sin(boardPhase * 3.14159) * 0.12) * 22.0 + grainWarp * 6.0);
      float broadGrain = sin(grainPosition * 48.0 + grainWarp * 10.0);
      float fineGrain = sin(grainPosition * 188.0 + (fbm(vec2(boardPhase * 7.0, uv.y * 4.5)) - 0.5) * 14.0);
      float pores = fbm(vec2(boardCoordinate * 34.0, grainPosition * 15.0));
      float poreSpecks = step(0.91, hash(floor(vec2(boardCoordinate * 92.0, grainPosition * 31.0))));
      float knotX = 0.18 + hash(vec2(boardIndex, 19.0)) * 0.64;
      float knotY = (hash(vec2(boardIndex, 23.0)) - 0.5) * 1.2;
      vec2 knotPoint = vec2((boardPhase - knotX) * 2.3, (uv.y - knotY) * 0.72);
      float knotRadius = length(knotPoint);
      float knotPresence = smoothstep(0.76, 0.94, hash(vec2(boardIndex, 29.0)));
      float knotRings = sin(knotRadius * 118.0 + grainWarp * 3.0) * exp(-knotRadius * 12.0) * knotPresence;
      float tone = clamp(
        0.5 + (broadVariation - 0.5) * 0.38 + cathedral * 0.14 + broadGrain * 0.14 +
        fineGrain * 0.055 + (pores - 0.5) * 0.12 + boardTint - seam * 0.22 -
        poreSpecks * 0.065 + knotRings * 0.08 - exp(-knotRadius * 18.0) * knotPresence * 0.13,
        0.14,
        0.86
      );
      vec3 wood = mix(vec3(0.052, 0.012, 0.003), vec3(0.50, 0.22, 0.072), tone);
      float scratchField = fbm(vec2(boardCoordinate * 148.0, grainPosition * 2.8));
      float hairlineScratch = smoothstep(0.79, 0.85, scratchField) * (1.0 - smoothstep(0.85, 0.92, scratchField));
      wood += vec3(0.045, 0.021, 0.008) * hairlineScratch;

      // Long fibres catch the varnish in a direction, not as a flat glow.
      float fibre = .5 + .5 * sin(grainPosition * 48.0 + grainWarp * 10.0);
      gl_FragColor = vec4(wood, pow(fibre, 8.0) * (1.0 - seam));
    }
