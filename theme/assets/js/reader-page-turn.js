import { createPageCurlRenderer } from "./reader-page-curl-webgl.js";

const pageTurnDuration = 760;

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

function turnPages(readerPages, direction, readerSpreadIndex) {
  const spreads = [...readerPages.querySelectorAll(":scope > .reader-spread")];
  const targetIndex = Math.max(0, Math.min(spreads.length - 1, readerSpreadIndex + direction));
  const currentSpread = spreads[readerSpreadIndex];
  const targetSpread = spreads[targetIndex];
  if (!spreads.length || targetIndex === readerSpreadIndex || !currentSpread || !targetSpread) return null;
  const turnsForward = direction > 0;
  const turningPage = currentSpread.querySelector(turnsForward ? ".reader-page--right:not(.reader-page--blank)" : ".reader-page--left:not(.reader-page--blank)");
  const landingPage = targetSpread.querySelector(turnsForward ? ".reader-page--left:not(.reader-page--blank)" : ".reader-page--right:not(.reader-page--blank)");
  return turningPage && landingPage ? { currentSpread, targetSpread, targetIndex, turnsForward, turningPage, landingPage } : null;
}

function createTurnLeaf(readerPages, turningPage, landingPage, turnsForward) {
  const pagesBounds = readerPages.getBoundingClientRect();
  const pageBounds = turningPage.getBoundingClientRect();
  const leaf = document.createElement("div");
  leaf.className = `reader-turn-leaf reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
  leaf.setAttribute("aria-hidden", "true");
  leaf.style.left = `${pageBounds.left - pagesBounds.left}px`;
  leaf.style.top = `${pageBounds.top - pagesBounds.top}px`;
  leaf.style.width = `${pageBounds.width}px`;
  leaf.style.height = `${pageBounds.height}px`;
  leaf.style.setProperty("--reader-turn-duration", `${pageTurnDuration}ms`);
  // A physical leaf keeps the departing page on its recto and the landing page
  // on its verso.  The CSS swaps their visibility at the hinge, never mirrors text.
  leaf.append(createTurnLeafFace("reader-turn-leaf-face--front", turningPage), createTurnLeafFace("reader-turn-leaf-face--back", landingPage));
  return leaf;
}

export function startReaderPageTurn(readerPages, direction, index, { reducedMotion, onCommit, onFinish }) {
  const turn = turnPages(readerPages, direction, index);
  if (!turn) return;
  const { currentSpread, targetSpread, targetIndex, turnsForward, turningPage, landingPage } = turn;

  // Reduced motion is a real alternate interaction, not merely CSS that hides
  // an already-created WebGL curl. Keep reading state identical without work.
  if (reducedMotion) {
    currentSpread.classList.remove("is-active");
    currentSpread.setAttribute("aria-hidden", "true");
    targetSpread.classList.add("is-active");
    targetSpread.setAttribute("aria-hidden", "false");
    onCommit(targetIndex);
    return;
  }
  const leaf = createTurnLeaf(readerPages, turningPage, landingPage, turnsForward);

  currentSpread.classList.remove("is-active");
  currentSpread.classList.add(turnsForward ? "is-turning-forward" : "is-turning-backward");
  targetSpread.classList.add("is-underlay");
  turningPage.classList.add("is-turn-source");
  readerPages.append(leaf);
  const curlRenderer = createPageCurlRenderer(leaf, turnsForward);
  const startedAt = performance.now();
  let curlFrame;
  let completionTimer;
  let finished = false;
  const animateCurl = (now) => {
    const progress = Math.min(1, (now - startedAt) / pageTurnDuration);
    const eased = progress < .5 ? 2 * progress * progress : 1 - ((-2 * progress + 2) ** 2) / 2;
    curlRenderer?.render(eased, now - startedAt);
    if (progress < 1) curlFrame = window.requestAnimationFrame(animateCurl);
  };
  if (curlRenderer) curlFrame = window.requestAnimationFrame(animateCurl);

  const finishTurn = (commit = true) => {
    if (finished) return;
    finished = true;
    window.clearTimeout(completionTimer);
    window.cancelAnimationFrame(curlFrame);
    curlRenderer?.destroy();
    leaf.remove();
    turningPage.classList.remove("is-turn-source");
    currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
    targetSpread.classList.remove("is-underlay");
    if (!commit || !readerPages.contains(targetSpread)) {
      currentSpread.classList.add("is-active");
      currentSpread.setAttribute("aria-hidden", "false");
      onFinish();
      return;
    }

    currentSpread.setAttribute("aria-hidden", "true");
    targetSpread.classList.add("is-active");
    targetSpread.setAttribute("aria-hidden", "false");
    onCommit(targetIndex);
    onFinish();
  };
  const cancelTurn = () => finishTurn(false);

  leaf.addEventListener("animationend", (event) => {
    if (event.target === leaf) finishTurn();
  }, { once: true });
  completionTimer = window.setTimeout(finishTurn, pageTurnDuration + 260);
  return { cancel: cancelTurn };
}

