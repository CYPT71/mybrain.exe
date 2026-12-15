import { ensurePaginatedReading } from "@/reader/pagination/readability.js";
import { getReaderUnits, createPaginationBlocks } from "@/reader/pagination/blocks.js";
import { createReaderPages, createReaderSpreads } from "@/reader/pagination/pages.js";
import { createPaginationAnchors } from "@/reader/pagination/anchors.js";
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
  const { addReaderUnit } = createPaginationBlocks({ readerSourceIndices, readerSourceOffsets });
  const { capturePaginationAnchor, restorePaginationAnchor } = createPaginationAnchors({
    readerSourceIndices,
    readerSourceOffsets,
    setIndex: (value) => { readerSpreadIndex = value; },
  });

  function paginateContent(content) {
    if (!content?.isConnected || (content.hasAttribute("data-reader-continuous") && !getArticle()?.hasAttribute("data-reader-auto-continuous"))) return;
    if (!content.hasAttribute("data-reader-pages")) {
      document.documentElement.classList.remove("is-paged-reader");
      return;
    }

    const article = getArticle();
    if (!ensurePaginatedReading(content, article, setContinuous, onChange)) return;
    resetTurn();

    const sourceNodes = originalPageNodes.get(content) || [...content.childNodes];
    originalPageNodes.set(content, sourceNodes);
    const anchor = capturePaginationAnchor(content, sourceNodes);
    const pageHeight = getArticle()?.classList.contains("is-reader-expanded")
      ? Math.max(100, Math.min(760, window.innerHeight - 110))
      : Math.max(100, Math.min(780, content.clientHeight - 2 || window.innerHeight - 200));
    const pages = createReaderPages(content, pageHeight, onWheel);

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
    cancel();
    resetTurn();
    if (enabled) {
      const sourceNodes = originalPageNodes.get(content) || [...content.childNodes];
      originalPageNodes.set(content, sourceNodes);
      const anchor = capturePaginationAnchor(content, sourceNodes);
      content.setAttribute("data-reader-continuous", "");
      content.replaceChildren(...sourceNodes);
      document.documentElement.classList.remove("is-paged-reader");
      if (scroll && sourceNodes[anchor.sourceIndex] instanceof Element) sourceNodes[anchor.sourceIndex].scrollIntoView({ block: "start" });
      onChange();
    } else {
      content.removeAttribute("data-reader-continuous");
      paginateContent(content);
      if (Number.isSafeInteger(index)) {
        const spreads = [...content.querySelectorAll(".reader-spread")];
        readerSpreadIndex = Math.max(0, Math.min(spreads.length - 1, index));
        spreads.forEach((spread, i) => {
          spread.classList.toggle("is-active", i === readerSpreadIndex);
          spread.setAttribute("aria-hidden", String(i !== readerSpreadIndex));
        });
        onChange();
      }
    }
  }
  return {
    paginate: paginateContent,
    schedule: schedulePagination,
    cancel,
    reset,
    setContinuous,
    get index() { return readerSpreadIndex; },
    set index(value) { readerSpreadIndex = value; },
  };
}
