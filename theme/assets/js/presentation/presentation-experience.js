function getFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement;
}

function updateFullscreenButton(book) {
  const button = book.querySelector("[data-presentation-fullscreen]");
  if (!button) return;
  const active = getFullscreenElement() === book;
  button.setAttribute("aria-pressed", String(active));
  button.setAttribute("aria-label", active ? "Quitter le plein écran" : "Afficher la présentation en plein écran");
  button.querySelector("span:last-child").textContent = active ? "Quitter le plein écran" : "Plein écran";
}

async function togglePresentationFullscreen(book) {
  try {
    if (getFullscreenElement() === book) {
      const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
      await exitFullscreen?.call(document);
      return;
    }

    const requestFullscreen = book.requestFullscreen || book.webkitRequestFullscreen;
    await requestFullscreen?.call(book);
  } catch {
    // Fullscreen is optional; the presentation remains usable in its book frame.
  }
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("[data-presentation-fullscreen]");
  const book = button?.closest("[data-presentation-book]");
  if (!book) return;
  togglePresentationFullscreen(book);
});

function syncPresentationFullscreenControls() {
  document.querySelectorAll("[data-presentation-book]").forEach(updateFullscreenButton);
}

document.addEventListener("fullscreenchange", syncPresentationFullscreenControls);
document.addEventListener("webkitfullscreenchange", syncPresentationFullscreenControls);
document.addEventListener("site:navigation", syncPresentationFullscreenControls);
syncPresentationFullscreenControls();
