import { createPageCurlRenderer } from "./reader-page-curl-webgl.js";

const storageKey = "mybrain:reader-scale";
const minimumScale = 0.9;
const maximumScale = 1.2;
const scaleStep = 0.05;
let readerScale = readScale();
const readerSourceIndices = new WeakMap();
const readerSourceOffsets = new WeakMap();
let activeArticle;
let activeContent;
let articleWords = 0;
let scheduled = false;
let currentPercent = -1;
let currentRemaining = -1;
let paginationTimer;
let pageResizeObserver;
let observedPageNodes = new WeakSet();
let observedPageSizes = new WeakMap();
let readerSpreadIndex = 0;
let pageTurnInProgress = false;
let pageTurnTimer;
let cancelPageTurn;
let readerExpansionTimer;
let readerScrollRestoreTimer;
let readerExpansionScrollY = 0;
let readerExpansionBounds;
let wheelGestureTimer;
let wheelGestureDelta = 0;
const originalPageNodes = new WeakMap();
const pageTurnDuration = 760;

function readScale() {
  try {
    const stored = Number(localStorage.getItem(storageKey));
    return Number.isFinite(stored) && stored >= minimumScale && stored <= maximumScale ? stored : 1;
  } catch (error) {
    console.warn("Reader text-size preference is unavailable.", error);
    return 1;
  }
}

function saveScale() {
  try {
    localStorage.setItem(storageKey, String(readerScale));
  } catch (error) {
    console.warn("Unable to save the reader text-size preference.", error);
  }
}

function makeHeadingId(heading, usedIds) {
  if (heading.id) {
    usedIds.add(heading.id);
    return heading.id;
  }

  const base = heading.textContent
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";
  let id = base;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  heading.id = id;
  usedIds.add(id);
  return id;
}

function buildOutline(article) {
  const outline = article.querySelector("[data-reader-outline]");
  const list = article.querySelector("[data-reader-toc]");
  const content = article.querySelector(".article-content");
  if (!outline || !list || !content) return;

  const headings = [...content.querySelectorAll("h2, h3")];
  list.replaceChildren();
  outline.hidden = headings.length < 2;
  if (outline.hidden) return;

  const usedIds = new Set([...document.querySelectorAll("[id]")].map((element) => element.id));
  let lastSection;
  let subsectionList;

  headings.forEach((heading) => {
    const id = makeHeadingId(heading, usedIds);
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `#${id}`;
    link.textContent = heading.textContent.trim();
    item.append(link);

    if (heading.tagName === "H3" && lastSection) {
      subsectionList ??= document.createElement("ol");
      lastSection.append(subsectionList);
      subsectionList.append(item);
      return;
    }

    list.append(item);
    lastSection = item;
    subsectionList = undefined;
  });
}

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
  let pageIndex = 0;

  while (pageIndex < pageElements.length) {
    const spread = document.createElement("div");
    spread.className = "reader-spread";
    spread.setAttribute("aria-hidden", "true");

    if (pageIndex === 0) {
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
  pages.id = "reader-pages";
  pages.tabIndex = 0;
  pages.setAttribute("role", "region");
  pages.setAttribute("aria-label", "Livre paginé. Utilisez les flèches ou le défilement pour tourner les doubles-pages.");
  pages.style.setProperty("--reader-page-height", `${pageHeight}px`);
  pages.addEventListener("wheel", handleReaderWheel, { passive: false });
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
  if (!content?.isConnected) return;
  if (!content.hasAttribute("data-reader-pages")) {
    document.documentElement.classList.remove("is-paged-reader");
    return;
  }

  cancelPageTurn?.();
  window.clearTimeout(pageTurnTimer);
  window.clearTimeout(wheelGestureTimer);
  wheelGestureDelta = 0;
  pageTurnInProgress = false;

  const sourceNodes = originalPageNodes.get(content) || [...content.childNodes];
  originalPageNodes.set(content, sourceNodes);
  const anchor = capturePaginationAnchor(content, sourceNodes);
  const pageHeight = activeArticle?.classList.contains("is-reader-expanded")
    ? Math.max(420, Math.min(860, window.innerHeight - 96))
    : Math.max(420, Math.min(780, window.innerHeight - 300));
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
  updateReaderPageControls();
  scheduleUpdate();
}

function schedulePagination() {
  if (!activeContent?.isConnected || !activeContent.hasAttribute("data-reader-pages")) return;
  window.clearTimeout(paginationTimer);
  paginationTimer = window.setTimeout(() => {
    window.requestAnimationFrame(() => paginateContent(activeContent));
  }, 140);
}

function updateFontControls(article) {
  article.style.setProperty("--reader-scale", readerScale.toFixed(2));
  article.querySelectorAll("[data-reader-font]").forEach((button) => {
    const delta = button.dataset.readerFont === "increase" ? scaleStep : -scaleStep;
    button.disabled = readerScale + delta < minimumScale || readerScale + delta > maximumScale;
  });
}

function updateFocusControl(article) {
  const enabled = document.body.classList.contains("is-focus-reading");
  article.querySelector("[data-reader-focus]")?.setAttribute("aria-pressed", String(enabled));
}

function updateReaderExpandControl(article) {
  const expanded = article.classList.contains("is-reader-expanded");
  article.querySelectorAll("[data-reader-expand]").forEach((button) => {
    if (!button.classList.contains("reader-close-book")) {
      button.textContent = expanded ? "Fermer" : "Ouvrir le lecteur";
    }
    button.setAttribute("aria-label", expanded ? "Fermer le livre et revenir à l’article" : "Ouvrir le lecteur");
    button.setAttribute("aria-expanded", String(expanded));
  });
}

function updateFullscreenControl(article) {
  const button = article?.querySelector("[data-reader-fullscreen]");
  const active = (document.fullscreenElement || document.webkitFullscreenElement) === article;
  document.documentElement.classList.toggle("is-reader-fullscreen", active);
  document.body.classList.toggle("is-reader-fullscreen", active);
  if (!button) return;
  button.setAttribute("aria-pressed", String(active));
  button.textContent = active ? "Quitter le plein écran" : "Plein écran";
  button.setAttribute("aria-label", active ? "Quitter le plein écran" : "Ouvrir le livre en plein écran");
}

async function toggleReaderFullscreen(article) {
  try {
    if ((document.fullscreenElement || document.webkitFullscreenElement) === article) {
      const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFullscreen) await exitFullscreen.call(document);
      return;
    }
    if (!article.classList.contains("is-reader-expanded")) toggleExpandedReader(article);
    const requestFullscreen = article.requestFullscreen || article.webkitRequestFullscreen;
    if (requestFullscreen) await requestFullscreen.call(article);
  } catch {
    // Fullscreen is optional: the expanded reader remains fully usable.
  }
}

function closeExpandedReader(article) {
  cancelPageTurn?.();
  window.clearTimeout(readerExpansionTimer);
  if ((document.fullscreenElement || document.webkitFullscreenElement) === article) {
    const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
    exitFullscreen?.call(document);
  }
  article.classList.remove("is-reader-opening");
  article.classList.add("is-reader-closing");

  const finishClosing = () => {
    article.classList.remove("is-reader-expanded", "is-reader-closing");
    document.body.classList.remove("is-reader-expanded");
    updateReaderExpandControl(article);
    schedulePagination();
    window.clearTimeout(readerScrollRestoreTimer);
    readerScrollRestoreTimer = window.setTimeout(() => {
      window.scrollTo({ top: readerExpansionScrollY, behavior: "instant" });
      readerExpansionBounds = undefined;
    }, 240);
  };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finishClosing();
  } else {
    readerExpansionTimer = window.setTimeout(finishClosing, 360);
  }
}

function toggleExpandedReader(article) {
  window.clearTimeout(readerExpansionTimer);
  if (article.classList.contains("is-reader-expanded")) {
    closeExpandedReader(article);
    return;
  }

  readerExpansionScrollY = window.scrollY;
  readerExpansionBounds = article.getBoundingClientRect();
  article.classList.add("is-reader-expanded", "is-reader-opening");
  const expandedBounds = article.getBoundingClientRect();
  const scaleX = readerExpansionBounds.width / Math.max(expandedBounds.width, 1);
  const scaleY = readerExpansionBounds.height / Math.max(expandedBounds.height, 1);
  article.style.setProperty("--reader-origin-x", `${readerExpansionBounds.left - expandedBounds.left}px`);
  article.style.setProperty("--reader-origin-y", `${readerExpansionBounds.top - expandedBounds.top}px`);
  article.style.setProperty("--reader-origin-scale-x", String(Math.max(.06, scaleX)));
  article.style.setProperty("--reader-origin-scale-y", String(Math.max(.06, scaleY)));
  document.body.classList.add("is-reader-expanded");
  updateReaderExpandControl(article);
  readerExpansionTimer = window.setTimeout(() => {
    article.classList.remove("is-reader-opening");
    schedulePagination();
  }, 560);
}

function updateReadingPosition() {
  if (!activeContent?.isConnected) return;

  const readerPages = activeContent.querySelector(".reader-pages");
  const spreads = readerPages?.querySelectorAll(":scope > .reader-spread");
  const contentBounds = activeContent.getBoundingClientRect();
  const contentTop = contentBounds.top + window.scrollY;
  const contentBottom = contentTop + contentBounds.height;
  const start = contentTop - window.innerHeight * 0.18;
  const end = contentBottom - window.innerHeight * 0.82;
  const progress = spreads?.length
    ? spreads.length === 1 ? 1 : readerSpreadIndex / (spreads.length - 1)
    : end <= start
      ? Number(window.scrollY >= Math.max(0, end))
      : Math.max(0, Math.min(1, (window.scrollY - start) / (end - start)));
  const percent = Math.round(progress * 100);
  const remaining = Math.ceil((articleWords * (1 - progress)) / 220);
  const progressBar = activeArticle.querySelector("[data-reader-progress]");
  const status = activeArticle.querySelector("[data-reader-status]");
  const fill = activeArticle.querySelector("[data-reader-progress-fill]");

  progressBar?.setAttribute("aria-valuenow", String(percent));
  if (fill) fill.style.transform = `scaleX(${progress})`;
  if (percent !== currentPercent || remaining !== currentRemaining) {
    if (status) {
      status.textContent = progress >= 0.995
        ? "Terminé · 100 % lu"
        : `${Math.max(1, remaining)} min restantes · ${percent} % lu`;
    }
    currentPercent = percent;
    currentRemaining = remaining;
  }

  const headings = [...(readerPages?.querySelector(".reader-spread.is-active")?.querySelectorAll("h2, h3")
    || activeContent.querySelectorAll("h2, h3"))];
  let activeHeading;
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top > window.innerHeight * 0.28) break;
    activeHeading = heading;
  }
  activeArticle.querySelectorAll("[data-reader-toc] a").forEach((link) => {
    if (link.hash === `#${activeHeading?.id}`) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

function cloneTurnLeafNode(node) {
  if (node instanceof Element && (node.matches(".mermaid-diagram") || node.querySelector(".mermaid-diagram"))) {
    const placeholder = document.createElement("div");
    placeholder.className = "reader-turn-embed-placeholder";
    return placeholder;
  }
  const clone = node.cloneNode(true);
  if (clone instanceof Element) {
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
    clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach((element) => {
      element.setAttribute("tabindex", "-1");
    });
  }
  return clone;
}

function createTurnLeafFace(faceClass, sourcePage) {
  const face = document.createElement("div");
  face.className = `reader-turn-leaf-face ${faceClass}`;
  const sourceContent = sourcePage?.querySelector(".reader-page-content");
  const sourceFooter = sourcePage?.querySelector(".reader-page-footer");
  const content = document.createElement("div");
  content.className = "reader-turn-leaf-content";
  if (sourceContent) content.append(...[...sourceContent.childNodes].map(cloneTurnLeafNode));
  face.append(content);
  if (sourceFooter) {
    const footer = sourceFooter.cloneNode(true);
    footer.removeAttribute("id");
    face.append(footer);
  }
  return face;
}

function navigateReaderSpread(direction) {
  const readerPages = activeContent?.querySelector(".reader-pages");
  if (!readerPages) return;

  if (pageTurnInProgress) return;
  const spreads = [...readerPages.querySelectorAll(":scope > .reader-spread")];
  if (!spreads.length) return;
  const targetIndex = Math.max(0, Math.min(spreads.length - 1, readerSpreadIndex + direction));
  if (targetIndex === readerSpreadIndex) return;

  const currentSpread = spreads[readerSpreadIndex];
  const targetSpread = spreads[targetIndex];
  if (!currentSpread || !targetSpread) return;
  const turnsForward = direction > 0;
  const turningPage = currentSpread.querySelector(
    turnsForward ? ".reader-page--right:not(.reader-page--blank)" : ".reader-page--left:not(.reader-page--blank)",
  );
  const landingPage = targetSpread.querySelector(
    turnsForward ? ".reader-page--left:not(.reader-page--blank)" : ".reader-page--right:not(.reader-page--blank)",
  );
  if (!turningPage || !landingPage) return;

  const pagesBounds = readerPages.getBoundingClientRect();
  const pageBounds = turningPage.getBoundingClientRect();
  const leaf = document.createElement("div");
  leaf.className = `reader-turn-leaf reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
  leaf.setAttribute("aria-hidden", "true");
  leaf.style.left = `${pageBounds.left - pagesBounds.left}px`;
  leaf.style.top = `${pageBounds.top - pagesBounds.top}px`;
  leaf.style.width = `${pageBounds.width}px`;
  leaf.style.height = `${pageBounds.height}px`;
  leaf.style.setProperty("--reader-turn-duration", `${pageTurnDuration}ms`);
  const front = createTurnLeafFace("reader-turn-leaf-face--front", turningPage);
  const back = createTurnLeafFace("reader-turn-leaf-face--back", landingPage);
  leaf.append(front, back);

  pageTurnInProgress = true;
  currentSpread.classList.remove("is-active");
  currentSpread.classList.add(turnsForward ? "is-turning-forward" : "is-turning-backward");
  targetSpread.classList.add("is-underlay");
  turningPage.classList.add("is-turn-source");
  readerPages.append(leaf);
  const curlRenderer = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? null : createPageCurlRenderer(leaf, turnsForward);
  const startedAt = performance.now();
  let curlFrame;
  const animateCurl = (now) => {
    const progress = Math.min(1, (now - startedAt) / pageTurnDuration);
    const eased = progress < .5 ? 2 * progress * progress : 1 - ((-2 * progress + 2) ** 2) / 2;
    curlRenderer?.render(eased, now - startedAt);
    if (progress < 1) curlFrame = window.requestAnimationFrame(animateCurl);
  };
  curlFrame = window.requestAnimationFrame(animateCurl);

  let settled = false;
  const finishTurn = (commit = true) => {
    if (settled) return;
    settled = true;
    cancelPageTurn = undefined;
    window.clearTimeout(pageTurnTimer);
    window.cancelAnimationFrame(curlFrame);
    curlRenderer?.destroy();
    leaf.remove();
    turningPage.classList.remove("is-turn-source");
    if (!commit || !readerPages.contains(targetSpread)) {
      currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
      currentSpread.classList.add("is-active");
      currentSpread.setAttribute("aria-hidden", "false");
      targetSpread.classList.remove("is-underlay");
      pageTurnInProgress = false;
      return;
    }

    currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
    currentSpread.setAttribute("aria-hidden", "true");
    targetSpread.classList.remove("is-underlay");
    targetSpread.classList.add("is-active");
    targetSpread.setAttribute("aria-hidden", "false");
    readerSpreadIndex = targetIndex;
    pageTurnInProgress = false;
    updateReaderPageControls();
    scheduleUpdate();
  };

  cancelPageTurn = () => finishTurn(false);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finishTurn();
    return;
  }

  leaf.addEventListener("animationend", (event) => {
    if (event.target === leaf) finishTurn();
  }, { once: true });
  pageTurnTimer = window.setTimeout(() => finishTurn(), pageTurnDuration + 260);
}

function updateReaderPageControls() {
  const pages = activeContent?.querySelector(".reader-pages");
  const total = pages?.querySelectorAll(":scope > .reader-spread").length || 0;
  const previous = activeArticle?.querySelector("[data-reader-previous]");
  const next = activeArticle?.querySelector("[data-reader-next]");
  if (previous) previous.disabled = readerSpreadIndex <= 0;
  if (next) next.disabled = total < 2 || readerSpreadIndex >= total - 1;
}

function handleReaderWheel(event) {
  if (event.ctrlKey) return;
  const target = event.target instanceof Element ? event.target : undefined;
  if (target?.closest(".reader-overflow-reveal, .mermaid-diagram, pre, table")) return;
  const table = target?.closest(".reader-page-content table");
  const horizontalTableDelta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
  if (table && table.scrollWidth > table.clientWidth && horizontalTableDelta) {
    const maxScroll = table.scrollWidth - table.clientWidth;
    const nextScroll = Math.max(0, Math.min(maxScroll, table.scrollLeft + horizontalTableDelta));
    if (nextScroll !== table.scrollLeft) {
      table.scrollLeft = nextScroll;
      event.preventDefault();
      return;
    }
  }

  const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  if (!delta) return;
  event.preventDefault();

  if (pageTurnInProgress) {
    window.clearTimeout(wheelGestureTimer);
    wheelGestureDelta = 0;
    return;
  }

  wheelGestureDelta += delta;
  window.clearTimeout(wheelGestureTimer);
  wheelGestureTimer = window.setTimeout(() => {
    const direction = Math.sign(wheelGestureDelta);
    wheelGestureDelta = 0;
    if (direction) navigateReaderSpread(direction);
  }, 130);
}

function closeReaderFromEscape(event) {
  if (event.key === "Escape" && activeArticle?.classList.contains("is-reader-expanded")) {
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    if (document.querySelector("dialog[open]")) return;
    event.preventDefault();
    closeExpandedReader(activeArticle);
    return true;
  }
  return false;
}

function getReaderNavigationDirection(event) {
  if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) return 1;
  if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) return -1;
  return event.key === " " ? (event.shiftKey ? -1 : 1) : 0;
}

function readerNavigationIsAvailable(event, readerPages) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false;
  if (window.matchMedia("(max-width: 820px)").matches) return false;
  const bounds = readerPages.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return false;
  const target = event.target instanceof Element ? event.target : undefined;
  if (target?.closest("button, input, textarea, select, summary, [contenteditable='true'], [role='button'], [role='slider']")) return false;
  if (target?.closest(".reader-page-content table, .mermaid-diagram, pre")) return false;
  if (target?.closest("a[href]") && !readerPages.contains(target)) return false;
  return window.getSelection()?.isCollapsed !== false;
}

function handleReaderNavigation(event) {
  if (closeReaderFromEscape(event)) return;
  const readerPages = activeContent?.querySelector(".reader-pages");
  if (!readerPages || !readerNavigationIsAvailable(event, readerPages)) return;
  const direction = getReaderNavigationDirection(event);
  if (!direction) return;

  event.preventDefault();
  navigateReaderSpread(direction);
}

function scheduleUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    updateReadingPosition();
  });
}

function initializeArticle() {
  cancelPageTurn?.();
  window.clearTimeout(paginationTimer);
  window.clearTimeout(readerExpansionTimer);
  window.clearTimeout(readerScrollRestoreTimer);
  activeArticle?.classList.remove("is-reader-expanded", "is-reader-opening", "is-reader-closing");
  document.body.classList.remove("is-reader-expanded");
  document.documentElement.classList.remove("is-reader-fullscreen");
  document.body.classList.remove("is-reader-fullscreen");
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
  activeArticle = document.querySelector(".article-page");
  activeContent = activeArticle?.querySelector(".article-content");
  currentPercent = -1;
  currentRemaining = -1;
  if (!activeArticle || !activeContent) {
    document.documentElement.classList.remove("is-paged-reader");
    document.body.classList.remove("is-focus-reading");
    return;
  }

  articleWords = (activeContent.textContent.match(/\S+/g) || []).length;
  buildOutline(activeArticle);
  updateFontControls(activeArticle);
  updateFocusControl(activeArticle);
  updateReaderExpandControl(activeArticle);
  updateFullscreenControl(activeArticle);
  paginateContent(activeContent);
  updateReadingPosition();
}

function closeReaderLink(closeLink) {
  if (closeLink instanceof HTMLAnchorElement) {
    const article = activeArticle;
    const discardAndReturn = () => {
      const unhandled = window.dispatchEvent(new CustomEvent("mybrain:discard-reader", {
        cancelable: true,
        detail: { page: article, href: closeLink.href },
      }));
      if (unhandled) {
        if (window.siteNavigate) window.siteNavigate(closeLink.href);
        else window.location.assign(closeLink.href);
      }
    };
    const fullscreenArticle = document.fullscreenElement || document.webkitFullscreenElement;
    if (fullscreenArticle) {
      const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
      Promise.resolve().then(() => exitFullscreen?.call(document)).then(discardAndReturn, discardAndReturn);
    } else {
      discardAndReturn();
    }
    return true;
  }
  return false;
}

function handleReaderButton(button) {
  if (button?.matches("[data-reader-previous]")) return navigateReaderSpread(-1);
  if (button?.matches("[data-reader-next]")) return navigateReaderSpread(1);
  if (button?.matches("[data-reader-font]")) {
    const delta = button.dataset.readerFont === "increase" ? scaleStep : -scaleStep;
    readerScale = Math.min(maximumScale, Math.max(minimumScale, Number((readerScale + delta).toFixed(2))));
    saveScale();
    updateFontControls(activeArticle);
    schedulePagination();
    return scheduleUpdate();
  }
  if (button?.matches("[data-reader-focus]")) {
    document.body.classList.toggle("is-focus-reading");
    return updateFocusControl(activeArticle);
  }
  if (button?.matches("[data-reader-expand]")) return toggleExpandedReader(activeArticle);
  if (button?.matches("[data-reader-fullscreen]")) return toggleReaderFullscreen(activeArticle);
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !activeArticle?.contains(event.target)) return;
  const closeLink = event.target.closest("[data-reader-close]");
  if (closeLink && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
  if (closeReaderLink(closeLink)) {
    event.preventDefault();
    return;
  }
  const button = event.target.closest("[data-reader-font], [data-reader-focus], [data-reader-expand], [data-reader-fullscreen], [data-reader-previous], [data-reader-next]");
  if (button) return handleReaderButton(button);

  if (event.target.closest("[data-reader-toc] a")) {
    activeArticle.querySelector("[data-reader-outline]").open = false;
  }
});

document.addEventListener("site:before-navigation", () => cancelPageTurn?.());
document.addEventListener("site:navigation", initializeArticle);
document.addEventListener("fullscreenchange", () => {
  updateFullscreenControl(activeArticle);
  schedulePagination();
});
document.addEventListener("webkitfullscreenchange", () => {
  updateFullscreenControl(activeArticle);
  schedulePagination();
});
document.addEventListener("keydown", handleReaderNavigation);
window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", () => {
  schedulePagination();
  scheduleUpdate();
}, { passive: true });
initializeArticle();
