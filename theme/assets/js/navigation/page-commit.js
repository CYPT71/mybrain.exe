export function commitPageNavigation(nextDocument, target, { pop, replace, librarySwap, filterFocus }) {
  const currentNavigation = document.querySelector("#main-navigation");
  const nextNavigation = nextDocument.querySelector("#main-navigation");
  if (currentNavigation && nextNavigation) currentNavigation.replaceWith(nextNavigation);

  document.title = nextDocument.title;
  if (!pop) history[replace ? "replaceState" : "pushState"]({}, "", target);
  if (!librarySwap) {
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const main = document.querySelector("main#main-content");
  main.setAttribute("tabindex", "-1");
  main.focus({ preventScroll: true });
  document.dispatchEvent(new CustomEvent("site:navigation"));

  // The theme menu comes back closed: keep the keyboard on its toggle, which now names the theme.
  if (filterFocus) document.querySelector(".article-filter-toggle")?.focus({ preventScroll: true });

  return location.href;
}
