export function commitPageNavigation(nextDocument,target,{pop,replace,librarySwap,filterFocus,filterScroll}) {
      const currentNavigation = document.querySelector("#main-navigation");
      const nextNavigation = nextDocument.querySelector("#main-navigation");
      if (currentNavigation && nextNavigation) currentNavigation.replaceWith(nextNavigation);
      document.title = nextDocument.title;
      if (!pop) history[replace ? "replaceState" : "pushState"]({}, "", target);
      if (!librarySwap) window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      const main = document.querySelector("main#main-content");
      main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
      document.dispatchEvent(new CustomEvent("site:navigation"));
      if (filterFocus) {
        const filters = document.querySelector('.article-list-filters');
        if (filters) filters.scrollLeft = filterScroll;
      }
      if (filterFocus) [...document.querySelectorAll('.article-filter-chip')].find(link => link.getAttribute('href') === filterFocus)?.focus({ preventScroll: true });
return location.href;
}
