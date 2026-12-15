import { animationTiming } from "@/shared/animation-timing.js";
import { animateReaderBook } from "@/reader/reader-book-motion.js";
import { createUiTransition } from "@/navigation/ui-transition.js";
import { exitReaderFullscreen } from "@/reader/reader-fullscreen.js";

export function createReaderWindow({ turns, schedulePagination }) {
  let expansionTransition;
  let readerExpansionScrollY = 0;
  let readerExpansionBounds;

  function updateReaderExpandControl(article) {
    const expanded = article.classList.contains("is-reader-expanded");
    article.querySelectorAll("[data-reader-expand]").forEach((button) => {
      if (!button.classList.contains("reader-close-book")) {
        button.textContent = expanded ? "Fermer" : "Ouvrir le lecteur";
      }
      button.setAttribute("aria-label", expanded ? "Fermer le livre et revenir à l'article" : "Ouvrir le lecteur");
      button.setAttribute("aria-expanded", String(expanded));
    });
  }

  function updateFullscreenControl(article) {
    const button = article?.querySelector("[data-reader-fullscreen]");
    const active = (document.fullscreenElement || document.webkitFullscreenElement) === article;
    document.documentElement.classList.toggle("is-reader-fullscreen", active);
    document.body.classList.toggle("is-reader-fullscreen", active);
    if (!button) return;
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "Quitter le plein écran" : "Plein écran";
    button.setAttribute("aria-label", active ? "Quitter le plein écran" : "Ouvrir le livre en plein écran");
  }

  async function toggleReaderFullscreen(article) {
    try {
      if ((document.fullscreenElement || document.webkitFullscreenElement) === article) {
        const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
        if (exitFullscreen) await exitFullscreen.call(document);
        return;
      }
      if (!article.classList.contains("is-reader-expanded")) toggleExpandedReader(article);
      const requestFullscreen = article.requestFullscreen || article.webkitRequestFullscreen;
      if (requestFullscreen) await requestFullscreen.call(article);
    } catch {
      // Fullscreen is optional: the expanded reader remains fully usable.
    }
  }

  function closeExpandedReader(article) {
    turns.cancel();
    expansionTransition?.cancel();
    const transition = expansionTransition = createUiTransition(article);
    if ((document.fullscreenElement || document.webkitFullscreenElement) === article) {
      void exitReaderFullscreen(transition.signal);
    }
    article.classList.remove("is-reader-opening");
    article.classList.add("is-reader-closing");

    const finishClosing = () => {
      article.classList.remove("is-reader-expanded", "is-reader-closing");
      document.body.classList.remove("is-reader-expanded");
      updateReaderExpandControl(article);
      schedulePagination();
      transition.after(240, () => {
        window.scrollTo({ top: readerExpansionScrollY, behavior: "instant" });
        readerExpansionBounds = undefined;
      });
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClosing();
    } else {
      animateReaderBook(article, { opening: false, signal: transition.signal, duration: animationTiming.close })
        .then(() => { if (!transition.signal.aborted) finishClosing(); });
    }
  }

  function toggleExpandedReader(article) {
    expansionTransition?.cancel();
    if (article.classList.contains("is-reader-expanded")) {
      closeExpandedReader(article);
      return;
    }

    const transition = expansionTransition = createUiTransition(article);
    readerExpansionScrollY = window.scrollY;
    readerExpansionBounds = article.getBoundingClientRect();
    article.classList.add("is-reader-expanded", "is-reader-opening");
    const expandedBounds = article.getBoundingClientRect();
    const scaleX = readerExpansionBounds.width / Math.max(expandedBounds.width, 1);
    const scaleY = readerExpansionBounds.height / Math.max(expandedBounds.height, 1);
    article.style.setProperty("--reader-origin-x", `${readerExpansionBounds.left - expandedBounds.left}px`);
    article.style.setProperty("--reader-origin-y", `${readerExpansionBounds.top - expandedBounds.top}px`);
    article.style.setProperty("--reader-origin-scale-x", String(Math.max(.06, scaleX)));
    article.style.setProperty("--reader-origin-scale-y", String(Math.max(.06, scaleY)));
    document.body.classList.add("is-reader-expanded");
    updateReaderExpandControl(article);
    animateReaderBook(article, { opening: true, signal: transition.signal, duration: animationTiming.expand })
      .then(() => {
        if (transition.signal.aborted) return;
        article.classList.remove("is-reader-opening");
        schedulePagination();
      });
  }

  return {
    updateReaderExpandControl,
    updateFullscreenControl,
    toggleReaderFullscreen,
    closeExpandedReader,
    toggleExpandedReader,
    cancel() { expansionTransition?.cancel(); },
  };
}
