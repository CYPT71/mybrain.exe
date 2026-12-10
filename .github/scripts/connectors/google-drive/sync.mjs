/**
 * Domain: Google Drive.
 * Imports Drive entries, converts Workspace content, and prepares build content.
 */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { execFile as executeFile } from "node:child_process";
import { createHash, createSign } from "node:crypto";
import { promisify } from "node:util";
import path from "node:path";
import {
  coerceFrontMatterArrays,
  extractLeadingTableFrontMatter,
  moveComponentAfterFirstHeading,
} from "./frontmatter.mjs";
import { parseCodeMappings, replaceCodeFenceLanguages } from "./code-fence-mapping.mjs";
import { configList, configValue, connectorConfig, yamlBlock } from "../core/config.mjs";
import { connectorSubmodule } from "../core/modules.mjs";

const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();
const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
const replaceContent = process.env.GOOGLE_DRIVE_REPLACE_CONTENT === "true";
const contentDirectory = path.resolve("content");
const googleDriveCacheDirectory = path.resolve(".cache/google-drive");
const cacheDirectory = path.join(googleDriveCacheDirectory, "files");
const folderCacheDirectory = path.join(googleDriveCacheDirectory, "folders");
const fallbackCacheDirectory = path.join(googleDriveCacheDirectory, "content-fallback");
const embeddedImagesDirectory = path.join(googleDriveCacheDirectory, "embedded-images");
const buildContentDirectory = path.resolve(".cache/google-drive-build-content");
const metadataFile = path.resolve(".github/google-drive-content-metadata.json");
const cacheMetadataFile = path.join(googleDriveCacheDirectory, "metadata.json");
const embeddedImagesMetadataFile = path.join(googleDriveCacheDirectory, "embedded-images.json");
const arrayFieldsFile = path.join(googleDriveCacheDirectory, "array-fields.json");
const googleFolderMimeType = "application/vnd.google-apps.folder";
const embeddedImagesMetadataVersion = 13;
const createProcess = promisify(executeFile);
const responsiveImageWidths = Object.freeze([768, 1280]);
const responsiveImageExtensions = new Set(["jpg", "png"]);

if (!folderId || !serviceAccountJson) {
  throw new Error("GOOGLE_DRIVE_FOLDER_ID and GOOGLE_SERVICE_ACCOUNT_JSON are required.");
}

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

async function googleAccessToken() {
  const credentials = JSON.parse(serviceAccountJson);
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(JSON.stringify({
    iss: credentials.client_email,
    scope: "https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/documents.readonly https://www.googleapis.com/auth/presentations.readonly",
    aud: credentials.token_uri,
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const assertion = `${header}.${claim}.${signer.sign(credentials.private_key, "base64url")}`;
  const response = await fetch(credentials.token_uri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error(`Google OAuth returned ${response.status}: ${await response.text()}`);
  return (await response.json()).access_token;
}

const accessToken = await googleAccessToken();

await mkdir(googleDriveCacheDirectory, { recursive: true });

let contentMetadata = {};
try {
  contentMetadata = JSON.parse(await readFile(metadataFile, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const googleConfig = await connectorConfig("google-drive");
const googleDocsModule = connectorSubmodule("google-drive", "google-docs");
const googleSlidesModule = connectorSubmodule("google-drive", "google-slides");
const codeMappings = parseCodeMappings(googleConfig);
const googleDocsEnabled = configValue(
  googleConfig,
  googleDocsModule.configKey,
  String(googleDocsModule.defaultEnabled),
) === "true";
const slidesEnabled = configValue(
  googleConfig,
  googleSlidesModule.configKey,
  String(googleSlidesModule.defaultEnabled),
) === "true";
const frontmatterBoardForced = configValue(googleConfig, "frontmatter-table-required") === "true";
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
const addFlattenFolderTags = /^true\s*(?:#.*)?$/mi.test(
  flattenConfig.match(/^\s*tag-accordingly:\s*(.*)$/mi)?.[1] || "",
);
let previousCachedFiles = {};
try {
  previousCachedFiles = JSON.parse(await readFile(cacheMetadataFile, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const nextCachedFiles = {};
let previousEmbeddedImages = {};
try {
  previousEmbeddedImages = JSON.parse(await readFile(embeddedImagesMetadataFile, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const nextEmbeddedImages = {};
let learnedArrayFields = [];
try {
  learnedArrayFields = JSON.parse(await readFile(arrayFieldsFile, "utf8"));
  if (!Array.isArray(learnedArrayFields) || learnedArrayFields.some((field) => typeof field !== "string")) {
    throw new Error(`${arrayFieldsFile} must contain a JSON array of field names.`);
  }
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const arrayFields = new Set(learnedArrayFields);
console.log(`Loaded ${codeMappings.size} code language mapping(s).`);
console.log(`Importing Google Docs: ${googleDocsEnabled}; Google Slides: ${slidesEnabled}.`);
console.log(`Requiring a leading metadata table: ${frontmatterBoardForced}.`);
console.log(`Keeping ${excludedFlattenPaths.size} path(s) unflattened.`);
console.log(`Caching all files: ${cacheAllFiles}; rclone folders: ${cachedFolders.size}.`);

function safeSegment(value, fallback, preserveExtension = false) {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const extension = preserveExtension ? path.extname(normalized) : "";
  const name = extension ? normalized.slice(0, -extension.length) : normalized;
  const slug = name
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `${slug}${extension}` : fallback;
}

function flattenPath(relativePath) {
  const original = relativePath.split(path.sep).join("/");
  if (isFlattenExcluded(original)) return original;

  const [topLevel, ...rest] = original.split("/");
  return rest.length > 1 ? `${topLevel}/${rest.join("-")}` : original;
}

function isFlattenExcluded(relativePath) {
  return [...excludedFlattenPaths].some((excluded) => {
    const folder = excluded.replace(/^\/+|\/+$/g, "");
    return relativePath === folder || relativePath.startsWith(`${folder}/`);
  });
}

function isCachedPath() {
  return cacheAllFiles;
}

async function copyCachedDirectory(source, destination) {
  await mkdir(destination, { recursive: true });
  const entries = await readdir(source, { withFileTypes: true });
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

function flattenFolderTags(relativePath) {
  const parts = relativePath.split(path.sep).join("/").split("/");
  if (!addFlattenFolderTags || isFlattenExcluded(relativePath) || parts.length <= 2) return [];
  return parts.slice(1, -1).map((_, index, folders) => folders.slice(0, index + 1).join("/"));
}

function yamlString(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, "\\n");
}

function normalizeDate(value) {
  if (typeof value !== "string") return value;

  const match = value.trim().match(
    /^(\d{4}-\d{2}-\d{2})[ \t]+(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:\s*(Z|[+-]\d{2}:?\d{2}))?$/i,
  );
  if (!match) return value;

  const timezone = match[3]?.replace(/^([+-]\d{2})(\d{2})$/, "$1:$2").toUpperCase() || "";
  return `${match[1]}T${match[2]}${timezone}`;
}

function yamlField(key, value) {
  if (Array.isArray(value)) {
    return [
      `${key}:`,
      ...value.filter(Boolean).map((item) => `  - "${yamlString(item)}"`),
    ];
  }
  return [`${key}: "${yamlString(value)}"`];
}

function insideContent(relativePath) {
  const destination = path.resolve(contentDirectory, relativePath);
  if (destination !== contentDirectory && !destination.startsWith(`${contentDirectory}${path.sep}`)) {
    throw new Error(`Unsafe Google Drive path: ${relativePath}`);
  }
  return destination;
}

function insideCache(relativePath) {
  const destination = path.resolve(cacheDirectory, relativePath);
  if (destination !== cacheDirectory && !destination.startsWith(`${cacheDirectory}${path.sep}`)) {
    throw new Error(`Unsafe Google Drive cache path: ${relativePath}`);
  }
  return destination;
}

function insideEmbeddedImagesCache(relativePath) {
  const destination = path.resolve(embeddedImagesDirectory, relativePath);
  if (destination !== embeddedImagesDirectory && !destination.startsWith(`${embeddedImagesDirectory}${path.sep}`)) {
    throw new Error(`Unsafe embedded image cache path: ${relativePath}`);
  }
  return destination;
}

async function driveRequest(url) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Google Drive API returned ${response.status}: ${body.slice(0, 500)}`);
  }

  return response;
}

async function listFolder(folder) {
  const files = [];
  let pageToken;

  do {
    const parameters = new URLSearchParams({
      q: `'${folder.replace(/'/g, "\\'")}' in parents and trashed = false`,
      fields: "nextPageToken,files(id,name,mimeType,modifiedTime,md5Checksum,webViewLink)",
      orderBy: "folder,name",
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) parameters.set("pageToken", pageToken);

    const response = await driveRequest(`https://www.googleapis.com/drive/v3/files?${parameters}`);
    const payload = await response.json();
    files.push(...(payload.files || []));
    pageToken = payload.nextPageToken;
  } while (pageToken);

  return files;
}

async function exportMarkdown(fileId) {
  const parameters = new URLSearchParams({ mimeType: "text/markdown" });
  const response = await driveRequest(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?${parameters}`,
  );
  return response.text();
}

async function downloadFile(fileId) {
  const response = await driveRequest(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
  );
  return Buffer.from(await response.arrayBuffer());
}

function embeddedImageExtension(contentType) {
  const mimeType = contentType?.split(";", 1)[0].toLowerCase();
  return {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/svg+xml": "svg",
  }[mimeType] || "png";
}

function embeddedImagePath(content, extension, documentPath) {
  const digest = createHash("sha256").update(content).digest("hex");
  const flattenedDocumentPath = documentPath
    .replace(/\\/g, "/")
    .replace(/\.[^.]+$/, "")
    .split("/")
    .filter(Boolean)
    .join("-");
  return {
    digest,
    relativePath: path.posix.join("images", `${flattenedDocumentPath}-${digest}.${extension}`),
  };
}

function markdownAltText(value) {
  return String(value || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[\[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function imageDimensions(content, extension) {
  if (extension === "png" && content.subarray(1, 4).toString() === "PNG" && content.length >= 24) {
    return { width: content.readUInt32BE(16), height: content.readUInt32BE(20) };
  }
  if (extension === "gif" && content.subarray(0, 3).toString() === "GIF" && content.length >= 10) {
    return { width: content.readUInt16LE(6), height: content.readUInt16LE(8) };
  }
  if (extension === "jpg") {
    for (let offset = 2; offset + 9 < content.length;) {
      if (content[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = content[offset + 1];
      const length = content.readUInt16BE(offset + 2);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        const height = content.readUInt16BE(offset + 5);
        const width = content.readUInt16BE(offset + 7);
        const orientation = jpegExifOrientation(content);
        // Browsers honour EXIF orientation for the original JPEG. Mirror that
        // geometry in markup so a portrait photo never reserves a landscape box.
        return orientation >= 5 && orientation <= 8
          ? { width: height, height: width, orientation }
          : { width, height, orientation };
      }
      offset += length + 2;
    }
  }
  return {};
}

function jpegExifOrientation(content) {
  if (content.length < 12 || content.readUInt16BE(0) !== 0xffd8) return 1;
  for (let offset = 2; offset + 10 < content.length;) {
    if (content[offset] !== 0xff) { offset += 1; continue; }
    const marker = content[offset + 1];
    const length = content.readUInt16BE(offset + 2);
    if (length < 2 || offset + length + 2 > content.length) break;
    if (marker === 0xe1 && content.subarray(offset + 4, offset + 10).toString() === "Exif\0\0") {
      const tiff = offset + 10;
      const littleEndian = content.subarray(tiff, tiff + 2).toString() === "II";
      const read16 = (position) => littleEndian ? content.readUInt16LE(position) : content.readUInt16BE(position);
      const read32 = (position) => littleEndian ? content.readUInt32LE(position) : content.readUInt32BE(position);
      const ifd = tiff + read32(tiff + 4);
      if (ifd + 2 > content.length) return 1;
      const entries = read16(ifd);
      for (let index = 0; index < entries; index += 1) {
        const entry = ifd + 2 + index * 12;
        if (entry + 12 > content.length) return 1;
        if (read16(entry) === 0x0112 && read16(entry + 2) === 3 && read32(entry + 4) === 1) {
          const orientation = read16(entry + 8);
          return orientation >= 1 && orientation <= 8 ? orientation : 1;
        }
      }
    }
    offset += length + 2;
  }
  return 1;
}

function htmlAttribute(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function responsiveImageAttributes(variants = []) {
  if (!variants.length) return "";
  const sources = variants
    .toSorted((left, right) => left.width - right.width)
    .map(({ relativePath, width }) => `/assets/${relativePath} ${width}w`)
    .join(", ");
  return ` srcset="${sources}" sizes="(max-width: 768px) 100vw, 1280px"`;
}

function embeddedImageMarkup({ relativePath, width, height, variants }, alt) {
  const caption = htmlAttribute(alt || "Illustration");
  const source = `/assets/${relativePath}`;
  const dimensions = Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0
    ? ` width="${width}" height="${height}"`
    : "";
  const responsive = responsiveImageAttributes(variants);
  return [
    `<figure class="article-figure">`,
    `<button class="article-figure-zoom" type="button" data-image-zoom data-image-caption="${caption}" data-image-source="${source}" aria-label="Agrandir l’illustration : ${caption}">`,
    `<img src="${source}" alt="${caption}"${dimensions}${responsive} loading="lazy" decoding="async">`,
    `</button>`,
    `<figcaption>${caption}<a href="${source}" target="_blank" rel="noopener noreferrer">Ouvrir l’original</a></figcaption>`,
    `</figure>`,
  ].join("");
}

function responsiveImagePath(relativePath, width) {
  return relativePath.replace(/\.(?:jpe?g|png)$/i, `-${width}w.webp`);
}

async function cacheResponsiveImages(image) {
  if (!responsiveImageExtensions.has(image.extension) || !Number.isInteger(image.width)) return [];
  // cwebp has no portable auto-orient option in the CI image. Keep the original
  // JPEG for rotated captures instead of generating a visually incorrect WebP.
  if (image.orientation && image.orientation !== 1) return [];
  const source = insideEmbeddedImagesCache(image.relativePath);
  const widths = responsiveImageWidths.filter((width) => width < image.width);
  const variants = [];
  for (const width of widths) {
    const relativePath = responsiveImagePath(image.relativePath, width);
    const destination = insideEmbeddedImagesCache(relativePath);
    try {
      await stat(destination);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(path.dirname(destination), { recursive: true });
      await createProcess("cwebp", ["-quiet", "-resize", String(width), "0", source, "-o", destination]);
    }
    variants.push({ relativePath, width });
  }
  return variants;
}

async function cacheEmbeddedImage(content, extension, documentPath) {
  const image = embeddedImagePath(content, extension, documentPath);
  const destination = insideEmbeddedImagesCache(image.relativePath);
  try {
    await stat(destination);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await writeTheFile(destination, content);
  }
  const imageWithDimensions = { ...image, extension, ...imageDimensions(content, extension) };
  return { ...imageWithDimensions, variants: await cacheResponsiveImages(imageWithDimensions) };
}

function imageCachePaths(image) {
  return [image.relativePath, ...(image.variants || []).map(({ relativePath }) => relativePath)];
}

async function cachedImagesAreAvailable(images) {
  const available = await Promise.all(images.flatMap(image => imageCachePaths(image)).map(async (relativePath) => {
    try {
      await stat(insideEmbeddedImagesCache(relativePath));
      return true;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return false;
    }
  }));
  return available.every(Boolean);
}

function inlineObjectIds(content = []) {
  const ids = [];
  for (const element of content) {
    for (const part of element.paragraph?.elements || []) {
      if (part.inlineObjectElement?.inlineObjectId) ids.push(part.inlineObjectElement.inlineObjectId);
    }
    for (const row of element.table?.tableRows || []) {
      for (const cell of row.tableCells || []) ids.push(...inlineObjectIds(cell.content));
    }
    if (element.tableOfContents?.content) ids.push(...inlineObjectIds(element.tableOfContents.content));
  }
  return ids;
}

function documentTabs(document) {
  const tabs = (document.tabs || [])
    .map((tab) => tab.documentTab)
    .filter(Boolean);
  // `tabs` is returned only when includeTabsContent=true. Retain the legacy
  // top-level shape for older Google Docs responses.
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

async function documentInlineImages(file, documentPath) {
  const existing = previousEmbeddedImages[file.id];
  if (
    existing?.version === embeddedImagesMetadataVersion
    && existing.modifiedTime === file.modifiedTime
    && Array.isArray(existing.images)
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
  const inlineObjects = tabs.flatMap((tab) => inlineObjectIds(tab.body?.content)
    .map((objectId) => tab.inlineObjects?.[objectId]?.inlineObjectProperties?.embeddedObject));
  // Images with a text-wrapping layout are positioned objects rather than
  // inline objects. Google Markdown can omit their reference entirely.
  const positionedObjects = tabs.flatMap((tab) => Object.values(tab.positionedObjects || {})
    .map((object) => object.positionedObjectProperties?.embeddedObject));
  // Header/footer images are not part of body.content. Keep them as a final
  // fallback too, so fixed or anchored images can never disappear from export.
  const auxiliaryInlineObjects = tabs.flatMap((tab) => Object.values(tab.inlineObjects || {})
    .map((object) => object.inlineObjectProperties?.embeddedObject));
  const embeddedObjects = uniqueEmbeddedObjects(inlineObjects, positionedObjects, auxiliaryInlineObjects);
  console.log(`Found ${inlineObjects.length} inline, ${positionedObjects.length} positioned, and ${auxiliaryInlineObjects.length} auxiliary image object(s) in ${file.name}.`);
  const images = [];

  for (const embeddedObject of embeddedObjects) {
    const contentUri = embeddedObject?.imageProperties?.contentUri;
    if (!contentUri) continue;
    const imageResponse = await driveRequest(contentUri);
    const extension = embeddedImageExtension(imageResponse.headers.get("content-type"));
    const image = await cacheEmbeddedImage(
      Buffer.from(await imageResponse.arrayBuffer()),
      extension,
      documentPath,
    );
    images.push({
      ...image,
      alt: markdownAltText(embeddedObject.description || embeddedObject.title),
    });
  }

  nextEmbeddedImages[file.id] = { version: embeddedImagesMetadataVersion, modifiedTime: file.modifiedTime, images };
  return images;
}

async function slidesPresentation(fileId) {
  const response = await driveRequest(
    "https://slides.googleapis.com/v1/presentations/" + encodeURIComponent(fileId),
  );
  return response.json();
}

async function slideThumbnail(slide, presentationId) {
  const parameters = new URLSearchParams({
    "thumbnailProperties.mimeType": "PNG",
    "thumbnailProperties.thumbnailSize": "LARGE",
  });
  const response = await driveRequest(
    "https://slides.googleapis.com/v1/presentations/"
      + encodeURIComponent(presentationId)
      + "/pages/"
      + encodeURIComponent(slide.objectId)
      + "/thumbnail?"
      + parameters,
  );
  return (await response.json()).contentUrl;
}

function presentationSlideMarkdown(images) {
  return images
    .map((image) => embeddedImageMarkup(image, image.alt))
    .join("\n\n");
}

async function presentationSlideImages(file, documentPath) {
  const existing = previousEmbeddedImages[file.id];
  if (
    existing?.version === embeddedImagesMetadataVersion
    && existing.modifiedTime === file.modifiedTime
    && Array.isArray(existing.images)
  ) {
    if (await cachedImagesAreAvailable(existing.images)) {
      nextEmbeddedImages[file.id] = existing;
      return existing.images;
    }
  }

  const presentation = await slidesPresentation(file.id);
  const images = [];
  for (const [index, slide] of presentation.slides.entries()) {
    const response = await driveRequest(await slideThumbnail(slide, file.id));
    const extension = embeddedImageExtension(response.headers.get("content-type"));
    const image = await cacheEmbeddedImage(
      Buffer.from(await response.arrayBuffer()),
      extension,
      documentPath,
    );
    images.push({ ...image, alt: `Diapositive ${index + 1}` });
  }
  nextEmbeddedImages[file.id] = { version: embeddedImagesMetadataVersion, modifiedTime: file.modifiedTime, images };
  return images;
}

function rewriteEmbeddedImageLinks(markdown, images) {
  // A previous cache may predate the array-backed image metadata. The caller
  // normally refreshes it, but never let a malformed cache abort publication.
  images = Array.isArray(images) ? images : [];
  let imageIndex = 0;
  const usedImagePaths = new Set();
  const imageMarkdown = (image, alt, sourceImage) => {
    if (!sourceImage) return image;
    usedImagePaths.add(sourceImage.relativePath);
    return embeddedImageMarkup(sourceImage, markdownAltText(alt) || sourceImage.alt);
  };

  // Docs' Markdown export uses reference images (`![][image1]`) rather than
  // inline URLs. Resolve the numbered label directly against the same ordered
  // inline-object list obtained from the Docs API.
  let rewritten = markdown.replace(/!\[([^\]]*)\]\[([^\]]+)\]/g, (image, alt, reference) => {
    const match = reference.trim().match(/^image(\d+)$/i);
    return imageMarkdown(image, alt, match ? images[Number(match[1]) - 1] : null);
  });

  rewritten = rewritten.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)(?:\s+"[^"]*")?\)/g, (image, alt, url) => {
    if (!/googleusercontent\.com/i.test(url) || imageIndex >= images.length) return image;
    return imageMarkdown(image, alt, images[imageIndex++]);
  });

  // The definitions are no longer needed after their image references have
  // been made inline. Google Docs may embed their source as a data URI.
  rewritten = rewritten.replace(/^\s*\[image\d+\]:\s*<?(?:https?:\/\/\S+|data:image\/\S+)>?\s*$/gim, "");

  // Some Google Docs image layouts have no Markdown reference in the export.
  // Preserve them at the end of the document rather than silently losing them.
  const unreferencedImages = images.filter(({ relativePath }) => !usedImagePaths.has(relativePath));
  if (!unreferencedImages.length) return rewritten;

  const fallbackImages = unreferencedImages
    .map((image) => embeddedImageMarkup(image, image.alt))
    .join("\n\n");
  return `${rewritten.trimEnd()}\n\n${fallbackImages}\n`;
}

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
    const relativePath = path.relative(embeddedImagesDirectory, destination).split(path.sep).join("/");
    if (!activePaths.has(relativePath)) await rm(destination, { force: true });
  }
}

function cleanGoogleMarkdown(markdown) {
  return markdown
    // Google Docs may export line breaks in component YAML as vertical tabs.
    .replace(/[\u000B\u000C\u0085\u2028\u2029]/g, "\n")
    .replace(/[\u0000-\u0008\u000E-\u001F\u007F]/g, "");
}

function coverPictureSource(value) {
  if (typeof value !== "string") return value;
  // A Google Docs metadata table can contain a Markdown image. The theme's
  // img element needs the URL itself, not the `![alt](url)` expression.
  const markdownImage = value.trim().match(/^!\[[^\]]*\]\(\s*<?([^\s)>]+)>?(?:\s+["'][^"']*["'])?\s*\)$/);
  return markdownImage ? markdownImage[1] : value;
}

const reservedFrontMatterFields = new Set([
  "title",
  "date",
  "eyebrow",
  "cover-picture",
  "cover-image",
  "tags",
  "author",
  "description",
  "layout",
  "google-drive-id",
  "source-url",
]);

function additionalFrontMatterFields(metadata) {
  return Object.entries(metadata)
    .filter(([key, value]) => !reservedFrontMatterFields.has(key) && value !== undefined && value !== null && value !== "")
    .flatMap(([key, value]) => yamlField(key, value));
}

function isEventContent(relativePath) {
  return relativePath.replace(/\\/g, "/").startsWith("events/");
}

function dateOnly(value) {
  const match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/);
  return match?.[1];
}

function eventStartDate(metadata, date, relativePath) {
  if (!isEventContent(relativePath)) return [];
  const startDate = dateOnly(metadata.startDate) || dateOnly(date);
  if (!startDate) {
    throw new Error(`${relativePath} is an event and must define a valid YYYY-MM-DD startDate or date.`);
  }
  return [`startDate: "${startDate}"`];
}

function generatedFrontMatter(document, metadata, folderTags, relativePath) {
  const coverPicture = coverPictureSource(metadata["cover-picture"] || metadata["cover-image"]);
  const tags = [...new Set([...(Array.isArray(metadata.tags) ? metadata.tags : []), ...folderTags])];
  const date = normalizeDate(
    metadata.date || document.modifiedTime?.slice(0, 10) || new Date().toISOString().slice(0, 10),
  );
  const workspaceType = document.mimeType === googleSlidesModule.mimeType ? "presentation" : "document";
  const sourceUrl = document.webViewLink || `https://docs.google.com/${workspaceType}/d/${document.id}/edit`;
  return [
    "---",
    `title: "${yamlString(metadata.title || document.name)}"`,
    `date: "${yamlString(date)}"`,
    ...eventStartDate(metadata, date, relativePath),
    ...(metadata.eyebrow ? [`eyebrow: "${yamlString(metadata.eyebrow)}"`] : []),
    ...(coverPicture ? [`cover-picture: "${yamlString(coverPicture)}"`] : []),
    ...(tags.length
      ? ["tags:", ...tags.map((tag) => `  - "${yamlString(tag)}"`)]
      : ["tags: []"]),
    ...(metadata.author ? [`author: "${yamlString(metadata.author)}"`] : []),
    ...(metadata.description ? [`description: "${yamlString(metadata.description)}"`] : []),
    ...(metadata.layout ? [`layout: "${yamlString(metadata.layout)}"`] : []),
    ...additionalFrontMatterFields(metadata),
    `google-drive-id: "${yamlString(document.id)}"`,
    `source-url: "${yamlString(sourceUrl)}"`,
    "---",
    "",
  ].join("\n");
}

function yamlFrontMatterValue(markdown, field) {
  const match = markdown.match(new RegExp(`^${field}:\\s*["']?([^\\n"']+)["']?\\s*$`, "mi"));
  return match?.[1]?.trim();
}

function ensureExistingEventStartDate(markdown, document, relativePath) {
  if (!isEventContent(relativePath)) return markdown;
  const frontMatterEnd = markdown.split(/\r?\n/).findIndex((line, index) => index > 0 && line.trim() === "---");
  if (frontMatterEnd < 0) return markdown;
  const lines = markdown.split(/\r?\n/);
  const header = lines.slice(0, frontMatterEnd + 1).join("\n");
  const validStartDate = dateOnly(yamlFrontMatterValue(header, "startDate"));
  if (validStartDate) return markdown;

  const fallbackDate = dateOnly(yamlFrontMatterValue(header, "date")) || dateOnly(document.modifiedTime);
  if (!fallbackDate) {
    throw new Error(`${relativePath} is an event and must define a valid YYYY-MM-DD startDate or date.`);
  }
  const startDateField = `startDate: "${fallbackDate}"`;
  const updatedHeader = /^(?:startDate|startdate):.*$/mi.test(header)
    ? header.replace(/^(?:startDate|startdate):.*$/mi, startDateField)
    : `${header.slice(0, -3)}${startDateField}\n---`;
  return `${updatedHeader}\n${lines.slice(frontMatterEnd + 1).join("\n")}`;
}

function withFrontMatter(document, markdown, folderTags = [], relativePath = "") {
  markdown = markdown.trimStart();
  const tableFrontMatter = extractLeadingTableFrontMatter(markdown, arrayFields);
  if (frontmatterBoardForced && !tableFrontMatter) return null;

  if (/^---\r?\n/.test(markdown)) {
    return ensureExistingEventStartDate(
      coerceFrontMatterArrays(markdown, arrayFields).markdown.trimEnd(),
      document,
      relativePath,
    );
  }

  // A table deliberately authored in the document is authoritative. The
  // repository registry is only a fallback for documents without front matter.
  const metadata = tableFrontMatter?.metadata || contentMetadata[document.id] || {};
  const body = tableFrontMatter?.markdown || markdown;
  return `${generatedFrontMatter(document, metadata, folderTags, relativePath)}${body.trimEnd()}`;
}

async function writeTheFile(destination, nextContent) {
  const nextBuffer = Buffer.isBuffer(nextContent) ? nextContent : Buffer.from(nextContent);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, nextBuffer);
  console.log(`Wrote ${destination}`);

}

async function getCachedDriveContent(file, relativePath, kind, fetchContent) {
  if (!isCachedPath()) return fetchContent();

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
  await writeTheFile(insideCache(relativePath), content);
  nextCachedFiles[file.id] = {
    kind,
    md5Checksum: file.md5Checksum,
    modifiedTime: file.modifiedTime,
    relativePath,
  };
  return content;
}

function unusedPath(relativePath, fallbackPath, usedPaths) {
  const pathToUse = usedPaths.has(relativePath) ? fallbackPath : relativePath;
  usedPaths.add(pathToUse);
  return pathToUse;
}

async function syncWorkspaceDocument(file, relativeDirectory, safeName, usedPaths, isDocument) {
  const sourceRelativePath = path.join(relativeDirectory, `${safeName}.md`);
  const relativePath = unusedPath(
    flattenPath(sourceRelativePath),
    path.join(relativeDirectory, `${safeName}-${file.id.slice(-8)}.md`),
    usedPaths,
  );
  const embeddedImages = isDocument
    ? await documentInlineImages(file, relativePath)
    : await presentationSlideImages(file, relativePath);
  const kind = isDocument ? "Google Doc" : "Google Slides images";
  const sourceMarkdown = await getCachedDriveContent(file, relativePath, kind, () => (
    isDocument ? exportMarkdown(file.id) : presentationSlideMarkdown(embeddedImages)
  ));
  const mappedMarkdown = isDocument
    ? rewriteEmbeddedImageLinks(
      replaceCodeFenceLanguages(cleanGoogleMarkdown(sourceMarkdown), codeMappings),
      embeddedImages,
    )
    : cleanGoogleMarkdown(sourceMarkdown);
  const content = withFrontMatter(
    file,
    moveComponentAfterFirstHeading(mappedMarkdown, "three-shader-card"),
    flattenFolderTags(sourceRelativePath),
    relativePath,
  );
  if (content === null) return console.log(`Ignored ${relativePath}: no leading metadata table.`);
  const changed = await writeTheFile(insideContent(relativePath), content);
  console.log(`${changed ? "Updated" : "Unchanged"} ${relativePath}`);
}

async function syncRegularFile(file, relativeDirectory, safeName, usedPaths) {
  const relativePath = unusedPath(
    flattenPath(path.join(relativeDirectory, safeName)),
    path.join(relativeDirectory, `${file.id.slice(-8)}-${safeName}`),
    usedPaths,
  );
  const content = await getCachedDriveContent(file, relativePath, "file", () => downloadFile(file.id));
  const changed = await writeTheFile(insideContent(relativePath), content);
  console.log(`${changed ? "Updated" : "Unchanged"} ${relativePath}`);
}

function driveEntryKind(file) {
  if (file.mimeType === googleFolderMimeType) return "folder";
  if (googleDocsEnabled && file.mimeType === googleDocsModule.mimeType) return "document";
  if (slidesEnabled && file.mimeType === googleSlidesModule.mimeType) return "presentation";
  return file.mimeType?.startsWith("application/vnd.google-apps.") ? "workspace" : "file";
}

async function visitDriveFolder({ file, relativeDirectory, safeName, usedPaths, sourceDirectory }) {
  const folderPath = path.join(relativeDirectory, safeName).split(path.sep).join("/");
  const sourceFolderPath = path.posix.join(sourceDirectory, file.name);
  if (cachedFolders.has(sourceFolderPath)) {
    console.log(`Skipping content sync for rclone-cached folder ${folderPath}`);
    return;
  }
  await syncFolder(file.id, folderPath, usedPaths, sourceFolderPath);
}

const driveEntryVisitors = Object.freeze({
  folder: visitDriveFolder,
  document: ({ file, relativeDirectory, safeName, usedPaths }) => syncWorkspaceDocument(file, relativeDirectory, safeName, usedPaths, true),
  presentation: ({ file, relativeDirectory, safeName, usedPaths }) => syncWorkspaceDocument(file, relativeDirectory, safeName, usedPaths, false),
  workspace: ({ file }) => console.warn(`Skipped unsupported Google Workspace file: ${file.name} (${file.mimeType})`),
  file: ({ file, relativeDirectory, safeName, usedPaths }) => syncRegularFile(file, relativeDirectory, safeName, usedPaths),
});

async function syncFolder(currentFolderId, relativeDirectory, usedPaths, sourceDirectory = "") {
  for (const file of await listFolder(currentFolderId)) {
    const kind = driveEntryKind(file);
    const isRegularFile = kind === "file";
    const safeName = safeSegment(file.name, file.id, isRegularFile);
    await driveEntryVisitors[kind]({ file, relativeDirectory, safeName, usedPaths, sourceDirectory });
  }
}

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

await mkdir(contentDirectory, { recursive: true });
await syncFolder(folderId, "", new Set());
if (cacheAllFiles || Object.keys(previousCachedFiles).length > 0) {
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

await mkdir(embeddedImagesDirectory, { recursive: true });
await removeUnusedEmbeddedImages(
  embeddedImagesDirectory,
  new Set(Object.values(nextEmbeddedImages).flatMap(({ images = [] }) => images.flatMap(imageCachePaths))),
);
await writeFile(embeddedImagesMetadataFile, JSON.stringify(nextEmbeddedImages, null, 2));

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
console.log("Google Drive content synchronization complete.");

