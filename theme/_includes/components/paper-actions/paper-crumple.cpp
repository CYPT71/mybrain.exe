// Build from the repository root with:
// g++ -std=c++17 -O2 theme/_includes/components/paper-actions/paper-crumple.cpp -o /tmp/paper-crumple-generator && /tmp/paper-crumple-generator > theme/assets/js/paper-crumple-motion.js

#include <algorithm>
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
  const float lift = smoothstep(0.0F, 0.12F, progress) *
                     (1.0F - smoothstep(0.28F, 0.48F, progress));
  const float fold = smoothstep(0.06F, 0.38F, progress);
  const float crumple = smoothstep(0.24F, 0.70F, progress);
  const float roll = smoothstep(0.48F, 0.90F, progress);

  return {
      lift,
      fold,
      crumple,
      -12.0F * lift + 24.0F * fold + 28.0F * crumple + 37.0F * roll,
      -10.0F * lift + 78.0F * fold + 115.0F * roll,
      -2.0F * fold + 345.0F * roll,
      1.0F - 0.95F * roll,
      3.0F * fold + 34.0F * roll,
      -5.0F * lift + 15.0F * roll,
      1.0F - smoothstep(0.87F, 1.0F, progress),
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
