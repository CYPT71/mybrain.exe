function isPrintedText(node, root) {
  if (!node.textContent.trim() || node.parentElement.closest("script, style, svg title, svg desc")) return false;
  const hidden = node.parentElement.closest("[aria-hidden=true]");
  return !hidden || hidden === root || !root.contains(hidden) || hidden.classList.contains("reader-page-footer");
}

function isVisibleText(style, inheritedHidden) {
  return style.display !== "none" && (style.visibility !== "hidden" || inheritedHidden) && style.opacity !== "0";
}

function configureTextFont(ctx, element, style) {
  const svg = element.closest("svg");
  const graphics = svg && (element.getScreenCTM ? element : element.closest("foreignObject") || svg);
  const matrix = graphics?.getScreenCTM();
  const scaleX = matrix ? Math.hypot(matrix.a, matrix.b) : 1;
  const scaleY = matrix ? Math.hypot(matrix.c, matrix.d) : 1;
  const fontSize = (parseFloat(style.fontSize) || 16) * scaleY;
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  ctx.fillStyle = style.color;
  ctx.textBaseline = "alphabetic";
  if ("letterSpacing" in ctx) {
    ctx.letterSpacing = style.letterSpacing === "normal"
      ? "0px"
      : `${(parseFloat(style.letterSpacing) || 0) * scaleX}px`;
  }
  ctx.direction = style.direction;
  ctx.textAlign = "left";
}

export function paintText(root, ctx, bounds, sourceMasked = false) {
  // Pagination/transition masks can hide the entire source through an ancestor.
  // Its semantic ink must still be captured; decorative descendants retain
  // their own aria-hidden/display filtering below.
  const debug = typeof localStorage !== "undefined" && localStorage.getItem("debug-texture") === "1";
  const inheritedHidden = sourceMasked || getComputedStyle(root).visibility === "hidden";
  if (debug) console.log(
    "[paintText] root:", root.className,
    "masked:", sourceMasked, "inheritedHidden:", inheritedHidden,
    "bounds:", JSON.stringify({ top: bounds.top.toFixed(1), bottom: bounds.bottom.toFixed(1), left: bounds.left.toFixed(1), right: bounds.right.toFixed(1) }),
  );

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let node;
  let paintedChars = 0;
  let skippedChars = 0;

  while ((node = walker.nextNode())) {
    if (!isPrintedText(node, root)) continue;
    const style = getComputedStyle(node.parentElement);
    if (!isVisibleText(style, inheritedHidden)) {
      if (debug) console.log(
        "[paintText] SKIP (invisible) text:", JSON.stringify(node.textContent.slice(0, 40)),
        "display:", style.display, "visibility:", style.visibility, "opacity:", style.opacity,
        "parent:", node.parentElement.tagName, node.parentElement.className.slice(0, 60),
      );
      skippedChars += node.textContent.trim().length;
      continue;
    }

    configureTextFont(ctx, node.parentElement, style);
    const paint = (text, box) => {
      if (box.width <= 0 || box.bottom < bounds.top || box.top > bounds.bottom) {
        if (debug) console.log(
          "[paintText] SKIP (out of bounds) text:", JSON.stringify(text.slice(0, 20)),
          "box:", JSON.stringify({ top: box.top.toFixed(1), bottom: box.bottom.toFixed(1) }),
          "bounds:", JSON.stringify({ top: bounds.top.toFixed(1), bottom: bounds.bottom.toFixed(1) }),
        );
        skippedChars += text.length;
        return;
      }
      paintedChars += text.length;
      if (style.textTransform === "uppercase") text = text.toLocaleUpperCase();
      else if (style.textTransform === "lowercase") text = text.toLocaleLowerCase();
      const metrics = ctx.measureText(text);
      const ascent = metrics.fontBoundingBoxAscent ?? parseFloat(style.fontSize) * .85;
      const descent = metrics.fontBoundingBoxDescent ?? parseFloat(style.fontSize) * .2;
      ctx.fillText(text, box.left - bounds.left, box.top - bounds.top + (box.height - ascent - descent) / 2 + ascent);
    };

    for (const match of node.textContent.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rectangles = range.getClientRects();
      if (rectangles.length === 1) {
        paint(match[0], rectangles[0]);
      } else if (rectangles.length > 1) {
        let offset = match.index;
        for (const character of match[0]) {
          range.setStart(node, offset);
          range.setEnd(node, offset + character.length);
          paint(character, range.getBoundingClientRect());
          offset += character.length;
        }
      }
    }
  }

  if (debug) console.log(
    "[paintText] DONE — painted:", paintedChars, "chars, skipped:", skippedChars,
    "chars, root:", root.className.slice(0, 60),
  );
  return { paintedChars, skippedChars };
}
