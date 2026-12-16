import { readerPageHeight, readerPageTextHeight } from "@/reader/pagination/pages.js";

export function ensurePaginatedReading(content, article, setContinuous, onChange) {
  const automatic = article?.hasAttribute("data-reader-auto-continuous");
  const contentStyle = getComputedStyle(content);
  const fontSize = parseFloat(contentStyle.fontSize) || 17;
  const lineHeight = parseFloat(contentStyle.lineHeight) || fontSize * 1.65;
  const availableHeight = automatic
    ? innerHeight - (article.querySelector("[data-reader-toolbar], .reader-toolbar")?.getBoundingClientRect().height || 60) - 40
    : content.clientHeight;
  const readableHeight = Math.max(96, lineHeight * 2 + 64);
  // Phones read like a phone: continuous in portrait, the book comes back in landscape.
  const phonePortrait = matchMedia("(hover: none) and (pointer: coarse) and (orientation: portrait) and (max-width: 699px)").matches;
  const expanded = article?.classList.contains("is-reader-expanded");
  // A short screen can leave room for the reader but not for text inside a page (padding and footer
  // take their share): below four lines the book only overflows, so read it continuously instead.
  // Leaving continuous reading relies on an estimate up to ~14px too generous, so it asks for a 24px
  // margin on top: without it the reader flips between the two modes at the threshold.
  const minTextHeight = lineHeight * 4 + (automatic ? 24 : 0);
  const tooShortForBook = () => readerPageTextHeight(content, readerPageHeight(article, availableHeight - 2)) < minTextHeight;
  const cramped = !expanded
    && (phonePortrait || availableHeight < readableHeight || (innerWidth < 1000 && fontSize >= 28) || tooShortForBook());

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
