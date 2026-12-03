// Compile with Emscripten when a WebAssembly validation step is desired:
// emcc shader-compiler.cpp -O3 -s EXPORTED_FUNCTIONS='["_validate_shader"]' -o shader-compiler.js
// The live visual uses WebGL's GLSL compiler; this portable C++ validator is
// kept with the component for a future WASM build pipeline.

#include <cstddef>
#include <cstring>

extern "C" int validate_shader(const char* source) {
  if (source == nullptr || std::strstr(source, "void main") == nullptr) {
    return 0;
  }

  int braces = 0;
  for (std::size_t index = 0; source[index] != '\0'; ++index) {
    if (source[index] == '{') ++braces;
    if (source[index] == '}') --braces;
    if (braces < 0) return 0;
  }

  return braces == 0;
}
