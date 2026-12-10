function decorateExternalLinks() {
  document.querySelectorAll("a[href]").forEach((anchor) => {
    if (anchor.closest("pre, code, .mermaid, .site-header, .site-footer")) return;
    try {
      const url = new URL(anchor.href, location.href);
      if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return;
      anchor.classList.add("external-link");
      if (anchor.target === "_blank") anchor.relList.add("noopener", "noreferrer");
    } catch {
      // Ignore malformed editorial links.
    }
  });
}

decorateExternalLinks();
document.addEventListener("site:navigation", decorateExternalLinks);
