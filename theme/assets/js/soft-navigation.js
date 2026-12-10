(() => {
  let navigating = false;
  async function navigate(url, { replace = false, pop = false } = {}) {
    const target = new URL(url, location.href);
    if (target.origin !== location.origin || target.hash) return location.assign(target);
    if ((target.href === location.href && !pop) || navigating) return;
    document.dispatchEvent(new CustomEvent("site:before-navigation"));
    navigating = true;
    document.documentElement.classList.add("is-navigating");
    try {
      const response = await fetch(target.href, { headers: { "X-Requested-With": "soft-navigation" } });
      if (!response.ok) throw new Error(`Unable to load ${target.href}`);
      const nextDocument = new DOMParser().parseFromString(await response.text(), "text/html");
      const nextMain = nextDocument.querySelector("main#main-content");
      if (!nextMain) throw new Error("No page content found");
      const swap = () => document.querySelector("main#main-content").replaceWith(nextMain);
      if (document.startViewTransition) {
        const transition = document.startViewTransition(swap);
        await transition.updateCallbackDone;
      } else {
        swap();
      }
      const currentNavigation = document.querySelector("#main-navigation");
      const nextNavigation = nextDocument.querySelector("#main-navigation");
      if (currentNavigation && nextNavigation) currentNavigation.replaceWith(nextNavigation);
      document.title = nextDocument.title;
      if (!pop) history[replace ? "replaceState" : "pushState"]({}, "", target);
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      document.dispatchEvent(new CustomEvent("site:navigation"));
      const main = document.querySelector("main#main-content");
      main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    } catch {
      location.assign(target);
    } finally {
      navigating = false;
      document.documentElement.classList.remove("is-navigating");
    }
  }
  window.siteNavigate = navigate;
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || link.closest(".post-card, [data-reader-close]") || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target || link.hasAttribute("download")) return;
    const target = new URL(link.href, location.href);
    if (!/^https?:$/.test(target.protocol) || target.origin !== location.origin || target.hash) return;
    event.preventDefault(); navigate(target);
  });
  addEventListener("popstate", () => navigate(location.href, { pop: true }));
})();
