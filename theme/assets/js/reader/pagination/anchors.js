export function createPaginationAnchors({ readerSourceIndices, readerSourceOffsets, setIndex }) {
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

  function restorePaginationAnchor(pages, spreads, anchor) {
    const renderedAnchor = anchor.sourceIndex < 0
      ? undefined
      : [...pages.querySelectorAll(".reader-page-content > *")]
        .filter((node) => readerSourceIndices.get(node) === anchor.sourceIndex)
        .sort((left, right) =>
          Math.abs((readerSourceOffsets.get(left) ?? 0) - anchor.sourceOffset)
          - Math.abs((readerSourceOffsets.get(right) ?? 0) - anchor.sourceOffset)
        )[0];
    const anchorSpreadIndex = renderedAnchor ? spreads.indexOf(renderedAnchor.closest(".reader-spread")) : -1;
    const readerSpreadIndex = anchorSpreadIndex >= 0 ? anchorSpreadIndex : 0;
    setIndex(readerSpreadIndex);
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

  return { capturePaginationAnchor, restorePaginationAnchor };
}
