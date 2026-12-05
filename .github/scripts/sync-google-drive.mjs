import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
// import { restoreComponentBlocks } from "./restore-components.mjs";

const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();
const accessToken = process.env.GOOGLE_ACCESS_TOKEN?.trim();
const replaceContent = process.env.GOOGLE_DRIVE_REPLACE_CONTENT === "true";
const contentDirectory = path.resolve("content");
const metadataFile = path.resolve(".github/google-drive-content-metadata.json");
const googleDocumentMimeType = "application/vnd.google-apps.document";
const googleFolderMimeType = "application/vnd.google-apps.folder";

if (!folderId || !accessToken) {
  throw new Error("GOOGLE_DRIVE_FOLDER_ID and GOOGLE_ACCESS_TOKEN are required.");
}

let contentMetadata = {};
try {
  contentMetadata = JSON.parse(await readFile(metadataFile, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

function safeSegment(value, fallback) {
  const segment = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/^\.+$/, "")
    .trim();
  return segment || fallback;
}

function yamlString(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function insideContent(relativePath) {
  const destination = path.resolve(contentDirectory, relativePath);
  if (destination !== contentDirectory && !destination.startsWith(`${contentDirectory}${path.sep}`)) {
    throw new Error(`Unsafe Google Drive path: ${relativePath}`);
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
      fields: "nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)",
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

function withFrontMatter(document, markdown) {
  if (markdown.startsWith("---\n")) return markdown.trimEnd();

  console.log(`Adding front matter to ${document.name} (${document.id})`);
  console.log(document);
  console.log(markdown);  

  const metadata = contentMetadata[document.id] || {};
  const date = document.modifiedTime?.slice(0, 10) || new Date().toISOString().slice(0, 10);
  const sourceUrl = document.webViewLink || `https://docs.google.com/document/d/${document.id}/edit`;
  const frontMatter = [
    "---",
    `title: "${yamlString(metadata.title || document.name)}"`,
    `date: ${date}`,
    ...(metadata.eyebrow ? [`eyebrow: "${yamlString(metadata.eyebrow)}"`] : []),
    ...(metadata["cover-picture"] ? [`cover-picture: "${yamlString(metadata["cover-picture"])}"`] : []),
    "tags:",
    ...((Array.isArray(metadata.tags) && metadata.tags.length ? metadata.tags : ["google-drive"])
      .map((tag) => `  - "${yamlString(tag)}"`)),
    `google-drive-id: "${yamlString(document.id)}"`,
    `source-url: "${yamlString(sourceUrl)}"`,
    "---",
    "",
  ].join("\n");
  return `${frontMatter}${markdown.trimEnd()}`;
}

async function writeTheFile(destination, nextContent) {
  // let currentContent;
  // try {
  //   currentContent = await readFile(destination);
  // } catch (error) {
  //   if (error.code !== "ENOENT") throw error;
  // }

  const nextBuffer = Buffer.isBuffer(nextContent) ? nextContent : Buffer.from(nextContent);
  // if (!currentContent || !currentContent.equals(nextBuffer)) {
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, nextBuffer);
  console.log(`Wrote ${destination}`);
  //   return true;
  // }
  // return false;
}

async function syncFolder(currentFolderId, relativeDirectory, usedPaths) {
  const files = await listFolder(currentFolderId);

  for (const file of files) {
    const safeName = safeSegment(file.name, file.id);
    if (file.mimeType === googleFolderMimeType) {
      await syncFolder(file.id, path.join(relativeDirectory, safeName), usedPaths);
      continue;
    }

    if (file.mimeType === googleDocumentMimeType) {
      let relativePath = path.join(relativeDirectory, `${safeName}.md`);
      if (usedPaths.has(relativePath)) relativePath = path.join(relativeDirectory, `${safeName}-${file.id.slice(-8)}.md`);
      usedPaths.add(relativePath);

      const changed = await writeFile(insideContent(relativePath), withFrontMatter(file, await exportMarkdown(file.id)));
      console.log(`${changed ? "Updated" : "Unchanged"} ${relativePath}`);
      continue;
    }

    if (file.mimeType?.startsWith("application/vnd.google-apps.")) {
      console.warn(`Skipped unsupported Google Workspace file: ${file.name} (${file.mimeType})`);
      continue;
    }

    let relativePath = path.join(relativeDirectory, safeName);
    if (usedPaths.has(relativePath)) relativePath = path.join(relativeDirectory, `${file.id.slice(-8)}-${safeName}`);
    usedPaths.add(relativePath);

    const changed = await writeTheFile(insideContent(relativePath), await downloadFile(file.id));
    console.log(`${changed ? "Updated" : "Unchanged"} ${relativePath}`);
  }
}

if (replaceContent) {
  console.log("Replacing the temporary content directory from Google Drive.");
  await rm(contentDirectory, { recursive: true, force: true });
}

await mkdir(contentDirectory, { recursive: true });
await syncFolder(folderId, "", new Set());
console.log("Google Drive content synchronization complete.");
