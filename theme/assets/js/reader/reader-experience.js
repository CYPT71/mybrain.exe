import { animationTiming } from "../shared/animation-timing.js";
import { animateReaderBook } from "./reader-book-motion.js";
import { applyBookCover } from "../books/book-appearance.js";
import { createReaderNavigation, getReaderNavigationDirection, readerNavigationIsAvailable } from "./reader-navigation.js";
import { createUiTransition } from "../navigation/ui-transition.js";
import { createReaderPagination } from "./reader-pagination.js";
import { exitReaderFullscreen } from "./reader-fullscreen.js";

import { createReaderTurn } from "./reader-turn.js";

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
let closingReader;
let expansionTransition;
let readerExpansionScrollY = 0;
let readerExpansionBounds;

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
    try {return JSON.parse(activeArticle?.dataset.gltfPageParameters||'{}');}
    catch {return {};}
  },
  state: pagination,
  onChange() {
    updateReaderPageControls(); scheduleUpdate();
    const total = activeContent?.querySelectorAll('.reader-spread').length || 0;
    const announcement = activeArticle?.querySelector('[data-reader-announcement]');
    if (announcement) announcement.textContent = `Double-page ${pagination.index + 1} sur ${total}`;
  },
});
const navigation = createReaderNavigation({ turn: direction => turns.turn(direction), busy: () => turns.busy });
const navigateReaderSpread = direction => turns.turn(direction);
const schedulePagination = () => pagination.schedule();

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
  turns.cancel();
  expansionTransition?.cancel();
  const transition = expansionTransition = createUiTransition(article);
  if ((document.fullscreenElement || document.webkitFullscreenElement) === article) {
    void exitReaderFullscreen(transition.signal);
  }
  article.classList.remove("is-reader-opening");
  article.classList.add("is-reader-closing");

  const finishClosing = () => {
    article.classList.remove("is-reader-expanded", "is-reader-closing");
    document.body.classList.remove("is-reader-expanded");
    updateReaderExpandControl(article);
    schedulePagination();
    transition.after(240, () => {
      window.scrollTo({ top: readerExpansionScrollY, behavior: "instant" });
      readerExpansionBounds = undefined;
    });
  };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finishClosing();
  } else {
    animateReaderBook(article, {opening:false, signal:transition.signal, duration:animationTiming.close}).then(() => { if (!transition.signal.aborted) finishClosing(); });
  }
}

function toggleExpandedReader(article) {
  expansionTransition?.cancel();
  if (article.classList.contains("is-reader-expanded")) {
    closeExpandedReader(article);
    return;
  }

  const transition = expansionTransition = createUiTransition(article);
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
  animateReaderBook(article, {opening:true, signal:transition.signal, duration:animationTiming.expand}).then(() => {
    if (transition.signal.aborted) return;
    article.classList.remove("is-reader-opening");
    schedulePagination();
  });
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
    ? spreads.length === 1 ? 1 : pagination.index / (spreads.length - 1)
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
  const focusedHeading = document.activeElement;
  if (focusedHeading?.matches("h2, h3") && focusedHeading.closest(".reader-spread.is-active")) activeHeading = focusedHeading;
  activeArticle.querySelectorAll("[data-reader-toc] a").forEach((link) => {
    if (link.hash === `#${activeHeading?.id}`) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

function jumpToReaderHeading(hash, { instant = false } = {}) {
  let id;
  try { id = decodeURIComponent(hash.replace(/^#/, "")); } catch { return; }
  const heading = [...(activeContent?.querySelectorAll("h2[id], h3[id]") || [])].find(node => node.id === id);
  const target = heading?.closest(".reader-spread");
  if (!target) {
    if (heading && activeContent.hasAttribute('data-reader-continuous')) {
      heading.setAttribute('tabindex', '-1'); heading.focus(); heading.scrollIntoView({ block: 'start' });
      history.replaceState(history.state, '', `#${encodeURIComponent(id)}`);
      if (activeArticle.querySelector('[data-reader-outline]')) activeArticle.querySelector('[data-reader-outline]').open = false;
    }
    return;
  }
  const spreads = [...target.parentElement.querySelectorAll(":scope > .reader-spread")];
  const outline = activeArticle.querySelector("[data-reader-outline]");
  if (outline) outline.open = false;
  turns.jump(spreads.indexOf(target), { instant, onComplete() {
    if (!heading.isConnected) return;
    history.replaceState(history.state, "", `#${encodeURIComponent(id)}`);
    requestAnimationFrame(() => {
      if (!heading.isConnected || !target.classList.contains("is-active")) return;
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      const content = heading.closest(".reader-page-content");
      if (content && content.scrollHeight > content.clientHeight) content.scrollTop += heading.getBoundingClientRect().top - content.getBoundingClientRect().top;
      activeArticle.querySelectorAll("[data-reader-toc] a").forEach(link => {
        if (link.hash === hash) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    });
  } });
}

function updateReaderPageControls() {
  const pages = activeContent?.querySelector(".reader-pages");
  const total = pages?.querySelectorAll(":scope > .reader-spread").length || 0;
  const previous = activeArticle?.querySelector("[data-reader-previous]");
  const next = activeArticle?.querySelector("[data-reader-next]");
  const continuous = activeContent?.hasAttribute('data-reader-continuous');
  const automatic = activeArticle?.hasAttribute('data-reader-auto-continuous');
  const mode = activeArticle?.querySelector('[data-reader-continuous]');
  if (mode) {
    mode.setAttribute('aria-pressed', String(Boolean(continuous))); mode.disabled = Boolean(automatic);
    mode.textContent = automatic ? 'Lecture continue adaptée' : 'Lecture continue';
    mode.title = automatic ? 'Lecture continue adaptée au texte agrandi ou à la hauteur disponible.' : '';
  }
  const expand = activeArticle?.querySelector('[data-reader-expand]');
  if (expand) expand.disabled = Boolean(continuous);
  if (continuous) { if(previous)previous.disabled=true; if(next)next.disabled=true; return; }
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

function scheduleUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    updateReadingPosition();
  });
}

function initializeArticle() {
  navigation.cancel();
  turns.cancel();
  pagination.cancel();
  expansionTransition?.cancel();
  activeArticle?.classList.remove("is-reader-expanded", "is-reader-opening", "is-reader-closing");
  document.body.classList.remove("is-reader-expanded");
  document.documentElement.classList.remove("is-reader-fullscreen");
  document.body.classList.remove("is-reader-fullscreen");
  pagination.reset();
  activeArticle = document.querySelector(".article-page");
  applyBookCover(activeArticle);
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
  pagination.paginate(activeContent);
  if (location.hash) jumpToReaderHeading(location.hash, { instant: true });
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
    expansionTransition?.cancel();
    article.classList.remove("is-reader-opening", "is-reader-closing");
    const controller = new AbortController();
    closingReader = controller;
    closeLink.setAttribute('aria-busy','true');
    controller.signal.addEventListener('abort',()=>closeLink.removeAttribute('aria-busy'),{once:true});
    exitReaderFullscreen(controller.signal).then(() => {
      if (controller.signal.aborted || !article.isConnected) return;
      discardAndReturn();
    });
    return true;
  }
  return false;
}

function setContinuousReading(enabled, options) {
  expansionTransition?.cancel();
  if (enabled) {
    activeArticle?.classList.remove('is-reader-expanded', 'is-reader-opening', 'is-reader-closing');
    document.body.classList.remove('is-reader-expanded');
    updateReaderExpandControl(activeArticle);
  }
  activeArticle?.removeAttribute('data-reader-auto-continuous');
  activeArticle?.classList.toggle('is-reader-continuous', enabled);
  pagination.setContinuous(enabled, options);
  activeArticle?.querySelector('[data-reader-continuous]')?.setAttribute('aria-pressed', String(enabled));
  for (const selector of ['[data-reader-expand]', '[data-reader-previous]', '[data-reader-next]']) {
    const button = activeArticle?.querySelector(selector);
    if (button && enabled) button.disabled = true;
    else if (button) button.disabled = false;
  }
  updateReaderPageControls();
  scheduleUpdate();
}
let printState;
addEventListener('beforeprint', () => {
  if (!activeContent || printState) return;
  printState = { article: activeArticle, continuous: activeContent.hasAttribute('data-reader-continuous'), index: pagination.index, scrollY: window.scrollY };
  if (!printState.continuous) setContinuousReading(true, { scroll: false });
});
function restoreAfterPrint() {
  // PDF engines can fire afterprint while print media is still active. Wait for
  // screen layout before measuring pages, otherwise the whole article fits one.
  if (!printState || matchMedia('print').matches) return;
  const state = printState; printState = undefined;
  requestAnimationFrame(() => {
    if (state.article !== activeArticle) return;
    if (!state.continuous) setContinuousReading(false, { scroll: false, index: state.index });
    window.scrollTo(0, state.scrollY);
  });
}
addEventListener('afterprint', restoreAfterPrint);
matchMedia('print').addEventListener('change', event => { if (!event.matches) restoreAfterPrint(); });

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
  const button = event.target.closest("[data-reader-continuous], [data-reader-font], [data-reader-focus], [data-reader-expand], [data-reader-fullscreen], [data-reader-previous], [data-reader-next]");
  if (button) return handleReaderButton(button);

  const outlineLink = event.target.closest("[data-reader-toc] a");
  if (outlineLink && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    jumpToReaderHeading(outlineLink.hash);
  }
});

document.addEventListener("site:before-navigation", () => {
  pagination.cancel();
  navigation.cancel();
  closingReader?.abort();
  closingReader = undefined;
  turns.cancel();
  expansionTransition?.cancel();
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
window.addEventListener('pagehide', () => {
  pagination.cancel(); navigation.cancel(); turns.cancel(); expansionTransition?.cancel();
  closingReader?.abort(); closingReader = undefined;
});
window.addEventListener('pageshow', event => { if (event.persisted) initializeArticle(); });
initializeArticle();
