import { renderMermaidDiagrams } from "./mermaid.js";
import { paginateReaderContent } from "./reader-pagination.js";
import { startReaderPageTurn } from "./reader-page-turn.js";
import { readerFullscreenElement, updateFullscreenControl, toggleReaderFullscreen } from "./reader-fullscreen.js";
import { getReaderNavigationDirection, readerNavigationIsAvailable } from "./reader-navigation.js";

const storageKey = "mybrain:reader-scale";
const minimumScale = 0.9;
const maximumScale = 1.2;
const scaleStep = 0.05;
let readerScale = readScale();
let activeArticle;
let activeContent;
let articleWords = 0;
let scheduled = false;
let currentPercent = -1;
let currentRemaining = -1;
let paginationTimer;
let pageResizeObserver;
let observedPageSizes = new WeakMap();
let readerSpreadIndex = 0;
let pageTurnInProgress = false;
let pageTurnTransition;
let readerExpansionTransition;
let readerScrollRestoreTransition;
let readerExpansionScrollY = 0;
let readerExpansionBounds;
let wheelGestureTimer;
let wheelGestureDelta = 0;
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function prefersReducedMotion() {
  return reducedMotionQuery.matches;
}

function cancelPageTurn() {
  pageTurnTransition?.cancel();
  pageTurnTransition = undefined;
}

// CSS transitions still need a deterministic completion path when a reader is
// closed, replaced by soft navigation, or interrupted by reduced motion.
function replaceReaderTransition(current, assign, duration, callback) {
  current?.cancel();
  let cancelled = false;
  let timer;
  const transition = {
    cancel() {
      if (cancelled) return;
      cancelled = true;
      window.clearTimeout(timer);
    },
  };
  timer = window.setTimeout(() => {
    if (cancelled) return;
    callback();
    assign(undefined);
  }, duration);
  assign(transition);
  return transition;
}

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

function paginateContent(content) {
  if (!content?.isConnected) return;
  if (!content.hasAttribute("data-reader-pages")) {
    document.documentElement.classList.remove("is-paged-reader");
    return;
  }

  cancelPageTurn();
  window.clearTimeout(wheelGestureTimer);
  wheelGestureDelta = 0;
  pageTurnInProgress = false;

  const { pages, spreads, sourceNodes, index } = paginateReaderContent(
    content, activeArticle?.classList.contains("is-reader-expanded"),
  );
  readerSpreadIndex = index;
  pages.addEventListener("wheel", handleReaderWheel, { passive: false });

  if (pageResizeObserver) {
    sourceNodes.forEach((node) => {
      if (node instanceof Element && !observedPageSizes.has(node)) {
        pageResizeObserver.observe(node);
        observedPageSizes.set(node, undefined);
      }
    });
  }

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

function closeExpandedReader(article) {
  readerExpansionTransition?.cancel();
  cancelPageTurn();
  if (readerFullscreenElement() === article) {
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
    replaceReaderTransition(readerScrollRestoreTransition, (transition) => {
      readerScrollRestoreTransition = transition;
    }, 240, () => {
      window.scrollTo({ top: readerExpansionScrollY, behavior: "instant" });
      readerExpansionBounds = undefined;
    });
  };

  if (prefersReducedMotion()) {
    finishClosing();
  } else {
    replaceReaderTransition(readerExpansionTransition, (transition) => {
      readerExpansionTransition = transition;
    }, 360, finishClosing);
  }
}

function toggleExpandedReader(article) {
  readerExpansionTransition?.cancel();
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
  const finishOpening = () => {
    article.classList.remove("is-reader-opening");
    schedulePagination();
  };
  if (prefersReducedMotion()) {
    finishOpening();
  } else {
    replaceReaderTransition(readerExpansionTransition, (transition) => {
      readerExpansionTransition = transition;
    }, 560, finishOpening);
  }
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

function navigateReaderSpread(direction) {
  const pages = activeContent?.querySelector(".reader-pages");
  if (!pages || pageTurnInProgress) return;
  pageTurnTransition = startReaderPageTurn(pages, direction, readerSpreadIndex, {
    reducedMotion: prefersReducedMotion(),
    onCommit(index) {
      readerSpreadIndex = index;
      updateReaderPageControls();
      scheduleUpdate();
    },
    onFinish() {
      pageTurnInProgress = false;
      pageTurnTransition = undefined;
    },
  });
  pageTurnInProgress = Boolean(pageTurnTransition);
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
    if (readerFullscreenElement()) return;
    if (document.querySelector("dialog[open]")) return;
    event.preventDefault();
    closeExpandedReader(activeArticle);
    return true;
  }
  return false;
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
  cancelPageTurn();
  readerExpansionTransition?.cancel();
  readerScrollRestoreTransition?.cancel();
  activeArticle?.classList.remove("is-reader-expanded", "is-reader-opening", "is-reader-closing");
  document.body.classList.remove("is-reader-expanded");
  document.documentElement.classList.remove("is-reader-fullscreen");
  document.body.classList.remove("is-reader-fullscreen");
  pageResizeObserver?.disconnect();
  observedPageSizes = new WeakMap();
  pageResizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
    let changed = false;
    for (const { target, contentRect } of entries) {
      const previous = observedPageSizes.get(target);
      // The first delivery describes the layout we just paginated. Scheduling
      // it again can cancel the user's first turn before any content changes.
      if (previous && (previous.width !== contentRect.width || previous.height !== contentRect.height)) changed = true;
      observedPageSizes.set(target, { width: contentRect.width, height: contentRect.height });
    }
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

  void renderMermaidDiagrams(activeContent);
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
  if (!(closeLink instanceof HTMLAnchorElement)) return false;
  const article = activeArticle;
  const href = closeLink.href;
  cancelPageTurn();
  const discardAndReturn = () => {
    if (!article?.isConnected || activeArticle !== article) return;
    // The optional paper scene claims the action synchronously. If it failed
    // to load, the journal link must still work without its animation module.
    const unclaimed = window.dispatchEvent(new CustomEvent("mybrain:discard-reader", {
      cancelable: true,
      detail: { page: article, href },
    }));
    if (unclaimed) {
      if (window.siteNavigate) window.siteNavigate(href);
      else window.location.assign(href);
    }
  };
  if (readerFullscreenElement() === article) {
    const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      Promise.resolve(exitFullscreen?.call(document)).then(discardAndReturn, discardAndReturn);
    } catch {
      discardAndReturn();
    }
  } else {
    discardAndReturn();
  }
  return true;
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
  if (button?.matches("[data-reader-fullscreen]")) return toggleReaderFullscreen(activeArticle, toggleExpandedReader);
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !activeArticle?.contains(event.target)) return;
  const closeLink = event.target.closest("[data-reader-close]");
  if (closeLink && (event.defaultPrevented || event.button !== 0
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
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

document.addEventListener("site:navigation", initializeArticle);
document.addEventListener("mybrain:diagram-rendered", (event) => {
  if (activeContent?.contains(event.target)) schedulePagination();
});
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
