/**
 * Exporte les Google Docs vers Markdown et gère leur cache d'images intégrées.
 * Ce module est appelé par google-drive/sync.mjs via run(files, context).
 * google-drive reste responsable de la finalisation (saveImageCache, prepareBuildContent).
 */
import { readFile, mkdir, stat } from "node:fs/promises";
import { execFile as executeFile } from "node:child_process";
import { promisify } from "node:util";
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
import {
  parseCodeMappings,
  replaceCodeFenceLanguages,
} from "./code-fence-mapping.mjs";
import { connectorConfig, mainConfig, configValue } from "../core/config.mjs";

const googleDriveCacheDirectory = path.resolve(".cache/google-drive");
export const embeddedImagesDirectory = path.join(
  googleDriveCacheDirectory,
  "embedded-images",
);
export const embeddedImagesMetadataFile = path.join(
  googleDriveCacheDirectory,
  "embedded-images.json",
);
const baseUrl = configValue(await mainConfig(), "base-path");

const embeddedImagesMetadataVersion = 14;
const responsiveImageWidths = Object.freeze([768, 1280]);
const responsiveImageExtensions = new Set(["jpg", "png"]);
const createProcess = promisify(executeFile);

async function readOptionalJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

function insideEmbeddedImagesCache(relativePath) {
  const destination = path.resolve(embeddedImagesDirectory, relativePath);
  if (
    destination !== embeddedImagesDirectory &&
    !destination.startsWith(`${embeddedImagesDirectory}${path.sep}`)
  ) {
    throw new Error(`Unsafe embedded image cache path: ${relativePath}`);
  }
  return destination;
}

async function cacheResponsiveImages(image) {
  if (
    !responsiveImageExtensions.has(image.extension) ||
    !Number.isInteger(image.width)
  )
    return [];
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
      await createProcess("cwebp", [
        "-quiet",
        "-resize",
        String(width),
        "0",
        source,
        "-o",
        destination,
      ]);
    }
    variants.push({ relativePath, width });
  }
  return variants;
}

async function cacheEmbeddedImage(content, extension, writeContentFile) {
  const image = embeddedImagePath(content, extension);
  const destination = insideEmbeddedImagesCache(image.relativePath);
  try {
    await stat(destination);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await writeContentFile(destination, content);
  }
  const imageWithDimensions = {
    ...image,
    extension,
    ...imageDimensions(content, extension),
  };
  return {
    ...imageWithDimensions,
    variants: await cacheResponsiveImages(imageWithDimensions),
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
export async function removeUnusedEmbeddedImages(directory, activePaths) {
  const { readdir, rm } = await import("node:fs/promises");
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

/**
 * Exporte les Google Docs de la liste vers Markdown.
 * Lit sa propre configuration depuis config/connectors/google-docs.yml.
 *
 * @param {Array<{ file, relativeDirectory, safeName, usedPaths }>} files
 * @param {{
 *   driveRequest: Function,
 *   writeContentFile: Function,
 *   insideContent: Function,
 *   getCachedDriveContent: Function,
 *   flattenPath: Function,
 *   flattenFolderTags: Function,
 *   unusedPath: Function,
 *   contentMetadata: Object,
 *   arrayFields: Set,
 * }} context
 * @returns {{ nextEmbeddedImages: Object }}
 */
export async function run(
  files,
  {
    driveRequest,
    writeContentFile,
    insideContent,
    getCachedDriveContent,
    flattenPath,
    flattenFolderTags,
    unusedPath,
    contentMetadata,
    arrayFields,
  },
) {
  async function exportMarkdown(fileId) {
    const parameters = new URLSearchParams({ mimeType: "text/markdown" });
    const response = await driveRequest(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?${parameters}`,
    );
    return response.text();
  }

  const googleDocsConfig = await connectorConfig("google-docs");
  const codeMappings = parseCodeMappings(googleDocsConfig);
  const googleDocsEnabled =
    configValue(googleDocsConfig, "enabled", "true") === "true";
  const frontmatterBoardForced =
    configValue(googleDocsConfig, "frontmatter-table-required") === "true";

  console.log(
    `Importing Google Docs: ${googleDocsEnabled}. Requiring a leading metadata table: ${frontmatterBoardForced}.`,
  );

  if (!googleDocsEnabled || files.length === 0) {
    return { nextEmbeddedImages: {} };
  }

  /** @type {Object<string, import('../google-drive/sync.mjs').EmbeddedImageRecord>} */
  const previousEmbeddedImages = await readOptionalJson(
    embeddedImagesMetadataFile,
    {},
  );
  /** @type {Object<string, import('../google-drive/sync.mjs').EmbeddedImageRecord>} */
  const nextEmbeddedImages = {};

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
        writeContentFile,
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
    return `${generatedFrontMatter(document, metadata, folderTags)}${body.trimEnd()}`;
  }

  for (const { file, relativeDirectory, safeName, usedPaths } of files) {
    const sourceRelativePath = path.join(relativeDirectory, `${safeName}.md`);
    const relativePath = unusedPath(
      flattenPath(sourceRelativePath),
      path.join(relativeDirectory, `${safeName}-${file.id.slice(-8)}.md`),
      usedPaths,
    );
    const embeddedImages = await documentInlineImages(file);
    const sourceMarkdown = await getCachedDriveContent(
      file,
      relativePath,
      "Google Doc",
      () => exportMarkdown(file.id),
    );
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
    const content = rewriteEmbeddedImageLinks(markdown, embeddedImages, {
      imageUrl: (image) => `${baseUrl}/assets/${image.relativePath}`,
      basePath: baseUrl,
    });
    await writeContentFile(insideContent(relativePath), content);
  }

  return { nextEmbeddedImages };
}
