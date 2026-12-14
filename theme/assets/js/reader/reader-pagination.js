export function createReaderPagination({ getArticle, getContent, resetTurn, onWheel, onChange, isClosing }) {
const readerSourceIndices = new WeakMap();
const readerSourceOffsets = new WeakMap();
const originalPageNodes = new WeakMap();
let readerSpreadIndex = 0;
let paginationTimer;
let paginationFrame;
let pageResizeObserver;
let observedPageNodes = new WeakSet();
let observedPageSizes = new WeakMap();
function getReaderUnits(nodes) {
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

function createReaderPage(container, pageHeight) {
  const page = document.createElement("div");
  page.className = "reader-page";
  page.setAttribute("role", "group");
  page.style.setProperty("--reader-page-height", `${pageHeight}px`);

  const content = document.createElement("div");
  content.className = "reader-page-content";
  const footer = document.createElement("footer");
  footer.className = "reader-page-footer";
  footer.setAttribute("aria-hidden", "true");
  footer.textContent = "PAGE 1 SUR 1";
  page.append(content, footer);
  container.append(page);
  return { page, content, footer };
}

function createBlankReaderPage(side, pageHeight) {
  const page = document.createElement("div");
  page.className = `reader-page reader-page--blank reader-page--${side}`;
  page.setAttribute("aria-hidden", "true");
  page.style.setProperty("--reader-page-height", `${pageHeight}px`);
  return page;
}

function createReaderSpreads(container, pageElements, pageHeight) {
  const spreads = [];
  const singlePage = container.dataset.layout === "single";
  let pageIndex = 0;

  while (pageIndex < pageElements.length) {
    const spread = document.createElement("div");
    spread.className = "reader-spread";
    spread.setAttribute("aria-hidden", "true");

    if (singlePage) {
      spread.classList.add("reader-spread--single");
      const page = pageElements[pageIndex++];
      page.classList.remove("reader-page--left");
      page.classList.add("reader-page--right");
      spread.append(page);
    } else if (pageIndex === 0) {
      spread.append(createBlankReaderPage("left", pageHeight), pageElements[pageIndex]);
      pageIndex += 1;
    } else {
      spread.append(pageElements[pageIndex]);
      pageIndex += 1;
      if (pageIndex < pageElements.length) {
        spread.append(pageElements[pageIndex]);
        pageIndex += 1;
      } else {
        spread.append(createBlankReaderPage("right", pageHeight));
      }
    }

    container.append(spread);
    spreads.push(spread);
  }

  return spreads;
}

function capturePaginationAnchor(content, sourceNodes) {
  const priorPages = content.querySelector(".reader-page");
  const previousReaderPages = priorPages?.closest(".reader-pages");
  const previousReaderBounds = previousReaderPages?.getBoundingClientRect();
  const activeSpread = previousReaderPages?.querySelector(".reader-spread.is-active");
  const visibleNodes = priorPages
    ? [...(activeSpread?.querySelectorAll(".reader-page-content > *") || [])]
    : sourceNodes.filter((node) => node instanceof Element && node.isConnected);
  const anchor = visibleNodes.find((node) => {
    const bounds = node.getBoundingClientRect();
    return previousReaderBounds
      ? bounds.bottom > previousReaderBounds.top && bounds.top < previousReaderBounds.bottom
      : bounds.bottom > 0 && bounds.top < window.innerHeight;
  }) || visibleNodes[0];
  const bounds = anchor?.getBoundingClientRect();
  return {
    priorPages,
    previousReaderPages,
    sourceIndex: anchor ? readerSourceIndices.get(anchor) ?? sourceNodes.indexOf(anchor) : -1,
    sourceOffset: anchor ? readerSourceOffsets.get(anchor) ?? 0 : 0,
    top: bounds ? previousReaderBounds
      ? bounds.top - (previousReaderBounds.top + previousReaderPages.clientTop)
      : bounds.top : undefined,
  };
}

function createReaderPages(content, pageHeight) {
  const pages = document.createElement("div");
  pages.className = "reader-pages";
  pages.dataset.layout = matchMedia("(max-width: 699px)").matches ? "single" : "spread";
  pages.id = "reader-pages";
  pages.tabIndex = 0;
  pages.setAttribute("role", "region");
  pages.setAttribute("aria-label", "Livre paginé. Utilisez les flèches ou le défilement pour tourner les doubles-pages.");
  pages.style.setProperty("--reader-page-height", `${pageHeight}px`);
  pages.addEventListener("wheel", onWheel, { passive: false });
  content.replaceChildren(pages);
  return pages;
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

function restorePaginationAnchor(pages, spreads, anchor) {
  const renderedAnchor = anchor.sourceIndex < 0
    ? undefined
    : [...pages.querySelectorAll(".reader-page-content > *")]
      .filter((node) => readerSourceIndices.get(node) === anchor.sourceIndex)
      .sort((left, right) => Math.abs((readerSourceOffsets.get(left) ?? 0) - anchor.sourceOffset)
        - Math.abs((readerSourceOffsets.get(right) ?? 0) - anchor.sourceOffset))[0];
  const anchorSpreadIndex = renderedAnchor ? spreads.indexOf(renderedAnchor.closest(".reader-spread")) : -1;
  readerSpreadIndex = anchorSpreadIndex >= 0 ? anchorSpreadIndex : 0;
  spreads.forEach((spread, index) => {
    const isActive = index === readerSpreadIndex;
    spread.classList.toggle("is-active", isActive);
    spread.setAttribute("aria-hidden", String(!isActive));
  });

  if (!anchor.priorPages || !renderedAnchor?.isConnected || !Number.isFinite(anchor.top)) return;
  const readerTop = anchor.previousReaderPages
    ? pages.getBoundingClientRect().top + pages.clientTop
    : 0;
  const shift = renderedAnchor.getBoundingClientRect().top - (readerTop + anchor.top);
  if (Math.abs(shift) > 1) window.scrollBy(0, shift);
}

function paginateContent(content) {
  if (!content?.isConnected || (content.hasAttribute("data-reader-continuous") && !getArticle()?.hasAttribute("data-reader-auto-continuous"))) return;
  if (!content.hasAttribute("data-reader-pages")) {
    document.documentElement.classList.remove("is-paged-reader");
    return;
  }

  const article = getArticle();
  const automatic = article?.hasAttribute('data-reader-auto-continuous');
  const contentStyle = getComputedStyle(content);
  const fontSize = parseFloat(contentStyle.fontSize) || 17;
  const lineHeight = parseFloat(contentStyle.lineHeight) || fontSize * 1.65;
  const availableHeight = automatic
    ? innerHeight - (article.querySelector('[data-reader-toolbar], .reader-toolbar')?.getBoundingClientRect().height || 60) - 40
    : content.clientHeight;
  const readableHeight = Math.max(96, lineHeight * 2 + 64);
  const cramped = !article?.classList.contains('is-reader-expanded') && (availableHeight < readableHeight || (innerWidth < 1000 && fontSize >= 28));
  if (cramped) {
    article?.setAttribute('data-reader-auto-continuous', '');
    article?.classList.add('is-reader-continuous');
    if (!content.hasAttribute('data-reader-continuous')) setContinuous(true, {scroll:false});
    onChange();
    return;
  }
  if (automatic) {
    article.removeAttribute('data-reader-auto-continuous'); article.classList.remove('is-reader-continuous');
    content.removeAttribute('data-reader-continuous');
  }
  resetTurn();

  const sourceNodes = originalPageNodes.get(content) || [...content.childNodes];
  originalPageNodes.set(content, sourceNodes);
  const anchor = capturePaginationAnchor(content, sourceNodes);
  const pageHeight = getArticle()?.classList.contains("is-reader-expanded")
    ? Math.max(100, Math.min(760, window.innerHeight - 110))
    : Math.max(100, Math.min(780, content.clientHeight - 2 || window.innerHeight - 200));
  const pages = createReaderPages(content, pageHeight);

  let currentPage;
  for (const unit of getReaderUnits(sourceNodes)) {
    currentPage = addReaderUnit(currentPage, unit, pages, pageHeight, sourceNodes);
  }

  const pageElements = [...pages.children];
  pageElements.forEach((page, index) => {
    const isCover = Boolean(page.querySelector(".reader-cover-page"));
    const pageLabel = isCover ? "Couverture" : `Page ${index + 1} sur ${pageElements.length}`;
    const isRightPage = index % 2 === 0;
    page.querySelectorAll("table").forEach((table) => {
      if (!table.hasAttribute("tabindex")) table.tabIndex = 0;
    });
    page.classList.toggle("reader-page--left", !isRightPage);
    page.classList.toggle("reader-page--right", isRightPage);
    page.classList.toggle("reader-page--cover", isCover);
    page.setAttribute("aria-label", pageLabel);
    page.querySelector(".reader-page-footer").textContent = isCover ? "" : pageLabel.toLocaleUpperCase("fr-FR");
  });
  const spreads = createReaderSpreads(pages, pageElements, pageHeight);

  if (pageResizeObserver) {
    sourceNodes.forEach((node) => {
      if (node instanceof Element && !observedPageNodes.has(node)) {
        pageResizeObserver.observe(node);
        observedPageNodes.add(node);
      }
    });
  }

  restorePaginationAnchor(pages, spreads, anchor);
  document.documentElement.classList.toggle("is-paged-reader", spreads.length > 0);
  onChange();
}

function schedulePagination() {
  if (isClosing() || !getContent()?.isConnected || (getContent().hasAttribute("data-reader-continuous") && !getArticle()?.hasAttribute("data-reader-auto-continuous")) || !getContent().hasAttribute("data-reader-pages")) return;
  window.clearTimeout(paginationTimer);
  paginationTimer = window.setTimeout(() => {
    paginationFrame = window.requestAnimationFrame(() => paginateContent(getContent()));
  }, 140);
}


function cancel() {
  clearTimeout(paginationTimer);
  cancelAnimationFrame(paginationFrame);
}
function reset() {
  cancel();
  pageResizeObserver?.disconnect();
  observedPageNodes = new WeakSet();
  observedPageSizes = new WeakMap();
  pageResizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
    let changed = false;
    for (const { target, contentRect } of entries) {
      const previous = observedPageSizes.get(target);
      const { width, height } = contentRect;
      if (!width || !height) continue;
      observedPageSizes.set(target, { width, height });
      if (previous && (Math.abs(previous.width - width) > 1 || Math.abs(previous.height - height) > 1)) changed = true;
    }
    // Initial notifications and hidden spreads do not change pagination.
    if (changed) schedulePagination();
  }) : undefined;
}
function setContinuous(enabled, { scroll = true, index } = {}) {
  const content = getContent();
  if (!content?.isConnected) return;
  cancel(); resetTurn();
  if (enabled) {
    const sourceNodes = originalPageNodes.get(content) || [...content.childNodes];
    originalPageNodes.set(content, sourceNodes);
    const anchor = capturePaginationAnchor(content, sourceNodes);
    content.setAttribute('data-reader-continuous', '');
    content.replaceChildren(...sourceNodes);
    document.documentElement.classList.remove('is-paged-reader');
    if (scroll && sourceNodes[anchor.sourceIndex] instanceof Element) sourceNodes[anchor.sourceIndex].scrollIntoView({ block: 'start' });
    onChange();
  } else {
    content.removeAttribute('data-reader-continuous');
    paginateContent(content);
    if (Number.isSafeInteger(index)) {
      const spreads = [...content.querySelectorAll('.reader-spread')];
      readerSpreadIndex = Math.max(0, Math.min(spreads.length - 1, index));
      spreads.forEach((spread, i) => {
        spread.classList.toggle('is-active', i === readerSpreadIndex);
        spread.setAttribute('aria-hidden', String(i !== readerSpreadIndex));
      });
      onChange();
    }
  }
}
return { paginate: paginateContent, schedule: schedulePagination, cancel, reset, setContinuous,
  get index() { return readerSpreadIndex; },
  set index(value) { readerSpreadIndex = value; },
};
}
