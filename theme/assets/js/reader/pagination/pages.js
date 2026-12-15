export function createReaderPage(container, pageHeight) {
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

export function createReaderSpreads(container, pageElements, pageHeight) {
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

export function createReaderPages(content, pageHeight, onWheel) {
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

