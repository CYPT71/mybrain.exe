(() => {
  let pending;
  let committedURL = location.href;
  function navigationError(target, options) {
    document.querySelector('[data-navigation-error]')?.remove();
    const panel = document.createElement('aside');
    panel.dataset.navigationError = '';
    panel.setAttribute('role', 'alert');
    panel.className = 'navigation-error';
    const message = document.createElement('p');
    message.textContent = 'Cette page ne répond pas. Votre lecture est conservée.';
    const retry = document.createElement('button');
    retry.type = 'button'; retry.textContent = 'Réessayer';
    retry.onclick = () => navigate(target.href, { ...options, pop: false });
    const dismiss = document.createElement('button');
    dismiss.type = 'button'; dismiss.textContent = 'Continuer ici';
    dismiss.onclick = () => { panel.remove(); document.querySelector('main#main-content')?.focus(); };
    panel.append(message, retry, dismiss);
    document.body.append(panel);
    retry.focus({ preventScroll: true });
  }
  async function navigate(url, { replace = false, pop = false, viewTransition = true } = {}) {
    const target = new URL(url, location.href);
    if (target.origin !== location.origin || target.hash) return location.assign(target);
    if (target.href === location.href && !pop) {
      pending?.abort();
      pending = undefined;
      document.documentElement.classList.remove("is-navigating");
      return;
    }
    pending?.abort();
    document.querySelector('[data-navigation-error]')?.remove();
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 9000);
    pending = controller;
    const filterScroll = document.querySelector('.article-list-filters')?.scrollLeft || 0;
    const filterFocus = document.activeElement?.closest('.article-filter-chip')?.getAttribute('href');
    document.dispatchEvent(new CustomEvent("site:before-navigation"));
    document.documentElement.classList.add("is-navigating");
    try {
      const response = await fetch(target.href, { signal: controller.signal, headers: { "X-Requested-With": "soft-navigation" } });
      if (!response.ok) throw new Error(`Unable to load ${target.href}`);
      const nextDocument = new DOMParser().parseFromString(await response.text(), "text/html");
      clearTimeout(timeout);
      const nextMain = nextDocument.querySelector("main#main-content");
      if (!nextMain) throw new Error("No page content found");
      if (controller.signal.aborted) return;
      const currentMain = document.querySelector("main#main-content");
      const currentShelf = currentMain.querySelector(".bookcase"), nextShelf = nextMain.querySelector(".bookcase");
      const librarySwap = Boolean(currentShelf && nextShelf);
      const swap = () => {
        if (controller.signal.aborted) return;
        if (librarySwap) {
          // Keep the cabinet, its viewport and the material scene in place.
          // Changing a tag replaces the volumes, never the room around them.
          currentShelf.replaceChildren(...nextShelf.childNodes);
          const intro = currentMain.querySelector(".page-intro"), nextIntro = nextMain.querySelector(".page-intro");
          if (intro && nextIntro) intro.replaceWith(nextIntro);
          const archive = currentShelf.closest(".archive-page"), nextArchive = nextShelf.closest(".archive-page");
          if (archive && nextArchive) for (const attribute of ["class", "style"]) {
            if (nextArchive.hasAttribute(attribute)) archive.setAttribute(attribute, nextArchive.getAttribute(attribute));
            else archive.removeAttribute(attribute);
          }
        } else currentMain.replaceWith(nextMain);
      };
      if (viewTransition && !librarySwap && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches && !filterFocus) {
        const transition = document.startViewTransition(swap);
        await transition.updateCallbackDone;
      } else {
        swap();
      }
      if (controller.signal.aborted) return;
      const currentNavigation = document.querySelector("#main-navigation");
      const nextNavigation = nextDocument.querySelector("#main-navigation");
      if (currentNavigation && nextNavigation) currentNavigation.replaceWith(nextNavigation);
      document.title = nextDocument.title;
      if (!pop) history[replace ? "replaceState" : "pushState"]({}, "", target);
      committedURL = location.href;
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
    } catch (error) {
      if (pending === controller && (timedOut || !controller.signal.aborted)) {
        if (pop) history.replaceState({}, '', committedURL);
        navigationError(target, { replace, viewTransition });
        document.dispatchEvent(new CustomEvent('site:navigation-error'));
        return false;
      }
    } finally {
      clearTimeout(timeout);
      if (pending === controller) {
        pending = undefined;
        document.documentElement.classList.remove("is-navigating");
      }
    }
  }
  addEventListener('pagehide', () => {
    pending?.abort(); pending = undefined;
    document.documentElement.classList.remove('is-navigating');
  });
  window.siteNavigate = navigate;
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || link.closest(".post-card, [data-reader-close]") || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target || link.hasAttribute("download")) return;
    const target = new URL(link.href, location.href);
    if (!/^https?:$/.test(target.protocol) || target.origin !== location.origin || target.hash) return;
    event.preventDefault();
    navigate(target, { viewTransition: !link.matches(".article-filter-chip") });
  });
  addEventListener("popstate", () => navigate(location.href, { pop: true }));
})();
