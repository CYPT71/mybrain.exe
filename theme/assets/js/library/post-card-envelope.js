(() => {
  let cancelOpening;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const moduleUrl = new URL("../books/book-journey.js", import.meta.url);
  let journeyModule;

  const loadJourney = () => journeyModule ||= import(moduleUrl.href).catch(error => {
    journeyModule = undefined;
    throw error;
  });

  const navigate = href => window.siteNavigate
    ? window.siteNavigate(href, { viewTransition: false })
    : location.assign(href);

  document.addEventListener("pointerover", event => {
    if (!motion.matches && event.target.closest(".book-spine")) {
      loadJourney()
        .then(module => module.prepareBookJourney())
        .catch(() => { journeyModule = undefined; });
    }
  }, { passive: true });

  document.addEventListener("click", async event => {
    const link = event.target instanceof Element && event.target.closest(".post-card a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute("download")) return;
    if (new URL(link.href, location.href).origin !== location.origin) return;

    event.preventDefault();
    cancelOpening?.();
    if (motion.matches) { navigate(link.href); return; }

    let cancelled = false;
    let journey;
    const cancel = () => {
      cancelled = true;
      journey?.cancel();
      if (cancelOpening === cancel) cancelOpening = undefined;
    };
    cancelOpening = cancel;

    try {
      const module = await loadJourney();
      if (cancelled || !link.isConnected) return;
      if (motion.matches) { navigate(link.href); return; }
      journey = module.createBookJourney(link.closest(".post-card"), {
        navigate: () => navigate(link.href),
        reducedMotion: motion,
      });
      await journey.run();
    } catch (error) {
      console.warn("Le voyage du livre est indisponible.", error);
      if (!cancelled && link.isConnected) navigate(link.href);
    } finally {
      if (cancelOpening === cancel) cancelOpening = undefined;
    }
  });
})();
