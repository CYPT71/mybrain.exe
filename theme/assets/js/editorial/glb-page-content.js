import { createPageTexture } from "@/editorial/reader-page-texture.js";

// A GLB describes geometry/UVs. Editorial content is a runtime parameter: its
// texture is sampled on the moving vertices, never positioned over the model.
// Accept a real DOM page (preserves layout) or plain text (standalone reuse).
export function createGlbPageContent(content, { width = 768, height = 1024, ratio = 1.5, faceBudget = 1 } = {}) {
  if (content instanceof HTMLCanvasElement) return content;
  const element = content instanceof Element ? content : content?.element;
  const text = typeof content === "string" ? content : content?.text;
  if (element && text === undefined) {
    const texture = createPageTexture(element, ratio, faceBudget);
    texture.pageText = readPageText(element);
    return texture;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#292b25";
  ctx.font = `${Math.round(width * .029)}px Georgia`;
  ctx.textBaseline = "top";
  const padding = Math.round(width * .08);
  const lineHeight = Math.round(width * .045);
  const maxWidth = width - padding * 2;
  let y = padding;
  const paint = (line) => {
    if (y + lineHeight <= height - padding) ctx.fillText(line, padding, y);
    y += lineHeight;
  };
  for (const paragraph of String(text ?? "").split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width > maxWidth && line) { paint(line); line = ""; }
      if (ctx.measureText(word).width > maxWidth) {
        for (const letter of word) {
          if (ctx.measureText(line + letter).width > maxWidth) { paint(line); line = ""; }
          line += letter;
        }
      } else {
        line = line ? line + " " + word : word;
      }
    }
    paint(line);
  }
  canvas.textureRevision = 0;
  canvas.pageText = String(text ?? "");
  canvas.ready = Promise.resolve(canvas);
  return canvas;
}
export function createGlbBookContent(content = {}) {
  return ["left", "right"].map((side) => content[side] === undefined ? undefined : createGlbPageContent(content[side]));
}

export function readPageText(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (parent.closest("script,style,svg title,svg desc")) continue;
    const hidden = parent.closest("[hidden],[aria-hidden=true]");
    if (hidden && hidden !== element && element.contains(hidden)) continue;
    parts.push(node.textContent);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
