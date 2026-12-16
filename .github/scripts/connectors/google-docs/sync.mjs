/**
 * Connecteur Google Docs, autonome : parcourt le dossier Drive, exporte chaque Google Doc en
 * Markdown avec ses images intégrées (et en PDF si demandé), puis dépose le résultat dans
 * content/ et dans le dossier de build.
 *
 * Aucun import d'un autre connecteur : la mise à plat des chemins, le cache et l'accès Google
 * sont des copies propres à ce dossier. Le seul contrat avec les autres connecteurs est le
 * dossier de build (BUILD_CONTENT_DIRECTORY, vidé par core/sync.mjs avant les connecteurs).
 *
 * Variables : GOOGLE_DRIVE_FOLDER_ID, GOOGLE_SERVICE_ACCOUNT_JSON, CONTENT_DIRECTORY (content),
 * BUILD_CONTENT_DIRECTORY (.cache/google-drive-build-content).
 * Réglages : config/connectors/google-docs.yml.
 */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  extractLeadingTableFrontMatter,
  moveComponentAfterFirstHeading,
} from "./frontmatter.mjs";
import {
  generatedFrontMatter,
  cleanGoogleMarkdown,
} from "./document-content.mjs";
import {
  embeddedImageExtension,
  embeddedImagePath,
  markdownAltText,
  imageDimensions,
  responsiveImagePath,
  imageCachePaths,
} from "./image-metadata.mjs";
import { rewriteEmbeddedImageLinks } from "./image-links.mjs";
import { imageSettings, optimizeImage } from "./image-optimize.mjs";
import { bookPageRange, createPdfCache, pdfIndexFile, pdfSettings, savePdfCache } from "./pdf.mjs";
import {
  parseCodeMappings,
  replaceCodeFenceLanguages,
} from "./code-fence-mapping.mjs";
import { configList, configValue, connectorConfig, mainConfig, yamlBlock } from "./config.mjs";
import { connectToGoogleDrive } from "./google-api.mjs";

/**
 * Drive metadata requested by listFolder; optional fields depend on file type.
 * @typedef {Object} DriveFile
 * @property {string} id Stable Drive file identifier.
 * @property {string} name Original Drive entry name before path normalization.
 * @property {string} mimeType MIME type used to pick Google Docs and folders.
 * @property {string} [modifiedTime] RFC 3339 modification timestamp for cache invalidation.
 * @property {string} [webViewLink] Browser URL used in generated source metadata.
 */

/**
 * Exported Markdown cached in files/<relativePath>, indexed by Drive ID in metadata.json.
 * @typedef {Object} CachedDocument
 * @property {string} kind Always "Google Doc".
 * @property {string} relativePath Output path used to locate the cached Markdown.
 * @property {string} [modifiedTime] Freshness discriminator.
 */

/**
 * Per-document record stored in embedded-images.json, indexed by Drive ID.
 * A hit requires matching version and modifiedTime and every image file present.
 * @typedef {Object} EmbeddedImageRecord
 * @property {number} version Image extraction and rendering contract version.
 * @property {string} [modifiedTime] Owning document modification timestamp.
 * @property {Array} images Original images and their generated variants.
 */

const googleDocsMimeType = "application/vnd.google-apps.document";
const googleFolderMimeType = "application/vnd.google-apps.folder";

const contentDirectory = path.resolve(process.env.CONTENT_DIRECTORY || "content");
const buildContentDirectory = path.resolve(process.env.BUILD_CONTENT_DIRECTORY || ".cache/google-drive-build-content");
const googleDocsCacheDirectory = path.resolve(".cache/google-docs");
const cacheDirectory = path.join(googleDocsCacheDirectory, "files");
const cacheMetadataFile = path.join(googleDocsCacheDirectory, "metadata.json");
const writtenFile = path.join(googleDocsCacheDirectory, "written.json");
const arrayFieldsFile = path.join(googleDocsCacheDirectory, "array-fields.json");
const metadataFile = path.resolve(".github/google-drive-content-metadata.json");
const embeddedImagesDirectory = path.join(googleDocsCacheDirectory, "embedded-images");
const embeddedImagesMetadataFile = path.join(googleDocsCacheDirectory, "embedded-images.json");

const embeddedImagesMetadataVersion = 15;

async function readOptionalJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

/** Crée le dossier parent si besoin, puis écrit le contenu du fichier. */
async function writeContentFile(destination, nextContent) {
  const nextBuffer = Buffer.isBuffer(nextContent) ? nextContent : Buffer.from(nextContent);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, nextBuffer);
  console.log(`Wrote ${destination}`);
}

/** Résout un chemin sous root et refuse toute sortie de ce dossier. */
function inside(root, relativePath, label) {
  const destination = path.resolve(root, relativePath);
  if (destination !== root && !destination.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Unsafe ${label} path: ${relativePath}`);
  }
  return destination;
}

const insideContent = (relativePath) => inside(contentDirectory, relativePath, "Google Docs content");
const insideBuild = (relativePath) => inside(buildContentDirectory, relativePath, "Google Docs build");
const insideCache = (relativePath) => inside(cacheDirectory, relativePath, "Google Docs cache");
const insideEmbeddedImagesCache = (relativePath) => inside(embeddedImagesDirectory, relativePath, "embedded image cache");

// ── Chemins : copie des règles de google-drive (mise à plat, tags, noms uniques) ─────────────

/** Crée un nom de fichier ou dossier utilisable dans une URL. */
function safeSegment(value, fallback) {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function normalizeFolder(folder) {
  const segments = folder.replace(/\\/g, "/").split("/").filter((segment) => segment && segment !== ".");
  if (!segments.length || segments.includes("..")) throw new Error(`Invalid folder path: ${folder}`);
  return segments.join("/");
}

/** Réserve un nom de fichier ; utilise le nom de secours si le premier est déjà pris. */
function unusedPath(relativePath, fallbackPath, usedPaths) {
  const pathToUse = usedPaths.has(relativePath) ? fallbackPath : relativePath;
  usedPaths.add(pathToUse);
  return pathToUse;
}

/** Copie un dossier sans écraser : un fichier déjà présent est gardé (noms dérivés du contenu). */
async function copyDirectory(source, destination) {
  let entries;
  try {
    entries = await readdir(source, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  await mkdir(destination, { recursive: true });
  for (const entry of entries) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) await copyDirectory(sourcePath, destinationPath);
    else if (entry.isFile()) await cp(sourcePath, destinationPath);
  }
}

// ── Images intégrées ────────────────────────────────────────────────────────────────────────

/** Écrit un fichier du cache d'images s'il n'existe pas encore (les noms dérivent du contenu). */
async function writeImageOnce(relativePath, content) {
  const destination = insideEmbeddedImagesCache(relativePath);
  try {
    await stat(destination);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await writeContentFile(destination, content);
  }
}

/**
 * Met une image en cache : version WebP optimisée par Sharp (images.compress de google-docs.yml)
 * et ses variantes responsives, ou l'original quand l'optimisation ne vaut pas la peine.
 * L'empreinte reste celle de l'original, pour que le cache ne dépende pas des réglages.
 */
async function cacheEmbeddedImage(content, extension, settings) {
  const original = embeddedImagePath(content, extension);
  const optimized = await optimizeImage(content, extension, settings);
  if (!optimized) {
    await writeImageOnce(original.relativePath, content);
    return { ...original, extension, ...imageDimensions(content, extension), variants: [] };
  }
  const relativePath = path.posix.join("images", `${original.digest}.webp`);
  await writeImageOnce(relativePath, optimized.master.data);
  const variants = [];
  for (const variant of optimized.variants) {
    const variantPath = responsiveImagePath(relativePath, variant.width);
    await writeImageOnce(variantPath, variant.data);
    variants.push({ relativePath: variantPath, width: variant.width, height: variant.height });
  }
  return {
    digest: original.digest,
    relativePath,
    extension: "webp",
    width: optimized.master.width,
    height: optimized.master.height,
    variants,
  };
}

async function cachedImagesAreAvailable(images) {
  const available = await Promise.all(
    images
      .flatMap((image) => imageCachePaths(image))
      .map(async (relativePath) => {
        try {
          await stat(insideEmbeddedImagesCache(relativePath));
          return true;
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          return false;
        }
      }),
  );
  return available.every(Boolean);
}

/** Supprime les fichiers image qui ne sont plus référencés par les documents synchronisés. */
async function removeUnusedEmbeddedImages(directory, activePaths) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  for (const entry of entries) {
    const destination = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await removeUnusedEmbeddedImages(destination, activePaths);
      continue;
    }
    if (!entry.isFile()) continue;
    const relativePath = path
      .relative(embeddedImagesDirectory, destination)
      .split(path.sep)
      .join("/");
    if (!activePaths.has(relativePath)) await rm(destination, { force: true });
  }
}

function inlineObjectIds(content = []) {
  const ids = [];
  for (const element of content) {
    for (const part of element.paragraph?.elements || []) {
      if (part.inlineObjectElement?.inlineObjectId)
        ids.push(part.inlineObjectElement.inlineObjectId);
    }
    for (const row of element.table?.tableRows || []) {
      for (const cell of row.tableCells || [])
        ids.push(...inlineObjectIds(cell.content));
    }
    if (element.tableOfContents?.content)
      ids.push(...inlineObjectIds(element.tableOfContents.content));
  }
  return ids;
}

function documentTabs(document) {
  const tabs = (document.tabs || [])
    .map((tab) => tab.documentTab)
    .filter(Boolean);
  return tabs.length ? tabs : [document];
}

function uniqueEmbeddedObjects(...groups) {
  const seenObjects = new Set();
  return groups.flat().filter((embeddedObject) => {
    const contentUri = embeddedObject?.imageProperties?.contentUri;
    if (!contentUri || seenObjects.has(embeddedObject)) return false;
    seenObjects.add(embeddedObject);
    return true;
  });
}

// ── Synchronisation ─────────────────────────────────────────────────────────────────────────

async function main() {
  const googleDocsConfig = await connectorConfig("google-docs");
  if (configValue(googleDocsConfig, "enabled", "true") !== "true") {
    console.log("Google Docs : désactivé (enabled: false).");
    return;
  }

  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!folderId || !serviceAccountJson) {
    throw new Error("GOOGLE_DRIVE_FOLDER_ID and GOOGLE_SERVICE_ACCOUNT_JSON are required.");
  }

  const basePath = configValue(await mainConfig(), "base-path");
  const codeMappings = parseCodeMappings(googleDocsConfig);
  const frontmatterBoardForced =
    configValue(googleDocsConfig, "frontmatter-table-required") === "true";
  const flattenConfig = yamlBlock(googleDocsConfig, "flatten");
  const excludedFlattenPaths = configList(flattenConfig, "exclude").map((folder) => folder.replace(/^\/+|\/+$/g, ""));
  const addFlattenFolderTags = configValue(flattenConfig, "tag-accordingly") === "true";
  const ignoredFolders = new Set(configList(googleDocsConfig, "ignore-folders").map(normalizeFolder));
  const compression = await imageSettings();
  const pdf = await pdfSettings(googleDocsConfig);
  console.log(`Requiring a leading metadata table: ${frontmatterBoardForced}.`);
  console.log(`Embedded images (config/connectors/google-docs.yml): ${JSON.stringify(compression)}.`);
  console.log(`PDF des livres (config/connectors/google-docs.yml) : ${JSON.stringify(pdf)}.`);

  const { request: driveRequest, listFolder } = await connectToGoogleDrive(serviceAccountJson);

  await mkdir(googleDocsCacheDirectory, { recursive: true });
  /** @type {Object<string, Object>} */
  const contentMetadata = await readOptionalJson(metadataFile, {});
  const learnedArrayFields = await readOptionalJson(arrayFieldsFile, []);
  if (!Array.isArray(learnedArrayFields) || learnedArrayFields.some((field) => typeof field !== "string")) {
    throw new Error(`${arrayFieldsFile} must contain a JSON array of field names.`);
  }
  const arrayFields = new Set(learnedArrayFields);
  /** @type {Object<string, CachedDocument>} */
  const previousCachedFiles = await readOptionalJson(cacheMetadataFile, {});
  /** @type {Object<string, CachedDocument>} */
  const nextCachedFiles = {};
  /** @type {Object<string, EmbeddedImageRecord>} */
  const previousEmbeddedImages = await readOptionalJson(embeddedImagesMetadataFile, {});
  /** @type {Object<string, EmbeddedImageRecord>} */
  const nextEmbeddedImages = {};
  const previousWritten = await readOptionalJson(writtenFile, []);
  const written = [];
  const pdfCache = pdf.export ? createPdfCache(await readOptionalJson(pdfIndexFile, {})) : null;

  function isFlattenExcluded(relativePath) {
    return excludedFlattenPaths.some((folder) => relativePath === folder || relativePath.startsWith(`${folder}/`));
  }

  /** Aplatit les sous-dossiers en tirets, sauf ceux explicitement exclus. */
  function flattenPath(relativePath) {
    const original = relativePath.split(path.sep).join("/");
    if (isFlattenExcluded(original)) return original;
    const [topLevel, ...rest] = original.split("/");
    return rest.length > 1 ? `${topLevel}/${rest.join("-")}` : original;
  }

  /** Crée les tags à partir des sous-dossiers supprimés par l'aplatissement. */
  function flattenFolderTags(relativePath) {
    const parts = relativePath.split(path.sep).join("/").split("/");
    if (!addFlattenFolderTags || isFlattenExcluded(relativePath) || parts.length <= 2) return [];
    return parts.slice(1, -1).map((_, index, folders) => folders.slice(0, index + 1).join("/"));
  }

  async function exportAs(fileId, mimeType) {
    const parameters = new URLSearchParams({ mimeType });
    return driveRequest(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?${parameters}`,
    );
  }

  /** Réutilise le Markdown exporté si le document n'a pas changé ; l'exporte sinon. */
  async function cachedMarkdown(file, relativePath) {
    const cachedFile = previousCachedFiles[file.id];
    let content;
    if (file.modifiedTime && cachedFile?.modifiedTime === file.modifiedTime && cachedFile.relativePath === relativePath) {
      try {
        content = await readFile(insideCache(relativePath), "utf8");
        console.log(`Reused cached Google Doc ${relativePath}`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (content === undefined) content = await (await exportAs(file.id, "text/markdown")).text();
    await writeContentFile(insideCache(relativePath), content);
    nextCachedFiles[file.id] = { kind: "Google Doc", modifiedTime: file.modifiedTime, relativePath };
    return content;
  }

  /** Parcourt Drive et ne garde que les Google Docs, avec le chemin de leur dossier. */
  async function collectDocuments(currentFolderId, relativeDirectory, sourceDirectory, documents) {
    for (const file of await listFolder(currentFolderId)) {
      const safeName = safeSegment(file.name, file.id);
      if (file.mimeType === googleFolderMimeType) {
        const sourceFolderPath = path.posix.join(sourceDirectory, file.name);
        if (ignoredFolders.has(sourceFolderPath)) {
          console.log(`Skipping ignored folder ${sourceFolderPath}`);
          continue;
        }
        const folderPath = path.join(relativeDirectory, safeName).split(path.sep).join("/");
        await collectDocuments(file.id, folderPath, sourceFolderPath, documents);
      } else if (file.mimeType === googleDocsMimeType) {
        documents.push({ file, relativeDirectory, safeName });
      }
    }
    return documents;
  }

  async function documentInlineImages(file) {
    const existing = previousEmbeddedImages[file.id];
    if (
      existing?.version === embeddedImagesMetadataVersion &&
      existing.modifiedTime === file.modifiedTime &&
      Array.isArray(existing.images)
    ) {
      if (await cachedImagesAreAvailable(existing.images)) {
        nextEmbeddedImages[file.id] = existing;
        return existing.images;
      }
    }

    const response = await driveRequest(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(file.id)}?includeTabsContent=true`,
    );
    const document = await response.json();
    const tabs = documentTabs(document);
    const inlineObjects = tabs.flatMap((tab) =>
      inlineObjectIds(tab.body?.content).map(
        (objectId) =>
          tab.inlineObjects?.[objectId]?.inlineObjectProperties?.embeddedObject,
      ),
    );
    const positionedObjects = tabs.flatMap((tab) =>
      Object.values(tab.positionedObjects || {}).map(
        (object) => object.positionedObjectProperties?.embeddedObject,
      ),
    );
    const auxiliaryInlineObjects = tabs.flatMap((tab) =>
      Object.values(tab.inlineObjects || {}).map(
        (object) => object.inlineObjectProperties?.embeddedObject,
      ),
    );
    const embeddedObjects = uniqueEmbeddedObjects(
      inlineObjects,
      positionedObjects,
      auxiliaryInlineObjects,
    );
    console.log(
      `Found ${inlineObjects.length} inline, ${positionedObjects.length} positioned, and ${auxiliaryInlineObjects.length} auxiliary image object(s) in ${file.name}.`,
    );
    const images = [];

    for (const embeddedObject of embeddedObjects) {
      const contentUri = embeddedObject?.imageProperties?.contentUri;
      if (!contentUri) continue;
      const imageResponse = await driveRequest(contentUri);
      const extension = embeddedImageExtension(
        imageResponse.headers.get("content-type"),
      );
      const image = await cacheEmbeddedImage(
        Buffer.from(await imageResponse.arrayBuffer()),
        extension,
        compression,
      );
      images.push({
        ...image,
        alt: markdownAltText(
          embeddedObject.description || embeddedObject.title,
        ),
      });
    }

    nextEmbeddedImages[file.id] = {
      version: embeddedImagesMetadataVersion,
      modifiedTime: file.modifiedTime,
      images,
    };
    return images;
  }

  function withFrontMatter(document, markdown, folderTags = []) {
    markdown = markdown.trimStart();
    const tableFrontMatter = extractLeadingTableFrontMatter(
      markdown,
      arrayFields,
    );
    if (frontmatterBoardForced && !tableFrontMatter) return null;
    const metadata =
      tableFrontMatter?.metadata || contentMetadata[document.id] || {};

    metadata.date = metadata.date || document.modifiedTime;
    for (const field of ["date", "startDate", "endDate"]) {
      const value = metadata[field];
      if (value !== undefined && value !== null && value !== "") {
        metadata[field] = new Date(value).toISOString();
      }
    }

    const body = tableFrontMatter?.markdown || markdown;
    // An empty document is not published (false: the caller skips it).
    if (!body.trim()) {
      console.warn(`${document.name} : document vide, non publié.`);
      return false;
    }
    // A Drive name shaped like a slug ("schema-microvm") is not a title: the first "# " heading is.
    if (!metadata.title && /^[\p{L}\d]+(?:-[\p{L}\d]+)+$/u.test(document.name)) {
      const heading = body.match(/^#\s+(.+?)\s*#*\s*$/m);
      if (heading) metadata.title = heading[1].replace(/[*_`]/g, "").trim();
    }
    return `${generatedFrontMatter(document, metadata, folderTags)}${body.trimEnd()}`;
  }

  const documents = await collectDocuments(folderId, "", "", []);
  console.log(`Found ${documents.length} Google Doc(s).`);
  const usedPaths = new Set();

  for (const { file, relativeDirectory, safeName } of documents) {
    const sourceRelativePath = path.join(relativeDirectory, `${safeName}.md`);
    const relativePath = unusedPath(
      flattenPath(sourceRelativePath),
      path.join(relativeDirectory, `${safeName}-${file.id.slice(-8)}.md`),
      usedPaths,
    );
    const embeddedImages = await documentInlineImages(file);
    const sourceMarkdown = await cachedMarkdown(file, relativePath);
    const mappedMarkdown = replaceCodeFenceLanguages(
      cleanGoogleMarkdown(sourceMarkdown),
      codeMappings,
    );
    const markdown = withFrontMatter(
      file,
      moveComponentAfterFirstHeading(mappedMarkdown, "three-shader-card"),
      flattenFolderTags(sourceRelativePath),
    );
    if (markdown === null) {
      console.log(`Ignored ${relativePath}: no leading metadata table.`);
      continue;
    }
    if (markdown === false) continue;
    const content = rewriteEmbeddedImageLinks(markdown, embeddedImages, {
      imageUrl: (image) => `${basePath}/assets/${image.relativePath}`,
      sizes: compression.sizes,
      basePath: basePath,
    });

    await writeContentFile(insideContent(relativePath), content);
    written.push(relativePath.split(path.sep).join("/"));

    // The book as a PDF, trimmed to its own page range (pdf-start / pdf-end rows) or the configured one.
    if (pdfCache) {
      await pdfCache.prepare(
        file,
        path.basename(relativePath, ".md"),
        async () => (await exportAs(file.id, "application/pdf")).arrayBuffer(),
        { ...pdf, ...bookPageRange(content, pdf) },
      );
    }
  }

  // Documents gone from Drive: remove only the Markdown this connector wrote last time.
  const current = new Set(written);
  for (const relativePath of previousWritten) {
    if (!current.has(relativePath)) {
      await rm(insideContent(relativePath), { force: true });
      console.log(`Removed ${relativePath} (document no longer in Drive).`);
    }
  }
  await writeFile(writtenFile, JSON.stringify(written, null, 2));

  // Caches: exported Markdown, embedded images, PDFs.
  for (const cachedFile of Object.values(previousCachedFiles)) {
    if (cachedFile.relativePath && !Object.values(nextCachedFiles).some(({ relativePath }) => relativePath === cachedFile.relativePath)) {
      await rm(insideCache(cachedFile.relativePath), { force: true });
    }
  }
  await writeFile(cacheMetadataFile, JSON.stringify(nextCachedFiles, null, 2));
  await mkdir(embeddedImagesDirectory, { recursive: true });
  await removeUnusedEmbeddedImages(
    embeddedImagesDirectory,
    new Set(Object.values(nextEmbeddedImages).flatMap(({ images = [] }) => images.flatMap(imageCachePaths))),
  );
  await writeFile(embeddedImagesMetadataFile, JSON.stringify(nextEmbeddedImages, null, 2));
  if (pdfCache) await savePdfCache(pdfCache);

  // Build output: this connector's Markdown, then its images (paths already begin with images/).
  await mkdir(buildContentDirectory, { recursive: true });
  for (const relativePath of written) {
    const destination = insideBuild(relativePath);
    try {
      await stat(destination);
      console.warn(`${relativePath} : un autre connecteur a déjà écrit ce fichier, le Google Doc le remplace.`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(insideContent(relativePath), destination);
  }
  await copyDirectory(embeddedImagesDirectory, buildContentDirectory);
  console.log(`Google Docs synchronization complete: ${written.length} document(s).`);
}

await main();
