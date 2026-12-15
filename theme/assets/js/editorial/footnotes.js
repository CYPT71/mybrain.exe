(() => {
"use strict";
const svgNS = "http://www.w3.org/2000/svg";
let activeGroups = [];

function initializeMarginFootnotes() {
  const groups = [];
  for (const container of document.querySelectorAll(".article-content, .article-body, .page-content")) {
    const footnotes = container.querySelector(".footnotes");
    if (!footnotes) continue;

    const notePairs = [];
    for (const reference of container.querySelectorAll(".footnote-ref a[href^=\"#fn\"]")) {
      const note = document.getElementById(reference.getAttribute("href").slice(1));
      if (!note || !footnotes.contains(note)) continue;
      reference.setAttribute("aria-expanded", "false");

      let pair = notePairs.find((p) => p.note === note);
      if (!pair) { pair = { note, references: [], hideTimer: null }; notePairs.push(pair); }
      pair.references.push(reference);
      bindReferenceEvents(reference, pair);
    }

    for (const pair of notePairs) bindNoteEvents(pair);

    if (notePairs.length) {
      container.classList.add("has-margin-footnotes");
      const connectors = createConnectors(container, notePairs);
      groups.push({ container, notePairs, connectors, originalPaddingBottom: getComputedStyle(container).paddingBottom });
    }
  }
  activeGroups = groups;
  positionMarginFootnotes(activeGroups);
}

function createConnectors(container, notePairs) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "footnote-connectors");
  svg.setAttribute("aria-hidden", "true");
  for (const pair of notePairs) {
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("class", "footnote-connector");
    path.setAttribute("pathLength", "1");
    svg.appendChild(path);
    pair.connector = path;
    pair.container = container;
  }
  container.insertBefore(svg, container.firstChild);
  return svg;
}

function bindReferenceEvents(reference, pair) {
  reference.addEventListener("mouseenter", () => showNote(pair, reference));
  reference.addEventListener("mouseleave", () => scheduleNoteHide(pair));
  reference.addEventListener("focus", () => showNote(pair, reference));
  reference.addEventListener("blur", () => scheduleNoteHide(pair));
}

function bindNoteEvents(pair) {
  pair.note.addEventListener("mouseenter", () => showNote(pair));
  pair.note.addEventListener("mouseleave", () => scheduleNoteHide(pair));
  pair.note.addEventListener("focusin", () => showNote(pair));
  pair.note.addEventListener("focusout", () => scheduleNoteHide(pair));
}

function showNote(pair, reference) {
  clearTimeout(pair.hideTimer);
  if (reference) pair.activeReference = reference;
  if (!pair.activeReference) pair.activeReference = pair.references[0];
  updateReferenceState(pair, true);
  pair.note.classList.add("is-active");
  pair.connector.classList.add("is-active");
  updatePairConnector(pair);
}

function updateReferenceState(pair, expanded) {
  for (const ref of pair.references) {
    ref.setAttribute("aria-expanded", expanded && ref === pair.activeReference ? "true" : "false");
  }
}

// Delay hiding briefly so the pointer can move from the reference into the margin note.
function scheduleNoteHide(pair) {
  clearTimeout(pair.hideTimer);
  pair.hideTimer = setTimeout(() => {
    const stillActive = pair.note.matches(":hover") || pair.note.contains(document.activeElement)
      || pair.references.some((r) => r.matches(":hover") || r === document.activeElement);
    if (!stillActive) {
      pair.note.classList.remove("is-active");
      pair.connector.classList.remove("is-active");
      updateReferenceState(pair, false);
      pair.activeReference = null;
    }
  }, 180);
}

// Keep the notes in reference order and push each one below the preceding note.
function positionMarginFootnotes(groups) {
  const isDesktop = matchMedia("(min-width: 1280px)").matches;
  for (const group of groups) {
    const containerRect = group.container.getBoundingClientRect();
    let nextAvailableTop = 0;
    const currentPadding = parseFloat(getComputedStyle(group.container).paddingBottom) || 0;
    const contentHeight = Math.max(containerRect.height - currentPadding, 0);
    const basePadding = parseFloat(group.originalPaddingBottom) || 0;

    for (const pair of group.notePairs) {
      if (!isDesktop) { pair.note.style.top = ""; continue; }
      const referenceTop = pair.references[0].getBoundingClientRect().top - containerRect.top;
      const noteTop = Math.max(referenceTop, nextAvailableTop);
      pair.note.style.top = `${noteTop}px`;
      nextAvailableTop = noteTop + pair.note.offsetHeight + 12;
    }

    if (isDesktop) {
      const extraPadding = Math.max(0, nextAvailableTop + 12 - contentHeight - basePadding);
      group.container.style.paddingBottom = `${basePadding + extraPadding}px`;
    } else {
      group.container.style.paddingBottom = group.originalPaddingBottom;
    }
    updateConnectors(group, group.container.getBoundingClientRect(), isDesktop);
  }
}

function updateConnectors(group, containerRect, isDesktop) {
  const svg = group.connectors;
  let width = containerRect.width;
  let height = containerRect.height;
  if (isDesktop) {
    for (const { note } of group.notePairs) {
      const r = note.getBoundingClientRect();
      width = Math.max(width, r.right - containerRect.left);
      height = Math.max(height, r.bottom - containerRect.top);
    }
  }
  width = Math.max(width, 1);
  height = Math.max(height, 1);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  if (isDesktop) for (const pair of group.notePairs) updatePairConnector(pair, containerRect);
}

function updatePairConnector(pair, containerRect) {
  if (!pair.connector) return;
  containerRect ??= pair.container.getBoundingClientRect();
  const n = pair.note.getBoundingClientRect();
  const ref = (pair.activeReference || pair.references[0]).getBoundingClientRect();
  const sx = n.left - containerRect.left;
  const sy = n.top + n.height / 2 - containerRect.top;
  const ex = ref.left + ref.width / 2 - containerRect.left;
  const ey = ref.top + ref.height / 2 - containerRect.top;
  const c = Math.max((sx - ex) * 0.35, 24);
  pair.connector.setAttribute("d", `M ${sx} ${sy} C ${sx - c} ${sy}, ${ex + c} ${ey}, ${ex} ${ey}`);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeMarginFootnotes, { once: true });
} else {
  initializeMarginFootnotes();
}
document.addEventListener("site:navigation", initializeMarginFootnotes);
window.addEventListener("load", () => positionMarginFootnotes(activeGroups));
window.addEventListener("resize", () => positionMarginFootnotes(activeGroups));
document.fonts?.ready.then(() => positionMarginFootnotes(activeGroups));
})();
