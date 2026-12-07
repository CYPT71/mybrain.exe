/**
 * Domain: quality gates.
 * Validates JavaScript syntax and the local GLSL assets referenced by the theme.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const scriptsDirectory = resolve(repositoryRoot, ".github/scripts");
const themeScriptsDirectory = resolve(repositoryRoot, "theme/assets/js");

function filesRecursively(directory, predicate) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) return filesRecursively(file, predicate);
    return predicate(file) ? [file] : [];
  });
}

function checkJavaScriptSyntax(file) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status === 0) return;
  throw new Error(`${file}\n${result.stderr || result.stdout}`);
}

const javaScriptFiles = [
  ...filesRecursively(scriptsDirectory, (file) => extname(file) === ".mjs"),
  ...filesRecursively(themeScriptsDirectory, (file) => extname(file) === ".js"),
];
javaScriptFiles.forEach(checkJavaScriptSyntax);

const glslReferences = [];
for (const script of filesRecursively(themeScriptsDirectory, (file) => extname(file) === ".js")) {
  const source = readFileSync(script, "utf8");
  for (const match of source.matchAll(/loadGlsl\(\s*["']([^"']+\.glsl)["']/g)) {
    glslReferences.push({ script, file: resolve(dirname(script), match[1]) });
  }
}

for (const { script, file } of glslReferences) {
  if (!existsSync(file) || !statSync(file).isFile() || !readFileSync(file, "utf8").trim()) {
    throw new Error(`Invalid GLSL asset referenced by ${script}: ${file}`);
  }
}

console.log(`Verified ${javaScriptFiles.length} JavaScript files and ${glslReferences.length} GLSL references.`);
