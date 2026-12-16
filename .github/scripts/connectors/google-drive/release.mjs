/** Release GitHub du contenu synchronisé : PDF des livres et/ou archive Markdown.
 *  Réglages : bloc release de config/connectors/google-drive.yml. Aucune release n'est créée
 *  si le contenu publié n'a pas changé depuis la précédente (empreinte cachée dans ses notes).
 *  Les PDF sont lus par leur chemin dans le cache de chaque connecteur (aucun import) :
 *  .cache/google-drive/pdf/ (PDF déposés dans Drive) et .cache/google-docs/pdf/ (livres).
 *  GH (chemin de gh) et RELEASE_DRY_RUN=1 servent aux essais locaux. */
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { connectorConfig, configValue, yamlBlock } from "./config.mjs";

const run = promisify(execFile);
const buildContentDirectory = path.resolve(process.env.BUILD_CONTENT_DIRECTORY || ".cache/google-drive-build-content");
// Books first, so that their name wins when a Drive PDF has the same one.
const pdfSources = [".cache/google-docs", ".cache/google-drive"].map((root) => ({
  directory: path.resolve(root, "pdf"),
  index: path.resolve(root, "pdf.json"),
}));
const formatPdfSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);
const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;
const gh = (args) => run(process.env.GH || "gh", args, { maxBuffer: 16 * 1024 * 1024 });

/** Lit le bloc release ; description accepte une valeur sur la ligne ou un bloc > / |. */
export function releaseSettings(source) {
  const release = yamlBlock(source, "release");
  const inline = configValue(release, "description");
  const block = yamlBlock(release, "description")
    .split("\n").map((line) => line.trim()).filter((line) => line && line !== ">" && line !== "|");
  const description = inline && inline !== ">" && inline !== "|" ? inline : block.join(" ");
  return {
    enabled: configValue(release, "enabled", "false") === "true",
    prefix: configValue(release, "tag-prefix", "sync-"),
    pdf: configValue(release, "pdf", "false") === "true",
    markdown: configValue(release, "markdown", "false") === "true",
    description: description.replace(/^>\s*/, "").trim(),
  };
}

/** Tag valide pour git (pas de « : ») : sync-2026-12-16T10-30-00Z. */
export function releaseTag(prefix, date = new Date()) {
  return `${prefix}${date.toISOString().replace(/\.\d{3}Z$/, "Z").replace(/:/g, "-")}`;
}

async function files(directory, keep = () => true) {
  const output = [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return output;
    throw error;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) output.push(...await files(full, keep));
    else if (keep(full)) output.push(full);
  }
  return output;
}

async function readIndex(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

/** PDF des deux caches, avec leur ligne d'index ; un nom déjà pris reçoit un suffixe -2, -3… */
async function collectPdfs(work) {
  const output = [];
  const names = new Set();
  for (const source of pdfSources) {
    const index = Object.values(await readIndex(source.index));
    for (const file of await files(source.directory, (name) => name.endsWith(".pdf"))) {
      const base = path.basename(file, ".pdf");
      let name = `${base}.pdf`;
      for (let suffix = 2; names.has(name); suffix += 1) name = `${base}-${suffix}.pdf`;
      names.add(name);
      let asset = file;
      if (name !== path.basename(file)) {
        asset = path.join(work, name);
        await writeFile(asset, await readFile(file));
      }
      output.push({ file, asset, entry: index.find((entry) => entry.file === path.basename(file)) ?? { file: name } });
    }
  }
  return output;
}

/** Empreinte du contenu publié : chemins relatifs et octets, dans un ordre stable. */
async function digest(paths, root) {
  const hash = createHash("sha256");
  for (const file of paths) {
    hash.update(path.relative(root, file));
    hash.update(await readFile(file));
  }
  return hash.digest("hex").slice(0, 16);
}

async function main() {
  const config = await connectorConfig("google-drive");
  const settings = releaseSettings(config);
  if (!settings.enabled) return console.log("Release : désactivée (release.enabled: false).");
  if (!settings.pdf && !settings.markdown) return console.log("Release : ni PDF ni Markdown demandés, rien à publier.");

  const work = await mkdtemp(path.join(tmpdir(), "mybrain-release-"));
  try {
    await publish(settings, work);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function publish(settings, work) {
  const pdfs = settings.pdf ? await collectPdfs(work) : [];
  const markdown = settings.markdown ? await files(buildContentDirectory) : [];
  if (!pdfs.length && !markdown.length) return console.log("Release : aucun fichier à publier.");

  const fingerprint = await digest([...pdfs.map(({ file }) => file), ...markdown], path.resolve("."));
  const marker = `<!-- mybrain-content ${fingerprint} -->`;
  try {
    const { stdout } = await gh(["release", "list", "--limit", "1", "--json", "tagName"]);
    const latest = JSON.parse(stdout || "[]")[0]?.tagName;
    if (latest) {
      const { stdout: view } = await gh(["release", "view", latest, "--json", "body"]);
      if (JSON.parse(view).body?.includes(marker)) return console.log(`Release : contenu inchangé depuis ${latest}.`);
    }
  } catch (error) {
    console.warn(`Release : impossible de lire la release précédente (${error.message.split("\n")[0]}) ; une nouvelle est créée.`);
  }

  const now = new Date();
  const tag = releaseTag(settings.prefix, now);
  const assets = pdfs.map(({ asset }) => asset);
  if (markdown.length) {
    const archive = path.join(work, `markdown-${now.toISOString().slice(0, 10)}.tar.gz`);
    await run("tar", ["-czf", archive, "-C", buildContentDirectory, "."]);
    assets.push(archive);
  }
  const books = pdfs.map(({ entry }) => entry);
  const notes = [
    settings.description,
    books.length ? "## PDF\n\n| Livre | Pages | Poids |\n| --- | --- | --- |\n" + books.map((book) => `| ${book.title || book.file} | ${book.total ? `${book.from}–${book.to} sur ${book.total}` : "—"} | ${book.bytes ? formatPdfSize(book.bytes) : "—"} |`).join("\n") : "",
    markdown.length ? `## Markdown\n\nArchive du contenu synchronisé : ${plural(markdown.filter((file) => file.endsWith(".md")).length, "fichier")} Markdown et leurs images.` : "",
    marker,
  ].filter(Boolean).join("\n\n");
  const notesFile = path.join(work, "notes.md");
  await writeFile(notesFile, notes);
  const args = ["release", "create", tag, "--title", tag, "--notes-file", notesFile, ...(process.env.GITHUB_SHA ? ["--target", process.env.GITHUB_SHA] : []), ...assets];
  if (process.env.RELEASE_DRY_RUN === "1") {
    console.log(`Release (essai) : gh ${args.join(" ")}\n${notes}`);
    return;
  }
  await gh(args);
  console.log(`Release ${tag} créée : ${pdfs.length} PDF${markdown.length ? " + archive Markdown" : ""}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
