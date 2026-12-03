import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

function normalizeComponentLine(line) {
  return line
    .replace(/ {2}$/, "")
    // Drive escapes Markdown punctuation in code exports (`\\=`, `\\*`, …).
    // Keep a backslash before letters and digits, so paths and identifiers are
    // not accidentally rewritten.
    .replace(/\\([^\p{L}\p{N}\s])/gu, "$1");
}

const codeLanguages = new Set([
  "bash", "c", "cpp", "css", "dockerfile", "glsl", "go", "html", "java",
  "javascript", "js", "json", "python", "py", "rust", "sh", "sql", "toml",
  "ts", "typescript", "xml", "yaml", "yml",
]);

function inferCodeLanguage(block) {
  const source = block.join("\n");
  const firstLine = block[0]?.trim().toLowerCase();
  const explicitLanguage = /^(?:language|lang):\s*([a-z0-9_+-]+)$/i.exec(firstLine || "");
  if (explicitLanguage) return { language: explicitLanguage[1].toLowerCase(), offset: 1 };
  if (codeLanguages.has(firstLine)) return { language: firstLine, offset: 1 };
  if (/\b(?:gl_Position|gl_FragColor|uniform|varying|vec[234])\b/.test(source)) {
    return { language: "glsl", offset: 0 };
  }
  if (/^\s*#include\s*[<\"]/.test(source)) return { language: "cpp", offset: 0 };
  if (/^\s*(?:import |export |const |let |function )/m.test(source)) return { language: "javascript", offset: 0 };
  if (/^\s*(?:def |class |from \S+ import |import \S+)/m.test(source)) return { language: "python", offset: 0 };
  return null;
}

/**
 * Google Docs' Markdown export turns a fenced `component` block into ordinary
 * paragraphs. It keeps the component fields and the Markdown hard-breaks, so
 * reconstruct the original fence before Eleventy reads the article.
 */
export function restoreComponentBlocks(markdown) {
  // Google Docs may export line breaks from a code block as U+000B
  // (vertical tabulation), rather than a conventional newline.
  const lines = markdown
    .replace(/\r\n|\u000B/g, "\n")
    // Markdown exported from Docs may escape the three fence delimiters.
    .replace(/^\\`\\`\\`/gm, "```")
    .split("\n");
  const restored = [];

  for (let index = 0; index < lines.length; index += 1) {
    const typedFence = /^```([^\s`]+)\s*$/.exec(lines[index]);
    if (typedFence && typedFence[1] !== "component") {
      let end = index + 1;
      while (end < lines.length && lines[end].trimEnd() !== "```") end += 1;

      if (end < lines.length) {
        restored.push(
          `\`\`\`${typedFence[1]}`,
          ...lines.slice(index + 1, end).map(normalizeComponentLine),
          "```",
        );
        index = end;
        continue;
      }
    }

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

      const codeLanguage = inferCodeLanguage(block);
      if (end < lines.length && codeLanguage) {
        restored.push(`\`\`\`${codeLanguage.language}`, ...block.slice(codeLanguage.offset), "```");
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
