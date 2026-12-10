// WebAssembly kernel for the ink experience. Build with Emscripten when its
// toolchain is available; the browser uses the matching GLSL/WebGL path now.
#include <cmath>
#include <cstdint>
namespace { float fract(float v) { return v - std::floor(v); } float hash(float x, float y) { return fract(std::sin(x * 41.17F + y * 289.31F) * 43758.54F); } }
extern "C" std::uint8_t ink_alpha(float x, float y, float progress) {
  const float alpha = hash(std::floor(x * .72F), std::floor(y * .72F)) > .70F ? .055F : 0.0F;
  return static_cast<std::uint8_t>(alpha * progress * 255.0F);
}
