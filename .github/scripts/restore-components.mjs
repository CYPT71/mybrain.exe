import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

function normalizeComponentLine(line) {
  return line
    .replace(/ {2}$/, "")
    .replace(/\\([\\`*_{}\[\]()<>#+.!|>-])/g, "$1");
}

/**
 * Google Docs' Markdown export turns a fenced `component` block into ordinary
 * paragraphs. It keeps the component fields and the Markdown hard-breaks, so
 * reconstruct the original fence before Eleventy reads the article.
 */
export function restoreComponentBlocks(markdown) {
  // Google Docs may export line breaks from a code block as U+000B
  // (vertical tabulation), rather than a conventional newline.
  const lines = markdown.replace(/\r\n|\u000B/g, "\n").split("\n");
  const restored = [];

  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index] === "```") {
      let end = index + 1;
      while (end < lines.length && lines[end] !== "```") end += 1;
      const block = lines.slice(index + 1, end);
      const hasComponentName = /^name:\s*[a-z0-9][a-z0-9-]*\s*$/i.test(block[0] || "");
      const hasComponentFields = block.slice(1).some((line) =>
        /^\s*(?:diagram|title|description):/.test(line),
      );

      if (end < lines.length && hasComponentName && hasComponentFields) {
        restored.push("```component", ...block, "```");
        index = end;
        continue;
      }
    }

    const component = /^name:\s*([a-z0-9][a-z0-9-]*)\s{2,}$/i.exec(lines[index]);
    if (!component) {
      restored.push(lines[index]);
      continue;
    }

    let end = index + 1;
    while (end < lines.length && lines[end].trim() !== "") end += 1;
    const block = lines.slice(index, end);
    const hasComponentFields = block.slice(1).some((line) =>
      /^\s*(?:diagram|title|description):/.test(line),
    );

    if (!hasComponentFields) {
      restored.push(lines[index]);
      continue;
    }

    restored.push("```component", ...block.map(normalizeComponentLine), "```");
    index = end - 1;
  }

  return restored.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const filename of process.argv.slice(2)) {
    const markdown = await readFile(filename, "utf8");
    const restored = restoreComponentBlocks(markdown);
    if (restored !== markdown) {
      await writeFile(filename, restored);
      console.log(`Restored component blocks in ${filename}`);
    }
  }
}
