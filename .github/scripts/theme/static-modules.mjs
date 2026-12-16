// Domain: publishing. Runs in CI before the Benchpress build (.github/workflows/sync-google-drive.yml).
//
// Compiles the theme's browser modules and their npm dependencies, then puts them in place of the
// sources inside theme/assets of the CI checkout. Benchpress copies theme/assets to _site/assets/theme,
// so the published site gets:
//   assets/theme/js/…            every theme module, its @/ imports and bare imports rewritten to files
//   assets/theme/dependencies/…  three, mermaid, highlight.js (+ one module per language), peerjs,
//                                qrcode-generator, model-viewer, split so a page fetches only what it uses
// GLSL and GLB files are already in theme/assets/glsl. Benchpress recompiles style.css afterwards.
//
// Usage, from the repository root, after npm ci: node .github/scripts/theme/static-modules.mjs
import { build } from "esbuild";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// It replaces theme/assets/js by compiled code: only in a throwaway checkout.
if (process.env.GITHUB_ACTIONS !== "true" && !process.argv.includes("--in-place")) {
  console.error("static-modules.mjs remplace theme/assets/js par du code compilé : il ne tourne que dans GitHub Actions (ou avec --in-place sur une copie jetable).");
  process.exit(1);
}

const root = fileURLToPath(new URL("../../../", import.meta.url));
const assets = join(root, "theme/assets");
const source = join(assets, "js");
// esbuild refuses to overwrite its own inputs: compile beside, then swap.
const staging = join(root, ".cache/theme-static-modules");

// Bare specifiers the theme may import; each becomes a same-origin module under dependencies/.
const dependencies = { three: "three", mermaid: "mermaid", highlight: "highlight.js/lib/core", peerjs: "peerjs", qrcode: "qrcode-generator", "model-viewer": "@google/model-viewer" };
// Packages without a default export.
const namespaceOnly = new Set(["three", "model-viewer"]);
const packageOf = (specifier) => specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
const posix = (path) => path.split(sep).join("/");
const minified = { bundle: true, format: "esm", platform: "browser", target: "es2022", minify: true, legalComments: "eof", logLevel: "silent" };

async function readAliases() {
  const settings = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  return Object.fromEntries(Object.entries(settings.alias).map(([name, path]) => [name, resolve(root, path)]));
}

function resolveAlias(specifier, aliases) {
  for (const [name, target] of Object.entries(aliases)) {
    if (specifier === name) return target;
    if (specifier.startsWith(name + "/")) return resolve(target, specifier.slice(name.length + 1));
  }
  return null;
}

async function scripts(directory) {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) output.push(...await scripts(path));
    else if (entry.name.endsWith(".js")) output.push(path);
  }
  return output;
}

function importPath(from, to) {
  const path = posix(relative(from, to));
  return path.startsWith(".") ? path : "./" + path;
}

const aliases = await readAliases();
await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });

// Every theme module keeps its own URL and shared instance; this also keeps import.meta.url-based
// GLB/GLSL loading correct after compilation.
await build({
  ...minified,
  entryPoints: await scripts(source), outdir: join(staging, "js"), outbase: source, splitting: false,
  plugins: [{ name: "project-modules", setup(builder) {
    builder.onResolve({ filter: /./ }, (args) => {
      if (args.kind === "entry-point") return;
      const library = Object.entries(dependencies).find(([, specifier]) => specifier === args.path);
      if (library) {
        const parent = join(staging, "js", relative(source, dirname(args.importer)));
        return { path: importPath(parent, join(staging, "dependencies", library[0] + ".js")), external: true };
      }
      const target = resolveAlias(args.path, aliases) || (args.path.startsWith(".") ? resolve(dirname(args.importer), args.path) : null);
      if (target) {
        if (!target.startsWith(source + sep)) throw new Error("A runtime module leaves the theme: " + args.path);
        return { path: importPath(dirname(args.importer), target), external: true };
      }
      throw new Error("Undeclared runtime dependency: " + args.path);
    });
  } }],
});

// One split build: mermaid only fetches the diagram types a page actually draws.
const entries = join(root, "node_modules/.cache/mybrain-dependencies");
await mkdir(entries, { recursive: true });
for (const [name, entry] of Object.entries(dependencies)) {
  await writeFile(join(entries, name + ".mjs"), `export * from ${JSON.stringify(entry)};${namespaceOnly.has(name) ? "" : `export { default } from ${JSON.stringify(entry)};`}`);
}
await build({
  ...minified,
  entryPoints: Object.keys(dependencies).map((name) => join(entries, name + ".mjs")),
  outdir: join(staging, "dependencies"), entryNames: "[name]", chunkNames: "chunks/[name]-[hash]", splitting: true,
});

// highlight.js: one small module per language, fetched only for the code blocks a page has.
const languages = join(root, "node_modules/highlight.js/es/languages");
await build({
  ...minified,
  entryPoints: (await readdir(languages)).filter((file) => file.endsWith(".js") && !file.endsWith(".js.js")).map((file) => join(languages, file)),
  outdir: join(staging, "dependencies/highlight-languages"),
});

// model-viewer bundles lit and gainmap-js into its module: credit them too.
const licenses = [];
const bundled = ["lit", "lit-html", "lit-element", "@lit/reactive-element", "@monogrid/gainmap-js"];
for (const name of new Set([...Object.values(dependencies).map(packageOf), ...bundled])) {
  const directory = join(root, "node_modules", name);
  for (const file of await readdir(directory)) {
    if (/^(license|copying|notice)(\.|$)/i.test(file)) licenses.push(name + "\n" + await readFile(join(directory, file), "utf8"));
  }
}
await writeFile(join(staging, "dependencies/LICENSES.txt"), licenses.join("\n\n"));

// Swap: compiled modules in place of the sources (CI checkout only), dependencies beside them.
await rm(source, { recursive: true, force: true });
await rm(join(assets, "dependencies"), { recursive: true, force: true });
await cp(join(staging, "js"), source, { recursive: true });
await cp(join(staging, "dependencies"), join(assets, "dependencies"), { recursive: true });
await rm(staging, { recursive: true, force: true });
console.log("Static theme modules compiled into " + relative(root, assets) + " (js/, dependencies/).");
