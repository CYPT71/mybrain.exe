// Highlights use the CSS Custom Highlight API: the book's DOM stays untouched,
// so pagination can keep cutting pages and the marks follow the text wherever it lands.
export const highlightsSupported = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight === "function";
const NAME = "mybrain-note";
const PREFIX = 32;
let painted = [];

export const bookContent = () => document.querySelector(".article-page .article-content");
const collapse = (text) => text.replace(/\s+/g, " ");

const strip = (text) => (text || "").replace(/\s+/g, "");

// The book's text without whitespace, and for each character its DOM position.
// Whitespace is left out: a selection and the DOM disagree on spaces between blocks.
function textMap(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest(".reader-page-footer, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  const offsets = [];
  let text = "";
  while (walker.nextNode()) {
    const node = walker.currentNode;
    for (let i = 0; i < node.data.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      text += node.data[i];
      nodes.push(node);
      offsets.push(i);
    }
  }
  return { text, nodes, offsets };
}

// First mapped character at or after a boundary point, element boundaries included.
function indexAt(map, container, offset) {
  const point = document.createRange();
  point.setStart(container, offset);
  let lo = 0;
  let hi = map.nodes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (point.comparePoint(map.nodes[mid], map.offsets[mid]) < 0) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// A note remembers its passage by its exact text, the text just before it and its position,
// which survives any re-pagination and tells repeated passages apart.
export function anchorOf(range) {
  const root = bookContent();
  if (!root) return null;
  const map = textMap(root);
  const start = indexAt(map, range.startContainer, range.startOffset);
  const end = indexAt(map, range.endContainer, range.endOffset);
  if (end - start < 3) return null; // stray clicks are not notes
  return {
    quote: collapse(range.toString()).trim().slice(0, 400),
    exact: map.text.slice(start, end),
    prefix: map.text.slice(Math.max(0, start - PREFIX), start),
    offset: start,
  };
}

function locate(note, map) {
  const exact = note.exact || strip(note.quote);
  if (!exact) return null;
  const prefix = note.exact ? note.prefix : strip(note.prefix);
  let best = -1;
  let bestScore = Infinity;
  for (let at = map.text.indexOf(exact); at >= 0; at = map.text.indexOf(exact, at + 1)) {
    const score = (prefix && map.text.slice(0, at).endsWith(prefix) ? 0 : 1e9) + Math.abs(at - (note.offset ?? 0));
    if (score < bestScore) { best = at; bestScore = score; }
  }
  if (best < 0) return null;
  const last = best + exact.length - 1;
  const range = document.createRange();
  range.setStart(map.nodes[best], map.offsets[best]);
  range.setEnd(map.nodes[last], map.offsets[last] + 1);
  return range;
}

export function paint(notes) {
  if (!highlightsSupported) return;
  const root = bookContent();
  painted = [];
  if (!root) return CSS.highlights.delete(NAME);
  const map = textMap(root);
  for (const note of notes) {
    if (note.url !== location.pathname || !note.quote) continue;
    const range = locate(note, map);
    if (range) painted.push({ range, id: note.id });
  }
  CSS.highlights.set(NAME, new Highlight(...painted.map((p) => p.range)));
}

// Highlights have no events of their own: a tap is matched against their boxes on screen.
export function noteAt(x, y) {
  for (const { range, id } of painted) {
    for (const box of range.getClientRects()) {
      if (box.width && x >= box.left - 2 && x <= box.right + 2 && y >= box.top - 2 && y <= box.bottom + 2) return { id, box };
    }
  }
  return null;
}

export function boxOf(id) {
  const rects = [...(painted.find((p) => p.id === id)?.range.getClientRects() ?? [])].filter((r) => r.width && r.bottom > 0 && r.top < innerHeight);
  return rects.at(-1) || null;
}

export function rangeOf(id) {
  return painted.find((p) => p.id === id)?.range || null;
}
