import { buildOutline, createReaderOutline } from "@/reader/outline.js";
import { createReaderWindow } from "@/reader/window.js";
import { createReaderProgress } from "@/reader/progress.js";
import { applyBookCover } from "@/books/book-appearance.js";
import { createReaderNavigation, getReaderNavigationDirection, readerNavigationIsAvailable } from "@/reader/reader-navigation.js";
import { createReaderPagination } from "@/reader/reader-pagination.js";
import { exitReaderFullscreen } from "@/reader/reader-fullscreen.js";

import { createReaderTurn } from "@/reader/reader-turn.js";

const storageKey = "mybrain:reader-scale";
const minimumScale = 0.9;
const maximumScale = 1.2;
const scaleStep = 0.05;
let readerScale = readScale();
let activeArticle;
let activeContent;
let articleWords = 0;
let closingReader;

const pagination = createReaderPagination({
  getArticle: () => activeArticle,
  getContent: () => activeContent,
  isClosing: () => Boolean(closingReader),
  resetTurn() {
    turns.cancel();
    navigation.cancel();
  },
  onWheel: event => navigation.wheel(event),
  onChange() { updateReaderPageControls(); scheduleUpdate(); },
});
const turns = createReaderTurn({
  getContent: () => activeContent,
  getPageParameters() {
    try { return JSON.parse(activeArticle?.dataset.gltfPageParameters || "{}"); }
    catch { return {}; }
  },
  state: pagination,
  onChange() {
    updateReaderPageControls(); scheduleUpdate();
    const total = activeContent?.querySelectorAll('.reader-spread').length || 0;
    const announcement = activeArticle?.querySelector("[data-reader-announcement]");
    if (announcement) announcement.textContent = `Double-page ${pagination.index + 1} sur ${total}`;
  },
});
const navigation = createReaderNavigation({ turn: direction => turns.turn(direction), busy: () => turns.busy });
const navigateReaderSpread = direction => turns.turn(direction);
const schedulePagination = () => pagination.schedule();
const outline = createReaderOutline({ getArticle: () => activeArticle, getContent: () => activeContent, turns });
const readerWindow = createReaderWindow({ turns, schedulePagination });
const { updateReaderExpandControl, updateFullscreenControl, toggleReaderFullscreen,
  closeExpandedReader, toggleExpandedReader } = readerWindow;
const readingProgress = createReaderProgress({
  getArticle: () => activeArticle,
  getContent: () => activeContent,
  getIndex: () => pagination.index,
  getWordCount: () => articleWords,
});
function scheduleUpdate() { readingProgress.schedule(); }
function updateReadingPosition() { readingProgress.update(); }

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

function updateReaderPageControls() {
  const pages = activeContent?.querySelector(".reader-pages");
  const total = pages?.querySelectorAll(":scope > .reader-spread").length || 0;
  const previous = activeArticle?.querySelector("[data-reader-previous]");
  const next = activeArticle?.querySelector("[data-reader-next]");
  const continuous = activeContent?.hasAttribute('data-reader-continuous');
  const automatic = activeArticle?.hasAttribute('data-reader-auto-continuous');
  const mode = activeArticle?.querySelector("button[data-reader-continuous]");
  if (mode) {
    mode.setAttribute("aria-pressed", String(Boolean(continuous)));
    mode.disabled = Boolean(automatic);
    mode.textContent = automatic ? "Lecture continue adaptée" : "Lecture continue";
    mode.title = automatic ? "Lecture continue adaptée au texte agrandi ou à la hauteur disponible." : "";
  }
  activeArticle?.querySelector("[data-reader-expand]")?.toggleAttribute("disabled", Boolean(continuous));
  if (continuous) {
    if (previous) previous.disabled = true;
    if (next) next.disabled = true;
    return;
  }
  if (previous) previous.disabled = pagination.index <= 0;
  if (next) next.disabled = total < 2 || pagination.index >= total - 1;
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

function handleReaderNavigation(event) {
  if (closeReaderFromEscape(event)) return;
  const readerPages = activeContent?.querySelector(".reader-pages");
  if (!readerPages || !readerNavigationIsAvailable(event, readerPages)) return;
  const direction = getReaderNavigationDirection(event);
  if (!direction) return;

  event.preventDefault();
  navigateReaderSpread(direction);
}

function initializeArticle() {
  navigation.cancel();
  turns.cancel();
  pagination.cancel();
  readerWindow.cancel();
  activeArticle?.classList.remove("is-reader-expanded", "is-reader-opening", "is-reader-closing");
  document.body.classList.remove("is-reader-expanded");
  document.documentElement.classList.remove("is-reader-fullscreen");
  document.body.classList.remove("is-reader-fullscreen");
  pagination.reset();
  activeArticle = document.querySelector(".article-page");
  applyBookCover(activeArticle);
  activeContent = activeArticle?.querySelector(".article-content");
  readingProgress.reset();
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
  pagination.paginate(activeContent);
  if (location.hash) outline.jump(location.hash, { instant: true });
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
    if (closingReader) return true;
    turns.cancel();
    pagination.cancel();
    readerWindow.cancel();
    article.classList.remove("is-reader-opening", "is-reader-closing");
    const controller = new AbortController();
    closingReader = controller;
    closeLink.setAttribute("aria-busy", "true");
    controller.signal.addEventListener("abort", () => closeLink.removeAttribute("aria-busy"), { once: true });
    exitReaderFullscreen(controller.signal).then(() => {
      if (controller.signal.aborted || !article.isConnected) return;
      discardAndReturn();
    });
    return true;
  }
  return false;
}

function setContinuousReading(enabled, options) {
  readerWindow.cancel();
  if (enabled) {
    activeArticle?.classList.remove("is-reader-expanded", "is-reader-opening", "is-reader-closing");
    document.body.classList.remove("is-reader-expanded");
    updateReaderExpandControl(activeArticle);
  }
  activeArticle?.removeAttribute("data-reader-auto-continuous");
  activeArticle?.classList.toggle("is-reader-continuous", enabled);
  pagination.setContinuous(enabled, options);
  activeArticle?.querySelector("button[data-reader-continuous]")?.setAttribute("aria-pressed", String(enabled));
  for (const selector of ["[data-reader-expand]", "[data-reader-previous]", "[data-reader-next]"]) {
    const button = activeArticle?.querySelector(selector);
    if (button) button.disabled = enabled;
  }
  updateReaderPageControls();
  scheduleUpdate();
}
let printState;
window.addEventListener("beforeprint", () => {
  if (!activeContent || printState) return;
  printState = {
    article: activeArticle,
    continuous: activeContent.hasAttribute("data-reader-continuous"),
    index: pagination.index,
    scrollY: window.scrollY,
  };
  if (!printState.continuous) setContinuousReading(true, { scroll: false });
});
function restoreAfterPrint() {
  // PDF engines can fire afterprint while print media is still active.
  // Wait for screen layout before measuring pages, otherwise the whole article fits one spread.
  if (!printState || matchMedia("print").matches) return;
  const state = printState; printState = undefined;
  requestAnimationFrame(() => {
    if (state.article !== activeArticle) return;
    if (!state.continuous) setContinuousReading(false, { scroll: false, index: state.index });
    window.scrollTo(0, state.scrollY);
  });
}
window.addEventListener("afterprint", restoreAfterPrint);
matchMedia("print").addEventListener("change", event => { if (!event.matches) restoreAfterPrint(); });

function handleReaderButton(button) {
  if (button?.matches("[data-reader-previous]")) return navigateReaderSpread(-1);
  if (button?.matches("[data-reader-next]")) return navigateReaderSpread(1);
  if (button?.matches('[data-reader-continuous]')) {
    setContinuousReading(!activeContent.hasAttribute('data-reader-continuous'));
    return;
  }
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
  const button = event.target.closest("button[data-reader-continuous], [data-reader-font], [data-reader-focus], [data-reader-expand], [data-reader-fullscreen], [data-reader-previous], [data-reader-next]");
  if (button) return handleReaderButton(button);

  const outlineLink = event.target.closest("[data-reader-toc] a");
  if (outlineLink && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    outline.jump(outlineLink.hash);
  }
});

// Notes ask the reader for their passage: the spread holding the quote, else its chapter.
// onArrive fires once the passage is on screen, so the notebook can stage its landing.
window.addEventListener("mybrain:reader-jump", ({ detail }) => {
  const arrive = () => detail.onArrive?.();
  const quote = (detail.quote || "").replace(/\s+/g, "").slice(0, 60);
  const spreads = [...(activeContent?.querySelectorAll(".reader-spread") ?? [])];
  const index = quote ? spreads.findIndex((spread) => spread.textContent.replace(/\s+/g, "").includes(quote)) : -1;
  if (index >= 0 && spreads[index].classList.contains("is-active")) return arrive();
  if (index >= 0) return turns.jump(index, { instant: detail.instant, onComplete: arrive });
  if (detail.hash) outline.jump(detail.hash, { instant: detail.instant });
  arrive();
});

document.addEventListener("site:before-navigation", () => {
  pagination.cancel();
  navigation.cancel();
  closingReader?.abort();
  closingReader = undefined;
  turns.cancel();
  readerWindow.cancel();
});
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
window.addEventListener("pagehide", () => {
  pagination.cancel();
  navigation.cancel();
  turns.cancel();
  readerWindow.cancel();
  closingReader?.abort();
  closingReader = undefined;
});
window.addEventListener("pageshow", event => { if (event.persisted) initializeArticle(); });
initializeArticle();
