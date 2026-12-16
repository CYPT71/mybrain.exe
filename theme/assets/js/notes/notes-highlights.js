// Highlights use the CSS Custom Highlight API: the book's DOM stays untouched,
// so pagination can keep cutting pages and the marks follow the text wherever it lands.
export const highlightsSupported = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight === "function";
const NAME = "mybrain-note";
const PREFIX = 32;
let painted = [];

export const bookContent = () => document.querySelector(".article-page .article-content");
const collapse = (text) => text.replace(/\s+/g, " ");

// The book's text with runs of spaces collapsed, and for each kept character its DOM position.
function textMap(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest(".reader-page-footer, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  const offsets = [];
  let text = "";
  let space = true;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    for (let i = 0; i < node.data.length; i++) {
      const isSpace = /\s/.test(node.data[i]);
      if (isSpace && space) continue;
      text += isSpace ? " " : node.data[i];
      nodes.push(node);
      offsets.push(i);
      space = isSpace;
    }
  }
  return { text, nodes, offsets };
}

function indexOfPosition(map, node, offset) {
  for (let k = 0; k < map.nodes.length; k++) if (map.nodes[k] === node && map.offsets[k] >= offset) return k;
  return -1;
}

// A note remembers its passage as quote + the text just before it, which survives any re-pagination.
export function anchorOf(range) {
  const quote = collapse(range.toString()).trim();
  const root = bookContent();
  if (!quote || !root) return null;
  const map = textMap(root);
  const start = range.startContainer.nodeType === Node.TEXT_NODE ? indexOfPosition(map, range.startContainer, range.startOffset) : -1;
  const at = start >= 0 ? map.text.indexOf(quote, start) : -1;
  return { quote: quote.slice(0, 400), prefix: at > 0 ? map.text.slice(Math.max(0, at - PREFIX), at) : "" };
}

function locate(note, map) {
  const quote = collapse(note.quote || "").trim();
  if (!quote) return null;
  let found = -1;
  for (let at = map.text.indexOf(quote); at >= 0; at = map.text.indexOf(quote, at + 1)) {
    if (found < 0) found = at;
    if (note.prefix && map.text.slice(0, at).endsWith(note.prefix)) { found = at; break; }
  }
  if (found < 0) return null;
  const last = found + quote.length - 1;
  const range = document.createRange();
  range.setStart(map.nodes[found], map.offsets[found]);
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
