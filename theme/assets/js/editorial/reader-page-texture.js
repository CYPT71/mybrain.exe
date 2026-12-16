import { paintText } from "@/editorial/printed-text.js";
import { webglBudget, pageTextureRatio } from "@/scene/webgl-budget.js";
// Text highlights (CSS Custom Highlight API) live outside the DOM: draw them under the text,
// so a highlighted passage keeps its colour while the leaf turns.
function highlightBoxes(page, bounds) {
  const boxes = [];
  if (typeof CSS === "undefined" || !CSS.highlights) return boxes;
  const root = getComputedStyle(document.documentElement);
  const own = document.createRange();
  own.selectNodeContents(page);
  for (const [name, highlight] of CSS.highlights) {
    const color = root.getPropertyValue(`--highlight-${name}`).trim();
    if (!color) continue;
    for (const range of highlight) {
      if (!range.intersectsNode(page)) continue;
      // Only the part on this leaf: a passage running over two pages must not leak onto a stacked neighbour.
      const part = range.cloneRange();
      if (part.compareBoundaryPoints(Range.START_TO_START, own) < 0) part.setStart(own.startContainer, own.startOffset);
      if (part.compareBoundaryPoints(Range.END_TO_END, own) > 0) part.setEnd(own.endContainer, own.endOffset);
      for (const box of part.getClientRects()) {
        if (!box.width || box.bottom < bounds.top || box.top > bounds.bottom || box.right < bounds.left || box.left > bounds.right) continue;
        boxes.push({ color, x: box.left - bounds.left, y: box.top - bounds.top, width: box.width, height: box.height });
      }
    }
  }
  return boxes;
}
// Keep the real DOM's line positions and font metrics on every moving leaf.
// This also serves the travelling book; neither animation owns editorial text.
function capturePageTexture(page, ratio = 1.25, faces = 1) {
  const debug = typeof localStorage !== "undefined" && localStorage.getItem("debug-texture") === "1";
  const visibility = page.style.getPropertyValue("visibility");
  const priority = page.style.getPropertyPriority("visibility");
  const masked = getComputedStyle(page).visibility === "hidden";
  const pageContent = page.querySelector(".reader-page-content");
  const contentHidden = !masked && pageContent != null && getComputedStyle(pageContent).visibility === "hidden";
  if (debug) {
    const cs = getComputedStyle(page);
    console.log("[capturePageTexture] page:", page.className, "| masked:", masked, "| contentHidden:", contentHidden, "| opacity:", cs.opacity, "| transform:", cs.transform, "| spread classes:", page.closest(".reader-spread")?.className);
  }
  // Resolve real text/SVG styles even when pagination masks an ancestor. Restore
  // the mask synchronously, before the browser can paint the source on screen.
  if (masked) page.style.setProperty("visibility", "visible", "important");
  if (contentHidden) pageContent.style.setProperty("visibility", "visible", "important");
  try {
    const canvas = document.createElement("canvas");
    const bounds = page.getBoundingClientRect();
    ratio = pageTextureRatio(bounds.width, bounds.height, ratio, faces);
    canvas.width = Math.max(1, Math.floor(bounds.width * ratio));
    canvas.height = Math.max(1, Math.floor(bounds.height * ratio));
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    canvas.textureRevision = 0;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, bounds.width, bounds.height);
    const gutter = ctx.createLinearGradient(0, 0, bounds.width, 0);
    gutter.addColorStop(0, "rgba(0,0,0,.025)");
    gutter.addColorStop(.12, "rgba(0,0,0,0)");
    ctx.fillStyle = gutter;
    ctx.fillRect(0, 0, bounds.width, bounds.height);
    const illustrations = [];
    for (const element of page.querySelectorAll("pre, blockquote, th, td, img, svg, model-viewer, .model-stage-toggle")) {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (box.bottom < bounds.top || box.top > bounds.bottom) continue;
      const x = box.left - bounds.left;
      const y = box.top - bounds.top;
      if (style.backgroundColor !== "rgba(0, 0, 0, 0)") {
        ctx.fillStyle = style.backgroundColor;
        ctx.fillRect(x, y, box.width, box.height);
      }
      if (element instanceof SVGSVGElement) {
        // Capture labels before the source becomes hidden for an animation.
        // Waiting for SVG decoding must not re-read a now-invisible DOM page.
        const labels = document.createElement("canvas");
        labels.width = canvas.width;
        labels.height = canvas.height;
        const labelContext = labels.getContext("2d");
        labelContext.scale(ratio, ratio);
        paintText(element, labelContext, bounds, masked || contentHidden);
        illustrations.push(paintSvg(element, ctx, x, y, box.width, box.height).then(() => {
          ctx.drawImage(labels, 0, 0, bounds.width, bounds.height);
          canvas.textureRevision++;
        }));
      }
      // A 3D model draws in its own WebGL canvas: the leaf carries a still of its current view.
      if (element.localName === "model-viewer" && element.loaded && typeof element.toDataURL === "function") {
        const still = new Image();
        still.src = element.toDataURL("image/png");
        illustrations.push(still.decode().then(() => {
          ctx.drawImage(still, x, y, box.width, box.height);
          canvas.textureRevision++;
        }));
      }
      if (element instanceof HTMLImageElement && new URL(element.currentSrc || element.src, location.href).origin === location.origin) {
        const paint = () => {
          if (!element.naturalWidth) return;
          try { ctx.drawImage(element, x, y, box.width, box.height); canvas.textureRevision++; }
          catch { /* Keep the text when an illustration cannot be used as a texture. */ }
        };
        if (element.complete) paint();
        else illustrations.push(waitForImage(element).then(paint));
      }
    }
    for (const box of highlightBoxes(page, bounds)) {
      ctx.fillStyle = box.color;
      ctx.fillRect(box.x, box.y, box.width, box.height);
    }
    paintText(page, ctx, bounds, masked || contentHidden);
    canvas.ready = Promise.allSettled(illustrations).then((results) => {
      canvas.illustrationErrors = results.filter((result) => result.status === "rejected").map((result) => result.reason?.message || String(result.reason));
      return canvas;
    });
    return canvas;
  } finally {
    if (masked) {
      if (visibility) page.style.setProperty("visibility", visibility, priority);
      else page.style.removeProperty("visibility");
    }
    if (contentHidden) pageContent.style.removeProperty("visibility");
  }
}
async function paintSvg(svg, ctx, x, y, width, height) {
  const clone = svg.cloneNode(true);
  const originals = [svg, ...svg.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];
  originals.forEach((element, index) => {
    const style = getComputedStyle(element);
    for (const property of ["fill", "stroke", "stroke-width", "font-family", "font-size", "font-weight", "color", "opacity", "background-color"]) {
      copies[index].style.setProperty(property, style.getPropertyValue(property));
    }
  });
  clone.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", width);
  clone.setAttribute("height", height);
  // foreignObject cannot be safely read back as a canvas texture in every
  // browser. Paint its actual DOM text separately, just like native SVG labels.
  clone.querySelectorAll("script, foreignObject, image, text").forEach((element) => element.remove());
  const serialized = new XMLSerializer().serializeToString(clone);
  const parsed = new DOMParser().parseFromString(serialized, "image/svg+xml");
  const invalid = parsed.querySelector("parsererror");
  if (invalid) throw new Error("SVG invalide : " + invalid.textContent.slice(0, 180));
  const url = URL.createObjectURL(new Blob([serialized], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await boundedDecode(image);
    ctx.drawImage(image, x, y, width, height);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Optional media may delay a texture briefly, never the reader indefinitely.
function waitForImage(image) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      image.removeEventListener("load", done);
      image.removeEventListener("error", done);
      resolve();
    };
    const timer = setTimeout(done, 1800);
    image.addEventListener("load", done, { once: true });
    image.addEventListener("error", done, { once: true });
    if (image.complete) done();
  });
}
function boundedDecode(image) {
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Illustration indisponible.")), 1800); });
  return Promise.race([image.decode(), deadline]).finally(() => clearTimeout(timer));
}

// Cache only canonical canvases. Every caller gets its own canvas so inserting
// two identical faces into the HTML fallback cannot move another face's print.
const captures = new Map();
let cacheBytes = 0;
let hits = 0;
let misses = 0;
let fontRevision = 0;
if (typeof document !== "undefined") {
  document.fonts?.addEventListener("loadingdone", () => { fontRevision++; clearPageTextureCache(); });
  document.fonts?.addEventListener("loadingerror", () => { fontRevision++; clearPageTextureCache(); });
  document.addEventListener("site:before-navigation", clearPageTextureCache);
}
export function clearPageTextureCache() { captures.clear(); cacheBytes = 0; }
export function pageTextureStats() {
  return { entries: captures.size, cacheBytes, hits, misses, maximumCacheBytes: webglBudget.maximumCachedTextureBytes, maximumTurnBytes: webglBudget.maximumTurnTexturePixels * 4 };
}
export function createPageTexture(page, ratio = 1.25, faces = 1) {
  const box = page.getBoundingClientRect();
  const style = getComputedStyle(page);
  const media = [...page.querySelectorAll("img")].map((image) => [image.currentSrc, image.complete, image.naturalWidth, image.width, image.height])
    .concat([...page.querySelectorAll("model-viewer")].map((viewer) => [viewer.loaded, String(viewer.getCameraOrbit?.() ?? ""), viewer.animationName, viewer.currentTime]));
  const fonts = document.fonts ? [...document.fonts].map((font) => [font.family, font.status, font.weight, font.style]) : [];
  const signature = JSON.stringify([box.width, box.height, ratio, faces, fontRevision, document.fonts?.status, fonts, style.font, style.lineHeight, style.color, document.documentElement.className, document.body.className, media, page.innerHTML, highlightBoxes(page, box).map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.width), b.color])]);
  let cached = captures.get(page);
  if (cached?.signature === signature) {
    hits++;
    captures.delete(page);
    captures.set(page, cached);
  } else {
    misses++;
    if (cached) { cacheBytes -= cached.bytes; captures.delete(page); }
    const canvas = capturePageTexture(page, ratio, faces);
    const bytes = canvas.width * canvas.height * 4;
    cached = { canvas, bytes, signature };
    while (captures.size && (cacheBytes + bytes > webglBudget.maximumCachedTextureBytes || captures.size >= 24)) {
      const oldest = captures.keys().next().value;
      cacheBytes -= captures.get(oldest).bytes;
      captures.delete(oldest);
    }
    if (bytes <= webglBudget.maximumCachedTextureBytes) { captures.set(page, cached); cacheBytes += bytes; }
  }
  const canvas = document.createElement("canvas");
  canvas.width = cached.canvas.width;
  canvas.height = cached.canvas.height;
  const copy = () => {
    canvas.getContext("2d").drawImage(cached.canvas, 0, 0);
    canvas.textureRevision = cached.canvas.textureRevision;
    canvas.illustrationErrors = cached.canvas.illustrationErrors || [];
    return canvas;
  };
  copy();
  canvas.ready = cached.canvas.ready.then(copy);
  return canvas;
}
