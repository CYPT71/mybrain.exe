export function createPageSwap(currentMain, nextMain, signal) {
  const currentShelf = currentMain.querySelector(".bookcase");
  const nextShelf = nextMain.querySelector(".bookcase");
  const librarySwap = Boolean(currentShelf && nextShelf);

  const swap = () => {
    if (signal.aborted) return;
    if (librarySwap) {
      // Keep the cabinet, its viewport and the material scene in place.
      // Changing a tag replaces the volumes, never the room around them.
      currentShelf.replaceChildren(...nextShelf.childNodes);
      const intro = currentMain.querySelector(".page-intro");
      const nextIntro = nextMain.querySelector(".page-intro");
      if (intro && nextIntro) intro.replaceWith(nextIntro);
      const archive = currentShelf.closest(".archive-page");
      const nextArchive = nextShelf.closest(".archive-page");
      if (archive && nextArchive) {
        for (const attribute of ["class", "style"]) {
          if (nextArchive.hasAttribute(attribute)) archive.setAttribute(attribute, nextArchive.getAttribute(attribute));
          else archive.removeAttribute(attribute);
        }
      }
    } else {
      currentMain.replaceWith(nextMain);
    }
  };

  return { librarySwap, swap };
}
