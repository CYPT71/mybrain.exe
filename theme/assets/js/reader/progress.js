export function createReaderProgress({ getArticle, getContent, getIndex, getWordCount }) {
  let currentPercent = -1;
  let currentRemaining = -1;
  let scheduled = false;

  function updateReadingPosition() {
    const activeArticle = getArticle();
    const activeContent = getContent();
    if (!activeArticle || !activeContent?.isConnected) return;

    const readerPages = activeContent.querySelector(".reader-pages");
    const spreads = readerPages?.querySelectorAll(":scope > .reader-spread");
    const contentBounds = activeContent.getBoundingClientRect();
    const contentTop = contentBounds.top + window.scrollY;
    const contentBottom = contentTop + contentBounds.height;
    const start = contentTop - window.innerHeight * 0.18;
    const end = contentBottom - window.innerHeight * 0.82;
    const progress = spreads?.length
      ? spreads.length === 1 ? 1 : getIndex() / (spreads.length - 1)
      : end <= start
        ? Number(window.scrollY >= Math.max(0, end))
        : Math.max(0, Math.min(1, (window.scrollY - start) / (end - start)));
    const percent = Math.round(progress * 100);
    const remaining = Math.ceil((getWordCount() * (1 - progress)) / 220);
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
    const focusedHeading = document.activeElement;
    if (focusedHeading?.matches("h2, h3") && focusedHeading.closest(".reader-spread.is-active")) {
      activeHeading = focusedHeading;
    }
    activeArticle.querySelectorAll("[data-reader-toc] a").forEach((link) => {
      link.toggleAttribute("aria-current", link.hash === `#${activeHeading?.id}`);
    });
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; updateReadingPosition(); });
  }

  return {
    update: updateReadingPosition,
    schedule,
    reset() { currentPercent = currentRemaining = -1; },
  };
}
