/** PDF des livres : export Drive, découpe de pages (pdf-lib) puis compression (Ghostscript).
 *  Réglages : bloc pdf de config/connectors/google-docs.yml ; un livre peut fixer sa première et
 *  sa dernière page avec les lignes pdf-start et pdf-end de son tableau de métadonnées. */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { PDFDocument } from "pdf-lib";
import { connectorConfig, configValue, yamlBlock } from "./config.mjs";

const run = promisify(execFile);
export const pdfDirectory = path.resolve(".cache/google-docs/pdf");
export const pdfIndexFile = path.resolve(".cache/google-docs/pdf.json");
// Bump when the output of preparePdf changes, so every cached PDF is rebuilt once.
const pdfVersion = 1;
const qualities = new Set(["screen", "ebook", "printer", "prepress", "default"]);

/** Lit le bloc pdf de la configuration du connecteur Google Docs. */
export async function pdfSettings(source) {
  const pdf = yamlBlock(source ?? await connectorConfig("google-docs"), "pdf");
  const trim = yamlBlock(pdf, "trim");
  const page = (value) => (/^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null);
  const quality = configValue(pdf, "quality", "ebook");
  return {
    export: configValue(pdf, "export", "false") === "true",
    compress: configValue(pdf, "compress", "false") === "true",
    quality: qualities.has(quality) ? quality : "ebook",
    start: page(configValue(trim, "start", "1")) ?? 1,
    end: page(configValue(trim, "end", "")),
  };
}

/** Pages propres à un livre, lues dans son front matter (lignes pdf-start / pdf-end du tableau). */
export function bookPageRange(markdown, settings) {
  const front = markdown.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const field = (name) => {
    const value = front.match(new RegExp(`^${name}:\\s*["']?(\\d+)["']?\\s*$`, "m"))?.[1];
    return value && Number(value) > 0 ? Number(value) : null;
  };
  return { start: field("pdf-start") ?? settings.start, end: field("pdf-end") ?? settings.end };
}

/** Compresse avec Ghostscript ; renvoie null si gs est absent ou échoue. */
async function ghostscript(bytes, quality) {
  const directory = await mkdtemp(path.join(tmpdir(), "mybrain-pdf-"));
  try {
    const input = path.join(directory, "in.pdf");
    const output = path.join(directory, "out.pdf");
    await writeFile(input, bytes);
    await run(process.env.GHOSTSCRIPT || "gs", [
      "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.6", `-dPDFSETTINGS=/${quality}`,
      "-dNOPAUSE", "-dQUIET", "-dBATCH", "-dSAFER", `-sOutputFile=${output}`, input,
    ]);
    return await readFile(output);
  } catch (error) {
    console.warn(`PDF : compression Ghostscript impossible (${error.code === "ENOENT" ? "gs introuvable" : error.message.split("\n")[0]}) ; PDF gardé non compressé.`);
    return null;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Garde les pages start..end (bornées au document), puis compresse si demandé et si c'est plus petit. */
export async function preparePdf(bytes, { start = 1, end = null, compress = false, quality = "ebook" } = {}, label = "PDF") {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const count = source.getPageCount();
  const first = Math.min(Math.max(1, start), count);
  const last = Math.min(Math.max(first, end ?? count), count);
  if (start > count || (end !== null && end > count) || (end !== null && end < start)) {
    console.warn(`${label} : pages ${start}–${end ?? "fin"} demandées, le document en a ${count} ; pages ${first}–${last} gardées.`);
  }
  const trimmed = await PDFDocument.create();
  const indices = Array.from({ length: last - first + 1 }, (_, index) => first - 1 + index);
  for (const page of await trimmed.copyPages(source, indices)) trimmed.addPage(page);
  trimmed.setTitle(source.getTitle() ?? "");
  trimmed.setAuthor(source.getAuthor() ?? "");
  let output = Buffer.from(await trimmed.save({ useObjectStreams: true }));
  if (compress) {
    const compressed = await ghostscript(output, quality);
    if (compressed && compressed.length < output.length) output = compressed;
  }
  return { bytes: output, pages: last - first + 1, from: first, to: last, total: count };
}

const size = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);

/** Cache des PDF préparés : un PDF n'est refait que si sa source ou ses réglages changent. */
export function createPdfCache(previous = {}) {
  const next = {};
  return {
    next,
    /** source : { id, modifiedTime, md5Checksum, name } ; fetch() renvoie les octets d'origine. */
    async prepare(source, name, fetch, options) {
      const key = JSON.stringify([pdfVersion, source.md5Checksum || source.modifiedTime, options.start, options.end, options.compress, options.quality]);
      const file = `${name}.pdf`;
      const cached = previous[source.id];
      if (cached?.key === key && cached.file === file) {
        try {
          await readFile(path.join(pdfDirectory, file));
          next[source.id] = cached;
          console.log(`PDF ${file} : repris du cache.`);
          return cached;
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
      const original = Buffer.from(await fetch());
      const result = await preparePdf(original, options, `PDF ${file}`);
      await mkdir(pdfDirectory, { recursive: true });
      await writeFile(path.join(pdfDirectory, file), result.bytes);
      next[source.id] = { key, file, title: source.name, from: result.from, to: result.to, total: result.total, bytes: result.bytes.length, original: original.length };
      console.log(`PDF ${file} : pages ${result.from}–${result.to} sur ${result.total}, ${size(original.length)} → ${size(result.bytes.length)}.`);
      return next[source.id];
    },
  };
}

/** Enregistre l'index et retire les PDF qui ne correspondent plus à aucune source. */
export async function savePdfCache(cache) {
  await mkdir(pdfDirectory, { recursive: true });
  const kept = new Set(Object.values(cache.next).map(({ file }) => file));
  for (const file of await readdir(pdfDirectory)) {
    if (!kept.has(file)) await rm(path.join(pdfDirectory, file), { force: true });
  }
  await writeFile(pdfIndexFile, JSON.stringify(cache.next, null, 2));
}

export async function readPdfIndex() {
  try {
    return JSON.parse(await readFile(pdfIndexFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

export const formatPdfSize = size;
