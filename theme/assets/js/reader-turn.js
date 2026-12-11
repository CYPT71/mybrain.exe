import { createPageCurlRenderer } from "./reader-page-curl-webgl.js";
export function createReaderTurn({ getContent, state, onChange }) {
let pageTurnInProgress = false;
let pageTurnTimer;
let cancelPageTurn;
const pageTurnDuration = 1400;
function cloneTurnLeafNode(node) {
  if (node instanceof Element && (node.matches(".mermaid-diagram") || node.querySelector(".mermaid-diagram"))) {
    const placeholder = document.createElement("div");
    placeholder.className = "reader-turn-embed-placeholder";
    return placeholder;
  }
  const clone = node.cloneNode(true);
  if (clone instanceof Element) {
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
    clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach((element) => {
      element.setAttribute("tabindex", "-1");
    });
  }
  return clone;
}

function createTurnLeafFace(faceClass, sourcePage) {
  const face = document.createElement("div");
  face.className = `reader-turn-leaf-face ${faceClass}`;
  // The landing face must share the static page's paper, gutter and padding.
  const paper = getComputedStyle(sourcePage);
  for (const property of ['background', 'box-shadow', 'padding', 'border-radius']) face.style.setProperty(property, paper.getPropertyValue(property));
  const sourceContent = sourcePage?.querySelector(".reader-page-content");
  const sourceFooter = sourcePage?.querySelector(".reader-page-footer");
  const content = document.createElement("div");
  content.className = "reader-turn-leaf-content";
  if (sourceContent) content.append(...[...sourceContent.childNodes].map(cloneTurnLeafNode));
  face.append(content);
  if (sourceFooter) {
    const footer = sourceFooter.cloneNode(true);
    footer.removeAttribute("id");
    face.append(footer);
  }
  return face;
}

function navigateReaderSpread(direction, { onComplete, instant = false } = {}) {
  const readerPages = getContent()?.querySelector(".reader-pages");
  if (!readerPages) return;

  if (pageTurnInProgress) return;
  const spreads = [...readerPages.querySelectorAll(":scope > .reader-spread")];
  if (!spreads.length) return;
  const targetIndex = Math.max(0, Math.min(spreads.length - 1, state.index + direction));
  if (targetIndex === state.index) { onComplete?.(); return; }

  const currentSpread = spreads[state.index];
  const targetSpread = spreads[targetIndex];
  if (!currentSpread || !targetSpread) return;
  const turnsForward = direction > 0;
  const singlePage = readerPages.dataset.layout === "single";
  const turningPage = currentSpread.querySelector(
    singlePage ? ".reader-page:not(.reader-page--blank)" : turnsForward ? ".reader-page--right:not(.reader-page--blank)" : ".reader-page--left:not(.reader-page--blank)",
  );
  const landingPage = targetSpread.querySelector(
    singlePage ? ".reader-page:not(.reader-page--blank)" : turnsForward ? ".reader-page--left:not(.reader-page--blank)" : ".reader-page--right:not(.reader-page--blank)",
  );
  if (!turningPage || !landingPage) return;

  const pagesBounds = readerPages.getBoundingClientRect();
  const pageBounds = turningPage.getBoundingClientRect();
  const leaf = document.createElement("div");
  leaf.className = `reader-turn-leaf reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
  leaf.setAttribute("aria-hidden", "true");
  leaf.style.left = `${pageBounds.left - pagesBounds.left}px`;
  leaf.style.top = `${pageBounds.top - pagesBounds.top}px`;
  leaf.style.width = `${pageBounds.width}px`;
  leaf.style.height = `${pageBounds.height}px`;
  const reduced = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stackSize = reduced ? 0 : Math.min(4, Math.abs(targetIndex - state.index) - 1);
  leaf.style.setProperty("--reader-turn-duration", `${stackSize ? 1750 : pageTurnDuration}ms`);
  leaf.style.animationDuration = `${stackSize ? 1750 : pageTurnDuration}ms`;
  if (stackSize) leaf.classList.add("reader-turn-leaf--jump");
  const front = createTurnLeafFace("reader-turn-leaf-face--front", turningPage);
  const back = createTurnLeafFace("reader-turn-leaf-face--back", landingPage);
  leaf.append(front, back);

  pageTurnInProgress = true;
  currentSpread.classList.remove("is-active");
  currentSpread.classList.add(turnsForward ? "is-turning-forward" : "is-turning-backward");
  targetSpread.classList.add("is-underlay");
  turningPage.classList.add("is-turn-source");
  readerPages.append(leaf);
  const curlRenderer = reduced ? null : createPageCurlRenderer(leaf, turnsForward, { pages: readerPages, turningPage, landingPage, stackSize });
  const startedAt = performance.now();
  const animation = leaf.getAnimations().find(entry => entry.effect?.target === leaf);
  const duration = Number(animation?.effect.getComputedTiming().duration) || pageTurnDuration;
  const stack = [];
  for (let index = 1; index <= stackSize; index++) {
    const sheet = document.createElement("div");
    sheet.className = `reader-turn-leaf reader-turn-leaf--stack reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
    sheet.setAttribute("aria-hidden", "true");
    sheet.style.cssText = leaf.style.cssText;
    sheet.style.setProperty("--stack-order", String(index));
    sheet.style.setProperty("--reader-turn-duration", `${Math.max(1, duration - 160)}ms`);
    sheet.style.animationDuration = `${Math.max(1, duration - 160)}ms`;
    sheet.style.animationDelay = `${index * 30}ms`;
    sheet.style.top = `${pageBounds.top - pagesBounds.top + index * .7}px`;
    for (const side of ["front", "back"]) {
      const face = document.createElement("div");
      face.className = `reader-turn-leaf-face reader-turn-leaf-face--${side}`;
      face.style.animationDelay = sheet.style.animationDelay;
      face.style.background = getComputedStyle(turningPage).background;
      sheet.append(face);
    }
    readerPages.insertBefore(sheet, leaf);
    stack.push(sheet);
  }
  let curlFrame;
  const animateCurl = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    curlRenderer?.render(progress, now - startedAt);
    if (progress < 1) curlFrame = window.requestAnimationFrame(animateCurl);
  };
  curlFrame = window.requestAnimationFrame(animateCurl);

  let settled = false;
  const finishTurn = (commit = true) => {
    if (settled) return;
    settled = true;
    cancelPageTurn = undefined;
    window.clearTimeout(pageTurnTimer);
    window.cancelAnimationFrame(curlFrame);
    curlRenderer?.destroy();
    leaf.remove();
    stack.forEach(sheet => sheet.remove());
    turningPage.classList.remove("is-turn-source");
    if (!commit || !readerPages.contains(targetSpread)) {
      currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
      currentSpread.classList.add("is-active");
      currentSpread.setAttribute("aria-hidden", "false");
      targetSpread.classList.remove("is-underlay");
      pageTurnInProgress = false;
      return;
    }

    currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
    currentSpread.setAttribute("aria-hidden", "true");
    targetSpread.classList.remove("is-underlay");
    targetSpread.classList.add("is-active");
    targetSpread.setAttribute("aria-hidden", "false");
    state.index = targetIndex;
    pageTurnInProgress = false;
    onChange();
    onComplete?.();
  };

  cancelPageTurn = () => finishTurn(false);

  if (reduced) {
    finishTurn();
    return;
  }

  leaf.addEventListener("animationend", (event) => {
    if (event.target === leaf) finishTurn();
  });
  pageTurnTimer = window.setTimeout(() => finishTurn(), duration + 260);
}


return { turn: navigateReaderSpread, jump(index, options) {
  cancelPageTurn?.();
  navigateReaderSpread(index - state.index, options);
}, cancel: () => cancelPageTurn?.(), get busy() { return pageTurnInProgress; } };
}
