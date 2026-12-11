(() => {
  let cancelOpening;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  function openingLink(event) {
    const link = event.target instanceof Element && event.target.closest(".post-card a[href]");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
    if (link.target === "_blank" || link.hasAttribute("download")) return null;

    const destination = new URL(link.href, location.href);
    return destination.origin === location.origin ? link : null;
  }

  function navigate(href) {
    window.siteNavigate ? siteNavigate(href) : location.assign(href);
  }

  function setOpeningOrigin(card, event) {
    const bounds = card.getBoundingClientRect();
    card.style.setProperty("--open-x", `${((event.clientX - bounds.left) / Math.max(1, bounds.width) * 100).toFixed(1)}%`);
    card.style.setProperty("--open-y", `${((event.clientY - bounds.top) / Math.max(1, bounds.height) * 100).toFixed(1)}%`);
  }

  function openCard(card, event, href) {
    cancelOpening?.();
    const openingDuration = motion.matches ? 0 : 430;
    if (openingDuration === 0) {
      navigate(href);
      return;
    }
    setOpeningOrigin(card, event);
    card.classList.add("is-opening");
    card.setAttribute("aria-busy", "true");
    const timer = window.setTimeout(() => {
      cancelOpening = undefined;
      navigate(href);
    }, openingDuration);
    cancelOpening = () => {
      window.clearTimeout(timer);
      card.classList.remove("is-opening");
      card.removeAttribute("aria-busy");
      cancelOpening = undefined;
    };
  }

  document.addEventListener("click", (event) => {
    const link = openingLink(event);
    if (!link) return;

    const card = link.closest(".post-card");
    if (!card || card.classList.contains("is-opening")) return;

    event.preventDefault();
    openCard(card, event, link.href);
  });

  document.addEventListener("site:before-navigation", () => cancelOpening?.());
})();
