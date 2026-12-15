export function findTurnTarget(content, index, direction, onComplete) {
  const readerPages = content?.querySelector(".reader-pages");
  if (!readerPages) return;

  const spreads = [...readerPages.querySelectorAll(":scope > .reader-spread")];
  if (!spreads.length) return;

  const targetIndex = Math.max(0, Math.min(spreads.length - 1, index + direction));
  if (targetIndex === index) { onComplete?.(); return; }

  const currentSpread = spreads[index];
  const targetSpread = spreads[targetIndex];
  if (!currentSpread || !targetSpread) return;

  const turnsForward = direction > 0;
  const singlePage = readerPages.dataset.layout === "single";
  const turningPage = currentSpread.querySelector(
    singlePage
      ? ".reader-page:not(.reader-page--blank)"
      : turnsForward ? ".reader-page--right:not(.reader-page--blank)" : ".reader-page--left:not(.reader-page--blank)",
  );
  const landingPage = targetSpread.querySelector(
    singlePage
      ? ".reader-page:not(.reader-page--blank)"
      : turnsForward ? ".reader-page--left:not(.reader-page--blank)" : ".reader-page--right:not(.reader-page--blank)",
  );
  if (!turningPage || !landingPage) return;

  return { readerPages, spreads, targetIndex, currentSpread, targetSpread, turnsForward, singlePage, turningPage, landingPage };
}
