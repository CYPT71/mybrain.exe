const openingDuration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 430;

document.addEventListener("click", (event) => {
  const link = event.target instanceof Element && event.target.closest(".post-card a[href]");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target === "_blank" || link.hasAttribute("download")) return;

  const destination = new URL(link.href, location.href);
  if (destination.origin !== location.origin) return;

  const card = link.closest(".post-card");
  if (!card || card.classList.contains("is-opening")) return;

  event.preventDefault();
  if (openingDuration === 0) {
    window.siteNavigate ? siteNavigate(link.href) : location.assign(link.href);
    return;
  }
  const bounds = card.getBoundingClientRect();
  card.style.setProperty("--open-x", `${((event.clientX - bounds.left) / Math.max(1, bounds.width) * 100).toFixed(1)}%`);
  card.style.setProperty("--open-y", `${((event.clientY - bounds.top) / Math.max(1, bounds.height) * 100).toFixed(1)}%`);
  card.classList.add("is-opening");
  card.setAttribute("aria-busy", "true");
  window.setTimeout(() => { window.siteNavigate ? siteNavigate(link.href) : location.assign(link.href); }, openingDuration);
});
