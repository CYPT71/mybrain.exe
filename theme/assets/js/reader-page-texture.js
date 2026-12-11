// Rasterize the visible page using actual DOM line positions. No foreignObject,
// remote font/image request, HTML execution or dependency on a screenshot library.
export function createPageTexture(page, ratio = 1.25) {
  const canvas = document.createElement("canvas");
  const bounds = page.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(bounds.width * ratio));
  canvas.height = Math.max(1, Math.round(bounds.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  ctx.fillStyle = "#f5f0e5";
  ctx.fillRect(0, 0, bounds.width, bounds.height);
  const gutter = ctx.createLinearGradient(0, 0, bounds.width, 0);
  gutter.addColorStop(0, "rgba(82,52,26,.10)"); gutter.addColorStop(.12, "rgba(82,52,26,0)");
  ctx.fillStyle = gutter; ctx.fillRect(0, 0, bounds.width, bounds.height);
  for (const element of page.querySelectorAll("pre, blockquote, th, td, img, svg")) {
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    if (box.bottom < bounds.top || box.top > bounds.bottom) continue;
    const x = box.left - bounds.left, y = box.top - bounds.top;
    if (style.backgroundColor !== "rgba(0, 0, 0, 0)") { ctx.fillStyle = style.backgroundColor; ctx.fillRect(x, y, box.width, box.height); }
    if (element instanceof HTMLImageElement && element.complete && element.naturalWidth && new URL(element.currentSrc || element.src, location.href).origin === location.origin) {
      try { ctx.drawImage(element, x, y, box.width, box.height); } catch { /* Optional illustration; keep its DOM version after landing. */ }
    }
  }
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.textContent.trim() || node.parentElement.closest("svg, script, style, [aria-hidden=true]")) continue;
    const style = getComputedStyle(node.parentElement);
    if (style.display === "none" || style.opacity === "0") continue;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fillStyle = style.color;
    ctx.textBaseline = "alphabetic";
    const range = document.createRange();
    for (const match of node.textContent.matchAll(/\S+/g)) {
      range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length);
      const rectangles = range.getClientRects();
      if (!rectangles.length) continue;
      const box = rectangles[0];
      if (box.bottom < bounds.top || box.top > bounds.bottom) continue;
      const metrics = ctx.measureText(match[0]);
      const ascent = metrics.fontBoundingBoxAscent ?? parseFloat(style.fontSize) * .85;
      const descent = metrics.fontBoundingBoxDescent ?? parseFloat(style.fontSize) * .2;
      ctx.fillText(match[0], box.left - bounds.left, box.top - bounds.top + (box.height - ascent - descent) / 2 + ascent);
    }
  }
  return canvas;
}
