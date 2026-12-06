// Build from the repository root with:
// g++ -std=c++17 -O2 theme/_includes/components/paper-actions/paper-crumple.cpp -o /tmp/paper-crumple-generator && /tmp/paper-crumple-generator > theme/assets/js/paper-crumple-motion.js

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>

namespace {

float smoothstep(float edge0, float edge1, float value) {
  const float t = std::clamp((value - edge0) / (edge1 - edge0), 0.0F, 1.0F);
  return t * t * (3.0F - 2.0F * t);
}

struct Pose {
  float lift;
  float fold;
  float crumple;
  float tiltX;
  float foldY;
  float spin;
  float scale;
  float driftX;
  float driftY;
  float opacity;
  float round;
};

Pose poseAt(float progress) {
  const float anticipation = smoothstep(0.0F, 0.11F, progress) *
                             (1.0F - smoothstep(0.22F, 0.38F, progress));
  const float gather = smoothstep(0.035F, 0.34F, progress);
  const float crumple = smoothstep(0.22F, 0.68F, progress);
  const float roll = smoothstep(0.52F, 0.96F, progress);
  const float flutter = std::sin(progress * 42.0F) * std::exp(-progress * 4.5F) *
                        (1.0F - smoothstep(0.34F, 0.78F, progress));
  const float settleWindow = smoothstep(0.72F, 0.78F, progress) *
                             (1.0F - smoothstep(0.93F, 1.0F, progress));
  const float settleTime = std::max(0.0F, progress - 0.75F);
  const float rebound = std::sin(settleTime * 39.0F) * std::exp(-settleTime * 8.0F) * settleWindow;
  const float lift = 0.78F * anticipation + 0.22F * std::max(0.0F, flutter) +
                     0.16F * std::abs(rebound);

  return {
      lift,
      gather,
      crumple,
      -8.0F * anticipation + 18.0F * gather + 29.0F * crumple + 35.0F * roll +
          2.8F * flutter + 3.0F * rebound,
      -8.0F * anticipation + 68.0F * gather + 116.0F * roll + 10.0F * rebound,
      -2.0F * gather + 350.0F * roll + 7.0F * rebound,
      1.0F - 0.95F * roll + 0.018F * rebound,
      2.2F * gather + 32.0F * roll + 0.45F * rebound,
      -4.0F * anticipation + 13.0F * roll - 0.7F * std::abs(rebound),
      1.0F - smoothstep(0.94F, 1.0F, progress),
      100.0F * roll,
  };
}

void printPose(const Pose& pose) {
  std::cout << "{\"lift\":" << pose.lift
            << ",\"fold\":" << pose.fold
            << ",\"crumple\":" << pose.crumple
            << ",\"tiltX\":" << pose.tiltX
            << ",\"foldY\":" << pose.foldY
            << ",\"spin\":" << pose.spin
            << ",\"scale\":" << pose.scale
            << ",\"driftX\":" << pose.driftX
            << ",\"driftY\":" << pose.driftY
            << ",\"opacity\":" << pose.opacity
            << ",\"round\":" << pose.round << '}';
}

}  // namespace

int main() {
  constexpr int frameCount = 61;
  std::cout << "export default [\n" << std::fixed << std::setprecision(4);
  for (int frame = 0; frame < frameCount; ++frame) {
    if (frame > 0) std::cout << ",\n";
    printPose(poseAt(static_cast<float>(frame) / (frameCount - 1)));
  }
  std::cout << "\n];\n";
}
