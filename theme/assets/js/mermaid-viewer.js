const diagramSelector = ".mermaid-diagram";
const minZoom = 0.1;
const maxZoom = 5;
let dialog;
let canvas;
let zoomLevel;
let zoom = 1;
let panX = 0;
let panY = 0;
let activePointer;
let lastPointer;
let closeTimer;
let fitFrame;
let lastTrigger;
let cloneNumber = 0;

function activeSvg() {
  return canvas?.querySelector("svg");
}

function applyTransform() {
  const svg = activeSvg();
  if (!svg) return;

  svg.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  if (zoomLevel) zoomLevel.value = `${Math.round(zoom * 100)}%`;
}

function setZoom(nextZoom, anchorX = canvas.clientWidth / 2, anchorY = canvas.clientHeight / 2) {
  const boundedZoom = Math.min(maxZoom, Math.max(minZoom, nextZoom));
  const factor = boundedZoom / zoom;
  panX = anchorX - (anchorX - panX) * factor;
  panY = anchorY - (anchorY - panY) * factor;
  zoom = boundedZoom;
  applyTransform();
}

function fitView() {
  const svg = activeSvg();
  if (!svg || !dialog?.open) return;

  svg.style.transform = "none";
  const bounds = svg.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return;
  const availableWidth = Math.max(1, canvas.clientWidth - 64);
  const availableHeight = Math.max(1, canvas.clientHeight - 64);
  zoom = Math.max(minZoom, Math.min(1, availableWidth / bounds.width, availableHeight / bounds.height));
  panX = (canvas.clientWidth - bounds.width * zoom) / 2;
  panY = (canvas.clientHeight - bounds.height * zoom) / 2;
  applyTransform();
}

function cloneDiagramSvg(original) {
  const svg = original.cloneNode(true);
  const prefix = `mermaid-viewer-${++cloneNumber}-`;
  const ids = new Map();
  const elements = [svg, ...svg.querySelectorAll("*")];
  elements.forEach((element) => {
    if (element.id) ids.set(element.id, prefix + element.id);
  });
  // SVG paint servers, markers, accessibility references and Mermaid's scoped
  // CSS must all follow the cloned IDs, without colliding with the article.
  const alternatives = [...ids.keys()]
    .sort((left, right) => right.length - left.length)
    .map(id => id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const references = alternatives.length ? new RegExp(`#(${alternatives.join("|")})(?![\\w-])`, "g") : undefined;
  const rewrite = value => references ? value.replace(references, (_, id) => `#${ids.get(id)}`) : value;
  elements.forEach((element) => {
    for (const attribute of [...element.attributes]) {
      if (attribute.name === "id") attribute.value = ids.get(attribute.value);
      else if (["aria-labelledby", "aria-describedby"].includes(attribute.name)) {
        attribute.value = attribute.value.split(/\s+/).map(id => ids.get(id) || id).join(" ");
      } else {
        attribute.value = rewrite(attribute.value);
      }
    }
    if (element.localName === "style") element.textContent = rewrite(element.textContent);
  });
  return svg;
}

function resetDialog(restoreFocus = true) {
  window.clearTimeout(closeTimer);
  window.cancelAnimationFrame(fitFrame);
  if (activePointer !== undefined && canvas?.hasPointerCapture(activePointer)) canvas.releasePointerCapture(activePointer);
  activePointer = undefined;
  lastPointer = undefined;
  canvas?.classList.remove("is-panning");
  canvas?.replaceChildren();
  dialog?.classList.remove("is-closing");
  document.body.classList.remove("is-mermaid-open");
  const trigger = lastTrigger;
  lastTrigger = undefined;
  if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
}

function closeDialog({ immediate = false, restoreFocus = true } = {}) {
  if (!dialog?.open) return;
  const finish = () => {
    dialog.close();
    resetDialog(restoreFocus);
  };
  if (immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finish();
    return;
  }
  if (dialog.classList.contains("is-closing")) return;
  dialog.classList.add("is-closing");
  closeTimer = window.setTimeout(finish, 180);
}

function createDialog() {
  dialog = document.createElement("dialog");
  dialog.className = "mermaid-lightbox";
  dialog.setAttribute("aria-labelledby", "mermaid-lightbox-title");
  dialog.innerHTML = `
    <header class="mermaid-lightbox-header">
      <div class="mermaid-lightbox-heading">
        <p class="mermaid-lightbox-title" id="mermaid-lightbox-title">Explorer le schéma</p>
        <p class="mermaid-lightbox-subtitle">Glissez pour parcourir · molette pour zoomer</p>
      </div>
      <div class="mermaid-lightbox-controls" role="group" aria-label="Commandes du schéma">
        <button type="button" data-mermaid-zoom-out aria-label="Dézoomer" title="Dézoomer (−)">−</button>
        <output class="mermaid-lightbox-zoom-level" aria-live="polite" aria-label="Niveau de zoom">100%</output>
        <button type="button" data-mermaid-zoom-in aria-label="Zoomer" title="Zoomer (+)">+</button>
        <button type="button" data-mermaid-fit aria-label="Ajuster le schéma à l’écran" title="Ajuster (0)">Ajuster</button>
        <button type="button" data-mermaid-close aria-label="Fermer le schéma" title="Fermer (Échap)">Fermer</button>
      </div>
    </header>
    <div class="mermaid-lightbox-canvas" role="region" aria-label="Schéma agrandi. Glissez pour vous déplacer, utilisez la molette ou les touches plus et moins pour zoomer."></div>
  `;
  document.body.append(dialog);
  canvas = dialog.querySelector(".mermaid-lightbox-canvas");
  zoomLevel = dialog.querySelector(".mermaid-lightbox-zoom-level");

  dialog.querySelector("[data-mermaid-close]").addEventListener("click", closeDialog);
  dialog.querySelector("[data-mermaid-fit]").addEventListener("click", fitView);
  dialog.querySelector("[data-mermaid-zoom-in]").addEventListener("click", () => setZoom(zoom * 1.2));
  dialog.querySelector("[data-mermaid-zoom-out]").addEventListener("click", () => setZoom(zoom / 1.2));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) resetDialog();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      setZoom(zoom * 1.2);
    } else if (event.key === "-") {
      event.preventDefault();
      setZoom(zoom / 1.2);
    } else if (event.key === "0") {
      event.preventDefault();
      fitView();
    }
  });

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const bounds = canvas.getBoundingClientRect();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(zoom * factor, event.clientX - bounds.left, event.clientY - bounds.top);
  }, { passive: false });

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    activePointer = event.pointerId;
    lastPointer = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(activePointer);
    canvas.classList.add("is-panning");
  });

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== activePointer || !lastPointer) return;
    panX += event.clientX - lastPointer.x;
    panY += event.clientY - lastPointer.y;
    lastPointer = { x: event.clientX, y: event.clientY };
    applyTransform();
  });

  const stopPanning = (event) => {
    if (event.pointerId !== activePointer) return;
    activePointer = undefined;
    lastPointer = undefined;
    canvas.classList.remove("is-panning");
  };
  canvas.addEventListener("pointerup", stopPanning);
  canvas.addEventListener("pointercancel", stopPanning);
  canvas.addEventListener("lostpointercapture", stopPanning);
}

function openDiagram(figure) {
  const original = figure.querySelector("svg");
  if (!original) return;

  if (!dialog) createDialog();
  window.clearTimeout(closeTimer);
  dialog.classList.remove("is-closing");
  window.cancelAnimationFrame(fitFrame);
  lastTrigger = figure;
  const svg = cloneDiagramSvg(original);
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox?.width > 0 && viewBox?.height > 0) {
    svg.style.width = `${viewBox.width}px`;
    svg.style.height = `${viewBox.height}px`;
  }
  canvas.replaceChildren(svg);
  document.body.classList.add("is-mermaid-open");
  if (!dialog.open) dialog.showModal();
  fitFrame = requestAnimationFrame(fitView);
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || event.defaultPrevented) return;
  if (event.target.closest("a, button, input, textarea, select, summary")) return;
  if (window.getSelection()?.isCollapsed === false) return;
  const figure = event.target.closest(diagramSelector);
  if (figure?.dataset.renderState === "ready") openDiagram(figure);
});

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  if (!(event.target instanceof Element) || !event.target.matches(diagramSelector)) return;
  if (event.target.dataset.renderState !== "ready") return;
  event.preventDefault();
  openDiagram(event.target);
});

document.addEventListener("site:navigation", () => {
  closeDialog({ immediate: true, restoreFocus: false });
  if (!dialog?.open) resetDialog(false);
});
window.addEventListener("resize", () => {
  if (!dialog?.open) return;
  window.cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitView);
});
