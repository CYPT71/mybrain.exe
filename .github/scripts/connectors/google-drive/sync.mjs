/**
 * Importe Google Drive et prépare les fichiers utilisés pour construire le site.
 *
 * 1. Lire la configuration et les anciens index de cache.
 * 2. Parcourir Drive et écrire les documents et leurs images.
 * 3. Déléguer l'export Google Docs à google-docs/sync.mjs via run(files, context).
 * 4. Nettoyer le cache et préparer .cache/google-drive-build-content/.
 *
 * Ce script s'exécute depuis la racine du dépôt. Les accès Google nécessitent
 * GOOGLE_DRIVE_FOLDER_ID et GOOGLE_SERVICE_ACCOUNT_JSON. Le mode
 * GOOGLE_DRIVE_REPLACE_CONTENT=true reconstruit content/ après sauvegarde
 * des dossiers d'images configurés. Une erreur arrête l'import sans annulation
 * des fichiers déjà écrits. Voir .github/GOOGLE_DRIVE_SETUP.md pour les options.
 */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { connectToGoogleDrive } from "./google-api.mjs";
import { configList, configValue, connectorConfig, yamlBlock } from "../core/config.mjs";
import {
  run as runGoogleDocs,
  embeddedImagesDirectory,
  embeddedImagesMetadataFile,
  removeUnusedEmbeddedImages,
} from "../google-docs/sync.mjs";
import { googleDocsMimeType } from "../google-docs/modules.mjs";
import { imageCachePaths } from "../google-docs/image-metadata.mjs";

/**
 * Drive metadata requested by listFolder; optional fields depend on file type.
 * @typedef {Object} DriveFile
 * @property {string} id Stable Drive file identifier.
 * @property {string} name Original Drive entry name before path normalization.
 * @property {string} mimeType MIME type used for visitor dispatch.
 * @property {string} [modifiedTime] RFC 3339 modification timestamp for cache invalidation.
 * @property {string} [md5Checksum] MD5 checksum provided for regular binary files.
 * @property {string} [webViewLink] Browser URL used in generated source metadata.
 */

/**
 * Cached exported source metadata stored in metadata.json, indexed by Drive ID.
 * The cached payload itself is stored in files/<relativePath>.
 * @typedef {Object} CachedDriveFile
 * @property {string} kind Cache discriminator: "Google Doc" for raw Markdown or "file" for bytes.
 * @property {string} relativePath Output path used to locate the cached payload.
 * @property {string} [md5Checksum] Preferred binary-file freshness discriminator.
 * @property {string} [modifiedTime] Fallback freshness discriminator for Google Docs.
 */

/**
 * Per-document record stored in embedded-images.json, indexed by Drive ID.
 * A hit requires matching version and modifiedTime and every image file present.
 * @typedef {Object} EmbeddedImageRecord
 * @property {number} version Image extraction and rendering contract version.
 * @property {string} [modifiedTime] Owning document modification timestamp.
 * @property {Array} images Original images and their generated variants.
 */

const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();
const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
const replaceContent = process.env.GOOGLE_DRIVE_REPLACE_CONTENT === "true";
const contentDirectory = path.resolve("content");
const googleDriveCacheDirectory = path.resolve(".cache/google-drive");
const cacheDirectory = path.join(googleDriveCacheDirectory, "files");
const folderCacheDirectory = path.join(googleDriveCacheDirectory, "folders");
const fallbackCacheDirectory = path.join(googleDriveCacheDirectory, "content-fallback");
const buildContentDirectory = path.resolve(".cache/google-drive-build-content");
const metadataFile = path.resolve(".github/google-drive-content-metadata.json");
const cacheMetadataFile = path.join(googleDriveCacheDirectory, "metadata.json");
const arrayFieldsFile = path.join(googleDriveCacheDirectory, "array-fields.json");
const googleFolderMimeType = "application/vnd.google-apps.folder";
if (!folderId || !serviceAccountJson) {
  throw new Error("GOOGLE_DRIVE_FOLDER_ID and GOOGLE_SERVICE_ACCOUNT_JSON are required.");
}

const { request: driveRequest, listFolder } = await connectToGoogleDrive(serviceAccountJson);

async function downloadFile(fileId) {
  const response = await driveRequest(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
  );
  return Buffer.from(await response.arrayBuffer());
}

/** Un cache absent est normal ; un JSON invalide reste une erreur à corriger. */
async function readOptionalJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

await mkdir(googleDriveCacheDirectory, { recursive: true });

/** @type {Object<string, Object>} */
const contentMetadata = await readOptionalJson(metadataFile, {});

const googleConfig = await connectorConfig("google-drive");
const flattenConfig = yamlBlock(googleConfig, "flatten");
const cacheConfig = yamlBlock(googleConfig, "cache");
const excludedFlattenPaths = new Set(configList(flattenConfig, "exclude"));
const cacheFolderPaths = configList(cacheConfig, "folders").map((folder) => {
  const segments = folder.replace(/\\/g, "/").split("/").filter((segment) => segment && segment !== ".");
  if (!segments.length || segments.includes("..")) {
    throw new Error(`Invalid cache folder path: ${folder}`);
  }
  return segments.join("/");
});
const cachedFolders = new Set(cacheFolderPaths);
const cacheAllFiles = true;
const addFlattenFolderTags = configValue(flattenConfig, "tag-accordingly") === "true";
/** @type {Object<string, CachedDriveFile>} */
const previousCachedFiles = await readOptionalJson(cacheMetadataFile, {});
/** @type {Object<string, CachedDriveFile>} */
const nextCachedFiles = {};
const learnedArrayFields = await readOptionalJson(arrayFieldsFile, []);
if (!Array.isArray(learnedArrayFields) || learnedArrayFields.some((field) => typeof field !== "string")) {
  throw new Error(`${arrayFieldsFile} must contain a JSON array of field names.`);
}
const arrayFields = new Set(learnedArrayFields);
console.log(`Keeping ${excludedFlattenPaths.size} path(s) unflattened.`);
console.log(`Caching all files: ${cacheAllFiles}; rclone folders: ${cachedFolders.size}.`);

/** Crée un nom de fichier ou dossier utilisable dans une URL, avec extension si demandé. */
function safeSegment(value, fallback, preserveExtension = false) {
  const normalized = value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
  const extension = preserveExtension ? path.extname(normalized) : "";
  const name = extension ? normalized.slice(0, -extension.length) : normalized;
  const slug = name
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `${slug}${extension}` : fallback;
}

/** Aplatit les sous-dossiers en tirets, sauf ceux explicitement exclus. */
function flattenPath(relativePath) {
  const original = relativePath.split(path.sep).join("/");
  if (isFlattenExcluded(original)) return original;

  const [topLevel, ...rest] = original.split("/");
  return rest.length > 1 ? `${topLevel}/${rest.join("-")}` : original;
}

/** Vérifie si le chemin appartient à un dossier dont l'arborescence doit être conservée. */
function isFlattenExcluded(relativePath) {
  return [...excludedFlattenPaths].some((excluded) => {
    const folder = excluded.replace(/^\/+|\/+$/g, "");
    return relativePath === folder || relativePath.startsWith(`${folder}/`);
  });
}

/** Copie un dossier de cache existant. Un dossier absent est simplement ignoré. */
async function copyCachedDirectory(source, destination) {
  await mkdir(destination, { recursive: true });
  let entries;
  try {
    entries = await readdir(source, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") { console.log(`Skipped missing cache directory: ${source}`); return; }
    throw error;
  }
  const writtenNames = new Set();

  for (const entry of entries) {
    const isFile = entry.isFile();
    const safeName = safeSegment(entry.name, entry.name, isFile);
    if (writtenNames.has(safeName)) {
      throw new Error(`Cached entries collide after filename normalization: ${entry.name}`);
    }
    writtenNames.add(safeName);

    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, safeName);
    if (entry.isDirectory()) {
      await copyCachedDirectory(sourcePath, destinationPath);
    } else if (isFile) {
      await cp(sourcePath, destinationPath);
    } else {
      throw new Error(`Unsupported cached entry type: ${sourcePath}`);
    }
  }
}

/** Copie uniquement les fichiers manquants depuis la sauvegarde locale. */
async function copyMissingDirectory(source, destination) {
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const safeName = safeSegment(entry.name, entry.name, entry.isFile());
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, safeName);
    if (entry.isDirectory()) {
      await copyMissingDirectory(sourcePath, destinationPath);
      continue;
    }
    if (!entry.isFile()) continue;
    try {
      await stat(destinationPath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await cp(sourcePath, destinationPath);
    }
  }
}

/** Crée les tags à partir des sous-dossiers supprimés par l'aplatissement. */
function flattenFolderTags(relativePath) {
  const parts = relativePath.split(path.sep).join("/").split("/");
  if (!addFlattenFolderTags || isFlattenExcluded(relativePath) || parts.length <= 2) return [];
  return parts.slice(1, -1).map((_, index, folders) => folders.slice(0, index + 1).join("/"));
}

/** Résout un chemin dans content/ et refuse toute sortie de ce dossier. */
function insideContent(relativePath) {
  const destination = path.resolve(contentDirectory, relativePath);
  if (destination !== contentDirectory && !destination.startsWith(`${contentDirectory}${path.sep}`)) {
    throw new Error(`Unsafe Google Drive path: ${relativePath}`);
  }
  return destination;
}

/** Résout un chemin dans le cache des fichiers et refuse toute sortie de ce dossier. */
function insideCache(relativePath) {
  const destination = path.resolve(cacheDirectory, relativePath);
  if (destination !== cacheDirectory && !destination.startsWith(`${cacheDirectory}${path.sep}`)) {
    throw new Error(`Unsafe Google Drive cache path: ${relativePath}`);
  }
  return destination;
}

/** Crée le dossier parent si besoin, puis écrit le contenu du fichier. */
async function writeContentFile(destination, nextContent) {
  const nextBuffer = Buffer.isBuffer(nextContent) ? nextContent : Buffer.from(nextContent);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, nextBuffer);
  console.log(`Wrote ${destination}`);
}

/** Réutilise le cache si la date ou le checksum correspond ; télécharge sinon et met à jour l'index. */
async function getCachedDriveContent(file, relativePath, kind, fetchContent) {
  const cachedFile = previousCachedFiles[file.id];
  const cacheIsCurrent = file.md5Checksum
    ? cachedFile?.md5Checksum === file.md5Checksum
    : file.modifiedTime && cachedFile?.modifiedTime === file.modifiedTime;
  let content;

  if (
    cacheIsCurrent &&
    cachedFile.relativePath === relativePath &&
    cachedFile.kind === kind
  ) {
    try {
      content = kind !== "file"
        ? await readFile(insideCache(relativePath), "utf8")
        : await readFile(insideCache(relativePath));
      console.log(`Reused cached ${kind} ${relativePath}`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }

  if (content === undefined) content = await fetchContent();
  await writeContentFile(insideCache(relativePath), content);
  nextCachedFiles[file.id] = {
    kind,
    md5Checksum: file.md5Checksum,
    modifiedTime: file.modifiedTime,
    relativePath,
  };
  return content;
}

/** Réserve un nom de fichier ; utilise le nom de secours si le premier est déjà pris. */
function unusedPath(relativePath, fallbackPath, usedPaths) {
  const pathToUse = usedPaths.has(relativePath) ? fallbackPath : relativePath;
  usedPaths.add(pathToUse);
  return pathToUse;
}

/** Télécharge ou réutilise un fichier Drive ordinaire, puis le copie dans content/. */
async function syncRegularFile(file, relativeDirectory, safeName, usedPaths) {
  const relativePath = unusedPath(
    flattenPath(path.join(relativeDirectory, safeName)),
    path.join(relativeDirectory, `${file.id.slice(-8)}-${safeName}`),
    usedPaths,
  );
  const content = await getCachedDriveContent(file, relativePath, "file", () => downloadFile(file.id));
  await writeContentFile(insideContent(relativePath), content);
}

/** Classe l'entrée Drive pour choisir le traitement adapté à son type MIME. */
function driveEntryKind(file) {
  if (file.mimeType === googleFolderMimeType) return "folder";
  if (file.mimeType === googleDocsMimeType) return "document";
  return file.mimeType?.startsWith("application/vnd.google-apps.") ? "workspace" : "file";
}

/** Entre dans un dossier Drive, sauf s'il est déjà géré séparément par rclone. */
async function visitDriveFolder({ file, relativeDirectory, safeName, usedPaths, sourceDirectory, pendingDocs }) {
  const folderPath = path.join(relativeDirectory, safeName).split(path.sep).join("/");
  const sourceFolderPath = path.posix.join(sourceDirectory, file.name);
  if (cachedFolders.has(sourceFolderPath)) {
    console.log(`Skipping content sync for rclone-cached folder ${folderPath}`);
    return;
  }
  await syncFolder(file.id, folderPath, usedPaths, sourceFolderPath, pendingDocs);
}

/** Parcourt les enfants du dossier dans l'ordre, puis traite chaque fichier ou sous-dossier.
 *  Les Google Docs sont accumulés dans pendingDocs pour traitement différé via run(). */
async function syncFolder(currentFolderId, relativeDirectory, usedPaths, sourceDirectory = "", pendingDocs) {
  for (const file of await listFolder(currentFolderId)) {
    const kind = driveEntryKind(file);
    const isRegularFile = kind === "file";
    const safeName = safeSegment(file.name, file.id, isRegularFile);
    if (kind === "document") {
      pendingDocs.push({ file, relativeDirectory, safeName, usedPaths });
    } else if (kind === "folder") {
      await visitDriveFolder({ file, relativeDirectory, safeName, usedPaths, sourceDirectory, pendingDocs });
    } else if (kind === "workspace") {
      console.warn(`Skipped unsupported Google Workspace file: ${file.name} (${file.mimeType})`);
    } else {
      await syncRegularFile(file, relativeDirectory, safeName, usedPaths);
    }
  }
}

/** Sauvegarde les images locales avant de reconstruire content/ si ce mode est actif. */
async function prepareContentDirectory() {
  if (replaceContent) {
    await rm(fallbackCacheDirectory, { recursive: true, force: true });
    await mkdir(fallbackCacheDirectory, { recursive: true });
    for (const folder of cacheFolderPaths) {
      const source = insideContent(folder);
      try {
        await cp(source, path.join(fallbackCacheDirectory, ...folder.split("/")), { recursive: true });
        console.log(`Preserved ${folder} as an image-cache fallback.`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    console.log("Replacing the temporary content directory from Google Drive.");
    await rm(contentDirectory, { recursive: true, force: true });
  }
}

/** Retire les anciens fichiers du cache et enregistre son nouvel index. */
async function saveFileCache() {
  const currentCachePaths = new Set(
    Object.values(nextCachedFiles).map(({ relativePath }) => relativePath),
  );
  for (const cachedFile of Object.values(previousCachedFiles)) {
    if (cachedFile.relativePath && !currentCachePaths.has(cachedFile.relativePath)) {
      await rm(insideCache(cachedFile.relativePath), { force: true });
    }
  }
  await mkdir(cacheDirectory, { recursive: true });
  await writeFile(cacheMetadataFile, JSON.stringify(nextCachedFiles, null, 2));
}

/** Nettoie les images inutilisées puis enregistre leur index. */
async function saveImageCache(nextEmbeddedImages) {
  await mkdir(embeddedImagesDirectory, { recursive: true });
  await removeUnusedEmbeddedImages(
    embeddedImagesDirectory,
    new Set(Object.values(nextEmbeddedImages).flatMap(({ images = [] }) => images.flatMap(imageCachePaths))),
  );
  await writeFile(embeddedImagesMetadataFile, JSON.stringify(nextEmbeddedImages, null, 2));
}

/** Assemble les documents, les dossiers rclone et les images pour le build. */
async function prepareBuildContent() {
  await rm(buildContentDirectory, { recursive: true, force: true });
  await mkdir(buildContentDirectory, { recursive: true });
  await cp(contentDirectory, buildContentDirectory, { recursive: true });
  for (const folder of cacheFolderPaths) {
    const source = path.resolve(folderCacheDirectory, ...folder.split("/"));
    const destinationPath = folder.split("/").map((segment) => safeSegment(segment)).join(path.sep);
    const destination = path.resolve(buildContentDirectory, destinationPath);
    if (!destination.startsWith(`${buildContentDirectory}${path.sep}`)) {
      throw new Error(`Unsafe Google Drive build path: ${folder}`);
    }
    await rm(destination, { recursive: true, force: true });
    await mkdir(path.dirname(destination), { recursive: true });
    await copyCachedDirectory(source, destination);
    const fallback = path.resolve(fallbackCacheDirectory, ...folder.split("/"));
    try {
      await copyMissingDirectory(fallback, destination);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  // Embedded image paths already begin with "images/" so that Markdown can use
  // /assets/images/… after the normal content mapping.  Copying into the build
  // root avoids accidentally producing content/images/images/… .
  await copyCachedDirectory(embeddedImagesDirectory, buildContentDirectory);
  await rm(fallbackCacheDirectory, { recursive: true, force: true });
}

/** Point d'entrée : les étapes sont exécutées dans cet ordre, une seule fois. */
async function main() {
  await prepareContentDirectory();
  await mkdir(contentDirectory, { recursive: true });

  const pendingDocs = [];
  await syncFolder(folderId, "", new Set(), "", pendingDocs);

  const { nextEmbeddedImages } = await runGoogleDocs(pendingDocs, {
    driveRequest,
    writeContentFile,
    insideContent,
    getCachedDriveContent,
    flattenPath,
    flattenFolderTags,
    unusedPath,
    contentMetadata,
    arrayFields,
  });

  await saveFileCache();
  await saveImageCache(nextEmbeddedImages);
  await prepareBuildContent();
  console.log("Google Drive content synchronization complete.");
}

await main();
