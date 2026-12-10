const imageTriggerSelector = "[data-image-zoom]";
let dialog;
let viewerImage;
let viewerTitle;
let viewerSource;
let opener;

function closeViewer() {
  if (!dialog?.open) return;
  dialog.close();
}

function createViewer() {
  dialog = document.createElement("dialog");
  dialog.className = "image-viewer";
  dialog.setAttribute("aria-labelledby", "image-viewer-title");

  const header = document.createElement("header");
  header.className = "image-viewer-header";
  viewerTitle = document.createElement("p");
  viewerTitle.id = "image-viewer-title";
  viewerTitle.className = "image-viewer-title";
  viewerSource = document.createElement("a");
  viewerSource.className = "image-viewer-source";
  viewerSource.target = "_blank";
  viewerSource.rel = "noopener noreferrer";
  viewerSource.textContent = "Ouvrir l’original";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "image-viewer-close";
  close.textContent = "Fermer";
  close.setAttribute("aria-label", "Fermer l’illustration");
  close.addEventListener("click", closeViewer);
  header.append(viewerTitle, viewerSource, close);

  const stage = document.createElement("div");
  stage.className = "image-viewer-stage";
  dialog.append(header, stage);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeViewer();
  });
  dialog.addEventListener("close", () => {
    viewerImage?.remove();
    viewerImage = undefined;
    opener?.focus();
    opener = undefined;
  });
  document.body.append(dialog);
  return stage;
}

function openViewer(trigger) {
  const sourceImage = trigger.querySelector("img");
  if (!sourceImage) return;
  const stage = dialog?.querySelector(".image-viewer-stage") || createViewer();
  opener = trigger;
  viewerTitle.textContent = trigger.dataset.imageCaption || sourceImage.alt || "Illustration";
  viewerSource.href = trigger.dataset.imageSource || sourceImage.currentSrc || sourceImage.src;
  viewerImage = sourceImage.cloneNode(true);
  viewerImage.removeAttribute("id");
  viewerImage.removeAttribute("width");
  viewerImage.removeAttribute("height");
  stage.replaceChildren(viewerImage);
  if (!dialog.open) dialog.showModal();
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest(imageTriggerSelector);
  if (!trigger) return;
  event.preventDefault();
  openViewer(trigger);
});

document.addEventListener("site:navigation", closeViewer);
