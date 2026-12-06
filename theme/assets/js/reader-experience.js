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

function updateReadingPosition() {
  if (!activeContent?.isConnected) return;

  const contentBounds = activeContent.getBoundingClientRect();
  const contentTop = contentBounds.top + window.scrollY;
  const contentBottom = contentTop + contentBounds.height;
  const start = contentTop - window.innerHeight * 0.18;
  const end = contentBottom - window.innerHeight * 0.82;
  const progress = end <= start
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

  const headings = [...activeContent.querySelectorAll("h2, h3")];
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

function scheduleUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    updateReadingPosition();
  });
}

function initializeArticle() {
  activeArticle = document.querySelector(".article-page");
  activeContent = activeArticle?.querySelector(".article-content");
  currentPercent = -1;
  currentRemaining = -1;
  if (!activeArticle || !activeContent) {
    document.body.classList.remove("is-focus-reading");
    return;
  }

  articleWords = (activeContent.textContent.match(/\S+/g) || []).length;
  buildOutline(activeArticle);
  updateFontControls(activeArticle);
  updateFocusControl(activeArticle);
  updateReadingPosition();
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !activeArticle?.contains(event.target)) return;
  const button = event.target.closest("[data-reader-font], [data-reader-focus]");
  if (button?.matches("[data-reader-font]")) {
    const delta = button.dataset.readerFont === "increase" ? scaleStep : -scaleStep;
    readerScale = Math.min(maximumScale, Math.max(minimumScale, Number((readerScale + delta).toFixed(2))));
    saveScale();
    updateFontControls(activeArticle);
    scheduleUpdate();
    return;
  }

  if (button?.matches("[data-reader-focus]")) {
    document.body.classList.toggle("is-focus-reading");
    updateFocusControl(activeArticle);
  }

  if (event.target.closest("[data-reader-toc] a")) {
    activeArticle.querySelector("[data-reader-outline]").open = false;
  }
});

document.addEventListener("site:navigation", initializeArticle);
window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", scheduleUpdate, { passive: true });
initializeArticle();
