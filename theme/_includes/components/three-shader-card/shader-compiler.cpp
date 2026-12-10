// Native preflight for GLSL assets; WebGL performs the full browser-side compile.
// Check with: g++ -std=c++17 -DSHADER_COMPILER_STANDALONE shader-compiler.cpp -o shader-check
// Optional WASM export: emcc shader-compiler.cpp -O3 -s EXPORTED_FUNCTIONS='["_validate_shader"]' -o shader-check.js

#include <cstddef>
#include <cstring>
#include <vector>

extern "C" int validate_shader(const char* source) {
  if (source == nullptr || std::strstr(source, "void main") == nullptr) return 0;

  std::vector<char> delimiters;
  bool lineComment = false;
  bool blockComment = false;
  bool escaped = false;
  char quote = '\0';

  for (std::size_t index = 0; source[index] != '\0'; ++index) {
    const char current = source[index];
    const char next = source[index + 1];

    if (lineComment) {
      if (current == '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (current == '*' && next == '/') {
        blockComment = false;
        ++index;
      }
      continue;
    }
    if (quote != '\0') {
      if (escaped) {
        escaped = false;
      } else if (current == '\\') {
        escaped = true;
      } else if (current == quote) {
        quote = '\0';
      }
      continue;
    }

    if (current == '/' && next == '/') {
      lineComment = true;
      ++index;
    } else if (current == '/' && next == '*') {
      blockComment = true;
      ++index;
    } else if (current == '"' || current == '\'') {
      quote = current;
    } else if (current == '(' || current == '[' || current == '{') {
      delimiters.push_back(current);
    } else if (current == ')' || current == ']' || current == '}') {
      if (delimiters.empty()) return 0;
      const char opening = delimiters.back();
      delimiters.pop_back();
      if ((current == ')' && opening != '(') ||
          (current == ']' && opening != '[') ||
          (current == '}' && opening != '{')) {
        return 0;
      }
    }
  }

  return !blockComment && quote == '\0' && delimiters.empty();
}

#ifdef SHADER_COMPILER_STANDALONE
#include <iostream>
#include <iterator>
#include <string>

int main() {
  const std::string source(std::istreambuf_iterator<char>(std::cin), {});
  return validate_shader(source.c_str()) ? 0 : 1;
}
#endif
