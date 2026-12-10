// External links use a static CSS contour so reading never allocates a GPU
// context or depends on a shader/CDN just to expose a destination.
function decorateExternalLinks() {
  document.querySelectorAll("a[href]").forEach((anchor) => {
    if (!(anchor instanceof HTMLAnchorElement) || anchor.closest("pre, code, .mermaid-diagram")) return;
    try {
      const url = new URL(anchor.href, location.href);
      if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return;
      anchor.classList.add("external-link");
      anchor.relList.add("noopener", "noreferrer");
    } catch {
      // An invalid destination keeps the browser's native link behavior.
    }
  });
}

decorateExternalLinks();
document.addEventListener("site:navigation", decorateExternalLinks);
