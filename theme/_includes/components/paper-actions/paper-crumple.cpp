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
  const float roll = smoothstep(0.34F, 0.9F, progress);
  const float flutter = std::sin(progress * 42.0F) * std::exp(-progress * 4.5F) *
                        (1.0F - smoothstep(0.34F, 0.78F, progress));
  const float settleWindow = smoothstep(0.72F, 0.78F, progress) *
                             (1.0F - smoothstep(0.93F, 1.0F, progress));
  const float settleTime = std::max(0.0F, progress - 0.75F);
  const float rebound = std::sin(settleTime * 39.0F) * std::exp(-settleTime * 8.0F) * settleWindow;
  const float lift = 0.58F * anticipation + 0.16F * std::max(0.0F, flutter) +
                     0.12F * std::abs(rebound);

  return {
      lift,
      gather,
      crumple,
      -5.0F * anticipation + 12.0F * gather + 16.0F * crumple + 22.0F * roll +
          1.8F * flutter + 2.0F * rebound,
      -5.0F * anticipation + 52.0F * gather + 28.0F * roll + 5.0F * rebound,
      -1.0F * gather + 74.0F * roll + 4.0F * rebound,
      1.0F - 0.92F * roll + 0.012F * rebound,
      1.2F * gather + 5.2F * roll + 0.3F * rebound,
      -2.0F * anticipation + 2.4F * roll - 0.4F * std::abs(rebound),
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
