export function readerFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement;
}

export function updateFullscreenControl(article) {
  const button = article?.querySelector("[data-reader-fullscreen]");
  const active = Boolean(article && readerFullscreenElement() === article);
  document.documentElement.classList.toggle("is-reader-fullscreen", active);
  document.body.classList.toggle("is-reader-fullscreen", active);
  if (!button) return;
  button.setAttribute("aria-pressed", String(active));
  button.textContent = active ? "Quitter le plein écran" : "Plein écran";
  button.setAttribute("aria-label", active ? "Quitter le plein écran" : "Ouvrir le livre en plein écran");
}

export async function toggleReaderFullscreen(article, expandReader) {
  try {
    if (readerFullscreenElement() === article) {
      const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFullscreen) await exitFullscreen.call(document);
      return;
    }
    if (!article.classList.contains("is-reader-expanded")) expandReader(article);
    const requestFullscreen = article.requestFullscreen || article.webkitRequestFullscreen;
    if (requestFullscreen) await requestFullscreen.call(article);
  } catch {
    // Fullscreen is optional: the expanded reader remains fully usable.
  }
}

