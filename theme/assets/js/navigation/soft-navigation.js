import { createPageSwap } from "@/navigation/page-swap.js";
import { commitPageNavigation } from "@/navigation/page-commit.js";

(() => {
  let pending;
  let committedURL = location.href;

  function navigationError(target, options) {
    document.querySelector("[data-navigation-error]")?.remove();
    const panel = document.createElement("aside");
    panel.dataset.navigationError = "";
    panel.setAttribute("role", "alert");
    panel.className = "navigation-error";
    const message = document.createElement("p");
    message.textContent = "Cette page ne répond pas. Votre lecture est conservée.";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Réessayer";
    retry.onclick = () => navigate(target.href, { ...options, pop: false });
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = "Continuer ici";
    dismiss.onclick = () => { panel.remove(); document.querySelector("main#main-content")?.focus(); };
    panel.append(message, retry, dismiss);
    document.body.append(panel);
    retry.focus({ preventScroll: true });
  }

  async function navigate(url, { replace = false, pop = false, viewTransition = true } = {}) {
    const target = new URL(url, location.href);
    if (target.origin !== location.origin) return location.assign(target);
    if (target.hash) {
      if (!pop) return location.assign(target);
      // Back/forward onto an anchor: same page on screen → the browser already scrolled; another page → load it.
      const shown = new URL(committedURL);
      if (shown.pathname + shown.search !== target.pathname + target.search) location.reload();
      return;
    }
    if (target.href === location.href && !pop) {
      pending?.abort();
      pending = undefined;
      document.documentElement.classList.remove("is-navigating");
      return;
    }

    pending?.abort();
    document.querySelector("[data-navigation-error]")?.remove();
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 9000);
    pending = controller;

    const filterFocus = document.activeElement?.closest(".article-filter-chip")?.getAttribute("href");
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
      const { librarySwap, swap } = createPageSwap(currentMain, nextMain, controller.signal);
      if (viewTransition && !librarySwap && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches && !filterFocus) {
        const transition = document.startViewTransition(swap);
        // An interrupted transition (viewport resized, newer navigation) rejects these: the page still swapped.
        transition.ready.catch(() => {});
        transition.finished.catch(() => {});
        await transition.updateCallbackDone;
      } else {
        swap();
      }
      if (controller.signal.aborted) return;
      committedURL = commitPageNavigation(nextDocument, target, { pop, replace, librarySwap, filterFocus });
    } catch (error) {
      if (pending === controller && (timedOut || !controller.signal.aborted)) {
        if (pop) history.replaceState({}, "", committedURL);
        navigationError(target, { replace, viewTransition });
        document.dispatchEvent(new CustomEvent("site:navigation-error"));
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

  window.addEventListener("pagehide", () => {
    pending?.abort();
    pending = undefined;
    document.documentElement.classList.remove("is-navigating");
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

  window.addEventListener("popstate", () => navigate(location.href, { pop: true }));
})();
