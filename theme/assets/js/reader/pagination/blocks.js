import { createReaderPage } from '@/reader/pagination/pages.js';
export function getReaderUnits(nodes) {
  const units = [];
  let index = 0;

  while (index < nodes.length) {
    const node = nodes[index];
    if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
      index += 1;
      continue;
    }

    const unit = [node];
    index += 1;
    if (node.nodeType === Node.ELEMENT_NODE && /^H[1-4]$/.test(node.tagName)) {
      while (nodes[index]?.nodeType === Node.TEXT_NODE && !nodes[index].textContent.trim()) {
        index += 1;
      }

      const next = nodes[index];
      if (next && !(next.nodeType === Node.ELEMENT_NODE && /^H[1-4]$/.test(next.tagName))) {
        unit.push(next);
        index += 1;
      }
    }
    units.push(unit);
  }

  return units;
}

export function createPaginationBlocks({ readerSourceIndices, readerSourceOffsets }) {
function getTextNodes(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  return textNodes;
}

function findTextPosition(textNodes, offset) {
  let remaining = offset;
  for (let index = 0; index < textNodes.length; index += 1) {
    const length = textNodes[index].textContent.length;
    if (remaining <= length || index === textNodes.length - 1) {
      return [textNodes[index], Math.min(remaining, length)];
    }
    remaining -= length;
  }
  return undefined;
}

function createTextSlice(source, textNodes, start, end, sourceIndex) {
  const startPosition = findTextPosition(textNodes, start);
  const endPosition = findTextPosition(textNodes, end);
  if (!startPosition || !endPosition) return undefined;

  const range = document.createRange();
  range.setStart(...startPosition);
  range.setEnd(...endPosition);
  const slice = source.cloneNode(false);
  slice.append(range.cloneContents());
  if (start > 0) {
    slice.removeAttribute("id");
    slice.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  }
  readerSourceIndices.set(slice, sourceIndex);
  readerSourceOffsets.set(slice, start);
  return slice;
}

function paginateTextBlock(source, textNodes, currentPage, pages, pageHeight, sourceIndex) {
  const text = textNodes.map((node) => node.textContent).join("");
  if (!text.length) return undefined;

  const boundaries = [...text.matchAll(/\s+/g)]
    .map((match) => match.index + match[0].length)
    .filter((offset) => offset > 0 && offset < text.length);
  boundaries.push(text.length);

  let start = 0;
  while (start < text.length) {
    const candidates = boundaries.filter((offset) => offset > start);
    let low = 0;
    let high = candidates.length - 1;
    let bestEnd = 0;

    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const candidate = createTextSlice(source, textNodes, start, candidates[middle], sourceIndex);
      if (!candidate) return undefined;
      currentPage.content.append(candidate);
      const fits = currentPage.content.scrollHeight <= currentPage.content.clientHeight;
      candidate.remove();

      if (fits) {
        bestEnd = candidates[middle];
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }

    if (!bestEnd) bestEnd = candidates[0];
    const slice = createTextSlice(source, textNodes, start, bestEnd, sourceIndex);
    if (!slice) return undefined;
    currentPage.content.append(slice);
    start = bestEnd;
    if (start < text.length) currentPage = createReaderPage(pages, pageHeight);
  }

  return currentPage;
}

function createReaderTableFragment(source, sourceIndex, rowOffset, includeCaption) {
  const fragment = source.cloneNode(false);
  const bodies = new Map();

  for (const child of source.children) {
    if (child.tagName === "CAPTION" && !includeCaption) continue;
    if (child.tagName === "TBODY") {
      const body = child.cloneNode(false);
      fragment.append(body);
      bodies.set(child, body);
    } else if (child.tagName !== "TFOOT") {
      fragment.append(child.cloneNode(true));
    }
  }

  if (rowOffset > 0) {
    fragment.removeAttribute("id");
    fragment.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  }
  fragment.tabIndex = 0;
  readerSourceIndices.set(fragment, sourceIndex);
  readerSourceOffsets.set(fragment, rowOffset);
  return { table: fragment, bodies };
}

function paginateTableBlock(source, currentPage, pages, pageHeight, sourceNodes) {
  const body = source.tBodies.length === 1 ? source.tBodies[0] : undefined;
  if (!body?.rows.length || source.tFoot) return undefined;

  const rows = [...body.rows];
  const sourceIndex = sourceNodes.indexOf(source);
  let rowIndex = 0;
  let rowsInFragment = 0;
  let fragment = createReaderTableFragment(source, sourceIndex, rowIndex, true);
  currentPage.content.append(fragment.table);

  for (const row of rows) {
    let renderedRow = row.cloneNode(true);
    fragment.bodies.get(body).append(renderedRow);
    if (currentPage.content.scrollHeight <= currentPage.content.clientHeight) {
      rowsInFragment += 1;
      rowIndex += 1;
      continue;
    }

    renderedRow.remove();
    if (rowsInFragment > 0) {
      currentPage = createReaderPage(pages, pageHeight);
      fragment = createReaderTableFragment(source, sourceIndex, rowIndex, false);
      currentPage.content.append(fragment.table);
      renderedRow = row.cloneNode(true);
      fragment.bodies.get(body).append(renderedRow);
      if (currentPage.content.scrollHeight <= currentPage.content.clientHeight) {
        rowsInFragment = 1;
        rowIndex += 1;
        continue;
      }
      renderedRow.remove();
    } else if (currentPage.content.childElementCount > 1) {
      fragment.table.remove();
      currentPage = createReaderPage(pages, pageHeight);
      fragment = createReaderTableFragment(source, sourceIndex, rowIndex, false);
      currentPage.content.append(fragment.table);
      renderedRow = row.cloneNode(true);
      fragment.bodies.get(body).append(renderedRow);
      if (currentPage.content.scrollHeight <= currentPage.content.clientHeight) {
        rowsInFragment = 1;
        rowIndex += 1;
        continue;
      }
      renderedRow.remove();
    }

    fragment.bodies.get(body).append(row.cloneNode(true));
    const reveal = createOverflowReveal([fragment.table], sourceNodes, sourceIndex, rowIndex);
    currentPage.content.replaceChildren(reveal);
    rowIndex += 1;
    rowsInFragment = 0;

    if (rowIndex < rows.length) {
      currentPage = createReaderPage(pages, pageHeight);
      fragment = createReaderTableFragment(source, sourceIndex, rowIndex, false);
      currentPage.content.append(fragment.table);
    }
  }

  return currentPage;
}

function paginateOversizedUnit(currentPage, unit, pages, pageHeight, sourceNodes) {
  const last = unit[unit.length - 1];
  if (!(last instanceof Element)) return undefined;

  if (last.matches("table")) {
    if (unit.length > 1 && unit[0] instanceof Element && /^H[1-4]$/.test(unit[0].tagName)) {
      currentPage.content.append(unit[0]);
      readerSourceIndices.set(unit[0], sourceNodes.indexOf(unit[0]));
      readerSourceOffsets.set(unit[0], 0);
    }
    return paginateTableBlock(last, currentPage, pages, pageHeight, sourceNodes);
  }

  if (!last.matches("p, blockquote, pre")) return undefined;
  const textNodes = getTextNodes(last);
  if (!textNodes.length) return undefined;

  if (unit.length > 1 && unit[0] instanceof Element && /^H[1-4]$/.test(unit[0].tagName)) {
    currentPage.content.append(unit[0]);
    readerSourceIndices.set(unit[0], sourceNodes.indexOf(unit[0]));
    readerSourceOffsets.set(unit[0], 0);
  }

  return paginateTextBlock(
    last,
    textNodes,
    currentPage,
    pages,
    pageHeight,
    sourceNodes.indexOf(last),
  );
}

function createOverflowReveal(
  unit,
  sourceNodes,
  sourceIndex = sourceNodes.indexOf(unit[0]),
  sourceOffset = 0,
) {
  const reveal = document.createElement("div");
  reveal.className = "reader-overflow-reveal";
  reveal.append(...unit);
  readerSourceIndices.set(reveal, sourceIndex);
  readerSourceOffsets.set(reveal, sourceOffset);
  return reveal;
}

function containsMermaidDiagram(unit) {
  return unit.some((node) => node instanceof Element
    && (node.matches(".mermaid-diagram") || node.querySelector(".mermaid-diagram")));
}

function addReaderUnit(currentPage, unit, pages, pageHeight, sourceNodes) {
  if (!currentPage) currentPage = createReaderPage(pages, pageHeight);
  const previousChildren = currentPage.content.childNodes.length;
  unit.forEach((node) => {
    if (node instanceof Element) {
      readerSourceIndices.set(node, sourceNodes.indexOf(node));
      readerSourceOffsets.set(node, 0);
    }
  });
  currentPage.content.append(...unit);
  if (currentPage.content.scrollHeight <= currentPage.content.clientHeight) return currentPage;

  currentPage.content.replaceChildren(...[...currentPage.content.childNodes].filter((node) => !unit.includes(node)));
  if (previousChildren > 0) {
    currentPage = createReaderPage(pages, pageHeight);
    currentPage.content.append(...unit);
    if (currentPage.content.scrollHeight <= currentPage.content.clientHeight) return currentPage;
    currentPage.content.replaceChildren(...[...currentPage.content.childNodes].filter((node) => !unit.includes(node)));
  }

  const splitPage = paginateOversizedUnit(currentPage, unit, pages, pageHeight, sourceNodes);
  if (splitPage) return splitPage;
  currentPage.content.append(
    ...(containsMermaidDiagram(unit) ? unit : [createOverflowReveal(unit, sourceNodes)]),
  );
  return undefined;
}

return { addReaderUnit };
}
