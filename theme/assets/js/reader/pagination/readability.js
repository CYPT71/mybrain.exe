export function ensurePaginatedReading(content, article, setContinuous, onChange) {
  const automatic = article?.hasAttribute("data-reader-auto-continuous");
  const contentStyle = getComputedStyle(content);
  const fontSize = parseFloat(contentStyle.fontSize) || 17;
  const lineHeight = parseFloat(contentStyle.lineHeight) || fontSize * 1.65;
  const availableHeight = automatic
    ? innerHeight - (article.querySelector("[data-reader-toolbar], .reader-toolbar")?.getBoundingClientRect().height || 60) - 40
    : content.clientHeight;
  const readableHeight = Math.max(96, lineHeight * 2 + 64);
  const cramped = !article?.classList.contains("is-reader-expanded")
    && (availableHeight < readableHeight || (innerWidth < 1000 && fontSize >= 28));

  if (cramped) {
    article?.setAttribute("data-reader-auto-continuous", "");
    article?.classList.add("is-reader-continuous");
    if (!content.hasAttribute("data-reader-continuous")) setContinuous(true, { scroll: false });
    onChange();
    return false;
  }

  if (automatic) {
    article.removeAttribute("data-reader-auto-continuous");
    article.classList.remove("is-reader-continuous");
    content.removeAttribute("data-reader-continuous");
  }
  return true;
}
