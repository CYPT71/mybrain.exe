(() => {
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
  if (!svg) return;

  svg.style.transform = "none";
  const bounds = svg.getBoundingClientRect();
  const availableWidth = Math.max(1, canvas.clientWidth - 64);
  const availableHeight = Math.max(1, canvas.clientHeight - 64);
  zoom = Math.max(minZoom, Math.min(1, availableWidth / bounds.width, availableHeight / bounds.height));
  panX = (canvas.clientWidth - bounds.width * zoom) / 2;
  panY = (canvas.clientHeight - bounds.height * zoom) / 2;
  applyTransform();
}

function closeDialog() {
  if (!dialog?.open || dialog.classList.contains("is-closing")) return;
  dialog.classList.add("is-closing");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    dialog.close();
    return;
  }
  closeTimer = window.setTimeout(() => dialog.close(), 260);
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
    window.clearTimeout(closeTimer);
    cancelAnimationFrame(fitFrame);
    canvas.replaceChildren();
    if (lastTrigger?.isConnected) lastTrigger.focus({ preventScroll: true });
    lastTrigger = undefined;
    dialog.classList.remove("is-closing");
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
  lastTrigger = figure;
  cancelAnimationFrame(fitFrame);
  window.clearTimeout(closeTimer);
  dialog.classList.remove("is-closing");
  const svg = original.cloneNode(true);
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox?.width > 0 && viewBox?.height > 0) {
    svg.style.width = `${viewBox.width}px`;
    svg.style.height = `${viewBox.height}px`;
  }
  canvas.replaceChildren(svg);
  dialog.showModal();
  fitFrame = requestAnimationFrame(fitView);
}

document.addEventListener("click", (event) => {
  const figure = event.target.closest(diagramSelector);
  if (figure) openDiagram(figure);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const figure = event.target.closest(diagramSelector);
  if (!figure) return;

  event.preventDefault();
  openDiagram(figure);
});

document.addEventListener("site:before-navigation", () => {
  window.clearTimeout(closeTimer);
  cancelAnimationFrame(fitFrame);
  lastTrigger = undefined;
  if (dialog?.open) dialog.close();
  canvas?.replaceChildren();
  dialog?.classList.remove("is-closing");
});
})();
