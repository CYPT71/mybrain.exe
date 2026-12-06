const diagramSelector = ".mermaid-diagram";
let dialog;
let canvas;
let zoom = 1;
let panX = 0;
let panY = 0;
let activePointer;
let lastPointer;

function applyTransform() {
  const svg = canvas?.querySelector("svg");
  if (!svg) return;

  svg.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
}

function resetView() {
  const svg = canvas?.querySelector("svg");
  if (!svg) return;

  svg.style.transform = "none";
  const bounds = svg.getBoundingClientRect();
  const availableWidth = Math.max(1, canvas.clientWidth - 48);
  const availableHeight = Math.max(1, canvas.clientHeight - 48);
  zoom = Math.min(1, availableWidth / bounds.width, availableHeight / bounds.height);
  panX = Math.max(24, (canvas.clientWidth - bounds.width * zoom) / 2);
  panY = Math.max(24, (canvas.clientHeight - bounds.height * zoom) / 2);
  applyTransform();
}

function closeDialog() {
  if (!dialog?.open || dialog.classList.contains("is-crumpling")) return;
  dialog.classList.add("is-crumpling");
  window.setTimeout(() => dialog.close(), 420);
}

function createDialog() {
  dialog = document.createElement("dialog");
  dialog.className = "mermaid-lightbox";
  dialog.setAttribute("aria-labelledby", "mermaid-lightbox-title");
  dialog.innerHTML = `
    <header class="mermaid-lightbox-header">
      <p class="mermaid-lightbox-title" id="mermaid-lightbox-title">Explorer le schéma</p>
      <div class="mermaid-lightbox-controls">
        <button type="button" data-mermaid-reset>Réinitialiser</button>
        <button type="button" data-mermaid-close aria-label="Fermer le schéma">Fermer</button>
      </div>
    </header>
    <div class="mermaid-lightbox-canvas" aria-label="Schéma agrandi. Utilisez la molette pour zoomer et glissez pour vous déplacer."></div>
  `;
  document.body.append(dialog);
  canvas = dialog.querySelector(".mermaid-lightbox-canvas");

  dialog.querySelector("[data-mermaid-close]").addEventListener("click", closeDialog);
  dialog.querySelector("[data-mermaid-reset]").addEventListener("click", resetView);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog();
  });
  dialog.addEventListener("close", () => dialog.classList.remove("is-crumpling"));

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const nextZoom = Math.min(4, Math.max(0.25, zoom * (event.deltaY < 0 ? 1.15 : 0.87)));
    const bounds = canvas.getBoundingClientRect();
    const pointerX = event.clientX - bounds.left;
    const pointerY = event.clientY - bounds.top;
    const factor = nextZoom / zoom;
    panX = pointerX - (pointerX - panX) * factor;
    panY = pointerY - (pointerY - panY) * factor;
    zoom = nextZoom;
    applyTransform();
  }, { passive: false });

  canvas.addEventListener("pointerdown", (event) => {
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
}

function openDiagram(figure) {
  const original = figure.querySelector("svg");
  if (!original) return;

  if (!dialog) createDialog();
  canvas.replaceChildren(original.cloneNode(true));
  dialog.classList.remove("is-crumpling");
  dialog.showModal();
  requestAnimationFrame(resetView);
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
