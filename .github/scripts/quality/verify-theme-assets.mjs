/**
 * Domain: quality gates.
 * Validates JavaScript syntax and the local GLSL assets referenced by the theme.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const scriptsDirectory = resolve(repositoryRoot, ".github/scripts");
const themeScriptsDirectory = resolve(repositoryRoot, "theme/assets/js");
const themeStylesFile = resolve(repositoryRoot, "theme/styles/main/_theme.scss");

function filesRecursively(directory, predicate) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) return filesRecursively(file, predicate);
    return predicate(file) ? [file] : [];
  });
}

function checkJavaScriptSyntax(file) {
  const result = spawnSync(process.execPath, ["--input-type=module", "--check"], {
    encoding: "utf8",
    input: readFileSync(file, "utf8"),
  });
  if (result.status === 0) return;
  throw new Error(`${file}\n${result.stderr || result.stdout}`);
}

const javaScriptFiles = [
  ...filesRecursively(scriptsDirectory, (file) => extname(file) === ".mjs"),
  ...filesRecursively(themeScriptsDirectory, (file) => extname(file) === ".js"),
];
javaScriptFiles.forEach(checkJavaScriptSyntax);

for (const script of filesRecursively(themeScriptsDirectory, (file) => extname(file) === ".js")) {
  const source = readFileSync(script, "utf8");
  for (const match of source.matchAll(/(?:import|export)\s+(?:[^;]*?\s+from\s+)?["'](\.[^"']+)["']/g)) {
    if (!existsSync(resolve(dirname(script), match[1]))) {
      throw new Error(`Missing relative JavaScript dependency in ${script}: ${match[1]}`);
    }
  }
}

const themeStyles = readFileSync(themeStylesFile, "utf8");
if (!/body\s*\{[^}]*background:[^}]*linear-gradient/s.test(themeStyles)) {
  throw new Error("The permanent CSS desk fallback is missing from the theme.");
}
if (!/html\[data-shaders-active="false"\][^}]*#ink-grain/.test(themeStyles)) {
  throw new Error("The theme does not disable the WebGL desk layer when shaders are inactive.");
}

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

function isThreeManagedShader({ script }) {
  return script.endsWith("/three-shader-card.js");
}

function shaderStage(file) {
  if (file.endsWith(".vert.glsl")) return "vert";
  if (file.endsWith(".frag.glsl")) return "frag";
  throw new Error(`Cannot determine the shader stage for ${file}.`);
}

function validateStandaloneShader({ file }) {
  const result = spawnSync("glslangValidator", ["--glsl-version", "100", "-S", shaderStage(file), file], {
    encoding: "utf8",
  });
  if (result.error) throw new Error(`Unable to start glslangValidator: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${file}\n${result.stderr || result.stdout}`);
}

const standaloneShaders = glslReferences.filter((reference) => !isThreeManagedShader(reference));
standaloneShaders.forEach(validateStandaloneShader);

function validateLinkedShaderPair(vertex, fragment) {
  const result = spawnSync("glslangValidator", ["--glsl-version", "100", "-l", vertex, fragment], {
    encoding: "utf8",
  });
  if (result.error) throw new Error(`Unable to start glslangValidator: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${vertex} + ${fragment}\n${result.stderr || result.stdout}`);
}

function sharedUniforms(source) {
  const uniforms = new Map();
  const declaration = /^\s*uniform\s+(?:(lowp|mediump|highp)\s+)?(float|vec[234]|mat[234]|int|bool|sampler2D|samplerCube)\s+(\w+)\s*;/gm;
  for (const match of source.matchAll(declaration)) {
    uniforms.set(match[3], { precision: match[1] || "default", type: match[2] });
  }
  return uniforms;
}

function validateSharedUniforms(vertex, fragment) {
  const vertexUniforms = sharedUniforms(readFileSync(vertex, "utf8"));
  const fragmentUniforms = sharedUniforms(readFileSync(fragment, "utf8"));
  for (const [name, vertexDeclaration] of vertexUniforms) {
    const fragmentDeclaration = fragmentUniforms.get(name);
    if (!fragmentDeclaration) continue;
    if (vertexDeclaration.type !== fragmentDeclaration.type || vertexDeclaration.precision === "default" || fragmentDeclaration.precision === "default" || vertexDeclaration.precision !== fragmentDeclaration.precision) {
      throw new Error(`${vertex} + ${fragment}: uniform ${name} must use the same type and precision in both stages.`);
    }
  }
}

const shaderPairs = standaloneShaders
  .filter(({ file }) => file.endsWith(".vert.glsl"))
  .flatMap(({ file }) => {
    const fragment = file.replace(/\.vert\.glsl$/, ".frag.glsl");
    return existsSync(fragment) ? [[file, fragment]] : [];
  });
shaderPairs.forEach(([vertex, fragment]) => {
  validateSharedUniforms(vertex, fragment);
  validateLinkedShaderPair(vertex, fragment);
});

function localShaderPath(file) {
  return `/${relative(repositoryRoot, file).split("\\").join("/")}`;
}

async function startShaderServer(shaderFiles) {
  const filesByPath = new Map(shaderFiles.map((file) => [localShaderPath(file), file]));
  const server = createServer((request, response) => {
    const file = filesByPath.get(new URL(request.url, "http://localhost").pathname);
    if (!file) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    response.end(readFileSync(file));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Local shader server did not expose a TCP address.");
  return { server, url: `http://127.0.0.1:${address.port}` };
}

async function verifyShadersLoadFromServer(references) {
  const { server, url } = await startShaderServer(references.map(({ file }) => file));
  try {
    await Promise.all(references.map(async ({ file }) => {
      const response = await fetch(`${url}${localShaderPath(file)}`);
      if (!response.ok || !(await response.text()).trim()) {
        throw new Error(`GLSL asset could not be loaded from the local server: ${file}`);
      }
    }));
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

await verifyShadersLoadFromServer(glslReferences);

console.log(
  `Verified ${javaScriptFiles.length} JavaScript files, ${glslReferences.length} GLSL references, ${standaloneShaders.length} standalone GLSL shaders, ${shaderPairs.length} linked shader pair(s), and their local HTTP loading.`,
);
